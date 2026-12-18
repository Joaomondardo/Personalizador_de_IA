import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ErroJobPermanente } from '../../../fila/application/api/fila.api';
import { dividirEmTrechos } from '../../domain/divisor-trechos';
import { ErroProcessamento } from '../../domain/erros-item';
import { eventoItemStatus } from '../../domain/eventos/item-status';
import { extrairTextoHtml } from '../../domain/extracao-html';
import { UrlBloqueada } from '../../domain/guarda-ssrf';
import { decodificarTexto } from '../../domain/texto-codificado';
import { limparTexto } from '../../domain/limpar-texto';
import { extrairTextoRtf } from '../../domain/extracao-rtf';
import { extrairTextoSvg } from '../../domain/extracao-svg';
import { ehPdf, extensaoDe, midiaDaImagem, TIPO_POR_EXTENSAO } from '../../domain/validacao-upload';
import { type ItemParaProcessar, MENSAGEM_SEM_TEXTO, TENTATIVAS_MAXIMAS_JOB, type TipoItem } from '../../domain/tipos';
import { ARMAZENAMENTO_UPLOAD, type ArmazenamentoUpload } from '../ports/armazenamento-upload.port';
import { BUSCADOR_LINK, type BuscadorLink } from '../ports/buscador-link.port';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { EMBEDDING_FACTORY, type EmbeddingFactory } from '../ports/embedding.port';
import { LEITOR_IMAGEM, type LeituraImagem, type LeitorImagem, type MidiaLida } from '../ports/leitor-imagem.port';
import { EXTRATOR_OFFICE, type ExtratorOffice } from '../ports/extrator-office.port';
import { EXTRATOR_PDF, type ExtratorPdf } from '../ports/extrator-pdf.port';

const payloadSchema = z.object({
  baseId: z.string().uuid(),
  itemId: z.string().uuid(),
  modelo: z.string().min(1),
  arquivo: z.string().optional(),
});
type Payload = z.infer<typeof payloadSchema>;

/** Abaixo disto o PDF é tratado como escaneado (só imagem). */
const TEXTO_MINIMO_PDF = 20;
const MENSAGEM_GENERICA = 'Não foi possível processar este item agora. Tente reprocessar em alguns minutos.';
const MENSAGEM_ARQUIVO_PERDIDO = 'O arquivo original não está mais disponível. Envie o documento novamente.';

interface Extracao {
  texto: string;
  /** Texto novo, que ainda precisa ser guardado em `conteudo` (reprocessamento não depende do arquivo). */
  guardar: boolean;
}

/**
 * Job `conhecimento.processar_item`: transação curta, I/O (extração, fetch, embedding), transação curta.
 * Nunca segura transação durante extração, fetch ou chamada de embedding.
 */
@Injectable()
export class ProcessarItemUseCase {
  private readonly logger = new Logger('ProcessarItem');
  private readonly extratores: Record<TipoItem, (ctx: ContextoAcesso, item: ItemParaProcessar, payload: Payload) => Promise<string>> = {
    DOCUMENTO: (ctx, item, payload) => this.extrairDocumento(ctx, item, payload),
    LINK: (_ctx, item) => this.extrairLink(item),
    FAQ: async (_ctx, item) => `${item.pergunta}\n${item.resposta}`,
  };

  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    @Inject(ARMAZENAMENTO_UPLOAD) private readonly armazenamento: ArmazenamentoUpload,
    @Inject(EXTRATOR_PDF) private readonly extratorPdf: ExtratorPdf,
    @Inject(EXTRATOR_OFFICE) private readonly extratorOffice: ExtratorOffice,
    @Inject(LEITOR_IMAGEM) private readonly leitorImagem: LeitorImagem,
    @Inject(BUSCADOR_LINK) private readonly buscadorLink: BuscadorLink,
    @Inject(EMBEDDING_FACTORY) private readonly embeddings: EmbeddingFactory,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, bruto: Record<string, unknown>, tentativa: number): Promise<void> {
    const analise = payloadSchema.safeParse(bruto);
    if (!analise.success) throw new ErroJobPermanente('Payload inválido em conhecimento.processar_item.');
    const payload = analise.data;

    const item = await this.repositorio.obterItemParaProcessar(ctx, payload.itemId);
    // Reexecução depois de queda ou lease vencido: se o item já saiu de PROCESSANDO, não há o que fazer.
    if (!item || item.baseId !== payload.baseId || item.status !== 'PROCESSANDO') {
      if (payload.arquivo) await this.armazenamento.remover(payload.arquivo);
      return;
    }

    let textoGuardado = item.conteudo !== '';
    try {
      const extracao = await this.obterTexto(ctx, item, payload);
      if (!extracao.texto.trim()) throw new ErroProcessamento(MENSAGEM_SEM_TEXTO);
      if (extracao.guardar) {
        const tamanho = item.tipo === 'DOCUMENTO' ? item.tamanhoBytes : Buffer.byteLength(extracao.texto, 'utf8');
        await this.repositorio.salvarConteudoExtraido(ctx, item.id, extracao.texto, tamanho);
        textoGuardado = true;
      }
      // O arquivo só é necessário até a extração: com o texto guardado, apaga-se já.
      if (payload.arquivo) await this.armazenamento.remover(payload.arquivo);

      const trechos = item.tipo === 'FAQ' ? [extracao.texto.trim()] : dividirEmTrechos(extracao.texto);
      if (!trechos.length) throw new ErroProcessamento(MENSAGEM_SEM_TEXTO);
      const estrategia = await this.embeddings.obter(ctx, payload.modelo);
      const vetores = await estrategia.gerar(trechos);
      if (vetores.length !== trechos.length) throw new ErroProcessamento(MENSAGEM_GENERICA, true);

      await this.transacao.executar(ctx, async (t) => {
        // Só grava se o item ainda está PROCESSANDO: trechos não podem ser apagados (sem DELETE no banco).
        if (!(await this.repositorio.transitarItem(ctx, item.id, 'PROCESSANDO', 'PRONTO', null, t))) return;
        await this.repositorio.gravarChunks(
          ctx,
          item.id,
          trechos.map((texto, ordem) => ({ ordem, texto, embedding: vetores[ordem]! })),
          t,
        );
        this.eventos.emitir(eventoItemStatus({ tenantId: item.tenantId, baseId: item.baseId, itemId: item.id, status: 'PRONTO', erro: null }), t);
      });
    } catch (erro) {
      await this.tratarFalha(ctx, item, erro, tentativa, textoGuardado ? undefined : payload.arquivo);
    }
  }

  private async obterTexto(ctx: ContextoAcesso, item: ItemParaProcessar, payload: Payload): Promise<Extracao> {
    if (item.conteudo) return { texto: item.conteudo, guardar: false };
    const texto = await this.extratores[item.tipo](ctx, item, payload);
    return { texto, guardar: item.tipo !== 'FAQ' };
  }

  private async extrairDocumento(ctx: ContextoAcesso, item: ItemParaProcessar, payload: Payload): Promise<string> {
    if (!payload.arquivo) throw new ErroProcessamento(MENSAGEM_ARQUIVO_PERDIDO);
    let conteudo: Buffer;
    try {
      conteudo = await this.armazenamento.ler(payload.arquivo);
    } catch {
      throw new ErroProcessamento(MENSAGEM_ARQUIVO_PERDIDO);
    }
    return limparTexto(await this.extrairBruto(ctx, conteudo, item));
  }

  private async extrairBruto(ctx: ContextoAcesso, conteudo: Buffer, item: ItemParaProcessar): Promise<string> {
    const extensao = extensaoDe(item.origem ?? item.titulo);
    if (ehPdf(conteudo)) return this.extrairPdf(ctx, conteudo, item);
    if (TIPO_POR_EXTENSAO[extensao] === 'IMAGEM') {
      const midia = midiaDaImagem(conteudo);
      if (!midia) throw new ErroProcessamento('Este arquivo não é uma imagem PNG ou JPG válida.');
      return this.lerPorVisao(ctx, conteudo, midia, item);
    }
    if (TIPO_POR_EXTENSAO[extensao] === 'ZIP') return this.extratorOffice.extrairTexto(conteudo, extensao);
    const texto = decodificarTexto(conteudo);
    if (texto === null) throw new ErroProcessamento('Não foi possível ler este arquivo de texto. Salve-o como UTF-8 e envie novamente.');
    if (extensao === '.rtf') return extrairTextoRtf(texto);
    if (extensao === '.svg') return extrairTextoSvg(texto);
    return texto;
  }

  /** PDF com texto usa o extrator local; PDF sem texto (escaneado) cai no modelo de visão, que custa por arquivo. */
  private async extrairPdf(ctx: ContextoAcesso, conteudo: Buffer, item: ItemParaProcessar): Promise<string> {
    // PDF corrompido ou protegido vira erro definitivo do extrator, sem chamada paga; só o PDF válido sem texto vai ao modelo.
    const texto = await this.extratorPdf.extrairTexto(conteudo);
    if (texto.trim().length >= TEXTO_MINIMO_PDF) return texto;
    return this.lerPorVisao(ctx, conteudo, 'application/pdf', item);
  }

  /**
   * Lê por visão e registra o consumo (tokens) da empresa e a auditoria `conhecimento.item_lido_por_ia`; falha ao registrar nunca derruba o item.
   * Um registro por leitura paga: o texto lido é guardado logo em seguida, então nova tentativa da fila e reprocessamento usam o texto
   * guardado e não leem (nem auditam) de novo.
   */
  private async lerPorVisao(ctx: ContextoAcesso, conteudo: Buffer, midia: MidiaLida, item: ItemParaProcessar): Promise<string> {
    const inicio = Date.now();
    const leitura = await this.leitorImagem.lerTexto(ctx, conteudo, midia);
    try {
      await this.repositorio.registrarUsoVisao(ctx, {
        tenantId: item.tenantId,
        baseId: item.baseId,
        itemId: item.id,
        modelo: leitura.modelo,
        midia,
        tokensEntrada: leitura.tokensEntrada,
        tokensSaida: leitura.tokensSaida,
        duracaoMs: Date.now() - inicio,
      });
    } catch (erro) {
      this.logger.error(`Não foi possível registrar o consumo da leitura por IA (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
    await this.auditarLeituraPorIa(ctx, item, midia, leitura);
    return leitura.texto;
  }

  /** Só números e códigos fixos: nunca o texto lido, o nome do arquivo nem o título do item (podem ter dado pessoal). */
  private async auditarLeituraPorIa(ctx: ContextoAcesso, item: ItemParaProcessar, midia: MidiaLida, leitura: LeituraImagem): Promise<void> {
    try {
      await this.auditoria.registrar(ctx, {
        tipo: 'conhecimento.item_lido_por_ia',
        entidade: 'knowledge_item',
        entidadeId: item.id,
        resumo: midia === 'application/pdf' ? 'PDF escaneado lido por IA' : 'Imagem lida por IA',
        mudancas: { baseId: item.baseId, midia, modelo: leitura.modelo, tokensEntrada: leitura.tokensEntrada, tokensSaida: leitura.tokensSaida },
      });
    } catch (erro) {
      this.logger.error(`Não foi possível gravar a auditoria da leitura por IA (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }

  private async extrairLink(item: ItemParaProcessar): Promise<string> {
    const pagina = await this.buscadorLink.buscar(item.origem);
    return pagina.tipoConteudo === 'text/html' ? extrairTextoHtml(pagina.corpo).texto : pagina.corpo;
  }

  /**
   * Erro definitivo: item em ERRO e job FALHOU de vez. Erro transitório (rede, limite do provedor): o job
   * repete pela fila; na última tentativa o item vai a ERRO, senão ficaria PROCESSANDO para sempre.
   */
  private async tratarFalha(ctx: ContextoAcesso, item: ItemParaProcessar, erro: unknown, tentativa: number, arquivoPendente?: string): Promise<never> {
    const conhecido = erro instanceof ErroProcessamento || erro instanceof UrlBloqueada;
    const transitorio = erro instanceof ErroProcessamento ? erro.transitorio : !conhecido;
    const mensagem = conhecido ? erro.message : MENSAGEM_GENERICA;
    if (!conhecido) {
      this.logger.error(`Falha inesperada ao processar o item ${item.id}: ${erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro)}`);
    }
    if (transitorio && tentativa < TENTATIVAS_MAXIMAS_JOB) {
      // Nova tentativa: o arquivo ainda não virou texto guardado, então precisa continuar no disco.
      throw erro instanceof Error ? erro : new Error(String(erro));
    }
    if (arquivoPendente) await this.armazenamento.remover(arquivoPendente);

    await this.transacao.executar(ctx, async (t) => {
      if (!(await this.repositorio.transitarItem(ctx, item.id, 'PROCESSANDO', 'ERRO', mensagem, t))) return;
      this.eventos.emitir(eventoItemStatus({ tenantId: item.tenantId, baseId: item.baseId, itemId: item.id, status: 'ERRO', erro: mensagem }), t);
    });
    throw new ErroJobPermanente(mensagem);
  }
}
