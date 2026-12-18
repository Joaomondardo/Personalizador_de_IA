import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import type { PerfilCompleto, PerfilParaCliente } from '../../domain/perfil';
import { ehPapelUpp } from '../../domain/services/politica-campos';
import { montarPerfilParaCliente } from '../../domain/services/visao-perfil';
import { PERFIS_REPOSITORIO, type PerfisRepositorio } from '../ports/perfis-repositorio.port';

@Injectable()
export class ObterPerfilDetalheUseCase {
  constructor(
    @Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
  ) {}

  /** Upp: qualquer perfil, completo. Cliente: 404 se não existe, está inativo ou não é da empresa dele. */
  async executar(ctx: ContextoAcesso, id: string): Promise<PerfilCompleto | PerfilParaCliente> {
    if (ehPapelUpp(ctx.papel)) {
      const perfil = await this.repositorio.obterPorId(ctx, id);
      if (!perfil) throw naoEncontrado();
      return perfil;
    }
    const perfil = await this.repositorio.obterDisponivel(ctx, id);
    if (!perfil) throw naoEncontrado();
    const catalogo = await this.habilidades.listar(ctx, { apenasFuncionais: true });
    return montarPerfilParaCliente(perfil, ctx.papel, catalogo);
  }
}

function naoEncontrado(): ErroNaoEncontrado {
  return new ErroNaoEncontrado('Perfil não encontrado.', 'PERFIL_NAO_ENCONTRADO');
}
