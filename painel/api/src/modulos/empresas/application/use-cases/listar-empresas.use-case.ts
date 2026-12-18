import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';

@Injectable()
export class ListarEmpresasUseCase {
  constructor(@Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio) {}

  executar(ctx: ContextoAcesso, busca?: string): Promise<EmpresaDetalhada[]> {
    if (!ctx.ehUpp) throw new ErroProibido('Só a Upp lista as empresas.');
    return this.repositorio.listar(ctx, busca?.trim() || undefined);
  }
}
