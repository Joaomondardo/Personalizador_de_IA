import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { PRAZO_CONVERSA_ENCERRADA_MS } from '../domain/atendimento';
import { GuardaConversaEncerrada } from '../application/services/guarda-conversa-encerrada';
import type { ChaveConversaEncerrada, ConversasEncerradasRepositorio } from '../application/ports/conversas-encerradas-repositorio.port';

/** Repositório em memória da guarda de conversa encerrada (mesma regra do SQL: uma linha por empresa, agente, canal e conversa). */
export class ConversasEncerradasMemoria implements ConversasEncerradasRepositorio {
  readonly linhas = new Map<string, { motivo: string; encerradaEm: Date }>();
  agora = () => new Date();
  private chave(ctx: ContextoAcesso, c: ChaveConversaEncerrada) {
    return `${ctx.tenantId}|${c.agenteId}|${c.canalTipo}|${c.conversaId}`;
  }
  async registrar(ctx: ContextoAcesso, c: ChaveConversaEncerrada, motivo: string) {
    this.linhas.set(this.chave(ctx, c), { motivo, encerradaEm: this.agora() });
  }
  async encerradaDesde(ctx: ContextoAcesso, c: ChaveConversaEncerrada, desde: Date) {
    const l = this.linhas.get(this.chave(ctx, c));
    return !!l && l.encerradaEm > desde;
  }
  async apagarAnterioresA(_ctx: ContextoAcesso, antesDe: Date) {
    let n = 0;
    for (const [k, l] of this.linhas) if (l.encerradaEm <= antesDe) (this.linhas.delete(k), n++);
    return n;
  }
}

/** Guarda real sobre o repositório em memória (o prazo de 24 h é o de produção). */
export const guardaEmMemoria = (repo = new ConversasEncerradasMemoria()) => ({ guarda: new GuardaConversaEncerrada(repo), repo, prazoMs: PRAZO_CONVERSA_ENCERRADA_MS });
