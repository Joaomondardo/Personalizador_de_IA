import { FILA_REPOSITORIO, type FilaRepositorio } from '../ports/fila-repositorio.port';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { LimitadorTaxa } from '../../domain/limitador-taxa';
import type { EntradaJob, FiltroRepasse, GravacaoRepasse, JobEnfileirado, ResultadoCancelamento, ResumoFilaAgente } from '../../domain/job';
import { RegistroHandlers } from '../registro-handlers';
import { EnfileirarJobUseCase } from '../use-cases/enfileirar-job.use-case';
import type { FilaApi, HandlerJob } from './fila.api';

@Injectable()
export class FilaApiService implements FilaApi {
  private readonly limitador = new LimitadorTaxa();

  constructor(
    private readonly enfileirarJob: EnfileirarJobUseCase,
    private readonly handlers: RegistroHandlers,
    @Inject(FILA_REPOSITORIO) private readonly repositorio: FilaRepositorio,
  ) {}

  enfileirar(ctx: ContextoAcesso, entrada: EntradaJob, t?: TransacaoCtx): Promise<JobEnfileirado> {
    return this.enfileirarJob.executar(ctx, entrada, t);
  }

  registrar(tipo: string, handler: HandlerJob): void {
    this.handlers.registrar(tipo, handler);
  }

  existeAtividadeNaConversa(ctx: ContextoAcesso, conversaId: string, criadoApos: Date, excluirTipos: string[] = []): Promise<boolean> {
    return this.repositorio.existeAtividadeNaConversa(ctx, conversaId, criadoApos, excluirTipos);
  }

  cancelarPendentes(ctx: ContextoAcesso, filtro: { agenteId: string }, t?: TransacaoCtx): Promise<ResultadoCancelamento> {
    return this.repositorio.cancelarPendentes(ctx, filtro.agenteId, 'Cancelado: webhook trocado', t);
  }

  resumirFilaDoAgente(ctx: ContextoAcesso, filtro: { agenteId: string }, t?: TransacaoCtx): Promise<ResumoFilaAgente> {
    return this.repositorio.resumirDoAgente(ctx, filtro.agenteId, t);
  }

  existeJobMaisNovoNaConversa(ctx: ContextoAcesso, filtro: { tipo: string; conversaId: string; chaveReferencia: string }): Promise<boolean> {
    return this.repositorio.existeJobMaisNovoNaConversa(ctx, filtro.tipo, filtro.conversaId, filtro.chaveReferencia);
  }

  chavesComJobMaisNovoNaConversa(ctx: ContextoAcesso, filtro: { tipo: string; itens: Array<{ conversaId: string; chaveReferencia: string }> }): Promise<Set<string>> {
    return this.repositorio.chavesComJobMaisNovoNaConversa(ctx, filtro.tipo, filtro.itens);
  }

  lerCampoDoJobEmExecucao(ctx: ContextoAcesso, filtro: { tipo: string; agenteId: string; conversaId: string; caminho: string[] }): Promise<string | null> {
    return this.repositorio.lerCampoDoJobEmExecucao(ctx, filtro);
  }

  repassarAoJobMaisNovo(ctx: ContextoAcesso, filtro: FiltroRepasse, montar: (payloadAlvo: Record<string, unknown>) => GravacaoRepasse | null): Promise<string | null> {
    return this.repositorio.repassarAoJobMaisNovo(ctx, filtro, montar);
  }

  limitarTaxa(chave: string, rps: number): Promise<void> {
    return this.limitador.aguardar(chave, rps);
  }
}
