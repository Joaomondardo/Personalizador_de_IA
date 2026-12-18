import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { type EventoDominio, EVENTO_SESSAO_INVALIDADA } from '../../../../compartilhado/domain/evento';
import { EVENTO_TENANT_ACESSO_ALTERADO } from '../../../empresas/domain/eventos/tenant-acesso-alterado';
import type { TempoRealApi } from '../../application/api/tempo-real.api';
import type { ConexaoSse, HubTempoReal } from '../../application/ports/hub-tempo-real.port';
import { deveEntregar, formatarSse } from '../../domain/entrega';

const MAXIMO_POR_SESSAO = 5;
/** setTimeout aceita no máximo 2^31-1 ms; o cookie dura 8 h, mas a proteção vale para qualquer valor. */
const MAXIMO_TIMER_MS = 2_147_483_647;

/**
 * Mantém as conexões SSE abertas e entrega os eventos pós-commit filtrados por tenant e usuário.
 * A conexão não sobrevive à sessão: fecha na expiração do cookie, quando as sessões da conta são
 * invalidadas (`sessao.invalidada`: encerrar sessões da conta) e quando a empresa perde o acesso.
 */
@Injectable()
export class HubSse implements TempoRealApi, HubTempoReal {
  private readonly conexoes = new Set<ConexaoSse>();
  private readonly temporizadores = new Map<ConexaoSse, NodeJS.Timeout>();
  private proximoId = 1;

  /** Devolve a função que remove a conexão, ou `null` se o usuário já tem conexões demais. */
  registrar(conexao: ConexaoSse): (() => void) | null {
    // Sem identificação de sessão, cai no ator (comportamento conservador).
    const chave = (c: ConexaoSse): string => c.sessaoId ?? `ator:${c.tenantId}:${c.usuarioId}`;
    const daSessao = [...this.conexoes].filter((c) => chave(c) === chave(conexao));
    if (daSessao.length >= MAXIMO_POR_SESSAO) return null;
    this.conexoes.add(conexao);
    if (conexao.expiraEmMs !== undefined) {
      const restante = Math.max(0, conexao.expiraEmMs - Date.now());
      const t = setTimeout(() => this.fechar(conexao), Math.min(restante, MAXIMO_TIMER_MS));
      t.unref();
      this.temporizadores.set(conexao, t);
    }
    return () => this.remover(conexao);
  }

  conexoesAbertas(): number {
    return this.conexoes.size;
  }

  @OnEvent('**')
  aoReceberEvento(evento: EventoDominio): void {
    if (!evento || typeof evento.nome !== 'string') return;
    if (evento.nome === EVENTO_SESSAO_INVALIDADA) {
      // Sessões encerradas por conta (`tenantId`) ou de um ator específico (`usuarioId`).
      const { usuarioId, tenantId } = evento.dados;
      for (const c of [...this.conexoes]) {
        if ((tenantId !== undefined && c.tenantId === tenantId) || (usuarioId !== undefined && c.usuarioId === usuarioId)) this.fechar(c);
      }
      return;
    }
    if (evento.nome === EVENTO_TENANT_ACESSO_ALTERADO) {
      // Empresa que perdeu o acesso: derruba as conexões dela (quem ainda vale reconecta e é revalidado).
      if (evento.dados.acessoHabilitado === false && evento.tenantId) {
        for (const c of [...this.conexoes]) if (c.tenantId === evento.tenantId) this.fechar(c);
      }
      return;
    }
    for (const conexao of this.conexoes) {
      if (!deveEntregar(evento, conexao)) continue;
      try {
        conexao.escrever(formatarSse(this.proximoId++, evento.nome, evento.dados));
      } catch {
        this.remover(conexao);
      }
    }
  }

  private fechar(conexao: ConexaoSse): void {
    this.remover(conexao);
    try {
      conexao.encerrar?.();
    } catch {
      /* já fechada */
    }
  }

  private remover(conexao: ConexaoSse): void {
    this.conexoes.delete(conexao);
    const t = this.temporizadores.get(conexao);
    if (t) clearTimeout(t);
    this.temporizadores.delete(conexao);
  }
}
