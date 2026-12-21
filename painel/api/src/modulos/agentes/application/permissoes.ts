import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../compartilhado/domain/papeis';

/**
 * Quem escreve nos agentes: o gestor da empresa e, desde a DEV-361, a equipe Upp, só com o contexto já fechado em UMA empresa
 * (`EmpresasApi.contextoDaEmpresa`). Em escopo global a escrita iria para a própria conta Upp, sem a proteção do RLS.
 */
export function podeEscrever(ctx: ContextoAcesso): boolean {
  return ehPapelGestor(ctx.papel) || (ctx.ehUpp && !ctx.ehGlobal);
}

/** Segunda trava: o controller já filtra o papel. */
export function exigirEscrita(ctx: ContextoAcesso): void {
  if (!podeEscrever(ctx)) throw new ErroProibido('Seu perfil só permite consultar os agentes.');
}

/** Sempre age dentro da empresa da conta, em escopo de tenant (o RLS vale). */
export function escopoDaEmpresa(ctx: ContextoAcesso): ContextoAcesso {
  return ctx.paraTenant(ctx.exigirTenant());
}
