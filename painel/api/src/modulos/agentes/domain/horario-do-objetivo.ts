/**
 * Exceção à regra "horário da equipe obrigatório em todo agente" (João, 21/12/2026, 19h43; esteira-por-agente.md, 3.8, passo 7): o Gestor
 * de Relatórios que só fala dos "Agentes de IA" publica sem ele, porque esse relatório não calcula tempos de atendimento da equipe.
 * Com "Os dois relatórios", ou qualquer outro objetivo ou agente, continua obrigatório.
 *
 * É o ÚNICO lugar da regra: a validação da publicação a usa e o detalhe do agente leva o resultado para o editor
 * (`horarioEquipeObrigatorio`). Vale o id do objetivo no catálogo, nunca o título, que a Upp pode mudar.
 */
const OBJETIVOS_SEM_HORARIO: ReadonlySet<string> = new Set(['relatorio-agentes']);

export function objetivoExigeHorario(idObjetivo: string | null | undefined): boolean {
  return !idObjetivo || !OBJETIVOS_SEM_HORARIO.has(idObjetivo);
}
