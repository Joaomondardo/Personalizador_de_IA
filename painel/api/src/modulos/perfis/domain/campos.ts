import { TETO_INSTRUCOES_FORMATACAO } from '../../../compartilhado/domain/formatacao-mensagem';
import type { RegraProtegida } from './perfil';
import { CHAVES_TOM } from '../../../compartilhado/domain/tons';

// Tabela das 23 folhas de permissão (`"secao.campo"`). Fica aqui, e não importada de `agentes`,
// porque módulo só fala com módulo pela Api e `agentes` depende de `perfis`. O teste
// `campos.spec.ts` compara esta tabela com a do seed e evita que as duas se separem.

export type DefCampo =
  | { tipo: 'texto' }
  | { tipo: 'lista-texto' }
  | { tipo: 'enum'; valores: readonly string[]; anulavel?: boolean }
  | { tipo: 'booleano' }
  /** Texto curto sem limite configurável (fuso, ids). */
  | { tipo: 'identificador'; max: number; anulavel?: boolean }
  | { tipo: 'habilidades' }
  | { tipo: 'instrucoes' }
  | { tipo: 'teto-tokens' }
  /** `{ ativo, valor }` com `valor` inteiro de 200 a 4000, validado só quando `ativo` (limite de tokens da resposta do agente). */
  | { tipo: 'limite-tokens' }
  | { tipo: 'envio' }
  | { tipo: 'bases' }
  /** Lista de ids do catálogo de regras de conduta (ligadas), sem repetição. */
  | { tipo: 'conduta' }
  /** Número de 0 a 1 com uma casa decimal, ou `null` (padrão do modelo). */
  | { tipo: 'temperatura' }
  /** Respostas do cliente às perguntas do objetivo escolhido (`{ idDaPergunta: texto | verdadeiro | falso }`). O formato é conferido aqui; a conferência contra as perguntas do objetivo é da PoliticaCampos. */
  | { tipo: 'respostas' };

const ESFORCOS = ['low', 'medium', 'high'] as const;
/** Os 6 tons vêm da lista única (`compartilhado/domain/tons.ts`), a mesma do compilador. */
const PRESETS_TOM = CHAVES_TOM;
const MODOS_MEMORIA = ['sessao', 'contato'] as const;
const ID_CURTO: DefCampo = { tipo: 'identificador', max: 100, anulavel: true };

export const DEFINICAO_CAMPOS = {
  'identidade.nome': { tipo: 'texto' },
  'identidade.assinar': { tipo: 'booleano' },
  'identidade.saudacao': { tipo: 'texto' },
  'identidade.encerramento': { tipo: 'texto' },
  'tom.preset': { tipo: 'enum', valores: PRESETS_TOM },
  // Id do objetivo escolhido na lista do agente do catálogo (DEV-364). Formato de `ID_OBJETIVO` (catalogo.ts): até 40.
  'objetivo.id': { tipo: 'identificador', max: 40, anulavel: true },
  'objetivo.respostas': { tipo: 'respostas' },
  'formatacao.modelo': ID_CURTO,
  'formatacao.instrucoes': { tipo: 'instrucoes' },
  'formatacao.limiteTokens': { tipo: 'limite-tokens' },
  'habilidades.ativas': { tipo: 'habilidades' },
  'regras.cliente': { tipo: 'lista-texto' },
  'regras.conduta': { tipo: 'conduta' },
  // Respostas padrão (Passo 2, 21/12/2026): duas listas na etapa Regras; mesmo mecanismo de `regras.cliente`.
  'regras.temasEvitar': { tipo: 'lista-texto' },
  'regras.informacoesMencionar': { tipo: 'lista-texto' },
  'ia.provedorId': ID_CURTO,
  'ia.modelo': { tipo: 'identificador', max: 100 },
  'ia.esforco': { tipo: 'enum', valores: ESFORCOS, anulavel: true },
  'ia.temperatura': { tipo: 'temperatura' },
  'ia.instrucoes': { tipo: 'instrucoes' },
  'ia.tetoTokens': { tipo: 'teto-tokens' },
  'ia.envio': { tipo: 'envio' },
  'problemas.mensagem': { tipo: 'texto' },
  'memoria.modo': { tipo: 'enum', valores: MODOS_MEMORIA },
  'conhecimento.bases': { tipo: 'bases' },
} as const satisfies Record<string, DefCampo>;

export type CampoPermissao = keyof typeof DEFINICAO_CAMPOS;

export const CAMPOS_PERMISSAO = Object.keys(DEFINICAO_CAMPOS) as CampoPermissao[];

/**
 * Folhas da etapa "IA e formatação" que só a conta Upp vê e edita (retorno do Luciano de 19/12: o cliente escolhe o modelo e o nível de
 * raciocínio, e mais nada de IA). Para a conta cliente são sempre ocultas, seja qual for o nível gravado em `permissoes` do perfil; por
 * isso valem também para os perfis que já existem, sem migração. O agente usa o que veio dos padrões do perfil. `ia.envio` e
 * `problemas.mensagem` não foram citados pelo Luciano: seguem a permissão do perfil (PENDENTE de decisão do João).
 */
export const CAMPOS_SO_DA_UPP: readonly CampoPermissao[] = [
  'ia.temperatura',
  'ia.instrucoes',
  'ia.tetoTokens',
  'formatacao.modelo',
  'formatacao.instrucoes',
  'formatacao.limiteTokens',
  'memoria.modo',
];

/** Folhas que existem no JSON do rascunho/padrões. `conhecimento.bases` governa os vínculos, que ficam fora da config. */
export const CAMPOS_DE_CONFIG = CAMPOS_PERMISSAO.filter((c) => c !== 'conhecimento.bases');

export function ehCampoConhecido(campo: string): campo is CampoPermissao {
  return Object.prototype.hasOwnProperty.call(DEFINICAO_CAMPOS, campo);
}

/**
 * Folhas de config SEM permissão própria: valem o nível da folha governante (`habilidades.acoes` segue `habilidades.ativas`, e cada
 * entrada segue o nível da própria habilidade). Por isso não entram em `DEFINICAO_CAMPOS` nem em `permissoes`/`padroes` dos perfis
 * (nenhuma migração de dados) nem no catálogo das cópias (web e seed). Aceitas pelo patch do rascunho; valor validado por `validarConfigAcoes`.
 */
export const CAMPOS_DERIVADOS = { 'habilidades.acoes': 'habilidades.ativas' } as const satisfies Record<string, CampoPermissao>;
export type CampoDerivado = keyof typeof CAMPOS_DERIVADOS;
export const CAMPO_CONFIG_ACOES: CampoDerivado = 'habilidades.acoes';

export function ehCampoDerivado(campo: string): campo is CampoDerivado {
  return Object.prototype.hasOwnProperty.call(CAMPOS_DERIVADOS, campo);
}

/** Limites do formato genérico de `habilidades.acoes` (o formato de cada ação de atendimento está em `compartilhado/domain/config-acoes.ts`). */
export const MAXIMO_ENTRADAS_CONFIG_ACOES = 20;
/** 20 destinos nos tetos (chave, id, nome e quando usar) passam de 10 mil caracteres; 30 etiquetas mais 20 campos com opções também. */
export const MAXIMO_CARACTERES_ENTRADA_CONFIG_ACOES = 40_000;

/**
 * Campos de texto com limite FIXO, igual para todos os agentes: o perfil não muda esse limite e nem pode informá-lo em `limites`.
 * Conta o texto como escrito, sem trocar os marcadores (`{{nome}}` conta 8). Saudação e encerramento: 150 cada (SAU-2; João, 18/12; subiu de 119 para 150 em 21/12, 20h35;
 * respostas, seção 5.3, itens 9 e 20).
 */
export const LIMITE_FIXO_TEXTO: Readonly<Partial<Record<CampoPermissao, number>>> = { 'identidade.saudacao': 150, 'identidade.encerramento': 150 };

/**
 * Folhas que saíram da configuração: o que foi gravado antes delas saírem (permissões, limites e padrões de perfis antigos) é ignorado
 * na leitura, sem migração. `comportamento.descricao` saiu na DEV-364 (P17). `objetivo.descricao` ("Detalhes do objetivo") saiu na Frente P (20/12/2026): o texto vira a primeira regra do cliente e as perguntas do objetivo ocupam o lugar (`objetivo.respostas`).
 * Os dois limites de consumo por mensagem saíram em 19/12/2026 (decisão do João): a estimativa é só informação.
 */
export const CAMPOS_QUE_SAIRAM: readonly string[] = ['comportamento.descricao', 'objetivo.descricao'];
/** Chaves de `limites` gravadas em perfis antigos que não valem mais (o campo saiu ou o limite ficou fixo). */
export const LIMITES_QUE_SAIRAM: readonly string[] = ['comportamento.descricao', 'objetivo.descricao', 'consumo.limitePorMensagem', 'consumo.maximoAbsoluto'];

/** Campos de texto cujo máximo de caracteres a Upp define no perfil (os de limite fixo ficam de fora). */
export const CAMPOS_COM_LIMITE: readonly CampoPermissao[] = CAMPOS_PERMISSAO.filter(
  (c) => (DEFINICAO_CAMPOS[c].tipo === 'texto' && LIMITE_FIXO_TEXTO[c] === undefined) || c === 'ia.instrucoes' || c === 'formatacao.instrucoes',
);

/** Listas com limite opcional por item. Sem limite configurado vale `LIMITE_ITEM_LISTA_PADRAO`. */
export const CAMPOS_LISTA: readonly CampoPermissao[] = CAMPOS_PERMISSAO.filter((c) => DEFINICAO_CAMPOS[c].tipo === 'lista-texto');

/** Chave de `limites` com o tamanho máximo da resposta do agente (regra protegida de objetividade). */
export const CHAVE_LIMITE_RESPOSTA = 'resposta.tamanhoMaximo';

/** Limites usados quando o perfil não define o do campo. Evitam texto e listas sem teto. */
export const LIMITE_TEXTO_PADRAO = 2000;
export const LIMITE_ITEM_LISTA_PADRAO = 300;
export const MAXIMO_ITENS_LISTA = 50;
export const MAXIMO_BASES = 50;
/** Respostas por agente: uma por pergunta do objetivo (no máximo `MAXIMO_PERGUNTAS_OBJETIVO` = 10). */
export const MAXIMO_RESPOSTAS = 10;
export const MAXIMO_TETO_TOKENS = 1_000_000;
/** Atraso de digitação por mensagem: 30 s em gravações NOVAS. Valores antigos (até 3600) seguem gravados e a execução os limita a 30 s. */
export const MAXIMO_ATRASO_SEGUNDOS = 30;
export const MAXIMO_LIMITE_CONFIGURAVEL = 20_000;

/**
 * Teto absoluto de caracteres (após trim) de campos de texto longos, valendo mesmo se o perfil definir mais.
 * Também é o limite quando o perfil não informa o do campo. Evita prompt sem teto.
 */
export const TETO_TEXTO_LONGO: Readonly<Partial<Record<CampoPermissao, number>>> = { 'formatacao.instrucoes': TETO_INSTRUCOES_FORMATACAO };

/** Teto de caracteres (após trim) do método do perfil. NÃO é folha de `DEFINICAO_CAMPOS`: é campo do perfil, nunca entra em padrões, permissões nem config do agente. */
export const TETO_METODO_PERFIL = 8000;

export const ID_REGRA_OBJETIVIDADE = 'objetividade';

/** As quatro regras protegidas padrão de todo perfil (spec 5.6). Não podem ser removidas. */
export const REGRAS_PROTEGIDAS_PADRAO: readonly RegraProtegida[] = [
  { id: 'idioma', texto: 'Responder em português do Brasil, salvo se o perfil definir outro idioma.', visivelCliente: true },
  { id: ID_REGRA_OBJETIVIDADE, texto: 'Dar respostas curtas e objetivas, dentro do limite de tamanho do perfil.', visivelCliente: true },
  {
    id: 'sem-invencao',
    texto:
      'Não inventar dados: preço, prazo, horário, cadastro ou política só vêm da base de conhecimento, de uma ferramenta ou da configuração. Sem a informação, dizer que não sabe e orientar a pessoa a procurar a equipe da empresa pelos canais de atendimento.',
    visivelCliente: false,
  },
  { id: 'sem-falso-sucesso', texto: 'Nunca afirmar que uma ação foi feita sem o retorno de sucesso da ferramenta.', visivelCliente: false },
];

export const IDS_REGRAS_PADRAO: readonly string[] = REGRAS_PROTEGIDAS_PADRAO.map((r) => r.id);
