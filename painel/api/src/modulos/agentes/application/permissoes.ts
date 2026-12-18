import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../compartilhado/domain/papeis';

/** Só CLIENTE_GESTOR escreve (a conta Upp nem chega aqui: `@SomenteCliente`). O controller já filtra; esta é a segunda trava. */
export function exigirEscrita(ctx: ContextoAcesso): void {
  if (!ehPapelGestor(ctx.papel)) throw new ErroProibido('Seu perfil só permite consultar os agentes.');
}

/** Sempre age dentro da empresa da conta, em escopo de tenant (o RLS vale). */
export function escopoDaEmpresa(ctx: ContextoAcesso): ContextoAcesso {
  return ctx.paraTenant(ctx.exigirTenant());
}
