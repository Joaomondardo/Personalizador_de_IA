import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { type EntradaJob, type JobEnfileirado, PRIORIDADE_MAX, PRIORIDADE_MIN } from '../../domain/job';
import { agenteDoJobEmExecucao } from '../services/agente-do-job';
import { FILA_REPOSITORIO, type FilaRepositorio } from '../ports/fila-repositorio.port';

@Injectable()
export class EnfileirarJobUseCase {
  constructor(@Inject(FILA_REPOSITORIO) private readonly repositorio: FilaRepositorio) {}

  async executar(ctx: ContextoAcesso, entrada: EntradaJob, t?: TransacaoCtx): Promise<JobEnfileirado> {
    const tenantId = ctx.exigirTenant();
    if (!entrada.tipo.trim()) throw new ErroValidacao('Tipo de job obrigatório.');
    if (entrada.prioridade !== undefined && (!Number.isInteger(entrada.prioridade) || entrada.prioridade < PRIORIDADE_MIN || entrada.prioridade > PRIORIDADE_MAX)) {
      throw new ErroValidacao('Prioridade do job fora da faixa de 0 a 9.');
    }
    if (entrada.camposSensiveis?.some((c) => !c.trim() || c.length > 100)) throw new ErroValidacao('Nome de campo sensível inválido.');
    // Sem agente informado, o job herda o do job que está rodando (ex.: o envio enfileirado pela resposta do agente).
    const agenteId = entrada.agenteId === undefined ? agenteDoJobEmExecucao() : entrada.agenteId;
    return this.repositorio.inserir(ctx, tenantId, { ...entrada, agenteId }, t);
  }
}
