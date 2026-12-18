import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import { AgentesApi, type ResumoAgente } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { JOB_PROCESSAR_MENSAGEM, PRIORIDADE_ATENDIMENTO, type PayloadProcessar, sufixoReprocesso } from '../../domain/atendimento';
import {
  ESPACO_ENTRE_REPROCESSOS_MS,
  LIMITE_LISTA_FALHAS_MAXIMO,
  LIMITE_LISTA_FALHAS_PADRAO,
  MAX_LOTE_REPROCESSO,
  MENSAGENS_BLOQUEIO,
  type MotivoBloqueio,
  type PayloadFalha,
  type StatusFalha,
  motivoDeBloqueio,
  payloadFalhaSchema,
} from '../../domain/falha-mensagem';
import { FALHAS_REPOSITORIO, type FalhaRegistro, type FalhasRepositorio } from '../ports/falhas-repositorio.port';

/** Uma linha da lista: nunca traz texto, nome, telefone nem o id da conversa ou da mensagem. */
export interface ItemFalha {
  id: string;
  agenteId: string;
  agenteNome: string | null;
  canalTipo: string;
  codigo: string;
  status: StatusFalha;
  criadoEm: Date;
  expiraEm: Date;
  tentativasReprocesso: number;
  reprocessavel: boolean;
  motivoBloqueio: MotivoBloqueio | null;
}

export interface PaginaItensFalha {
  itens: ItemFalha[];
  proximoCursor: string | null;
}

export interface ResultadoLote {
  aceitos: number;
  recusados: Array<{ id: string; motivo: string }>;
}

const conflito = (motivo: MotivoBloqueio): ErroConflito => new ErroConflito(MENSAGENS_BLOQUEIO[motivo], motivo);

/**
 * Falhas de mensagem guardadas para reprocesso. Só a conta Upp (MASTER) vê, reprocessa e descarta. O texto cifrado só é lido no
 * reprocesso e na mesma transação em que é apagado; a lista, o log e a auditoria nunca o levam (nem nome, telefone ou ids de conversa).
 */
@Injectable()
export class FalhasMensagemUseCase {
  constructor(
    @Inject(FALHAS_REPOSITORIO) private readonly repositorio: FalhasRepositorio,
    @Inject(FilaApi) private readonly fila: FilaApi,
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly transacao: Transacao,
    private readonly cifra: CifraCredenciais,
  ) {}

  async listar(ctx: ContextoAcesso, tenantId: string, filtro: { agenteId?: string; status?: StatusFalha; limite?: number; cursor?: string }): Promise<PaginaItensFalha> {
    const ctxT = await this.escopo(ctx, tenantId);
    // Quem lista também limpa: o texto vencido some mesmo que a limpeza periódica ainda não tenha rodado.
    await this.repositorio.expirarVencidas(ctxT);
    const limite = Math.min(Math.max(filtro.limite ?? LIMITE_LISTA_FALHAS_PADRAO, 1), LIMITE_LISTA_FALHAS_MAXIMO);
    const pagina = await this.repositorio.listar(ctxT, { ...filtro, limite });
    const resumos = new Map((await this.agentes.obterResumos(ctxT, pagina.itens.map((f) => f.agenteId))).map((a) => [a.agenteId, a]));
    const agora = new Date();
    // Uma única consulta para a página, só das falhas que o resto das regras ainda deixa reprocessar.
    const candidatas = pagina.itens.filter((f) => motivoDeBloqueio(f, resumos.get(f.agenteId) ?? null, agora) === null);
    const seguiram = await this.fila.chavesComJobMaisNovoNaConversa(ctxT, {
      tipo: JOB_PROCESSAR_MENSAGEM,
      itens: candidatas.map((f) => ({ conversaId: f.conversaId, chaveReferencia: this.chaveDaMensagem(f) })),
    });
    const itens: ItemFalha[] = [];
    for (const f of pagina.itens) {
      const agente = resumos.get(f.agenteId) ?? null;
      const motivo = motivoDeBloqueio(f, agente, agora) ?? (seguiram.has(this.chaveDaMensagem(f)) ? 'CONVERSA_SEGUIU' : null);
      itens.push({
        id: f.id,
        agenteId: f.agenteId,
        agenteNome: agente?.nome ?? null,
        canalTipo: f.canalTipo,
        codigo: f.codigo,
        status: f.status,
        criadoEm: f.criadoEm,
        expiraEm: f.expiraEm,
        tentativasReprocesso: f.tentativasReprocesso,
        reprocessavel: motivo === null,
        motivoBloqueio: motivo,
      });
    }
    return { itens, proximoCursor: pagina.proximoCursor };
  }

  /** Enfileira o reprocesso de uma falha. Recusa com 409 e o motivo; o texto só sai do banco se o job for enfileirado. */
  async reprocessar(ctx: ContextoAcesso, tenantId: string, falhaId: string): Promise<{ jobId: string }> {
    const ctxT = await this.escopo(ctx, tenantId);
    return this.transacao.executar(ctxT, (t) => this.reprocessarEm(ctx, ctxT, falhaId, 0, t));
  }

  /** Cada falha na própria transação: uma recusa não derruba as outras. Os jobs saem escalonados (2 s entre si). */
  async reprocessarLote(ctx: ContextoAcesso, tenantId: string, ids: string[]): Promise<ResultadoLote> {
    const ctxT = await this.escopo(ctx, tenantId);
    const unicos = [...new Set(ids)];
    if (unicos.length < 1 || unicos.length > MAX_LOTE_REPROCESSO) throw new ErroValidacao(`Informe de 1 a ${MAX_LOTE_REPROCESSO} falhas.`, [{ campo: 'ids', mensagem: `Use de 1 a ${MAX_LOTE_REPROCESSO} itens.` }]);
    const recusados: ResultadoLote['recusados'] = [];
    let aceitos = 0;
    for (const id of unicos) {
      try {
        await this.transacao.executar(ctxT, (t) => this.reprocessarEm(ctx, ctxT, id, aceitos * ESPACO_ENTRE_REPROCESSOS_MS, t));
        aceitos++;
      } catch (erro) {
        if (!(erro instanceof ErroAplicacao)) throw erro;
        recusados.push({ id, motivo: erro.codigo });
      }
    }
    return { aceitos, recusados };
  }

  async descartar(ctx: ContextoAcesso, tenantId: string, falhaId: string): Promise<void> {
    const ctxT = await this.escopo(ctx, tenantId);
    await this.transacao.executar(ctxT, async (t) => {
      const falha = await this.repositorio.descartar(ctxT, falhaId, t);
      if (!falha) throw await this.recusaPorEstado(ctxT, falhaId, t);
      await this.auditoria.registrar(
        ctxT,
        {
          tipo: 'atendimento.falha_descartada',
          tenantId,
          entidade: 'agent',
          entidadeId: falha.agenteId,
          resumo: 'Falha de mensagem descartada; o texto guardado foi apagado.',
          mudancas: { falhaId: falha.id, agenteId: falha.agenteId, codigo: falha.codigo, autor: ctx.usuarioId },
        },
        t,
      );
    });
  }

  /** Limpeza periódica de todas as empresas (escopo de sistema). */
  expirarVencidas(): Promise<number> {
    return this.repositorio.expirarVencidas(ContextoAcesso.sistema('limpeza-falhas'));
  }

  private async reprocessarEm(ctx: ContextoAcesso, ctxT: ContextoAcesso, falhaId: string, atrasoMs: number, t: TransacaoCtx): Promise<{ jobId: string }> {
    // Um único vencedor: a transição PENDENTE para REPROCESSANDO é atômica e apaga o texto. Qualquer recusa abaixo desfaz tudo (rollback).
    const iniciado = await this.repositorio.iniciarReprocesso(ctxT, falhaId, ctx.usuarioId, t);
    if (!iniciado) throw await this.recusaPorEstado(ctxT, falhaId, t);
    const { falha, payloadCifrado } = iniciado;

    const agente: ResumoAgente | null = (await this.agentes.obterResumos(ctxT, [falha.agenteId], t))[0] ?? null;
    const motivo = motivoDeBloqueio({ status: 'PENDENTE', criadoEm: falha.criadoEm, expiraEm: falha.expiraEm }, agente, new Date());
    if (motivo) throw conflito(motivo);
    if (await this.conversaSeguiu(ctxT, falha)) throw conflito('CONVERSA_SEGUIU');

    const conteudo = this.lerConteudo(payloadCifrado);
    if (!conteudo) throw conflito('FALHA_EXPIRADA');

    const payload: PayloadProcessar = {
      canalTipo: falha.canalTipo as PayloadProcessar['canalTipo'],
      agenteId: falha.agenteId,
      conversaId: falha.conversaId,
      contato: conteudo.contato,
      mensagem: conteudo.mensagem,
      recebidoEm: conteudo.recebidoEm,
      tentativaReprocesso: falha.tentativasReprocesso,
    };
    // Usa a versão publicada ATUAL (o processamento a lê na hora). As chaves da cadeia ganham `:r<n>` e não esbarram nas da primeira tentativa.
    const job = await this.fila.enfileirar(
      ctxT,
      {
        tipo: JOB_PROCESSAR_MENSAGEM,
        payload: payload as unknown as Record<string, unknown>,
        prioridade: PRIORIDADE_ATENDIMENTO,
        chaveIdempotencia: `atendimento:${falha.agenteId}:${falha.canalTipo}:${falha.mensagemId}${sufixoReprocesso(falha.tentativasReprocesso)}`,
        camposSensiveis: ['mensagem', 'contato'],
        agenteId: falha.agenteId,
        ...(atrasoMs > 0 ? { executarApos: new Date(Date.now() + atrasoMs) } : {}),
      },
      t,
    );
    await this.auditoria.registrar(
      ctxT,
      {
        tipo: 'atendimento.reprocessado',
        tenantId: ctxT.tenantId,
        entidade: 'agent',
        entidadeId: falha.agenteId,
        resumo: 'Mensagem que falhou enviada para reprocesso.',
        mudancas: { falhaId: falha.id, agenteId: falha.agenteId, codigo: falha.codigo, autor: ctx.usuarioId },
      },
      t,
    );
    return { jobId: job.id };
  }

  /** Por que o UPDATE condicional não pegou nada: não existe, venceu ou já foi tratada. */
  private async recusaPorEstado(ctxT: ContextoAcesso, falhaId: string, t: TransacaoCtx): Promise<ErroAplicacao> {
    const atual = await this.repositorio.obter(ctxT, falhaId, t);
    if (!atual) return new ErroNaoEncontrado('Não encontramos esta falha.', 'FALHA_NAO_ENCONTRADA');
    const venceu = atual.status === 'EXPIRADA' || (atual.status === 'PENDENTE' && atual.expiraEm.getTime() <= Date.now());
    return conflito(venceu ? 'FALHA_EXPIRADA' : 'FALHA_JA_TRATADA');
  }

  /** Chegou mensagem mais nova da mesma conversa depois da que falhou? Então responder esta agora ficaria fora de ordem. */
  private conversaSeguiu(ctxT: ContextoAcesso, f: FalhaRegistro): Promise<boolean> {
    return this.fila.existeJobMaisNovoNaConversa(ctxT, {
      tipo: JOB_PROCESSAR_MENSAGEM,
      conversaId: f.conversaId,
      chaveReferencia: this.chaveDaMensagem(f),
    });
  }

  private chaveDaMensagem(f: FalhaRegistro): string {
    return `atendimento:${f.agenteId}:${f.canalTipo}:${f.mensagemId}`;
  }

  private lerConteudo(cifrado: string | null): PayloadFalha | null {
    if (!cifrado) return null;
    try {
      const r = payloadFalhaSchema.safeParse(JSON.parse(this.cifra.decifrar(cifrado)));
      return r.success ? r.data : null;
    } catch {
      return null;
    }
  }

  private async escopo(ctx: ContextoAcesso, tenantId: string): Promise<ContextoAcesso> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido('Só a conta Upp trata falhas de mensagem.');
    const empresa = await this.empresas.obterTenant(ctx, tenantId);
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return ctx.paraTenant(tenantId);
  }
}
