import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../compartilhado/domain/papeis';

/**
 * Escrevem o gestor da empresa e a equipe Upp, esta só com o contexto já fechado na empresa (`EmpresasApi.contextoDaEmpresa`, DEV-361): com o
 * contexto global, a gravação cairia na conta Upp. O controller já filtra; isto é a segunda trava.
 */
export function exigirEscrita(ctx: ContextoAcesso): void {
  if (ehPapelGestor(ctx.papel) || (ctx.ehUpp && !ctx.ehGlobal)) return;
  throw new ErroProibido('Seu perfil só permite consultar as bases de conhecimento.');
}
