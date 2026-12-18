export const PAPEIS = ['MASTER', 'UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR', 'UPP_SEM_ACESSO'] as const;
export type Papel = (typeof PAPEIS)[number];

/** Papel do contexto: usuário real ou o próprio sistema (entrada por link, claim de jobs, webhook). */
export type PapelContexto = Papel | 'SISTEMA';

export const PAPEIS_UPP: readonly Papel[] = ['MASTER', 'UPP'];

/**
 * Lista positiva (P9, C3): só estes papéis passam pelo guard. `UPP_SEM_ACESSO` (conta Upp sem concessão),
 * `SISTEMA` e qualquer valor desconhecido recebem 403 em toda rota que não seja pública nem `@SessaoBasica()`.
 */
export const PAPEIS_COM_ACESSO: readonly string[] = ['MASTER', 'UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'];

export function temAcesso(papel: string): boolean {
  return PAPEIS_COM_ACESSO.includes(papel);
}

/** `UPP_SEM_ACESSO` fica de fora de propósito: nasce em escopo de tenant (conta master), nunca global. */
export function ehPapelUpp(papel: PapelContexto): boolean {
  return papel === 'MASTER' || papel === 'UPP';
}

/** Papéis de cliente (escopo de tenant). Usado por `@SomenteCliente` como segunda defesa. */
export function ehPapelCliente(papel: string): boolean {
  return papel === 'CLIENTE_GESTOR' || papel === 'CLIENTE_LEITOR';
}

/** Só a conta cliente gestora escreve em dado de cliente; a conta Upp não entra nessas rotas (`@SomenteCliente`). */
export function ehPapelGestor(papel: PapelContexto): boolean {
  return papel === 'CLIENTE_GESTOR';
}
