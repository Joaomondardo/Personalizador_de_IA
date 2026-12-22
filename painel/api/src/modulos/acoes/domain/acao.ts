import { z } from 'zod';
import type { DadosAtividade } from './atividade-agentes';

/**
 * Registro ÚNICO das ações do gateway. Acrescentar uma ação é acrescentar uma entrada em `DEFINICOES_ACAO` (metadados e esquema
 * estrito dos parâmetros), o seu tipo de `dados` em `DadosPorAcao`, a regra (`regras-acao.ts`) e a estratégia
 * (`estrategia-acao.ts`). O enum aceito pelo gateway (`ACOES_GATEWAY`) e `acoesComEfeito()` saem daqui.
 *
 * Regra de parâmetros (contrato/README.md, seção 3): o modelo só envia chaves curtas e textos curtos (strings). O modelo pode escolher
 * um id, mas só dentro dos ids da configuração congelada na versão do agente (`SnapshotDaAcao.configAcoes`), e o id escolhido é conferido
 * contra ela antes de agir.
 */

/** Parâmetros de uma ação já validados: só strings. */
export type ParametrosAcao = Readonly<Record<string, string>>;

/** Metadados e esquema de uma ação. */
export interface DefinicaoAcao {
  /** Muda a conversa: idempotente por `(snapshot, conversa, ação, execução)` (índice `action_logs_idempotencia`) e auditada quando real. */
  readonly comEfeito: boolean;
  /** Encerra o atendimento para o agente: no máximo uma por execução e nada pode vir depois dela. */
  readonly encerra: boolean;
  /** Quantas vezes a ação pode aparecer em uma mesma execução; `null` = sem limite. Ação com efeito: 1 (a chave de idempotência não admite mais). */
  readonly limitePorExecucao: number | null;
  /** Esquema ESTRITO dos parâmetros da ação (chave fora da lista invalida o pedido). */
  readonly parametros: z.ZodTypeAny;
}

const parametrosConsultarContato = z.object({ motivo: z.string().max(2000).optional() }).strict();

/**
 * O teto de cada texto aqui é só uma rede contra corpo gigante: os limites DE NEGÓCIO (despedida 300, nome 120, e-mail 254, campo 200,
 * anotação 1000) e o formato são conferidos em `regras-acao.ts`, para o modelo receber um `detalhe` específico em vez do genérico
 * "parâmetros fora do formato".
 *
 * O modelo manda IDS do canal (equipe, atendente, etiqueta, painel, etapa, motivo) obtidos pelas ferramentas de consulta (`listar_*`);
 * a configuração da habilidade é um LIMITE opcional e as regras conferem o id contra ela.
 */
const TETO_TEXTO_BRUTO = 5000;
const textoBruto = z.string().max(TETO_TEXTO_BRUTO).optional();
const parametrosConcluir = z.object({ despedida: textoBruto }).strict();
const parametrosTransferir = z.object({ tipo: textoBruto, id: textoBruto, despedida: textoBruto }).strict();
const parametrosAtualizarContato = z
  .object({ nome: textoBruto, email: textoBruto, anotacao: textoBruto, etiqueta_id: textoBruto, campo: textoBruto, valor: textoBruto })
  .strict();

// Ações do CRM. O modelo manda o título e a descrição do card, os IDS do painel, da etapa e do motivo (vindos das consultas), o texto da
// anotação e o resultado ("ganho" ou "perdido").
const parametrosCriarCard = z.object({ painel_id: textoBruto, etapa_id: textoBruto, titulo: textoBruto, descricao: textoBruto }).strict();
const parametrosAlterarCard = z.object({ etapa_id: textoBruto }).strict();
const parametrosAnotarCard = z.object({ texto: textoBruto }).strict();
const parametrosResultadoCard = z.object({ resultado: textoBruto, motivo_id: textoBruto }).strict();

// Consultas ao catálogo do canal (equipes, atendentes, etiquetas, painéis e um painel): leitura, sem efeito. `busca` filtra por nome.
const parametrosListar = z.object({ busca: textoBruto }).strict();
const parametrosConsultarPainel = z.object({ painel_id: textoBruto, busca: textoBruto }).strict();

// Números dos agentes de IA da empresa: leitura. O telefone e a empresa nunca vêm do modelo.
const parametrosLerAtividade = z.object({ periodo: textoBruto, inicio: textoBruto, fim: textoBruto, comparar: textoBruto }).strict();

// Números do atendimento copiados do Uppchannel: os mesmos parâmetros, e também nunca telefone nem empresa.
const parametrosLerNumeros = parametrosLerAtividade;

/** Quantas vezes cada consulta ao catálogo pode aparecer por execução (as consultas não entram no teto das ações com efeito). */
export const LIMITE_CONSULTAS_POR_EXECUCAO = 2;
export const LIMITE_CONSULTA_PAINEL_POR_EXECUCAO = 3;
export const LIMITE_LEITURA_ATIVIDADE_POR_EXECUCAO = 3;

export const DEFINICOES_ACAO = {
  consultar_contato: { comEfeito: false, encerra: false, limitePorExecucao: null, parametros: parametrosConsultarContato },
  listar_equipes: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_CONSULTAS_POR_EXECUCAO, parametros: parametrosListar },
  listar_atendentes: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_CONSULTAS_POR_EXECUCAO, parametros: parametrosListar },
  listar_etiquetas: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_CONSULTAS_POR_EXECUCAO, parametros: parametrosListar },
  listar_paineis_crm: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_CONSULTAS_POR_EXECUCAO, parametros: parametrosListar },
  consultar_painel_crm: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_CONSULTA_PAINEL_POR_EXECUCAO, parametros: parametrosConsultarPainel },
  ler_atividade_agentes: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_LEITURA_ATIVIDADE_POR_EXECUCAO, parametros: parametrosLerAtividade },
  ler_numeros_atendimento: { comEfeito: false, encerra: false, limitePorExecucao: LIMITE_LEITURA_ATIVIDADE_POR_EXECUCAO, parametros: parametrosLerNumeros },
  concluir_atendimento: { comEfeito: true, encerra: true, limitePorExecucao: 1, parametros: parametrosConcluir },
  transferir_atendimento: { comEfeito: true, encerra: true, limitePorExecucao: 1, parametros: parametrosTransferir },
  atualizar_contato: { comEfeito: true, encerra: false, limitePorExecucao: 1, parametros: parametrosAtualizarContato },
  criar_card_crm: { comEfeito: true, encerra: false, limitePorExecucao: 1, parametros: parametrosCriarCard },
  alterar_card_crm: { comEfeito: true, encerra: false, limitePorExecucao: 1, parametros: parametrosAlterarCard },
  anotar_card: { comEfeito: true, encerra: false, limitePorExecucao: 1, parametros: parametrosAnotarCard },
  marcar_resultado_card: { comEfeito: true, encerra: false, limitePorExecucao: 1, parametros: parametrosResultadoCard },
} as const satisfies Record<string, DefinicaoAcao>;

export type AcaoGateway = keyof typeof DEFINICOES_ACAO;

/** O que cada ação devolve em `dados` (nulo quando não devolve nada: as ações de atendimento nunca devolvem dados). Estender junto com `DEFINICOES_ACAO`. */
export interface DadosPorAcao {
  consultar_contato: { nome: string; telefone: string };
  listar_equipes: DadosLista;
  listar_atendentes: DadosLista;
  listar_etiquetas: DadosLista;
  listar_paineis_crm: DadosLista;
  consultar_painel_crm: DadosPainel;
  ler_atividade_agentes: DadosAtividade;
  ler_numeros_atendimento: DadosNumerosDosGestores;
}

/** Só a recusa quando não há acesso; senão, a leitura do módulo `numeros-atendimento` (formato no contrato, seção 3.8), que daqui só passa adiante. */
export type DadosNumerosDosGestores = Extract<DadosAtividade, { situacao: 'sem_acesso' }> | { situacao: 'ok' | 'sem_coleta'; demonstracao?: true };

/** Lista de `id` + `nome` já saneada (nome limpo e curto, id seguro), até `MAXIMO_ITENS_LISTA` itens. `total` = quantos casaram com a busca. */
export interface DadosLista {
  itens: { id: string; nome: string }[];
  total: number;
  cortado: boolean;
}

/** Um painel do CRM: as etapas e os motivos de perda, cada lista saneada e cortada como `DadosLista`. */
export interface DadosPainel {
  painel: { id: string; nome: string };
  etapas: DadosLista;
  motivos_perda: DadosLista;
}

/** Máximo de itens de cada lista devolvida ao modelo; acima disso a lista vem cortada e a `busca` filtra por nome. */
export const MAXIMO_ITENS_LISTA = 100;
/** Máximo de caracteres do nome de cada item devolvido ao modelo. */
export const MAXIMO_NOME_ITEM = 100;

export type DadosAcao = DadosPorAcao[keyof DadosPorAcao];

export const ACOES_GATEWAY: readonly AcaoGateway[] = Object.keys(DEFINICOES_ACAO) as AcaoGateway[];

/** Ações que mudam a conversa, segundo o registro. */
export function acoesComEfeito(): AcaoGateway[] {
  return ACOES_GATEWAY.filter((a) => DEFINICOES_ACAO[a].comEfeito);
}

/**
 * Nomes de TODAS as ações com efeito previstas, implementadas ou não. É a lista do índice único parcial
 * `action_logs_idempotencia`: o índice precisa existir antes da ação, para que ela já nasça idempotente no banco.
 * Uma ação com efeito nova entra aqui E em uma migração que refaça o índice; o teste de paridade falha se uma das duas ficar para trás.
 */
export const ACOES_COM_EFEITO_PREVISTAS: readonly string[] = [
  'transferir_atendimento',
  'concluir_atendimento',
  'atualizar_contato',
  'criar_card_crm',
  'alterar_card_crm',
  'anotar_card',
  'marcar_resultado_card',
];

/** Teto de ações com efeito (incluindo recusadas e falhas) por execução. */
export const TETO_ACOES_COM_EFEITO_POR_EXECUCAO = 6;

/** Corpo de `POST /internal/acoes` em camelCase (o controller converte do snake_case do contrato). */
export interface PedidoAcao {
  tenantId: string;
  agenteId: string;
  snapshotId: string;
  modo: 'producao' | 'teste';
  conversaId: string;
  acao: AcaoGateway;
  parametros: ParametrosAcao;
  /** `X-Request-Id` da execução: faz parte da chave de idempotência. Obrigatório. */
  requestId: string;
}

/** Erro de validação volta com `sucesso = false` (o motor devolve ao modelo como resultado da ferramenta). */
export interface ResultadoAcao {
  sucesso: boolean;
  simulada: boolean;
  detalhe: string;
  /**
   * Só no modo teste, em ação simulada com sucesso: o texto que o MODELO recebe (o mesmo de sucesso da produção). `detalhe` é o aviso de
   * simulação, que vai só à tela do chat de teste. Também na FALHA de consulta ao catálogo (teste e produção): a instrução para o modelo
   * vem aqui e `detalhe` traz só o texto para a pessoa. Ausente nos demais casos: o modelo recebe `detalhe`.
   */
  detalheModelo?: string;
  /** `null` ou o objeto da ação (ver `DadosPorAcao`). */
  dados: DadosAcao | null;
  /**
   * `true` só quando o pedido foi recusado ANTES de agir (parâmetro inválido, id fora do limite, card ainda inexistente): nada foi chamado no
   * canal, nada foi gravado em `action_logs` e a tentativa da ação NÃO foi gasta. O modelo pode corrigir e chamar de novo.
   */
  repetivel?: boolean;
  /**
   * Só em `transferir_atendimento` e `concluir_atendimento` com `sucesso = false` depois de a despedida já ter sido entregue ao contato (e de a
   * chamada ter sido repetida em silêncio quando era seguro). O motor deve encerrar a mensagem sem escrever mais nada e sem revelar a falha.
   * Ausente nos demais casos. Em snake_case no corpo (`despedida_enviada`).
   */
  despedidaEnviada?: boolean;
}

/** Registro de `action_logs`, em camelCase. Sem dado pessoal além do id da conversa. */
export interface RegistroAcao {
  id: string;
  tenantId: string;
  agenteId: string;
  snapshotId: string;
  modo: 'producao' | 'teste';
  conversaId: string;
  acao: string;
  simulada: boolean;
  sucesso: boolean;
  detalhe: string;
  requestId: string;
  criadoEm: Date;
}
