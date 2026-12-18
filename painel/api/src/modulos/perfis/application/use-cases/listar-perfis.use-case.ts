import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import type { PerfilCompleto, PerfilParaCliente } from '../../domain/perfil';
import { montarPerfilParaCliente } from '../../domain/services/visao-perfil';
import { ehPapelUpp } from '../../domain/services/politica-campos';
import { PERFIS_REPOSITORIO, type PerfisRepositorio } from '../ports/perfis-repositorio.port';

export type ResultadoListaPerfis = PerfilCompleto[] | PerfilParaCliente[];

@Injectable()
export class ListarPerfisUseCase {
  constructor(
    @Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
  ) {}

  /** Upp: todos, completos. Cliente: só os disponibilizados à empresa e ativos, já projetados para o papel. */
  async executar(ctx: ContextoAcesso): Promise<ResultadoListaPerfis> {
    if (ehPapelUpp(ctx.papel)) return this.repositorio.listarTodos(ctx);
    const [perfis, catalogo] = await Promise.all([
      this.repositorio.listarDisponiveis(ctx),
      this.habilidades.listar(ctx, { apenasFuncionais: true }),
    ]);
    return perfis.map((p) => montarPerfilParaCliente(p, ctx.papel, catalogo));
  }
}
