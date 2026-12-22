// Tipos do chat de teste (spec 4.3). Os formatos de saída seguem o contrato fixo do painel-web.

export type PapelMensagemTeste = 'usuario' | 'agente' | 'sistema';

export interface AcaoTeste {
  acao: string;
  sucesso: boolean;
  simulada: boolean;
  detalhe: string;
}

/**
 * `baseNome` não tem origem no motor (a fonte traz só tipo, nome e revisão) e `teste` não depende de `conhecimento`:
 * leva o tipo da fonte em linguagem simples (Documento, Link, FAQ). `trecho` fica vazio fora do painel da Upp.
 */
export interface FonteTeste {
  baseNome: string;
  titulo: string;
  trecho: string;
}

/** Só a Upp recebe (spec 4.3, "Ver detalhes"). O serializador remove para os demais papéis. */
export interface DetalhesUpp {
  ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown }>;
  trechos: Array<{ fonte: string; texto: string }>;
  duracaoMs: number;
}

export interface MensagemTeste {
  id: string;
  papel: PapelMensagemTeste;
  texto: string;
  criadoEm: string;
  status?: 'ok' | 'falha';
  acoes?: AcaoTeste[];
  fontes?: FonteTeste[];
  detalhes?: DetalhesUpp;
}

export interface PendenciaTeste {
  etapa: string;
  campo: string;
  mensagem: string;
  bloqueante: boolean;
}

export interface EstadoTeste {
  conversaId: string | null;
  hashRascunho: string;
  hashDaSessao: string | null;
  desatualizada: boolean;
  testeValido: boolean;
  mensagens: MensagemTeste[];
  pendencias: PendenciaTeste[];
  /** Horário simulado da última mensagem da sessão (ISO) ou `null` (vale o relógio real). */
  agoraSimulado: string | null;
  contatoTeste: ContatoTeste;
}

/** Contato fictício do chat de teste (spec 4.3): é o que `consultar_contato` devolve. Nunca vai a log. */
export interface ContatoTeste {
  nome: string;
  telefone: string;
}

export interface EntradaTeste {
  mensagem: string;
  /** Sem `conversaId`, usa a sessão aberta do usuário neste agente ou abre uma nova (memória limpa). */
  conversaId?: string;
  /**
   * Horário simulado ("Testar como se fosse…", spec 4.3): vai ao motor como `agora` (habilidade de datas). Só no teste.
   */
  agoraSimulado?: Date;
  /** Substitui o contato fictício fixo (e fica na sessão para as próximas mensagens). */
  contatoTeste?: ContatoTeste;
}

export interface ConsumoTeste {
  tokensEntrada: number;
  tokensSaida: number;
  /** Parte de `tokensEntrada` lida do cache de prefixo do provedor (para medir o desconto). 0 sem leitura de cache. */
  tokensEntradaCache: number;
  chamadasModelo: number;
  /** Só a Upp recebe (o serializador remove para os demais papéis). */
  modelo?: string;
}

/**
 * `desligada`: o agente não tem segundo modelo no manifesto. `aplicada`: a resposta veio em várias mensagens.
 * `ignorada`: havia formatador, mas a resposta saiu em uma mensagem só (`motivo` é um código curto). `falhou`: o formatador falhou
 * e a resposta original foi enviada inteira.
 */
export type StatusFormatacao = 'desligada' | 'aplicada' | 'ignorada' | 'falhou';

export interface FormatacaoTeste {
  status: StatusFormatacao;
  motivo: string | null;
}

export interface ResultadoMensagemTeste {
  conversaId: string;
  mensagemUsuario: MensagemTeste;
  /** A primeira das `mensagensAgente` (compatibilidade). */
  mensagemAgente: MensagemTeste;
  /** Todas as bolhas da resposta, em ordem. Sem formatação aplicada, é só `[mensagemAgente]`. */
  mensagensAgente: MensagemTeste[];
  /** Como a formatação da mensagem se comportou nesta resposta (a tela avisa quando não foi aplicada). */
  formatacao: FormatacaoTeste;
  status: 'ok' | 'falha';
  codigoFalha: string | null;
  mensagemFalha: string | null;
  encerramento: 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida' | null;
  consumo: ConsumoTeste;
  demonstracao: boolean;
  testeValido: boolean;
  hashRascunho: string;
}

export interface SessaoTeste {
  conversaId: null;
}

/** Contato fictício fixo do chat de teste (usado por `consultar_contato`). */
export const CONTATO_DE_TESTE: Readonly<ContatoTeste> = { nome: 'Contato de teste', telefone: '+55 11 90000-0000' };

/** Chats de teste executando ao mesmo tempo por empresa, por processo (SEC-01). Acima disso: 429 TESTES_SIMULTANEOS. */
export const LIMITE_TESTES_SIMULTANEOS = 2;
/** Mensagens de teste por empresa por dia quando `settings.teste.cota_diaria_mensagens` não existe (SEC-04). */
export const COTA_DIARIA_PADRAO = 200;
/** Cota própria da equipe Upp, por empresa e por dia (P9, João, 21/12). Não muda com `settings`. */
export const COTA_DIARIA_UPP = 200;
export const CHAVE_COTA_DIARIA = 'teste.cota_diaria_mensagens';

export const AVISO_RASCUNHO_MUDOU = 'O rascunho mudou. O teste recomeçou com a versão atual.';
export const AVISO_CONVERSA_INDISPONIVEL = 'A conversa anterior não está mais disponível. O teste recomeçou.';
