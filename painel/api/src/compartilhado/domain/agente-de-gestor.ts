/**
 * Os Gestores (de Atendimento e de Relatórios) conversam com o gestor da empresa, não com o cliente final (esteira-por-agente.md, 3.7 e 3.8).
 * Por isso têm sugestões próprias de saudação e encerramento e não oferecem "Assinar a conversa" (E4.2; João, 22/12/2026).
 *
 * Vale o id dos objetivos do modelo no catálogo, nunca o nome ou o título, que a Upp pode mudar. Os ids são os de `TIPO_DO_OBJETIVO` do painel.
 */
const OBJETIVOS_DE_GESTOR: ReadonlySet<string> = new Set(['resumir', 'relatorio-atendimento', 'relatorio-agentes', 'relatorio-completo']);

export function ehAgenteDeGestor(objetivosDoModelo: ReadonlyArray<{ id: string }>): boolean {
  return objetivosDoModelo.some((o) => OBJETIVOS_DE_GESTOR.has(o.id));
}
