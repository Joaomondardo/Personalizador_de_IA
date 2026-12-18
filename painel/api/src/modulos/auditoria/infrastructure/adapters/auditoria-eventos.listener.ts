import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import type { Papel } from '../../../../compartilhado/domain/papeis';
import { EVENTO_JOB_FALHOU } from '../../../fila/domain/eventos/job-falhou';
import { RegistrarAuditoriaUseCase } from '../../application/use-cases/registrar-auditoria.use-case';

/**
 * Converte eventos de outros módulos em auditoria sem criar dependência entre eles:
 * `acesso.negado` (GuardaSessao) e `fila.job_falhou` (fila).
 */
@Injectable()
export class AuditoriaEventosListener {
  private readonly logger = new Logger('Auditoria');

  constructor(private readonly registrar: RegistrarAuditoriaUseCase) {}

  @OnEvent('acesso.negado')
  async aoNegarAcesso(evento: EventoDominio): Promise<void> {
    const d = evento.dados as { rota?: string; papel?: Papel; nomeUsuario?: string; requestId?: string; motivo?: string };
    // Registra com o autor real (quem tentou), no escopo normal dele; sem dados, cai no sistema.
    const ctx =
      evento.usuarioId && evento.tenantId && d.papel
        ? ContextoAcesso.deUsuario({ usuarioId: evento.usuarioId, usuarioNome: d.nomeUsuario ?? '', tenantId: evento.tenantId, papel: d.papel, requestId: d.requestId ?? 'sem-id' })
        : ContextoAcesso.sistema(d.requestId);
    await this.gravar(() =>
      this.registrar.executar(ctx, {
        tipo: 'acesso.negado',
        tenantId: evento.tenantId,
        entidade: 'rota',
        entidadeId: d.rota ?? '',
        resumo: `Acesso negado a ${d.rota ?? 'rota'} (papel ${d.papel ?? 'desconhecido'}).`,
        ...(d.motivo ? { mudancas: { motivo: d.motivo } } : {}),
      }),
    );
  }

  @OnEvent(EVENTO_JOB_FALHOU)
  async aoFalharJob(evento: EventoDominio): Promise<void> {
    const d = evento.dados as { jobId?: string; tipo?: string; tentativas?: number; erro?: string };
    await this.gravar(() =>
      this.registrar.executar(ContextoAcesso.sistema('fila'), {
        tipo: 'fila.job_falhou',
        tenantId: evento.tenantId,
        entidade: 'job',
        entidadeId: d.jobId ?? '',
        resumo: `Tarefa ${d.tipo ?? ''} falhou após ${d.tentativas ?? 0} tentativa(s).`,
        mudancas: { erro: d.erro ?? '' },
      }),
    );
  }

  private async gravar(acao: () => Promise<void>): Promise<void> {
    try {
      await acao();
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria de um evento', erro instanceof Error ? erro.stack : String(erro));
    }
  }
}
