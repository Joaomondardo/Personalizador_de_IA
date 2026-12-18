/** Motivo da falha em linguagem simples, para o usuário do chat de teste (spec 4.3). Sem travessão. */
const MOTIVOS: Record<string, string> = {
  tempo_esgotado: 'O agente demorou demais para responder.',
  limite_iteracoes: 'O agente fez tentativas demais sem chegar a uma resposta.',
  teto_tokens: 'A resposta passou do limite de uso configurado para o agente.',
  erro_provedor: 'O provedor de IA não respondeu como esperado. Confira a chave e o modelo do agente.',
  erro_interno: 'Aconteceu um problema interno ao executar o agente. Tente novamente em instantes.',
};

const MOTIVO_PADRAO = 'O agente não conseguiu responder desta vez.';

export function mensagemDeFalha(codigo: string | null): string {
  return (codigo && MOTIVOS[codigo]) || MOTIVO_PADRAO;
}

export interface SaidaParaValidar {
  status: 'ok' | 'falha';
  resposta: string;
  encerramento: 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida' | null;
  /** O motor respondeu em modo demonstração (sem modelo real). */
  demonstracao?: boolean;
}

/**
 * O teste só vale quando o agente respondeu de verdade: `status ok` com resposta não vazia, ou encerramento
 * por ação simulada (transferir ou concluir). Falha de execução e ação não confirmada NÃO validam.
 * Resposta de demonstração só valida onde a demonstração é permitida (`aceitarDemonstracao`): em produção, um
 * motor em demonstração (ou um provedor `demonstracao` no snapshot) não pode liberar a publicação (INF-1).
 */
export function execucaoValida(s: SaidaParaValidar, opcoes: { aceitarDemonstracao: boolean } = { aceitarDemonstracao: true }): boolean {
  if (s.status !== 'ok') return false;
  if (s.demonstracao && !opcoes.aceitarDemonstracao) return false;
  if (s.resposta.trim().length > 0) return true;
  return s.encerramento === 'transferido' || s.encerramento === 'concluido';
}

/** Quando o teste encerra o atendimento e o agente não escreveu despedida, a bolha só avisa (sem assinatura). */
export const MENSAGEM_ENCERRADO_SEM_DESPEDIDA = 'O agente encerrou o atendimento sem enviar mensagem de despedida.';
const MAXIMO_DESPEDIDA_TESTE = 300;

/** A despedida do encerramento simulado (texto do próprio agente, no chat como mensagem dele): sem espaços sobrando e no limite do gateway. */
export function despedidaDoEncerramento(acoes: ReadonlyArray<{ acao: string; sucesso: boolean; despedida?: string | null }>): string | null {
  const a = acoes.find((x) => x.sucesso && (x.acao === 'transferir_atendimento' || x.acao === 'concluir_atendimento') && typeof x.despedida === 'string');
  const texto = a?.despedida?.replace(/\s+/g, ' ').trim() ?? '';
  return texto ? Array.from(texto).slice(0, MAXIMO_DESPEDIDA_TESTE).join('') : null;
}
