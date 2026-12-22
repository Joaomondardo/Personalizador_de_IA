/** O que um módulo registra. Autor, papel e requestId vêm do ContextoAcesso. */
export interface EventoAuditoria {
  /** Tipo pontuado, ex.: `acesso.entrada`, `acesso.negado`, `agente.publicado`, `tenant.limite_alterado`. */
  tipo: string;
  entidade?: string;
  entidadeId?: string;
  /** Texto curto em pt-BR para a tela de auditoria. Sem dado sensível. */
  resumo?: string;
  /** Mudanças não sensíveis (passam por `redigir()` antes de gravar). */
  mudancas?: Record<string, unknown>;
  /** Empresa afetada; padrão: a do contexto. Use `null` para evento sem empresa. */
  tenantId?: string | null;
}

export interface RegistroAuditoria {
  id: string;
  tenantId: string | null;
  autorId: string | null;
  autorNome: string;
  papel: string;
  tipo: string;
  entidade: string;
  entidadeId: string;
  resumo: string;
  mudancas: unknown;
  requestId: string;
  criadoEm: Date;
}

/** Um conjunto fechado de eventos: a entidade, qual delas e os tipos exatos (nunca o começo do nome). */
export interface AlvoAuditoria {
  entidade: string;
  /** O id da própria entidade, ou o que o evento guarda em `mudancas` (o item de base guarda a base em `mudancas.baseId`). */
  id: { daEntidade: string } | { emMudancas: string; valor: string };
  tipos: readonly string[];
}

export interface FiltroAuditoria {
  usuarioId?: string;
  tenantId?: string;
  tipo?: string;
  /** O evento precisa ser de um destes alvos. Lista vazia não acha nada. */
  alvos?: readonly AlvoAuditoria[];
  desde?: Date;
  ate?: Date;
}

export interface PaginaAuditoria {
  itens: RegistroAuditoria[];
  /** Opaco; envie de volta em `cursor` para a próxima página. `null` na última. */
  proximoCursor: string | null;
}

export const LIMITE_PAGINA_PADRAO = 50;
export const LIMITE_PAGINA_MAXIMO = 200;

export function codificarCursor(criadoEm: Date, id: string): string {
  return Buffer.from(`${criadoEm.toISOString()}|${id}`).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `null` para qualquer cursor que não tenha sido gerado por `codificarCursor` (data ISO + uuid). */
export function decodificarCursor(cursor: string): { criadoEm: Date; id: string } | null {
  const partes = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (partes.length !== 2) return null;
  const [data, id] = partes as [string, string];
  const criadoEm = new Date(data);
  if (Number.isNaN(criadoEm.getTime()) || criadoEm.toISOString() !== data || !UUID.test(id)) return null;
  return { criadoEm, id };
}
