import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../empresas/application/api/empresas.api';
import { JobAdiado } from '../../fila/application/api/fila.api';
import { type ConsumoLeitura, ErroLeituraCobrada, ErroProcessamento } from '../domain/erros-item';
import { type ItemParaProcessar, MENSAGEM_LIMITE_VISAO_ATINGIDO, MENSAGEM_VISAO_DESLIGADA, mensagemPdfMaiorQueOLimite, mensagemPdfNaoCabeHoje } from '../domain/tipos';
import type { ConteudoEmPartes } from './ports/armazenamento-upload.port';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from './ports/conhecimento-repositorio.port';
import { LEITOR_IMAGEM, type LeituraImagem, type LeitorImagem, type MidiaLida } from './ports/leitor-imagem.port';

/** Cada leitura abre um arquivo de até 20 MB e prende um job por até 90 s: o teto protege a memória da API e a fila das respostas. */
const LEITURAS_SIMULTANEAS = 2;
const ESPERA_VAGA_MS = 3_000;

export interface ArquivoParaLer {
  conteudo: ConteudoEmPartes;
  midia: MidiaLida;
  /** Imagem = 1; PDF = páginas do arquivo, contadas antes da chamada. */
  paginas: number;
}

/**
 * Leitura paga de imagem e PDF escaneado, dentro do limite diário da empresa (João, 21/12/2026). As páginas são reservadas antes da chamada,
 * em transação própria e curta, e devolvidas só quando é certo que nada foi pago. Se o processo cair no meio, a reserva fica.
 */
@Injectable()
export class LeituraVisaoService {
  private readonly logger = new Logger('LeituraVisao');
  private emCurso = 0;
  /** Itens que já se sabe que precisam da IA: enquanto não há vaga, nem se abre o arquivo de novo. */
  private readonly naEspera = new Set<string>();

  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    @Inject(LEITOR_IMAGEM) private readonly leitor: LeitorImagem,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  /** Item que já esperava e continua sem vaga volta para a fila. Chame antes de carregar o arquivo. */
  conferirVaga(itemId: string): void {
    if (this.naEspera.has(itemId) && this.emCurso >= LEITURAS_SIMULTANEAS) throw new JobAdiado(ESPERA_VAGA_MS);
  }

  /** Sem vaga, lança `JobAdiado` sem reservar nada; com vaga, reserva as páginas e lê. */
  async ler(ctx: ContextoAcesso, item: ItemParaProcessar, arquivo: ArquivoParaLer): Promise<string> {
    if (this.emCurso >= LEITURAS_SIMULTANEAS) {
      this.naEspera.add(item.id);
      throw new JobAdiado(ESPERA_VAGA_MS);
    }
    this.naEspera.delete(item.id);
    this.emCurso++;
    try {
      return await this.lerComVaga(ctx, item, arquivo);
    } finally {
      this.emCurso--;
    }
  }

  /**
   * Registra o consumo e a auditoria `conhecimento.item_lido_por_ia`; falha ao registrar nunca derruba o item. O texto lido é guardado logo
   * em seguida por quem chama, então nova tentativa da fila e reprocessamento usam o texto guardado e não leem (nem auditam) de novo.
   */
  private async lerComVaga(ctx: ContextoAcesso, item: ItemParaProcessar, arquivo: ArquivoParaLer): Promise<string> {
    const dia = await this.reservar(ctx, arquivo);
    const inicio = Date.now();
    let leitura: LeituraImagem;
    try {
      leitura = await this.leitor.lerTexto(ctx, arquivo.conteudo, arquivo.midia);
    } catch (erro) {
      if (!(erro instanceof ErroLeituraCobrada)) await this.devolver(ctx, arquivo.paginas, dia);
      else if (erro.consumo) await this.registrarConsumo(ctx, item, arquivo, erro.consumo, Date.now() - inicio);
      throw erro;
    }
    await this.registrarConsumo(ctx, item, arquivo, leitura, Date.now() - inicio);
    await this.auditar(ctx, item, arquivo.midia, leitura);
    return leitura.texto;
  }

  private reservar(ctx: ContextoAcesso, { paginas, midia }: ArquivoParaLer): Promise<string> {
    return this.transacao.executar(ctx, async (t) => {
      const limite = await this.empresas.limitePaginasVisao(ctx, ctx.exigirTenant(), t);
      if (limite === 0) throw new ErroProcessamento(MENSAGEM_VISAO_DESLIGADA);
      if (midia === 'application/pdf' && paginas > limite) throw new ErroProcessamento(mensagemPdfMaiorQueOLimite(paginas, limite));
      const agora = new Date();
      const dia = await this.repositorio.reservarPaginasVisao(ctx, { paginas, limite, agora }, t);
      if (dia) return dia;
      const acabou = (await this.repositorio.paginasVisaoDoDia(ctx, agora, t)) >= limite;
      throw new ErroProcessamento(acabou ? MENSAGEM_LIMITE_VISAO_ATINGIDO : mensagemPdfNaoCabeHoje(paginas));
    });
  }

  private async devolver(ctx: ContextoAcesso, paginas: number, dia: string): Promise<void> {
    try {
      await this.repositorio.devolverPaginasVisao(ctx, { paginas, dia });
    } catch (erro) {
      this.logger.error(`Não foi possível devolver as páginas da leitura por IA (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }

  private async registrarConsumo(ctx: ContextoAcesso, item: ItemParaProcessar, arquivo: ArquivoParaLer, consumo: ConsumoLeitura, duracaoMs: number): Promise<void> {
    try {
      await this.repositorio.registrarUsoVisao(ctx, {
        tenantId: item.tenantId,
        baseId: item.baseId,
        itemId: item.id,
        modelo: consumo.modelo,
        midia: arquivo.midia,
        tokensEntrada: consumo.tokensEntrada,
        tokensSaida: consumo.tokensSaida,
        duracaoMs,
        paginas: arquivo.paginas,
      });
    } catch (erro) {
      this.logger.error(`Não foi possível registrar o consumo da leitura por IA (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }

  /** Só números e códigos fixos: nunca o texto lido, o nome do arquivo nem o título do item (podem ter dado pessoal). */
  private async auditar(ctx: ContextoAcesso, item: ItemParaProcessar, midia: MidiaLida, leitura: LeituraImagem): Promise<void> {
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
}
