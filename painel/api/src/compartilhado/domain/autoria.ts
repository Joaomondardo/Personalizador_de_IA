import type { ContextoAcesso } from './contexto-acesso';
import { ehPapelCliente } from './papeis';

/** O que o cliente lê no lugar do nome de quem é da Upp (decisão do João, 21/12). */
export const EQUIPE_UPP = 'Equipe Upp';

/** De que lado veio uma gravação, sem dizer quem foi. */
export type OrigemDaAlteracao = 'EQUIPE_UPP' | 'CLIENTE';

/** O lado de um nome gravado por `nomeParaOCliente`. */
export const origemDoAutor = (autorNome: string): OrigemDaAlteracao => (autorNome === EQUIPE_UPP ? 'EQUIPE_UPP' : 'CLIENTE');

/**
 * Nome de autor para gravar onde o cliente lê (rascunhos, versões e revisões). Lista positiva: só passa o nome de quem é do cliente ou do próprio
 * sistema; qualquer papel da conta Upp vira "Equipe Upp". O nome verdadeiro fica só na auditoria, que o cliente não lê.
 */
export function nomeParaOCliente(ctx: ContextoAcesso): string {
  return ehPapelCliente(ctx.papel) || ctx.papel === 'SISTEMA' ? ctx.usuarioNome : EQUIPE_UPP;
}
