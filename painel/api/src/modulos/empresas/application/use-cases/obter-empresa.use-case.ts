import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';

@Injectable()
export class ObterEmpresaUseCase {
  constructor(@Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio) {}

  /** Visão da Upp: qualquer empresa. */
  async executar(ctx: ContextoAcesso, tenantId: string): Promise<EmpresaDetalhada> {
    if (!ctx.ehUpp) throw new ErroProibido('Só a Upp consulta outras empresas.');
    const empresa = await this.repositorio.buscarPorId(ctx, tenantId);
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return empresa;
  }

  /** Visão do cliente: sempre a própria empresa (a ativa, no caso da Upp). */
  async atual(ctx: ContextoAcesso): Promise<EmpresaDetalhada> {
    const empresa = await this.repositorio.buscarPorId(ctx, ctx.exigirTenant());
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return empresa;
  }
}
