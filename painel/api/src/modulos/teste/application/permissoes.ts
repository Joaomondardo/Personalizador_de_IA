import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';

/**
 * A equipe Upp só testa com o contexto já fechado em UMA empresa (`EmpresasApi.contextoDaEmpresa`). Em escopo global o teste iria para a
 * própria conta Upp, sem a proteção do RLS. Segunda trava: o controller já filtra o papel.
 */
export function exigirEmpresaFechada(ctx: ContextoAcesso): void {
  if (ctx.ehUpp && ctx.ehGlobal) throw new ErroProibido();
}
