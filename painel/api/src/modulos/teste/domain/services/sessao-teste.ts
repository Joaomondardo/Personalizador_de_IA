export type AvisoSessao = 'rascunho_mudou' | 'conversa_indisponivel' | null;

export interface EntradaDecisaoSessao {
  /** Sessão candidata: a informada pelo front ou a aberta do usuário neste agente; `null` se não há. */
  sessaoExiste: boolean;
  /** Hash do snapshot com que a sessão foi aberta. */
  hashDaSessao: string | null;
  hashAtual: string;
  /** O front pediu uma conversa específica. */
  conversaInformada: boolean;
}

export type DecisaoSessao = { acao: 'reutilizar' } | { acao: 'nova'; aviso: AvisoSessao };

/**
 * A memória do agente nunca mistura versões diferentes do rascunho: se o hash mudou desde o snapshot da sessão,
 * a conversa recomeça (novo snapshot, nova sessão) e o usuário é avisado.
 */
export function decidirSessao(e: EntradaDecisaoSessao): DecisaoSessao {
  if (!e.sessaoExiste) {
    return { acao: 'nova', aviso: e.conversaInformada ? 'conversa_indisponivel' : null };
  }
  if (e.hashDaSessao !== e.hashAtual) return { acao: 'nova', aviso: 'rascunho_mudou' };
  return { acao: 'reutilizar' };
}
