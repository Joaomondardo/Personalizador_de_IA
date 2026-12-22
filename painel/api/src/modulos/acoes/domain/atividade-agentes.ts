import type { Periodo } from './services/periodo-atividade';

// "Ler o que os agentes de IA fizeram" (GA-1, GR-5; docs/especificacoes/gestores-leitura-dos-numeros.md). Só números agregados: nunca
// mensagem, nome ou telefone de contato, id de conversa nem chave.

export { HABILIDADE_LER_ATIVIDADE, HABILIDADE_LER_NUMEROS } from '../../../compartilhado/domain/config-acoes';

/** Pergunta dos dois Gestores do catálogo com os telefones que recebem os números. Só eles a têm. */
export const PERGUNTA_QUEM_PODE = 'quem-pode';

/** Aprovado pelo João em 21/12/2026. Não editar sem nova aprovação. */
export const RECUSA_SEM_ACESSO =
  'Desculpe, não posso passar os números do atendimento por aqui. Se você precisa deles, peça para a empresa incluir o seu telefone na lista de quem pode conversar comigo.';

/** De onde sai cada número. As fontes são lidas em separado: a falha de uma não derruba as outras. */
export const INDICADORES_POR_FONTE = {
  /** `execution_traces`: conversas em que o agente respondeu e mensagens que terminaram em problema (falha, ação não confirmada ou execução interrompida). */
  rastro: ['conversas_atendidas', 'problemas'],
  /** `action_logs`: só ações confirmadas. */
  acoes: ['transferencias', 'conclusoes', 'cards_criados'],
  /** `token_audits`: tokens de entrada e saída. */
  consumo: ['tokens_ia'],
} as const;

export type FonteAtividade = keyof typeof INDICADORES_POR_FONTE;
export type IndicadorDe<F extends FonteAtividade> = (typeof INDICADORES_POR_FONTE)[F][number];
export type Indicador = IndicadorDe<FonteAtividade>;
export const FONTES = Object.keys(INDICADORES_POR_FONTE) as FonteAtividade[];

/** O que uma fonte mediu. Agente ausente de `porAgente` não tem registro: zero de verdade. */
export interface Medicao<F extends FonteAtividade> {
  /** Medido à parte: a conversa que passou por dois agentes conta uma vez. */
  total: Record<IndicadorDe<F>, number>;
  porAgente: ReadonlyMap<string, Record<IndicadorDe<F>, number>>;
}

export interface AgenteDaEmpresa {
  id: string;
  nome: string;
  /** Quando a primeira versão foi publicada; `null` = nunca. */
  publicadoDesde: Date | null;
  /** Fica fora da conta (João, 21/12/2026). É o agente com esta habilidade ou de um modelo com `PERGUNTA_QUEM_PODE` (o Gestor de Atendimento não tem a habilidade). */
  gestor: boolean;
  arquivado: boolean;
}

export type EstadoFonte =
  | { estado: 'completo' }
  /** `guarda`: a limpeza automática já apagou o começo do período, e o número vale de `dados_desde` em diante. */
  | { estado: 'parcial'; motivo: 'em_andamento' | 'guarda'; dados_desde?: string }
  | { estado: 'indisponivel'; motivo: 'fora_da_guarda' | 'falha_na_leitura' | 'nenhum_agente_publicado'; dados_desde?: string };

/** `null` = não medido. Zero só quando foi medido e deu zero. */
export type Numeros = Record<Indicador, number | null>;
export type NumerosDoAgente = { nome: string; situacao?: 'nao_publicado_no_periodo' } & Numeros;

export interface NumerosDoPeriodo {
  nome: Periodo['nome'];
  inicio: string;
  fim: string;
  em_andamento: boolean;
  fontes: Record<FonteAtividade, EstadoFonte>;
  total: Numeros;
  agentes: NumerosDoAgente[];
  agentes_omitidos?: number;
}

export type DadosAtividade =
  | { situacao: 'sem_acesso'; resposta: string }
  | {
      situacao: 'ok';
      coletado_em: string;
      fuso: string;
      demonstracao?: true;
      periodo: NumerosDoPeriodo;
      periodo_anterior?: NumerosDoPeriodo;
      agentes_nao_encontrados?: string[];
      gestores_fora_da_conta?: number;
    };

/** Agentes devolvidos por período (os de mais conversas); o total conta todos. */
export const MAXIMO_AGENTES = 30;

const SEM_NUMEROS: Numeros = { conversas_atendidas: null, transferencias: null, conclusoes: null, problemas: null, cards_criados: null, tokens_ia: null };

/** Medição já sem o tipo da fonte: cada uma só tem os seus indicadores. */
interface MedicaoLida {
  total: Partial<Record<Indicador, number>>;
  porAgente: ReadonlyMap<string, Partial<Record<Indicador, number>>>;
}
export type LeituraDaFonte = { estado: EstadoFonte; medicao: MedicaoLida | null };

export const publicadoNoPeriodo = (a: AgenteDaEmpresa, p: Periodo): boolean => a.publicadoDesde !== null && a.publicadoDesde < p.ate;

/** Junta as leituras das fontes nos números do período, sem preencher com zero o que não foi medido. */
export function montarNumeros(periodo: Periodo, agentes: readonly AgenteDaEmpresa[], leituras: Record<FonteAtividade, LeituraDaFonte>): NumerosDoPeriodo {
  const numeros = (medido: (m: MedicaoLida) => Partial<Record<Indicador, number>> | undefined): Numeros => {
    const saida: Numeros = { ...SEM_NUMEROS };
    for (const fonte of FONTES) {
      const { medicao } = leituras[fonte];
      if (medicao) for (const i of INDICADORES_POR_FONTE[fonte]) saida[i] = medido(medicao)?.[i] ?? 0;
    }
    return saida;
  };
  const trabalhou = (id: string) => FONTES.some((f) => leituras[f].medicao?.porAgente.has(id));

  const linhas = agentes
    .filter((a) => !a.arquivado || trabalhou(a.id))
    .map((a): NumerosDoAgente =>
      publicadoNoPeriodo(a, periodo) ? { nome: a.nome, ...numeros((m) => m.porAgente.get(a.id)) } : { nome: a.nome, situacao: 'nao_publicado_no_periodo', ...SEM_NUMEROS },
    )
    .sort((a, b) => (b.conversas_atendidas ?? -1) - (a.conversas_atendidas ?? -1) || a.nome.localeCompare(b.nome, 'pt-BR'));

  return {
    nome: periodo.nome,
    inicio: periodo.inicio,
    fim: periodo.fim,
    em_andamento: periodo.emAndamento,
    fontes: { rastro: leituras.rastro.estado, acoes: leituras.acoes.estado, consumo: leituras.consumo.estado },
    total: numeros((m) => m.total),
    agentes: linhas.slice(0, MAXIMO_AGENTES),
    ...(linhas.length > MAXIMO_AGENTES ? { agentes_omitidos: linhas.length - MAXIMO_AGENTES } : {}),
  };
}
