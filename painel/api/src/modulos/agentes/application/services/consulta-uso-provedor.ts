import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { ConsultaUsoProvedor } from '../../../provedores/application/api/provedores.api';
import { AGENTES_REPOSITORIO, type AgentesRepositorio } from '../ports/agentes-repositorio.port';

/**
 * Registrada em `ProvedoresApi.registrarConsultaUso` no `onModuleInit`. Provedor em uso é o referenciado pelo
 * rascunho de um agente não arquivado ou pela versão publicada vigente de qualquer agente.
 */
@Injectable()
export class ConsultaUsoProvedorAgentes implements ConsultaUsoProvedor {
  readonly implementada = true;

  constructor(@Inject(AGENTES_REPOSITORIO) private readonly repositorio: AgentesRepositorio) {}

  emUso(ctx: ContextoAcesso, provedorId: string): Promise<boolean> {
    return this.repositorio.provedorEmUso(ctx, provedorId);
  }
}
