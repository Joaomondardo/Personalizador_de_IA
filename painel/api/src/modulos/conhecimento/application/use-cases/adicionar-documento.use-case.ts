import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { decodificarNomeMultipart, detectarTipoArquivo, sanitizarNomeArquivo } from '../../domain/validacao-upload';
import { carregarBaseParaEscrita, MENSAGEM_BASE_NAO_ENCONTRADA } from '../base-para-escrita';
import { ARMAZENAMENTO_UPLOAD, type ArmazenamentoUpload } from '../ports/armazenamento-upload.port';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import type { ResultadoItem } from './dto';
import { EnfileirarProcessamento } from './enfileirar-processamento';

export interface ArquivoEnviado {
  /** Nome como veio do navegador (multer entrega em latin1). */
  nomeOriginal: string;
  conteudo: Buffer;
  /** Card da base (E3), já conferido pelo controller. */
  cardId?: string | null;
}

@Injectable()
export class AdicionarDocumentoUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    @Inject(ARMAZENAMENTO_UPLOAD) private readonly armazenamento: ArmazenamentoUpload,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, arquivo: ArquivoEnviado): Promise<ResultadoItem> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    const maximo = this.ambiente.UPLOAD_MAX_MB * 1024 * 1024;
    if (arquivo.conteudo.length > maximo) {
      throw new ErroAplicacao('ARQUIVO_MUITO_GRANDE', `O arquivo passa do limite de ${this.ambiente.UPLOAD_MAX_MB} MB.`, 413);
    }
    const nome = sanitizarNomeArquivo(decodificarNomeMultipart(arquivo.nomeOriginal));
    // O tipo vem do CONTEÚDO (assinatura, ou texto UTF-8) e precisa combinar com a extensão.
    const tipoArquivo = detectarTipoArquivo(arquivo.conteudo, nome);
    if (!tipoArquivo) {
      throw new ErroAplicacao('ARQUIVO_NAO_SUPORTADO', 'Este arquivo não é aceito. Envie PDF, Word, PowerPoint, planilha (XLSX, ODS, CSV), TXT, MD, JSON, XML, YAML, LOG, RTF, SVG, EPUB, PNG ou JPG.', 415);
    }
    // Falha cedo, antes de gravar em disco, se a base não existe ou está arquivada.
    const previa = await this.repositorio.obterBase(ctx, baseId);
    if (!previa) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');

    const guardado = await this.armazenamento.salvar(arquivo.conteudo);
    try {
      return await this.transacao.executar(ctx, async (t) => {
        const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
        const item = await this.repositorio.inserirItem(
          ctx,
          { baseId, itemLogicoId: randomUUID(), tipo: 'DOCUMENTO', titulo: nome, origem: nome, tamanhoBytes: arquivo.conteudo.length, cardId: arquivo.cardId ?? null },
          t,
        );
        const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'ADICIONAR', item: { itemId: item.id, itemLogicoId: item.itemLogicoId } }, item.titulo);
        await this.processamento.executar(ctx, t, item, { baseId, itemId: item.id, modelo: revisao.modeloEmbedding, arquivo: guardado }, `item:${item.id}`);
        await this.auditoria.registrar(
          ctx,
          { tipo: 'conhecimento.item_adicionado', entidade: 'knowledge_item', entidadeId: item.id, resumo: `Documento adicionado à base ${base.nome}`, mudancas: { baseId, tipo: 'DOCUMENTO', revisao: revisao.numero, ...(tipoArquivo === 'IMAGEM' ? { leituraPorIa: true } : {}) } },
          t,
        );
        return { item, revisao: { id: revisao.id, numero: revisao.numero } };
      });
    } catch (erro) {
      await this.armazenamento.remover(guardado); // nada ficou registrado: o arquivo não pode ficar no disco
      throw erro;
    }
  }
}
