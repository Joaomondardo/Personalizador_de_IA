import { type EventoDominio, NOMES_EVENTOS_TEMPO_REAL } from '../../../compartilhado/domain/evento';

export interface Assinante {
  tenantId: string;
  usuarioId: string;
}

/** Só os eventos da lista pública vão ao navegador; os demais são internos. */
export function eventoPublico(nome: string): boolean {
  return (NOMES_EVENTOS_TEMPO_REAL as readonly string[]).includes(nome);
}

/**
 * Filtro de entrega: o evento precisa ser da empresa do assinante e, quando traz `usuarioId`,
 * só vai a esse usuário.
 */
export function deveEntregar(evento: EventoDominio, assinante: Assinante): boolean {
  if (!eventoPublico(evento.nome)) return false;
  if (evento.tenantId === null || evento.tenantId !== assinante.tenantId) return false;
  return !evento.usuarioId || evento.usuarioId === assinante.usuarioId;
}

export function formatarSse(id: number, nome: string, dados: unknown): string {
  return `id: ${id}\nevent: ${nome}\ndata: ${JSON.stringify(dados)}\n\n`;
}
