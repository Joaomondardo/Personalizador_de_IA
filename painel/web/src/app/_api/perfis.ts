import { api } from '@/lib/api';

export type NivelPermissao = 'oculto' | 'leitura' | 'edicao';

export interface RegraProtegida {
  id: string;
  texto: string;
  visivelCliente: boolean;
}

export type SituacaoCatalogo = 'RASCUNHO' | 'PUBLICADO';

/** Objetivo que o cliente pode escolher (C1). */
export interface ObjetivoCatalogo {
  id: string;
  titulo: string;
  descricao: string;
  perguntasGuia: string[];
  exemplos: string[];
}

/** GET /profiles e /profiles/:id para a Upp. */
export interface PerfilCompleto {
  id: string;
  nome: string;
  descricao: string;
  funcao: string;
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
  tenantIds: string[];
  criadoEm: string;
  atualizadoEm: string;
}

export type DefinicaoPerfil = Pick<
  PerfilCompleto,
  'nome' | 'descricao' | 'funcao' | 'metodo' | 'idioma' | 'regrasProtegidas' | 'padroes' | 'permissoes' | 'habilidades' | 'limites' | 'ativo' | 'situacaoCatalogo' | 'objetivos' | 'obrigatorios'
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
  return { nome: p.nome, descricao: p.descricao, funcao: p.funcao, metodo: p.metodo ?? '', idioma: p.idioma, regrasProtegidas: p.regrasProtegidas, padroes: p.padroes, permissoes: p.permissoes, habilidades: p.habilidades, limites: p.limites, ativo: p.ativo, situacaoCatalogo: p.situacaoCatalogo ?? 'RASCUNHO', objetivos: p.objetivos ?? [], obrigatorios: p.obrigatorios ?? [] };
}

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
/** Detalhes do objetivo (DEV-364): limite fixo de 300 caracteres, igual para todos os agentes (não se ajusta por perfil). */
export const LIMITE_DETALHES_OBJETIVO = 300;
export const tetoDoLimite = (chave: string): number => TETO_LIMITE[chave] ?? TETO_LIMITE_PADRAO;

export const ROTULO_CAMPO: Record<string, string> = {
  'identidade.nome': 'Nome do agente',
  'identidade.assinar': 'Assinar a conversa',
  'identidade.saudacao': 'Saudação',
  'identidade.encerramento': 'Encerramento',
  'tom.preset': 'Estilo de tom',
  'objetivo.id': 'Objetivo do agente',
  'objetivo.descricao': 'Detalhes do objetivo',
  'formatacao.modelo': 'Modelo de formatação',
  'formatacao.instrucoes': 'Instruções de formatação',
  'formatacao.limiteTokens': 'Limite de tokens por mensagem',
  'habilidades.ativas': 'Habilidades ativas',
  'regras.conduta': 'Regras de conduta',
  'regras.cliente': 'Outras regras ou restrições',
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
