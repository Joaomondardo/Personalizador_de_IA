// Tamanho, em tokens, da definição (JSON de esquema) de cada ferramenta que o motor monta (ADR teto-de-tokens-por-mensagem, seção 3.5).
//
// VALORES PROVISÓRIOS (ordem de grandeza, `o200k_base`): o passo A1 do ADR gera `contrato/tokens/ferramentas.json` a partir do motor
// (`convert_to_openai_tool`, JSON compacto) e este arquivo passa a ler o resultado. Até lá, a calibração (passo A2) ajusta estes números e sobe
// `VERSAO_ESTIMADOR`. Só números: nunca o texto da definição.

export const TOKENS_FERRAMENTA_PADRAO = 100;

/** Por nome de ferramenta (habilidade ou consulta de catálogo que o motor monta). */
export const TOKENS_POR_FERRAMENTA: Readonly<Record<string, number>> = {
  consultar_base: 110,
  transferir_para_equipe: 120,
  transferir_para_atendente: 120,
  concluir_atendimento: 90,
  atualizar_contato: 180,
  criar_card_crm: 160,
  alterar_card_crm: 140,
  anotar_card: 80,
  marcar_resultado_card: 140,
  listar_equipes: 60,
  listar_atendentes: 60,
  listar_etiquetas: 60,
  listar_paineis_crm: 60,
  consultar_painel_crm: 90,
  ler_atividade_agentes: 270,
  ler_numeros_atendimento: 290,
};

/** Ferramentas de leitura que a leitura "resposta simples" ainda carrega (as de ação ficam de fora). */
export const FERRAMENTAS_DE_LEITURA: readonly string[] = ['consultar_base'];

export function tokensDaFerramenta(nome: string): number {
  return TOKENS_POR_FERRAMENTA[nome] ?? TOKENS_FERRAMENTA_PADRAO;
}
