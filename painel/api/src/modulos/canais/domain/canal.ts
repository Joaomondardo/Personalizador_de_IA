import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import type { RegraCsat } from '../../../compartilhado/domain/config-acoes';

/**
 * `simulado` é o canal de desenvolvimento, testes e demonstração. O Uppchannel (entrada, saída e ações) tem o valor interno
 * `uppchannel`, o mesmo gravado em `agents.canal_tipo` (ver `compartilhado/domain/canal-uppchannel.ts`).
 */
export type TipoCanal = typeof CANAL_UPPCHANNEL | 'simulado';

export const TIPOS_CANAL: readonly TipoCanal[] = [CANAL_UPPCHANNEL, 'simulado'];

/** Formato do webhook Uppchannel e da API Uppchannel: A CONFIRMAR (docs/architecture.md, seção 9). */
export interface RequisicaoBruta {
  /** Nomes em minúsculas, como o Node entrega. */
  headers: Record<string, string | string[] | undefined>;
  corpo: unknown;
  /** Corpo exato recebido, para conferir assinatura. */
  corpoBruto: Buffer | null;
}

/** Credenciais da empresa para falar com o canal. Nunca vão para resposta HTTP nem para log. */
export interface CredenciaisCanal {
  tenantId: string;
  uppchannelToken: string | null;
  uppchannelApiUrl: string;
}

export interface ResultadoValidacao {
  valido: boolean;
  motivo?: 'FORA_DA_JANELA' | 'PAYLOAD_INVALIDO';
}

export type TipoMensagem = 'texto' | 'audio' | 'outro';

/** Evento de entrada já normalizado, igual para qualquer canal. */
export interface MensagemEntrante {
  /** Referência do canal que identifica o agente (P6). */
  canalRef: string | null;
  conversaId: string;
  contato: { id: string; nome: string; telefone?: string };
  /** `mensagem.id` é estável no canal: vira a chave de idempotência do atendimento. */
  mensagem: { id: string; texto: string; tipo: TipoMensagem };
  recebidoEm: Date;
}

/** Equipe (destino de transferência) como o canal a vê. `uppchannelId` é o identificador no Uppchannel. */
export interface EquipeCanal {
  id: string;
  tenantId: string;
  nome: string;
  uppchannelId: string;
  ativa: boolean;
}

export interface EnvioMensagem {
  conversaId: string;
  texto: string;
}

export interface ResultadoEnvio {
  sucesso: boolean;
  /** Linguagem simples, sem o texto da mensagem (vai para `jobs.erro` e log). */
  detalhe: string;
  /** Falha que vale repetir (rede, 5xx, 429). Sem isso, a falha é definitiva (4xx). */
  transitorio?: boolean;
}

export interface DadosContato {
  nome: string;
  telefone: string;
  /** Nomes das tags do contato; só quando pedidas à API (A CONFIRMAR). O gateway de ações não as repassa ao modelo. */
  tags?: string[];
}

export interface ResultadoConsultaContato {
  sucesso: boolean;
  detalhe: string;
  dados: DadosContato | null;
  incerta?: boolean;
}

export interface ResultadoAcaoCanal {
  sucesso: boolean;
  detalhe: string;
  /**
   * `true` quando não se sabe se a ação aconteceu (timeout, erro 5xx depois do envio).
   * O gateway devolve isso como "não confirmada" e ninguém repete a ação às cegas.
   */
  incerta?: boolean;
  /**
   * `true` quando se SABE que a ação não foi executada e repetir é seguro: o Uppchannel pediu para aguardar (429) ou a conexão nem chegou a ser
   * feita (antes do envio). Nunca em 5xx, queda de rede depois do envio, tempo esgotado nem 408 (a ação pode ter acontecido), nem em recusa 4xx. Só as ações de
   * encerramento que já enviaram a despedida usam isto (nova tentativa em silêncio); as demais ações seguem com uma tentativa só.
   */
  repetivelComSeguranca?: boolean;
}

export interface CanalEntrada {
  readonly tipo: TipoCanal;
  /** Confere segredo (tempo constante), formato e janela anti-replay. `agora` existe para os testes. */
  validar(req: RequisicaoBruta, credenciais: CredenciaisCanal, agora?: Date): ResultadoValidacao;
  /** Lança `ErroPayloadInvalido` se o evento não tem o formato esperado. */
  normalizar(payload: unknown): MensagemEntrante;
}

export interface CanalSaida {
  enviarMensagem(credenciais: CredenciaisCanal, envio: EnvioMensagem): Promise<ResultadoEnvio>;
}

/** Destino de uma transferência: equipe (departamento) ou atendente, com o id real no canal (vem da configuração congelada, nunca do modelo). */
export interface DestinoTransferenciaCanal {
  tipo: 'equipe' | 'atendente';
  id: string;
}

/** O que `atualizar_contato` muda, já validado e limpo pelo gateway. Só entra o que mudou. Dado pessoal: nunca vai a log. */
export interface AlteracoesContato {
  nome?: string;
  email?: string;
  anotacao?: string;
  /** Id da etiqueta (da configuração) a ACRESCENTAR; etiquetas nunca são removidas nem substituídas. */
  etiquetaId?: string;
  /** Campo personalizado: chave do campo no canal e valor. */
  campo?: { chave: string; valor: string };
}

/** O que `criar_card_crm` manda ao canal: a etapa é a de entrada da configuração (id real). O contato e a conversa vão quando disponíveis. */
export interface PedidoCriarCardCanal {
  etapaId: string;
  titulo: string;
  descricao: string | null;
  /** Id do contato no canal, lido do atendimento em curso; `null` se indisponível (o card nasce sem contato). */
  contatoId: string | null;
  /** Sessão (conversa) do canal à qual o card fica ligado. */
  conversaId: string;
}

export interface ResultadoCriarCardCanal extends ResultadoAcaoCanal {
  /** Id do card criado, lido da resposta (A CONFIRMAR o formato); sem ele o vínculo não pode ser gravado. */
  cardId?: string;
}

export type ResultadoCardCrm = 'ganho' | 'perdido';

export interface CanalAcoes {
  /**
   * `telefone`: telefone do contato da conversa em andamento (o canal real consulta por ele); `null` quando não há. Dado pessoal:
   * nunca vai a log, auditoria nem a `detalhe`.
   */
  consultarContato(credenciais: CredenciaisCanal, conversaId: string, telefone: string | null): Promise<ResultadoConsultaContato>;
  /** Só a chamada de transferência: a despedida é enviada ANTES pelo gateway (um lugar só), nunca aqui. */
  transferir(credenciais: CredenciaisCanal, conversaId: string, destino: DestinoTransferenciaCanal): Promise<ResultadoAcaoCanal>;
  /** Só a chamada de conclusão: a despedida é enviada ANTES pelo gateway (um lugar só), nunca aqui. */
  concluir(credenciais: CredenciaisCanal, conversaId: string, csat: RegraCsat): Promise<ResultadoAcaoCanal>;
  /** Atualiza o contato da conversa (pelo telefone, como `consultarContato`). Etiquetas só se acrescentam; o resto sobrescreve. */
  atualizarContato(credenciais: CredenciaisCanal, conversaId: string, telefone: string | null, alteracoes: AlteracoesContato): Promise<ResultadoAcaoCanal>;
  /** CRM: cria o card (etapa de entrada, contato e sessão). Devolve o id do card para o vínculo com a conversa. Nunca envia etiquetas. */
  criarCard(credenciais: CredenciaisCanal, pedido: PedidoCriarCardCanal): Promise<ResultadoCriarCardCanal>;
  /** CRM: muda a etapa de um card existente. */
  moverCard(credenciais: CredenciaisCanal, cardId: string, etapaId: string): Promise<ResultadoAcaoCanal>;
  /** CRM: acrescenta uma anotação ao card. */
  anotarCard(credenciais: CredenciaisCanal, cardId: string, texto: string): Promise<ResultadoAcaoCanal>;
  /** CRM: marca o card como ganho, ou como perdido com o id do motivo (da configuração). */
  marcarResultadoCard(credenciais: CredenciaisCanal, cardId: string, resultado: ResultadoCardCrm, motivoId: string | null): Promise<ResultadoAcaoCanal>;
  /**
   * LEITURA (não muda nada no canal): telefone do contato da sessão `conversaId` (o id da sessão no canal), para a tela Conversas da Upp
   * mostrar o número de conversas gravadas antes de o rastro guardá-lo. NUNCA lança: falha, recusa, tempo esgotado, formato desconhecido ou
   * empresa sem token dão `null`. `tempoLimiteMs` encurta o tempo limite da chamada. Dado pessoal: nunca vai a log nem a auditoria.
   */
  telefoneDaSessao(credenciais: CredenciaisCanal, conversaId: string, opcoes?: { tempoLimiteMs?: number }): Promise<string | null>;
}

/** Item de catálogo do canal (equipe, atendente ou etiqueta) para as telas de configuração. */
export interface ItemCatalogo {
  id: string;
  nome: string;
}

export type RecursoCatalogo = 'equipes' | 'atendentes' | 'etiquetas' | 'paineis';

export interface ResultadoCatalogo {
  /** `false` = o canal não respondeu, recusou ou veio em formato inesperado (o chamador devolve 503). Nunca lança. */
  sucesso: boolean;
  itens: ItemCatalogo[];
}

/** Painel de CRM com as etapas e os motivos de perda, para a tela de configuração. */
export interface PainelCanal {
  id: string;
  nome: string;
  etapas: ItemCatalogo[];
  motivosPerda: ItemCatalogo[];
}

/**
 * Por que o detalhe de um painel falhou (diagnóstico da pendência 4.12; só para log, nunca para a resposta da API):
 * `*_http` = respondeu fora de 2xx; `*_formato` = 2xx com corpo que não deu para ler; `timeout` e `rede` = sem resposta.
 */
export type CategoriaFalhaPainel = 'painel_http' | 'painel_formato' | 'motivos_http' | 'motivos_formato' | 'timeout' | 'rede';

export interface FalhaPainel {
  /** Qual das duas consultas falhou: o painel com as etapas ou os motivos de perda. */
  etapa: 'painel' | 'motivos';
  categoria: CategoriaFalhaPainel;
  /** Status HTTP da consulta que falhou; `null` quando não houve resposta. */
  status: number | null;
  /** Tempo da consulta que falhou, em ms. */
  duracaoMs: number;
}

export interface ResultadoPainel {
  /** `false` = o canal não respondeu, recusou ou veio em formato inesperado. Nunca lança. */
  sucesso: boolean;
  painel: PainelCanal | null;
  /** Só na falha de uma consulta ao canal (sem token ou id inválido não chegam a consultar e não trazem `falha`). */
  falha?: FalhaPainel;
}

/** Listas que o canal mantém e as telas oferecem como destino e opção (equipes, atendentes, etiquetas, painéis de CRM). */
export interface CanalCatalogo {
  listar(credenciais: CredenciaisCanal, recurso: RecursoCatalogo): Promise<ResultadoCatalogo>;
  /** Um painel de CRM com suas etapas e motivos de perda (duas consultas ao canal). */
  obterPainel(credenciais: CredenciaisCanal, painelId: string): Promise<ResultadoPainel>;
  /** "Testar ligação": UMA leitura (a primeira página de equipes) só para saber se a chave vale. Nunca devolve o que leu. */
  testarLigacao(credenciais: CredenciaisCanal, opcoes: { tempoLimiteMs: number }): Promise<ResultadoLigacao>;
}

/** `RECUSADA`: o canal respondeu que a chave não vale. `INDISPONIVEL`: sem resposta, erro do canal ou resposta que não é da API. */
export type ResultadoLigacao = 'FUNCIONOU' | 'RECUSADA' | 'INDISPONIVEL';

/**
 * Atendimento (sessão) do canal para os números do atendimento: só o que vira conta. Contato, telefone, prévia e texto de mensagem NUNCA entram
 * aqui: o adaptador os descarta na leitura.
 */
export interface AtendimentoCanal {
  /** Só para não contar duas vezes o mesmo atendimento na mesma coleta. Nunca é gravado. */
  id: string;
  /** Valor cru do canal, como `tipo` e `origem`: quem agrega decide o que é conhecido. */
  status: string;
  tipo: string | null;
  origem: string | null;
  equipeId: string | null;
  atendenteId: string | null;
  canalId: string | null;
  comRobo: boolean;
  criadoEm: Date;
  inicioEm: Date | null;
  fimEm: Date | null;
  primeiraRespostaEm: Date | null;
  ultimaInteracaoEm: Date | null;
  naoLidas: number;
}

export interface FiltroAtendimentos {
  status?: string;
  /** Criados depois deste instante. */
  criadoDe?: Date;
  /** Criados antes deste instante. */
  criadoAte?: Date;
}

export type ResultadoAtendimentos =
  | { sucesso: true; itens: AtendimentoCanal[]; temMais: boolean }
  /** `motivo`: código curto (`http_500`, `tempo_esgotado`, `filtro_ignorado`...). Nunca o corpo nem o token. */
  | { sucesso: false; motivo: string; tokenInvalido: boolean };

/** Leitura dos atendimentos, uma página (até 100) por chamada, em ordem de criação. Só leitura e nunca lança. */
export interface CanalAtendimentos {
  /** `agora` só importa ao canal simulado (e aos testes). */
  listar(credenciais: CredenciaisCanal, filtro: FiltroAtendimentos, pagina: number, agora?: Date): Promise<ResultadoAtendimentos>;
  /** Nomes pelo id que aparece no atendimento (o do atendente é o `userId`, não o `id` do catálogo). Nunca o número do canal. */
  nomes(credenciais: CredenciaisCanal, recurso: 'atendentes' | 'canais'): Promise<ResultadoCatalogo>;
}

export interface Canal {
  readonly tipo: TipoCanal;
  entrada: CanalEntrada;
  saida: CanalSaida;
  acoes: CanalAcoes;
  catalogo: CanalCatalogo;
  atendimentos: CanalAtendimentos;
}

export interface CanalFactory {
  /** Strategy por tipo de canal: nunca `if` por tipo fora da Factory. Em MODO_DEMONSTRACAO devolve sempre o `simulado`. */
  obter(tipo: TipoCanal): Canal;
}

/** O que o canal `simulado` "enviou" ou "fez", para testes e para a demonstração. Contém texto: só em memória. */
export interface RegistroSimulado {
  tenantId: string;
  conversaId: string;
  tipo: 'mensagem' | 'transferencia' | 'conclusao';
  texto: string;
  equipeUppchannelId: string | null;
  em: Date;
}

export class ErroPayloadInvalido extends Error {
  constructor(mensagem = 'O evento recebido não tem o formato esperado.') {
    super(mensagem);
    this.name = 'ErroPayloadInvalido';
  }
}
