// Cliente dos agentes (GET/POST/PATCH /agents...). Tipos espelham as respostas da API.
import { http } from './agentes-http';
import { ROTULO_CANAL } from './canal';
import type { TabelaFaixas } from './faixas';

export { ROTULO_CANAL };

export type EstadoAgente = 'RASCUNHO' | 'PUBLICADO' | 'PUBLICADO_COM_ALTERACOES' | 'ARQUIVADO';
export type FiltroEstado = 'ATIVOS' | 'RASCUNHO' | 'PUBLICADO' | 'ARQUIVADO' | 'TODOS';
export type NivelCampo = 'leitura' | 'edicao';

export interface ItemAgente {
  id: string;
  nome: string;
  perfil: { id: string; nome: string };
  status: string;
  estado: EstadoAgente;
  versaoPublicada: { numero: number; publicadaEm: string } | null;
  alteracoesPendentes: boolean;
  tom: string | null;
  /** Rotulo do tom (lista unica da API); nulo quando o tom nao e visivel. */
  tomRotulo?: string | null;
  resumo: string | null;
  /** Webhook do agente: so o estado. Quem gera e troca e a Upp. */
  canal: { tipo: string; configurado: boolean };
  arquivadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface PaginaAgentes {
  itens: ItemAgente[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** `GET /agents/acesso`. Sem limite de agentes desde 18/12 (rodada 6). */
export interface AcessoAgentes {
  acessoHabilitado: boolean;
}

/** Tipos de pergunta do objetivo (Frente P): texto curto, sim ou não, escolha de uma opção ou de várias (`multipla`) e link (PR T1). */
export type TipoPergunta = 'texto' | 'sim_nao' | 'escolha' | 'multipla' | 'link';

/** Opção de uma pergunta de escolha: o id não muda quando a Upp troca o texto (PR T1). A resposta guarda o id. */
export interface OpcaoPergunta {
  id: string;
  texto: string;
}

/** Pergunta de um objetivo, como o cliente a recebe (as orientações da Upp para o sim e o não ficam só do lado da Upp). */
export interface PerguntaObjetivo {
  id: string;
  texto: string;
  tipo: TipoPergunta;
  /** Texto curto: máximo de caracteres (padrão 300). */
  limite?: number;
  /** Escolha e várias opções: as opções da lista. */
  opcoes?: OpcaoPergunta[];
  /** Várias opções: quantas o cliente pode marcar (ausente = todas). O "Outro" conta. */
  maximo?: number;
  /** Várias opções: a última é "Outro", com um texto de até 60 caracteres. */
  permiteOutro?: boolean;
  /** Esteira por agente: sem resposta, o agente não publica e a criação não passa da etapa. */
  obrigatoria?: boolean;
  /** Só na opcional: o risco de deixar sem resposta, no aviso "Estou ciente". */
  aviso?: string;
}

/**
 * Resposta de cada pergunta, pelo id: texto ou link, "sim"/"não" (true/false), o id da opção escolhida ou os ids das opções marcadas (o
 * "Outro" como `outro:<texto>`). Resposta gravada antes de 21/12 pode trazer o texto da opção no lugar do id. Sem resposta = sem chave.
 */
export type RespostasObjetivo = Record<string, string | boolean | string[]>;

/** Objetivo que o cliente pode escolher (C1). A lista vem do agente do catalogo. */
export interface ObjetivoCatalogo {
  id: string;
  titulo: string;
  descricao: string;
  perguntas: PerguntaObjetivo[];
  exemplos: string[];
}

export interface PerfilDisponivel {
  id: string;
  nome: string;
  descricao: string;
  regras: Array<{ id: string; texto: string }>;
  permissoes: Record<string, NivelCampo>;
  habilidades: Array<{ chave: string; nome: string; descricao: string; tipo: string; nivel: NivelCampo }> | Record<string, NivelCampo>;
  limites: Record<string, number>;
  objetivos: ObjetivoCatalogo[];
  /** Selos do cartão no catálogo (até 3, texto curto). */
  selos: string[];
  /** Ids da lista C2 que precisam estar preenchidos para publicar. */
  obrigatorios: string[];
}

export interface PerfilDoAgente {
  id: string;
  nome: string;
  descricao: string;
  regrasVisiveis: Array<{ id: string; texto: string; visivelCliente?: boolean }>;
  /** Campo ausente = oculto: a tela nao o desenha. */
  permissoes: Record<string, NivelCampo>;
  habilidades: Record<string, NivelCampo>;
  /** "Quando usar" de cada habilidade, escrito pela Upp no agente do catálogo (E4.8). Só vêm as que têm texto. */
  quandoUsar?: Record<string, string>;
  limites: Record<string, number>;
  /** Objetivos que o cliente escolhe na etapa do objetivo, o passo 2 da esteira (DEV-364). Vazio quando a Upp não cadastrou ou o campo está oculto. */
  objetivos: ObjetivoCatalogo[];
  /** Ids da lista C2 que precisam estar preenchidos para publicar. */
  obrigatorios: string[];
  /** Só a Upp recebe: os campos que o cliente não vê. */
  ocultosAoCliente?: string[];
}

/** Um tom como a API manda (lista unica, TOM-4): rotulo, descricao, exemplo e sugestoes com os marcadores {{nome}} e {{empresa}}. */
export interface TomCatalogo {
  chave: string;
  rotulo: string;
  descricao: string;
  exemplo: string;
  saudacao: string;
  encerramento: string;
}

/** Config projetada para o papel: secoes e campos ocultos nao existem. */
export interface ConfigAgente {
  identidade?: { nome?: string; assinar?: boolean; saudacao?: string; encerramento?: string };
  tom?: { preset?: string };
  /** "Quem é o agente": `id` é o objetivo escolhido na lista do catálogo; `respostas`, as respostas às perguntas desse objetivo (Frente P). */
  objetivo?: { id?: string | null; respostas?: RespostasObjetivo };
  formatacao?: { modelo?: string | null; instrucoes?: { ativas: boolean; texto: string }; limiteTokens?: { ativo: boolean; valor: number } };
  habilidades?: {
    ativas?: string[];
    /** Configuracao de cada habilidade de atendimento (transferir, concluir, atualizar contato), por chave de habilidade. */
    acoes?: Record<string, Record<string, unknown>>;
  };
  regras?: { cliente?: string[]; conduta?: string[]; temasEvitar?: string[]; informacoesMencionar?: string[] };
  ia?: {
    provedorId?: string | null;
    modelo?: string;
    esforco?: 'low' | 'medium' | 'high' | null;
    /** 0 a 1, uma casa decimal. null = padrao do modelo. So vale para modelo sem esforco de raciocinio. */
    temperatura?: number | null;
    instrucoes?: { ativas: boolean; texto: string };
    tetoTokens?: { ativo: boolean; valor: number };
    envio?: { modo: 'imediato' | 'atraso'; atrasoSegundos: number };
  };
  problemas?: { mensagem?: string };
  /** Memória da conversa: só durante o atendimento (padrão) ou por contato, por 30 dias. Ausente = sessão. */
  memoria?: { modo?: 'sessao' | 'contato' };
  /** Horário da equipe humana (fuso de Brasília): guia a transferência. Independe do horário de funcionamento da empresa. */
  horarios?: { faixas?: FaixaEquipe[]; mensagemFora?: string };
}

/** Uma faixa do horário da equipe: `dia` 0 (domingo) a 6 (sábado), `inicio` e `fim` em HH:MM (o fim vai até 24:00). */
export interface FaixaEquipe {
  dia: number;
  inicio: string;
  fim: string;
}

export type SituacaoBase = 'OK' | 'REVISAO_NOVA' | 'BASE_ARQUIVADA' | 'INDISPONIVEL';

export interface VinculoBase {
  baseId: string;
  baseNome: string;
  revisaoId: string;
  numeroRevisao: number | null;
  revisaoAtualId: string | null;
  situacao: SituacaoBase;
}

/** Card da base do agente do catalogo (E3): o que o agente precisa saber. `preenchido`: ha item pronto dele na revisao vinculada. */
/** Condição simples do catálogo (PR T2): uma pergunta do objetivo com certa resposta, ou um dos objetivos escolhido. */
export type CondicaoDoCatalogo = { pergunta: string; resposta: string | boolean } | { objetivos: string[] };

export interface CardBaseAgente {
  id: string;
  titulo: string;
  paraQueServe: string;
  exemplo: string;
  orientacoes: string[];
  /** Obrigatório hoje: de base, ou porque a condição do catálogo vale agora (PR T2). */
  obrigatorio: boolean;
  /**
   * Card que só é obrigatório quando a condição do catálogo vale (PR T2). Só vem quando o card não é obrigatório sempre: a tela recalcula
   * `obrigatorio` a cada resposta (`condicaoVale`, em `_editor/respostas.ts`). Condição falsa: nem obrigatório nem aviso.
   */
  obrigatorioSe?: CondicaoDoCatalogo;
  preenchido: boolean;
  /** Itens do card processando nas bases vinculadas. Ausente = API antiga. Não contam para publicar. */
  itensProcessando?: number;
  /** Bases vinculadas com item do card em erro, na revisão vinculada. Pode vir junto de `preenchido`. Ausente = API antiga. */
  itensComErro?: Array<{ baseId: string; quantidade: number }>;
  /** Preenchido pelo texto da etapa "Produtos e serviços" (só o card `produtos-servicos`): a tela mostra "Editar" em vez de pedir conteúdo. */
  preenchidoPelaEmpresa?: boolean;
}

export interface PendenciaAgente {
  campo: string | null;
  motivo: string;
  mensagem: string;
  referencia?: string;
}

export interface DetalheAgente {
  id: string;
  nome: string;
  perfil: PerfilDoAgente;
  perfilIndisponivel: boolean;
  /** Provedor, modelo e nivel de raciocinio dos padroes do perfil: o cartao "Recomendado". */
  iaRecomendada?: { provedorId: string; modelo: string; esforco: string | null } | null;
  status: string;
  estado: EstadoAgente;
  versaoPublicada: { id: string; numero: number; publicadaEm: string; autorNome: string; nota: string } | null;
  alteracoesPendentes: boolean;
  /** Publicado, rascunho igual, mas as instrucoes compiladas mudaram (ex.: formato do prompt). Ausente = false. */
  promptDesatualizado?: boolean;
  testeValido: boolean;
  testeEm: string | null;
  /** `false`: o objetivo escolhido dispensa o horario da equipe e o editor pula o passo. A regra mora na API. Ausente = obrigatorio. */
  horarioEquipeObrigatorio?: boolean;
  /** Agente que conversa com o gestor da empresa: a tela nao oferece "Assinar a conversa". A regra mora na API. Ausente = nao. */
  conversaComGestor?: boolean;
  revisaoRascunho: number;
  rascunhoAtualizadoEm: string;
  /** Ultima revisao do rascunho: de que lado veio e quando, sem nome de pessoa. Ausente = API antiga. */
  ultimaAlteracao?: { origem: 'EQUIPE_UPP' | 'CLIENTE'; em: string } | null;
  /** So para a Upp: publicar agora leva ao ar alteracao feita pelo cliente. So aviso. */
  alteracoesDoClienteNaoPublicadas?: boolean;
  restauradoDaVersao: number | null;
  config: ConfigAgente;
  /** Constantes do servidor (texto padrao das instrucoes de formatacao: uma unica copia, na API). */
  constantes?: { instrucoesFormatacaoPadrao?: string };
  /** Regras de conduta que o cliente pode ligar ou desligar, na ordem de exibicao. */
  catalogoConduta?: Array<{ id: string; texto: string }>;
  /** Os 6 tons (lista unica da API) com exemplo e sugestoes de saudacao e encerramento (TOM-4): o web nao guarda copia. */
  catalogoTons?: TomCatalogo[];
  /** `cards` ausente = API antiga (sem cards). */
  conhecimento: { permissao: NivelCampo; vinculos: VinculoBase[]; cards?: CardBaseAgente[] } | null;
  pendencias: PendenciaAgente[];
  alertasBase: Array<{ baseId: string; baseNome: string; motivo: 'REVISAO_NOVA' | 'BASE_ARQUIVADA' }>;
  /** Webhook do agente: so o estado. Quem gera e troca e a Upp. */
  canal: { tipo: string; configurado: boolean };
  permissoes: { editar: boolean; publicar: boolean; arquivar: boolean; restaurar: boolean };
  arquivadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

/** `tom` e `ia` sao ids antigos: `etapaDaTela` leva cada um a etapa que existe. */
export type IdEtapa = 'quem' | 'objetivo' | 'empresa' | 'identidade' | 'tom' | 'regras' | 'conhecimento' | 'respostas' | 'habilidades' | 'horarios' | 'ia' | 'revisao';

export interface PendenciaValidacao {
  etapa: IdEtapa;
  campo: string | null;
  codigo: string;
  mensagem: string;
  /** O que a pendência impede (contrato C3). Sem o campo, é só um aviso. */
  bloqueia?: 'publicacao' | 'teste_e_publicacao';
  referencia?: string;
}

export interface Validacao {
  podePublicar: boolean;
  podeTestar: boolean;
  testeValido: boolean;
  etapas: Array<{ id: IdEtapa; titulo: string; ok: boolean; pendencias: PendenciaValidacao[] }>;
}

/** Detalhamento do consumo estimado por mensagem: só números (tokens), nunca texto de regra, ferramenta ou trecho. */
export interface DetalhamentoConsumo {
  instrucoesDoAgente: number;
  regrasEInstrucoesDoSistema: number;
  ferramentas: number;
  baseDeConhecimento: number;
  historico: number;
  mensagemDoContato: number;
  resposta: number;
  raciocinio: number;
  voltas: number;
  /** Segunda chamada do formatador: aparece à parte e não entra na soma. */
  formatacao: number;
}

/** Resposta de `POST /agents/:id/token-estimate`. `null` = estimativa indisponível. */
export interface EstimativaConsumo {
  simples: { estimativa: number; voltas: number };
  comAcoes: { estimativa: number; voltas: number };
  formatacao: number;
  detalhamento: DetalhamentoConsumo;
  porCampo: Record<string, number>;
  formaDeContagem: 'tokenizador' | 'aproximacao';
  codificacao: string | null;
  versaoEstimador: number;
}

export interface ResultadoRascunho {
  revisao: number;
  atualizadoEm: string;
  alterado: boolean;
  config: ConfigAgente;
  /** Dias (0 a 6) em que faixas que se sobrepunham ou se encostavam foram juntadas ao salvar. */
  diasComFaixasJuntadas?: number[];
}

export interface VersaoAgente {
  id: string;
  numero: number;
  autorNome: string;
  criadoEm: string;
  nota: string;
  origem: string;
  vigente: boolean;
  /** Publicada mesmo com o aviso de regras em conflito (DEV-364). Marca congelada na versão. */
  publicadaComConflito: boolean;
}

/** Item da lista de versões (`GET /agents/:id/versions`). */
export interface VersaoDaLista extends VersaoAgente {
  /** Etapas que mudaram desde a versão anterior, só com o que o papel vê. `null` na primeira versão; vazia quando nada visível mudou. */
  mudou: Array<{ etapa: IdEtapa; titulo: string }> | null;
}

/** Um item de regra apontado no 409 `REGRAS_EM_CONFLITO`: lista e posição (ou id), nunca o texto. `rotulo` é o nome da lista na tela. */
export interface ItemEmConflito {
  lista: string;
  indice?: number;
  id?: string;
  rotulo: string;
}

/** Detalhes do 409 `REGRAS_EM_CONFLITO` (DEV-364). `assinatura` volta na confirmação de "Publicar mesmo assim". */
export interface DetalhesRegrasEmConflito {
  checagemId: string | null;
  assinatura: string;
  conflitos: Array<{ frase: string; itens: ItemEmConflito[] }>;
}

/** Como a checagem de conflito terminou na publicação. `nao_rodou` pede o aviso discreto. */
export type ChecagemDaPublicacao = 'dispensada' | 'desligada' | 'sem_conflito' | 'com_conflito_confirmado' | 'nao_rodou';

// ----- resumo por etapa (DEV-366): o histórico e a revisão final leem o mesmo formato -----
export interface ValorResumido {
  texto: string;
  /** Só em campo de lista: uma linha por item. */
  itens?: string[];
  /** Só em campo de valor único: o valor inteiro (o `texto` é cortado em 200 caracteres). */
  bruto?: unknown;
}

export interface ItemDeResumo {
  campo: string;
  rotulo: string;
  valor: ValorResumido;
  editavel: boolean;
}

export type TipoMudanca = 'adicionado' | 'removido' | 'editado';

export interface Mudanca {
  campo: string;
  rotulo: string;
  tipo: TipoMudanca;
  /** Ausente em `adicionado`. */
  antes?: ValorResumido;
  /** Ausente em `removido`. */
  depois?: ValorResumido;
  /** Só em campo de lista. */
  itens?: Array<{ tipo: TipoMudanca; texto: string }>;
}

export interface EtapaDaRevisao {
  etapa: IdEtapa;
  titulo: string;
  situacao: 'nova' | 'alterada' | 'igual';
  resumo: ItemDeResumo[];
  mudancas: Mudanca[];
  pendencias: PendenciaValidacao[];
  /** Só na etapa da base: vínculos que pedem atenção. */
  bases?: Array<{ baseId: string; nome: string; situacao: 'REVISAO_NOVA' | 'BASE_ARQUIVADA' | 'INDISPONIVEL' }>;
}

/** Resposta de `GET /agents/:id/review`. */
export interface RevisaoFinal {
  /** Vai como `revisaoBase` ao publicar: o servidor recusa se o rascunho mudou depois desta leitura. */
  rascunhoRevisao: number;
  vigente: { numero: number; criadoEm: string } | null;
  estado: 'primeira_publicacao' | 'alterado' | 'igual';
  comportamentoMudou: boolean;
  soOrdemMudou: boolean;
  etapas: EtapaDaRevisao[];
  /** Pendências sem etapa neste agente. */
  pendencias: PendenciaValidacao[];
  /** Publicar vai rodar a checagem de conflito entre as regras (ligada no servidor e com regra do cliente). */
  confereRegras: boolean;
  /** So para a Upp: publicar agora leva ao ar alteracao feita pelo cliente. So aviso. */
  alteracoesDoClienteNaoPublicadas?: boolean;
  empresa: { situacao: 'publicada' | 'alteracoes_nao_publicadas' | 'nunca_publicada'; podeEditar: boolean };
}

export interface DetalheVersao extends VersaoAgente {
  config: ConfigAgente;
  resumo: Array<{ etapa: IdEtapa; titulo: string; itens: ItemDeResumo[] }>;
}

export interface Comparacao {
  a: number;
  b: number;
  /** Só as etapas que mudaram, na ordem da tela. */
  etapas: Array<{ etapa: IdEtapa; titulo: string; mudancas: Mudanca[] }>;
}

export interface ProvedorDisponivel {
  id: string;
  nome: string;
  tipo: string;
  /** Tabela das 3 faixas do Modelo de IA (cada faixa aponta para um modelo e um raciocínio). `null` = o provedor não tem faixas. */
  faixas?: TabelaFaixas | null;
  /** `formatacao`: o catalogo recomenda o modelo para formatar mensagens. */
  modelos: Array<{
    id: string;
    nome: string;
    raciocinio?: boolean;
    formatacao?: boolean;
    esforcos: Array<'low' | 'medium' | 'high'>;
    /** A Upp marcou para oferecer ao cliente como cartao de escolha. */
    oferecer?: boolean;
    /** Linha "bom para" do cartao. */
    bomPara?: string;
    custo?: 'baixo' | 'medio' | 'alto' | null;
  }>;
  temChave: boolean;
  /** De quem é a chave de IA: da própria empresa ou da Upp (provedor global). */
  origem?: 'EMPRESA' | 'UPP';
  urlPrecos: string | null;
}

export interface ViolacaoCampo {
  campo: string;
  motivo: string;
  mensagem: string;
}

export interface CampoNaoRestaurado {
  campo: string;
  /** SOMENTE_LEITURA: o perfil passou a ser definido pela Upp. LIMITE_EXCEDIDO: o texto passa do limite atual. */
  motivo: 'SOMENTE_LEITURA' | 'LIMITE_EXCEDIDO';
}

/** Resposta de `POST /agents/:id/versions/:n/restore`. Os campos internos (ocultos ao cliente) so entram como contagem. */
export interface ResultadoRestauracao extends DetalheAgente {
  camposNaoRestaurados: CampoNaoRestaurado[];
  camposInternosNaoRestaurados: number;
  /** Bases da versão que foram arquivadas: o vínculo volta, mas impede a publicação até ser trocado ou removido. */
  vinculosIndisponiveis: Array<{ baseId: string; baseNome: string; motivo: 'BASE_ARQUIVADA' }>;
}

export const ROTULO_ESTADO: Record<EstadoAgente, string> = {
  RASCUNHO: 'Rascunho',
  PUBLICADO: 'Publicado',
  PUBLICADO_COM_ALTERACOES: 'Publicado com alterações pendentes',
  ARQUIVADO: 'Arquivado',
};

export const ROTULO_FILTRO: Record<FiltroEstado, string> = {
  ATIVOS: 'Ativos',
  RASCUNHO: 'Rascunhos',
  PUBLICADO: 'Publicados',
  ARQUIVADO: 'Arquivados',
  TODOS: 'Todos',
};

/**
 * Gravacoes do rascunho ainda em andamento ao sair do editor, por agente. Quem volta ao editor logo em seguida espera
 * por elas antes de buscar o agente: senao a tela abre com o texto antigo e a proxima edicao sobrescreve o novo.
 */
const gravacoesDeSaida = new Map<string, Promise<unknown>>();
export function registrarGravacaoDeSaida(agenteId: string, p: Promise<unknown>): void {
  const seguro = p.catch(() => undefined);
  gravacoesDeSaida.set(agenteId, seguro);
  void seguro.then(() => {
    if (gravacoesDeSaida.get(agenteId) === seguro) gravacoesDeSaida.delete(agenteId);
  });
}

/** Rotas dos agentes. Sem `tenantId`, a conta cliente nos próprios agentes (`/agents`); com `tenantId`, a Upp nos de uma empresa (`/tenants/:id/...`). */
export function agentesApiDe(tenantId?: string) {
  const empresa = tenantId ? `/tenants/${encodeURIComponent(tenantId)}` : '';
  const raiz = `${empresa}/agents`;
  return {
    listar: (c: { busca?: string; estado?: FiltroEstado; pagina?: number; porPagina?: number }, sinal?: AbortSignal) =>
      http.get<PaginaAgentes>(raiz, sinal, { busca: c.busca, estado: c.estado, pagina: c.pagina, porPagina: c.porPagina }),
    /** A Upp lê o mesmo dado no cadastro da empresa. */
    acesso: (sinal?: AbortSignal) => http.get<AcessoAgentes>(tenantId ? empresa : '/agents/acesso', sinal),
    criar: (corpo: { perfilId: string; nome: string }) => http.post<DetalheAgente>(raiz, corpo),
    obter: async (id: string, sinal?: AbortSignal) => {
      await gravacoesDeSaida.get(id);
      return http.get<DetalheAgente>(`${raiz}/${id}`, sinal);
    },
    /** `aoFechar`: a página está fechando, e o envio precisa terminar mesmo assim. */
    alterarRascunho: (id: string, patch: Record<string, unknown>, revisaoBase: number, aoFechar?: boolean) => http.patch<ResultadoRascunho>(`${raiz}/${id}/draft`, { patch, revisaoBase }, aoFechar),
    alterarConhecimento: (id: string, vinculos: Array<{ baseId: string; revisaoId?: string }>, revisaoBase: number) =>
      http.put<{ revisao: number; agente: DetalheAgente }>(`${raiz}/${id}/knowledge`, { vinculos, revisaoBase }),
    validacao: (id: string, sinal?: AbortSignal) => http.get<Validacao>(`${raiz}/${id}/validation`, sinal),
    /** Revisão final: o rascunho por etapa e o que muda desde a versão vigente. */
    revisaoFinal: (id: string, sinal?: AbortSignal) => http.get<RevisaoFinal>(`${raiz}/${id}/review`, sinal),
    /** Estimativa por mensagem (a API conta; o navegador nunca tem o prompt compilado). `rascunho` opcional: patch não salvo. */
    estimarConsumo: (id: string, sinal?: AbortSignal, rascunho?: Record<string, unknown>) => http.post<EstimativaConsumo | null>(`${raiz}/${id}/token-estimate`, rascunho ? { rascunho } : {}, sinal),
    /** `revisaoBase`: revisão do rascunho que a tela mostra. `conflitos`: só depois do 409 `REGRAS_EM_CONFLITO`, com a assinatura que ele devolveu. */
    publicar: (id: string, nota: string, revisaoBase: number, conflitos?: { confirmar: boolean; assinatura: string }) =>
      http.post<{ versao: { id: string; numero: number; publicadaEm: string; autorNome: string; nota: string }; checagem?: ChecagemDaPublicacao }>(`${raiz}/${id}/publish`, { nota, revisaoBase, ...(conflitos ? { conflitos } : {}) }),
    duplicar: (id: string, nome?: string) => http.post<DetalheAgente>(`${raiz}/${id}/duplicate`, nome ? { nome } : {}),
    arquivar: (id: string) => http.post<DetalheAgente>(`${raiz}/${id}/archive`),
    restaurar: (id: string) => http.post<DetalheAgente>(`${raiz}/${id}/restore`),
    versoes: (id: string, sinal?: AbortSignal) => http.get<VersaoDaLista[]>(`${raiz}/${id}/versions`, sinal),
    versao: (id: string, n: number, sinal?: AbortSignal) => http.get<DetalheVersao>(`${raiz}/${id}/versions/${n}`, sinal),
    comparar: (id: string, a: number, b: number, sinal?: AbortSignal) => http.get<Comparacao>(`${raiz}/${id}/versions/compare`, sinal, { a, b }),
    /** `revisaoBase`: revisão do rascunho que a tela mostra. Se outra aba ou pessoa mudou o rascunho, a API recusa (409) e nada é substituído. */
    restaurarVersao: (id: string, n: number, revisaoBase: number, confirmar?: boolean) =>
      http.post<ResultadoRestauracao>(`${raiz}/${id}/versions/${n}/restore`, { revisaoBase, ...(confirmar ? { confirmar: true } : {}) }),
    /** Catalogo do cliente: agentes PUBLICADOS no catalogo e liberados a empresa. */
    perfisDisponiveis: (sinal?: AbortSignal) => http.get<{ itens: PerfilDisponivel[] }>(`${empresa}/profiles`, sinal),
    provedores: (sinal?: AbortSignal) => http.get<{ itens: ProvedorDisponivel[] }>(`${empresa}/providers/disponiveis`, sinal),
  };
}
export type AgentesApi = ReturnType<typeof agentesApiDe>;

/** Os agentes da própria empresa (conta cliente). As telas usam `useAmbienteAgentes().api`, que também serve à Upp. */
export const agentesApi = agentesApiDe();
