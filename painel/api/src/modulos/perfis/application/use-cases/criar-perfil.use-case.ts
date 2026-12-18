import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import type { DefinicaoPerfil, PerfilCompleto } from '../../domain/perfil';
import { definicaoSemHabilidadesRetiradas } from '../../domain/services/habilidades-retiradas';
import { PERFIS_REPOSITORIO, type PerfisRepositorio } from '../ports/perfis-repositorio.port';
import { validarHabilidadesDoPerfil } from './validar-habilidades-do-perfil';

@Injectable()
export class CriarPerfilUseCase {
  constructor(
    @Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
  ) {}

  /** O perfil nasce indisponível às empresas: a Upp libera depois, em `PUT /profiles/:id/tenants`. */
  async executar(ctx: ContextoAcesso, definicao: DefinicaoPerfil): Promise<PerfilCompleto> {
    const def = definicaoSemHabilidadesRetiradas(definicao);
    await validarHabilidadesDoPerfil(ctx, this.habilidades, def);
    return this.transacao.executar(ctx, async (t) => {
      const criado = await this.repositorio.criar(ctx, def, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'perfil.criado',
          entidade: 'agent_profile',
          entidadeId: criado.id,
          resumo: `Perfil "${criado.nome}" criado.`,
          mudancas: { ativo: criado.ativo },
          tenantId: null,
        },
        t,
      );
      return criado;
    });
  }
}
