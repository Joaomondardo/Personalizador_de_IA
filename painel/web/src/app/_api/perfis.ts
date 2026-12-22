import { api } from '@/lib/api';

export type NivelPermissao = 'oculto' | 'leitura' | 'edicao';

export interface RegraProtegida {
  id: string;
  texto: string;
  visivelCliente: boolean;
}

export type SituacaoCatalogo = 'RASCUNHO' | 'PUBLICADO';

export type TipoPergunta = 'texto' | 'sim_nao' | 'escolha' | 'multipla' | 'link';

/** Opção de uma pergunta de escolha: o id fica quando a Upp troca o texto; as respostas dos agentes guardam o id (PR T1). */
export interface OpcaoPergunta {
  id: string;
  texto: string;
}

/**
 * Condição simples do "obrigatório se" (PR T2): a resposta de uma pergunta (id da opção; `true` ou `false` no sim ou não) ou o objetivo
 * escolhido ser um dos da lista. Sem E/OU.
 */
export type CondicaoObrigatorio = { pergunta: string; resposta: string | boolean } | { objetivos: string[] };

/** O que um objetivo exige para publicar (PR T2): a base, o site da empresa ou `habilidade:<chave>`; `se` = só quando a resposta é essa. */
export interface ExigenciaDoObjetivo {
  campo: string;
  se?: { pergunta: string; resposta: string | boolean };
}

/** Card da base do agente do catálogo. A tela da Upp só edita a condição ("obrigatório se"); o resto do card segue como está. */
export interface CardBaseCatalogo {
  id: string;
  titulo: string;
  paraQueServe: string;
  exemplo: string;
  orientacoes: string[];
  obrigatorio: boolean;
  obrigatorioSe?: CondicaoObrigatorio;
}

/**
 * Pergunta de um objetivo (Frente P). A Upp define o texto, o tipo, o limite do texto curto e as opções da escolha. `instrucaoSim` e
 * `instrucaoNao` (só no sim ou não) são o que o agente passa a fazer em cada resposta: ficam só do lado da Upp, o cliente não as recebe.
 */
export interface PerguntaObjetivo {
  id: string;
  texto: string;
  tipo: TipoPergunta;
  limite?: number;
  opcoes?: OpcaoPergunta[];
  instrucaoSim?: string;
  instrucaoNao?: string;
  /** Várias opções: quantas o cliente pode marcar (ausente = todas). O "Outro" conta. */
  maximo?: number;
  /** Várias opções: a última é "Outro", com um texto de até 60 caracteres (PR T1). */
  permiteOutro?: boolean;
  /** Esteira por agente: sem resposta, o agente não publica e a criação não passa da etapa do objetivo (passo 2). */
  obrigatoria?: boolean;
  /** Obrigatória se (PR T2): vira obrigatória quando outra pergunta do mesmo objetivo tem a resposta da condição. */
  obrigatoriaSe?: CondicaoObrigatorio;
  /** Só na opcional: o risco de deixar sem resposta, mostrado ao cliente no aviso "Estou ciente" (nunca vai ao prompt). */
  aviso?: string;
}

/** Objetivo que o cliente pode escolher (C1). */
export interface ObjetivoCatalogo {
  id: string;
  titulo: string;
  descricao: string;
  perguntas: PerguntaObjetivo[];
  exemplos: string[];
  exige?: ExigenciaDoObjetivo[];
}

/** Limites das perguntas do objetivo (iguais aos da API, perfis/domain/catalogo.ts). */
export const LIMITES_PERGUNTA = { porObjetivo: 10, texto: 300, opcoes: 10, opcao: 80, instrucao: 500, respostaPadrao: 300, respostaMaximo: 1000 } as const;

/** Limites dos selos do cartão no catálogo (aprovados pelo João em 21/12; iguais aos da API, perfis/domain/catalogo.ts). */
export const LIMITES_SELOS = { quantidade: 3, texto: 40 } as const;

/** GET /profiles e /profiles/:id para a Upp. */
export interface PerfilCompleto {
  id: string;
  nome: string;
  descricao: string;
  funcao: string;
  /** Selos do cartão no catálogo (limites aprovados pelo João em 21/12, iguais aos da API). Não entram no prompt. */
  selos: string[];
  /** "Quando usar" de cada habilidade (E4.8): vai às instruções na próxima publicação e o cliente lê na etapa Habilidades. */
  quandoUsar?: Record<string, string>;
  /** Metodo de trabalho do perfil. So a Upp ve e edita; "" quando vazio. */
  metodo: string;
  idioma: string;
  regrasProtegidas: RegraProtegida[];
  padroes: Record<string, unknown>;
  permissoes: Record<string, NivelPermissao>;
  habilidades: Record<string, NivelPermissao>;
  limites: Record<string, number>;
  ativo: boolean;
  todasEmpresas: boolean;
  /** Catalogo (E1.1): so PUBLICADO aparece ao cliente. */
  situacaoCatalogo: SituacaoCatalogo;
  objetivos: ObjetivoCatalogo[];
  /** Ids da lista C2, ja com os obrigatorios fixos. */
  obrigatorios: string[];
  /** Cards da base do agente do catálogo; a aba Catálogo só mexe na condição de cada um. */
  cardsBase?: CardBaseCatalogo[];
  tenantIds: string[];
  criadoEm: string;
  atualizadoEm: string;
}

export type DefinicaoPerfil = Pick<
  PerfilCompleto,
  'nome' | 'descricao' | 'funcao' | 'metodo' | 'idioma' | 'regrasProtegidas' | 'padroes' | 'permissoes' | 'habilidades' | 'limites' | 'ativo' | 'situacaoCatalogo' | 'objetivos' | 'obrigatorios' | 'selos' | 'cardsBase' | 'quandoUsar'
>;

export interface ModeloPerfil {
  campos: Array<{ campo: string; tipo: string }>;
  camposComLimite: string[];
  camposLista: string[];
  /** Folhas da etapa "IA e formatacao": sempre ocultas para o cliente, qualquer que seja o nivel gravado. */
  camposSoDaUpp?: string[];
  chaveLimiteResposta: string;
  regrasProtegidasPadrao: RegraProtegida[];
  /** Catalogo de regras de conduta (id e texto), quando a API o informa. */
  catalogoConduta?: Array<{ id: string; texto: string }>;
  /** Ids da lista C2 que podem ser obrigatorios num agente do catalogo. */
  idsObrigaveis?: string[];
  /** Obrigatorios em todo agente (nome, saudacao e horario). */
  obrigatoriosFixos?: string[];
  /** Os 6 tons da lista unica (TOM-4): rotulos para o padrao de `tom.preset`, sem copia no web. */
  catalogoTons?: Array<{ chave: string; rotulo: string }>;
}

export function definicaoDe(p: PerfilCompleto): DefinicaoPerfil {
  return { nome: p.nome, descricao: p.descricao, funcao: p.funcao, metodo: p.metodo ?? '', idioma: p.idioma, regrasProtegidas: p.regrasProtegidas, padroes: p.padroes, permissoes: p.permissoes, habilidades: p.habilidades, limites: p.limites, ativo: p.ativo, situacaoCatalogo: p.situacaoCatalogo ?? 'RASCUNHO', objetivos: p.objetivos ?? [], obrigatorios: p.obrigatorios ?? [], selos: p.selos ?? [], quandoUsar: p.quandoUsar ?? {}, ...(p.cardsBase ? { cardsBase: p.cardsBase } : {}) };
}

/** Teto do "quando usar" de cada habilidade, em caracteres (igual ao da API). */
export const TETO_QUANDO_USAR = 500;
/** Teto do metodo do perfil, em caracteres apos o trim (igual ao da API). */
export const TETO_METODO = 8000;
/** Mesma conta da API para estimar tokens do prompt: 4 caracteres por token. */
export const CARACTERES_POR_TOKEN = 4;

export const perfisApi = {
  listar: (sinal?: AbortSignal) => api.get<{ itens: PerfilCompleto[] }>('/profiles', { sinal }),
  obter: (id: string, sinal?: AbortSignal) => api.get<PerfilCompleto>(`/profiles/${id}`, { sinal }),
  modelo: (sinal?: AbortSignal) => api.get<ModeloPerfil>('/profiles/modelo', { sinal }),
  criar: (corpo: DefinicaoPerfil) => api.post<PerfilCompleto>('/profiles', corpo),
  atualizar: (id: string, corpo: DefinicaoPerfil) => api.put<{ perfil: PerfilCompleto; aviso: string }>(`/profiles/${id}`, corpo),
  definirEmpresas: (id: string, corpo: { todasEmpresas: boolean; tenantIds: string[] }) => api.put<PerfilCompleto>(`/profiles/${id}/tenants`, corpo),
};

/** Rotulos em pt-BR das folhas, agrupados por secao (a lista de campos vem do /profiles/modelo). */
export const SECOES_PERFIL: Array<{ chave: string; titulo: string }> = [
  { chave: 'identidade', titulo: 'Identidade' },
  { chave: 'tom', titulo: 'Tom de voz' },
  { chave: 'objetivo', titulo: 'Objetivo' },
  { chave: 'regras', titulo: 'Regras' },
  { chave: 'formatacao', titulo: 'Formatação da mensagem' },
  { chave: 'habilidades', titulo: 'Habilidades' },
  { chave: 'ia', titulo: 'Funcionamento da IA' },
  { chave: 'memoria', titulo: 'Memória da conversa' },
  { chave: 'problemas', titulo: 'Quando há problemas' },
  { chave: 'conhecimento', titulo: 'Conhecimento' },
];

/** Teto do limite de caracteres por folha; as demais aceitam ate 20.000. */
export const TETO_LIMITE_PADRAO = 20000;
export const TETO_LIMITE: Record<string, number> = { 'formatacao.instrucoes': 4000 };
export const tetoDoLimite = (chave: string): number => TETO_LIMITE[chave] ?? TETO_LIMITE_PADRAO;

export const ROTULO_CAMPO: Record<string, string> = {
  'identidade.nome': 'Nome do agente',
  'identidade.assinar': 'Assinar a conversa',
  'identidade.saudacao': 'Saudação',
  'identidade.encerramento': 'Encerramento',
  'tom.preset': 'Estilo de tom',
  'objetivo.id': 'Objetivo do agente',
  'objetivo.respostas': 'Respostas às perguntas do objetivo',
  'formatacao.modelo': 'Modelo de formatação',
  'formatacao.instrucoes': 'Instruções de formatação',
  'formatacao.limiteTokens': 'Limite de tokens por mensagem',
  'habilidades.ativas': 'Habilidades ativas',
  'regras.conduta': 'Regras de conduta',
  'regras.cliente': 'Outras regras ou restrições',
  'regras.temasEvitar': 'Temas a evitar',
  'regras.informacoesMencionar': 'Sempre mencionar',
  'ia.provedorId': 'Provedor de IA',
  'ia.modelo': 'Modelo de linguagem',
  'ia.esforco': 'Esforço de raciocínio',
  'ia.temperatura': 'Temperatura / nível de criatividade',
  'ia.instrucoes': 'Instruções adicionais',
  'ia.tetoTokens': 'Teto de consumo por atendimento',
  'ia.envio': 'Simular tempo de digitação',
  'problemas.mensagem': 'Mensagem em caso de problema',
  'memoria.modo': 'Memória da conversa',
  'conhecimento.bases': 'Bases de conhecimento',
};

/** Rotulos dos ids da C2 que ainda nao sao folhas de permissao (E4 do Joao). */
export const ROTULO_OBRIGAVEL: Record<string, string> = {
  'identidade.saudacao': 'Saudação',
  'identidade.encerramento': 'Encerramento',
  'horarios.faixas': 'Horário de atendimento',
  'horarios.mensagemFora': 'Mensagem fora do horário',
};

export const ROTULO_NIVEL: Record<NivelPermissao, string> = { oculto: 'Oculto', leitura: 'Somente leitura', edicao: 'Edição' };
