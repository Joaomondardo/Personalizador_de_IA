import type { ConfigAgente, ManifestoExecucao } from '../config-agente';
import { type Codificacao, type Codificador, codificacaoDoModelo, contarTokens, type MetodoContagem, type ModeloParaContagem } from './contagem-tokens';
import { NOME_EMPRESA_NEUTRO, temasEvitarValem } from './prompt-compiler';
import { FERRAMENTAS_DE_LEITURA, tokensDaFerramenta } from './ferramentas-tokens';
import { chamadasPorResposta, CHAMADAS_POR_RESPOSTA } from './teto-tokens';

// Estimativa de consumo por mensagem (ADR teto-de-tokens-por-mensagem, seção 4). Função pura e determinística: mesma entrada, mesmo número.
// O texto que o painel conhece é contado com tokenizador real (paridade com o `tiktoken` do motor); o que só existe em execução (histórico,
// trechos da base, raciocínio, saída, número de voltas) entra como RESERVA calibrada. É uma previsão, não o consumo real.
//
// Todas as constantes abaixo são "calibrar (ADR teto-de-tokens)": a calibração controlada (passo A2/B7) e a contínua (script sobre `token_audits`)
// ajustam os valores e sobem `VERSAO_ESTIMADOR`, que fica gravado em cada estimativa congelada.

/** Sobe a cada ajuste de constante ou de fórmula. Gravado em `agent_versions.config.consumo`.
 *  Versão 2 (19/12/2026, aprovada pelo João): calibrada com a régua do motor, rodada 01-linha-de-base (`gpt-5.6-luna/medium`, 150 conversas, 253 mensagens,
 *  1,66 chamada por mensagem). A versão 1 previa 11.032 tokens por mensagem para um consumo medido de 3.627 na mediana e 6.235 no percentil 90.
 *  Alvo da versão 2: ficar perto do percentil 90 medido, nunca abaixo da mediana (é uma previsão para o limite, não pode subestimar a maioria). */
export const VERSAO_ESTIMADOR = 2;

/** Marcação por item de entrada e por chamada (papel, separadores), receita conhecida para chat. Calibrar. */
export const SOBRECARGA_POR_MENSAGEM = 4;
export const SOBRECARGA_POR_CHAMADA = 3;
/** Itens de entrada por chamada: sistema, histórico, mensagem do contato e os pares pedido/resultado da volta. Calibrar. */
export const ITENS_PREVISTOS_POR_CHAMADA = 5;
/** Ferramentas são reescritas pelo provedor num formato interno: sobrecarga por ferramenta e por bloco. Calibrar. */
export const SOBRECARGA_POR_FERRAMENTA = 10;
export const SOBRECARGA_BLOCO_FERRAMENTAS = 12;
/** Reserva de histórico e de memória por chamada (a janela do motor pode levar até 35 mensagens). Calibrar.
 *  v2: 1.200 → 400. Na régua, a entrada média por chamada foi 1.904 tokens com prompt, ferramentas, histórico, mensagem e trechos somados. */
export const RESERVA_HISTORICO = 400;
/** Mensagem de referência do contato (spec). */
export const RESERVA_MENSAGEM_CONTATO = 300;
/** Trechos da base: `LIMITE_TRECHOS` do motor × reserva por trecho (até ~450 caracteres, JSON e delimitadores). Calibrar.
 *  v2: 180 → 120 (450 caracteres a ~4 caracteres por token, a medida de `teto-tokens.ts`, mais os delimitadores). */
export const LIMITE_TRECHOS = 4;
export const RESERVA_POR_TRECHO = 120;
/** Reserva de raciocínio por chamada (`RESERVA_RACIOCINIO` do motor) e a fração que o modelo costuma gastar de verdade. Calibrar.
 *  v2: 0,5 → 0,1. Na régua, toda a saída do agente (resposta e raciocínio) deu 77 tokens por mensagem em média, e passar de `low` para `high`
 *  mudou a mediana em menos de 200 tokens em todos os modelos da grade (relatório 02-grade-modelo-raciocinio). */
export const RESERVA_RACIOCINIO: Readonly<Record<string, number>> = { low: 1024, medium: 2048, high: 4096 };
export const FATOR_RACIOCINIO_REAL = 0.1;
/** O raciocínio cifrado é reenviado nas chamadas seguintes (S3 do ADR). Calibrar. */
export const FATOR_REENVIO_RACIOCINIO = 1;
/** Saída intermediária (pedido de ferramenta) por chamada. */
export const SAIDA_PEDIDO_FERRAMENTA = 80;
/** Resposta final prevista sem limite de resposta ligado. Calibrar.
 *  v2: a estimativa usava a RESERVA de saída do motor (1.000), que é um teto, não o uso típico. Na régua a saída média foi 77 tokens por mensagem;
 *  300 deixa folga para respostas longas. Com o limite de resposta ligado, vale o menor dos dois. */
export const SAIDA_PREVISTA = 300;
/** Formatador: sobrecarga fixa e margem sobre a saída do agente (a entrada dele é a saída do agente). Calibrar. */
export const SOBRECARGA_FORMATADOR = 250;
export const FATOR_SAIDA_FORMATADOR = 1.25;
/** Data de referência fixa no lugar do marcador de data e hora: mantém a estimativa determinística. */
export const DATA_HORA_DE_REFERENCIA = 'quarta-feira, 16/12/2026, 10:00 (America/Sao_Paulo)';

export interface Detalhamento {
  instrucoesDoAgente: number;
  /** Regras protegidas, regras fixas, dados da empresa e a marcação (sobrecarga) de cada chamada. */
  regrasEInstrucoesDoSistema: number;
  ferramentas: number;
  baseDeConhecimento: number;
  historico: number;
  mensagemDoContato: number;
  resposta: number;
  raciocinio: number;
  voltas: number;
  /** Fora da soma: formatador (segunda chamada). */
  formatacao: number;
}

export interface LeituraConsumo {
  /** Soma de entrada e saída de todas as voltas. É o número que conta no limite. */
  estimativa: number;
  entrada: number;
  saida: number;
  voltas: number;
  detalhamento: Detalhamento;
}

export interface EstimativaConsumo {
  versaoEstimador: number;
  metodo: MetodoContagem;
  codificacao: Codificacao | null;
  /** Tokens do prompt compilado (uma chamada), com os dados atuais da empresa. */
  promptTokens: number;
  /** Mínimo: resposta sem ação (2 chamadas) e só com as ferramentas de leitura. Informativa. */
  simples: LeituraConsumo;
  /** Referência para limite e máximo: chamadas prováveis das habilidades ligadas. */
  comAcoes: LeituraConsumo;
  /** Segunda chamada do formatador, mostrada à parte e fora da soma. `0` sem modelo de formatação. */
  formatacao: number;
  /** Tokens de cada campo de texto longo do cliente (só número). */
  porCampo: Record<string, number>;
}

export interface EntradaEstimativa {
  config: ConfigAgente;
  /** Manifesto de execução já compilado (habilidades, esforço, limite de resposta, formatação). */
  execucao: ManifestoExecucao;
  /** Prompt compilado com os marcadores já trocados (dados atuais da empresa e data de referência). */
  prompt: string;
  modelo: ModeloParaContagem;
  codificadores: Partial<Record<Codificacao, Codificador>>;
  /** Há base de conhecimento vinculada (a reserva de trechos só vale com a consulta ligada e base vinculada). */
  temBaseVinculada: boolean;
}

/** Textos do cliente que entram no prompt e/ou têm contador no editor, por campo. Não inclui `problemas.mensagem` (não vai ao modelo). */
export function textosDoCliente(config: ConfigAgente): Array<{ campo: string; texto: string; noPrompt: boolean }> {
  return [
    // As respostas do objetivo (Frente P): os textos digitados e as opções escolhidas; o sim e o não ficam de fora (o texto vem do catálogo).
    { campo: 'objetivo.respostas', texto: Object.values(config.objetivo?.respostas ?? {}).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? [v.join(', ')] : [])).join('\n'), noPrompt: true },
    { campo: 'regras.cliente', texto: (config.regras?.cliente ?? []).join('\n'), noPrompt: true },
    // Respostas padrão (Passo 2): os temas só vão ao prompt com a transferência ligada, mas o contador do editor conta o texto escrito.
    { campo: 'regras.temasEvitar', texto: (config.regras?.temasEvitar ?? []).join('\n'), noPrompt: temasEvitarValem(config) },
    { campo: 'regras.informacoesMencionar', texto: (config.regras?.informacoesMencionar ?? []).join('\n'), noPrompt: true },
    { campo: 'ia.instrucoes', texto: config.ia?.instrucoes?.texto ?? '', noPrompt: config.ia?.instrucoes?.ativas === true },
    { campo: 'formatacao.instrucoes', texto: config.formatacao?.instrucoes?.texto ?? '', noPrompt: false },
  ];
}

/** Resposta final prevista: a típica, limitada pelo limite de resposta quando ele está ligado (o limite é teto, não consumo). */
function saidaPrevista(config: ConfigAgente): number {
  const l = config.formatacao?.limiteTokens;
  return l?.ativo && Number.isInteger(l.valor) && l.valor > 0 ? Math.min(l.valor, SAIDA_PREVISTA) : SAIDA_PREVISTA;
}

/** Ferramentas que o motor monta para o manifesto: as habilidades ligadas e as consultas de catálogo. */
export function ferramentasDoManifesto(execucao: ManifestoExecucao): string[] {
  return [...new Set([...execucao.habilidades, ...(execucao.ferramentas_consulta ?? [])])].sort();
}

interface ParteDaLeitura {
  voltas: number;
  ferramentas: readonly string[];
}

/**
 * Fórmula da seção 4.1 do ADR. Montada para sair em inteiros, e o detalhamento soma exatamente a estimativa:
 * entrada = n × (P + F + H + M + O) + (n − 1) × T + (n − 1) × R × reenvio;  saída = (n − 1) × (80 + R) + (S + R).
 */
function ler(p: ParteDaLeitura, base: { promptTokens: number; instrucoesCliente: number; esforco: string | null; saidaFinal: number; comTrechos: boolean }): LeituraConsumo {
  const n = p.voltas;
  const F = p.ferramentas.length
    ? p.ferramentas.reduce((s, nome) => s + tokensDaFerramenta(nome) + SOBRECARGA_POR_FERRAMENTA, 0) + SOBRECARGA_BLOCO_FERRAMENTAS
    : 0;
  const R = base.esforco && RESERVA_RACIOCINIO[base.esforco] ? Math.ceil(RESERVA_RACIOCINIO[base.esforco]! * FATOR_RACIOCINIO_REAL) : 0;
  const T = base.comTrechos ? LIMITE_TRECHOS * RESERVA_POR_TRECHO : 0;
  const O = SOBRECARGA_POR_CHAMADA + SOBRECARGA_POR_MENSAGEM * ITENS_PREVISTOS_POR_CHAMADA;
  const instrucoes = Math.min(base.instrucoesCliente, base.promptTokens);

  const detalhamento: Omit<Detalhamento, 'formatacao'> = {
    instrucoesDoAgente: n * instrucoes,
    regrasEInstrucoesDoSistema: n * (base.promptTokens - instrucoes + O),
    ferramentas: n * F,
    baseDeConhecimento: (n - 1) * T,
    historico: n * RESERVA_HISTORICO,
    mensagemDoContato: n * RESERVA_MENSAGEM_CONTATO,
    resposta: base.saidaFinal + (n - 1) * SAIDA_PEDIDO_FERRAMENTA,
    raciocinio: n * R + Math.round((n - 1) * R * FATOR_REENVIO_RACIOCINIO),
    voltas: n,
  };
  const entrada = detalhamento.instrucoesDoAgente + detalhamento.regrasEInstrucoesDoSistema + detalhamento.ferramentas + detalhamento.baseDeConhecimento + detalhamento.historico + detalhamento.mensagemDoContato + Math.round((n - 1) * R * FATOR_REENVIO_RACIOCINIO);
  const saida = detalhamento.resposta + n * R;
  return { estimativa: entrada + saida, entrada, saida, voltas: n, detalhamento: { ...detalhamento, formatacao: 0 } };
}

/** Estimativa por mensagem do contato, em duas leituras e a formatação à parte. Nunca lança: falha do tokenizador vira aproximação. */
export function estimarConsumoPorMensagem(e: EntradaEstimativa): EstimativaConsumo {
  const metodos = new Set<MetodoContagem>();
  const contar = (texto: string): number => {
    const r = contarTokens(texto, e.modelo, e.codificadores);
    metodos.add(r.metodo);
    return r.tokens;
  };

  const promptTokens = contar(e.prompt);
  const porCampo: Record<string, number> = {};
  let instrucoesCliente = 0;
  for (const t of textosDoCliente(e.config)) {
    const tokens = t.texto.trim() ? contar(t.texto) : 0;
    porCampo[t.campo] = tokens;
    if (t.noPrompt) instrucoesCliente += tokens;
  }

  const saidaFinal = saidaPrevista(e.config);
  const comTrechos = e.temBaseVinculada && e.execucao.habilidades.includes('consultar_base');
  const base = { promptTokens, instrucoesCliente, esforco: e.execucao.esforco, saidaFinal, comTrechos };
  const todas = ferramentasDoManifesto(e.execucao);
  const simples = ler({ voltas: CHAMADAS_POR_RESPOSTA, ferramentas: todas.filter((f) => FERRAMENTAS_DE_LEITURA.includes(f)) }, base);
  const comAcoes = ler({ voltas: chamadasPorResposta(e.config), ferramentas: todas }, base);

  let formatacao = 0;
  if (e.execucao.formatacao) {
    formatacao = contar(e.execucao.formatacao.instrucoes) + SOBRECARGA_FORMATADOR + Math.ceil(FATOR_SAIDA_FORMATADOR * saidaFinal);
    simples.detalhamento.formatacao = formatacao;
    comAcoes.detalhamento.formatacao = formatacao;
  }

  return {
    versaoEstimador: VERSAO_ESTIMADOR,
    metodo: metodos.has('aproximacao') ? 'aproximacao' : 'tokenizador',
    codificacao: codificacaoDoModelo(e.modelo.provedorTipo, e.modelo.id),
    promptTokens,
    simples,
    comAcoes,
    formatacao,
    porCampo,
  };
}

/** Troca os marcadores do sistema pelos dados ATUAIS da empresa e pela data de referência (como o motor faz a cada execução). */
export function prepararPromptParaContagem(
  prompt: string,
  marcadores: { dataHora: string; dadosEmpresa: string; publicoAlvo: string; nomeEmpresa: string },
  dados: { dados: string; publicoAlvo: string; nome?: string },
): string {
  return prompt
    .split(marcadores.dataHora).join(DATA_HORA_DE_REFERENCIA)
    .split(marcadores.dadosEmpresa).join(dados.dados)
    .split(marcadores.publicoAlvo).join(dados.publicoAlvo)
    .split(marcadores.nomeEmpresa).join(dados.nome || NOME_EMPRESA_NEUTRO);
}
