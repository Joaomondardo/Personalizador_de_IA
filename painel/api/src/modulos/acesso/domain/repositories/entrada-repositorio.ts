import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/** Anti-replay do link assinado: o hash do nonce só entra uma vez. */
export interface EntradaRepositorio {
  /** `true` se o nonce era novo; `false` se já tinha sido usado. Descarta, de passagem, os nonces vencidos. */
  registrarNonce(ctx: ContextoAcesso, dados: { tenantId: string; nonceHash: string; expiraEm: Date }): Promise<boolean>;
}

export const ENTRADA_REPOSITORIO = Symbol('ENTRADA_REPOSITORIO');
