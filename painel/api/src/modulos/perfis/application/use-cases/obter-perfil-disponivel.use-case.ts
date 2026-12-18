import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { PerfilAgente } from '../../domain/perfil';
import { paraPerfilAgente } from '../../domain/services/visao-perfil';
import { PERFIS_REPOSITORIO, type PerfisRepositorio } from '../ports/perfis-repositorio.port';

@Injectable()
export class ObterPerfilDisponivelUseCase {
  constructor(@Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio) {}

  /** `null` se inexistente, inativo ou não disponibilizado à empresa do contexto. */
  async executar(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<PerfilAgente | null> {
    const perfil = await this.repositorio.obterDisponivel(ctx, perfilId, t);
    return perfil ? paraPerfilAgente(perfil) : null;
  }
}
