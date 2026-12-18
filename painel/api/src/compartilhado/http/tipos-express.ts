import type { ContextoAcesso } from '../domain/contexto-acesso';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Preenchido pelo GuardaSessao (usuário) ou GuardaServico (/internal). */
      ctx?: ContextoAcesso;
      requestId?: string;
      /** Expiração do cookie de sessão (ms), preenchida pelo GuardaSessao. O SSE fecha nesse horário. */
      sessaoExpiraEmMs?: number;
      /** Emissão do cookie (ms): com a conta e o ator identifica a sessão (uma entrada por link = uma sessão). */
      sessaoEmitidaEmMs?: number;
      /** Entrada com assinatura verificada (claim `ass`), preenchida pelo GuardaSessao. */
      sessaoAssinada?: boolean;
      /** Pessoa do UppChannel que abriu a sessão (dado do cookie, só para exibição). */
      pessoaSessao?: { id?: string; nome?: string } | null;
    }
  }
}

export {};
