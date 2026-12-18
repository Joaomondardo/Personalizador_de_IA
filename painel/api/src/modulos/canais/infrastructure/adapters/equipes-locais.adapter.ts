import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import type { ListarEquipes } from '../../application/ports/listar-equipes.port';
import type { EquipeCanal } from '../../domain/canal';

/** Fonte atual: tabela local `equipes`, lida pela API pública de `empresas`. */
@Injectable()
export class EquipesLocaisAdapter implements ListarEquipes {
  constructor(@Inject(EmpresasApi) private readonly empresas: EmpresasApi) {}

  listar(ctx: ContextoAcesso): Promise<EquipeCanal[]> {
    return this.empresas.listarEquipes(ctx);
  }

  obter(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeCanal | null> {
    return this.empresas.obterEquipe(ctx, equipeId, t);
  }
}
