export type ModoExecucao = 'producao' | 'teste';
export type CodigoFalha = 'limite_iteracoes' | 'tempo_esgotado' | 'teto_tokens' | 'erro_provedor' | 'erro_interno';

/** Entrada de `POST /v1/executar` em camelCase; o adaptador HTTP converte para o snake_case do contrato. */
export interface EntradaExecucao {
  tenantId: string;
  agenteId: string;
  /** agent_versions.id (produção) ou test_snapshots.id (teste). */
  snapshotId: string;
  modo: ModoExecucao;
  conversaId: string;
  mensagem: string;
  contato: { nome: string; telefone: string };
  /**
   * Id do contato no canal (`contact.id` do Uppchannel). O motor o usa como chave da memória quando o agente é "por contato" (manifesto
   * `memoria.modo`). Dado pessoal: nunca vai a log. Ausente/vazio = o motor usa a memória por sessão. O chat de teste não envia.
   */
  contatoId?: string;
  /** ISO 8601; só no teste (horário simulado). */
  agora?: string;
  /**
   * Dados ATUAIS da empresa, já formatados para o prompt (`AgentesApi.dadosEmpresaParaExecucao`). O motor troca os marcadores do prompt
   * compilado por eles a cada execução. Ausente = motor usa "sem dados" (nunca vai a log). `fuso` (IANA, opcional): o motor mostra a
   * data e a hora atuais nele; ausente = o fuso do manifesto. `nome` (opcional): entra na saudação e no encerramento no
   * lugar de `{{empresa}}`; ausente = "nossa empresa".
   */
  empresa?: { dados: string; publicoAlvo: string; fuso?: string; nome?: string };
  /** Tempo limite do manifesto (`tempo_limite_s`); o cliente HTTP usa esse valor + 5 s (+ 10 s quando há formatador). */
  tempoLimiteS: number;
  /** O manifesto tem segundo modelo de formatação: o motor ainda pode gastar até o prazo fixo dele depois da resposta. */
  comFormatador?: boolean;
}

/** Como a formatação se comportou: `desligada` (sem segundo modelo), `aplicada`, `ignorada` ou `falhou`; `motivo` é um código curto. */
export type StatusFormatacao = 'desligada' | 'aplicada' | 'ignorada' | 'falhou';
export interface ResultadoFormatacao {
  status: StatusFormatacao;
  motivo: string | null;
}

/** Limites do contrato (contrato/README.md): conferidos de novo no painel, mesmo que o motor já os tenha aplicado. */
export const MAX_PARTES = 6;
export const MAX_CARACTERES_PARTE = 4000;
/** Prazo fixo do formatador no motor, somado ao timeout do painel quando há formatador. */
export const PRAZO_FORMATADOR_S = 10;

export interface AcaoExecutada {
  acao: string;
  sucesso: boolean;
  simulada: boolean;
  detalhe: string;
  /** Só em transferir/concluir com sucesso: a despedida que o agente escreveu (texto cru do modelo; quem mostra limpa de novo). */
  despedida?: string | null;
  /**
   * Só em transferir/concluir que falhou DEPOIS de a despedida ter saído para o contato (o gateway sabe; o motor também presume quando não teve
   * resposta do gateway). Quem decide o que enviar fica em silêncio e não grava o encerramento: o atendimento segue aberto.
   */
  despedidaEnviada?: boolean;
}

export interface FonteUsada {
  tipo: 'documento' | 'link' | 'faq';
  nome: string;
  revisao: number;
}

export interface ConsumoExecucao {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  /** Parte de `tokensEntrada` que o provedor leu do cache de prefixo (medição; já está dentro do total). */
  tokensEntradaCache: number;
  chamadasModelo: number;
  duracaoMs: number;
}

export interface DetalhesTeste {
  /** `cortado: true` (só aparece no item cortado): o motor já mascarou o telefone e cortou o item em 8.000 caracteres. */
  ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown; cortado?: true }>;
  trechos: Array<{ fonte: string; texto: string; cortado?: true }>;
}

/** Saída do motor, já convertida para camelCase e validada contra o contrato. */
export interface SaidaMotor {
  status: 'ok' | 'falha';
  resposta: string;
  acoes: AcaoExecutada[];
  fontes: FonteUsada[];
  consumo: ConsumoExecucao;
  codigoFalha: CodigoFalha | null;
  demonstracao: boolean;
  /**
   * Ferramentas (argumentos e resultado) e trechos da base usados. Vem nos dois modos (desde 15/12/2026): no teste só a Upp vê; em
   * produção vai cifrado para o rastro (`execution_traces`). `null` = sem detalhes (o rastro sai sem ferramentas e trechos).
   */
  detalhes: DetalhesTeste | null;
  /**
   * Mensagens a enviar, em ordem, quando a formatação foi aplicada E a saída conferiu com os limites do contrato; senão `null`/ausente
   * e vale `resposta` em uma mensagem só (plano B).
   */
  mensagens?: string[] | null;
  /** O que o motor informou sobre a formatação; `null`/ausente = o motor não informou de forma legível (nunca derruba a resposta). */
  formatacao?: ResultadoFormatacao | null;
}

/**
 * Como o atendimento terminou, derivado de `acoes` (regra única, para o módulo `atendimento` não reimplementar):
 * - `transferido`: `transferir_atendimento` com sucesso.
 * - `concluido`: `concluir_atendimento` com sucesso.
 * - `nao_confirmado`: ação de encerramento com `sucesso = false` e detalhe "não confirmada" (o gateway não
 *   respondeu a tempo). Pode ou não ter acontecido: NÃO transferir de novo às cegas.
 * - `falhou_apos_despedida`: ação de encerramento que falhou DEPOIS de a despedida ter sido entregue ao contato. O atendimento continua aberto,
 *   mas o contato não pode ficar sabendo da falha: nada é enviado (nem a mensagem de problemas). Tem prioridade sobre `nao_confirmado`.
 * - `null`: nenhuma ação de encerramento.
 */
export type EncerramentoExecucao = 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida';

export interface SaidaExecucao extends SaidaMotor {
  encerramento: EncerramentoExecucao | null;
  /**
   * Id da requisição enviado ao motor e gravado em `token_audits` e `action_logs` (gerado aqui, com sufixo aleatório: não dá para
   * recalcular fora). O rastro do atendimento usa este valor para ligar as três tabelas. Opcional só para os fakes de teste.
   */
  requestId?: string;
}

/** Nome usado nas conversas do Lote 3: o resultado tipado de `ExecucaoApi.executar`. */
export type ResultadoExecucao = SaidaExecucao;

export interface SaudeMotor {
  disponivel: boolean;
  /** `producao` ou `demonstracao`, quando o motor respondeu. */
  modo: string | null;
  detalhe: string;
}
