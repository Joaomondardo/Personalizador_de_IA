import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { StatusFalha } from '../../domain/falha-mensagem';

/** Uma falha guardada, SEM o texto: o texto cifrado só sai do repositório em `iniciarReprocesso`. */
export interface FalhaRegistro {
  id: string;
  agenteId: string;
  canalTipo: string;
  conversaId: string;
  mensagemId: string;
  versaoId: string;
  codigo: string;
  status: StatusFalha;
  tentativasReprocesso: number;
  criadoEm: Date;
  expiraEm: Date;
}

export interface NovaFalha {
  tenantId: string;
  agenteId: string;
  canalTipo: string;
  conversaId: string;
  mensagemId: string;
  versaoId: string;
  codigo: string;
  /** Já cifrado. */
  payloadCifrado: string;
  /** Só vale na primeira gravação; num reprocesso que falha de novo vale o prazo original. */
  expiraEm: Date;
  /** `true` no job de reprocesso: a falha existente (em REPROCESSANDO) volta a PENDENTE com o texto. */
  reprocesso: boolean;
}

export interface FiltroFalhas {
  agenteId?: string;
  status?: StatusFalha;
  limite: number;
  cursor?: string;
}

export interface PaginaFalhas {
  itens: FalhaRegistro[];
  proximoCursor: string | null;
}

/** Toda operação filtra por `ctx.tenantId` (a conta Upp roda em escopo global e o RLS sozinho não a limita). */
export interface FalhasRepositorio {
  /**
   * Idempotente: a mesma mensagem (empresa, agente, canal, id) nunca cria duas linhas. Com `reprocesso`, atualiza a linha que está
   * em REPROCESSANDO (volta a PENDENTE com o texto, se ainda não venceu; senão vira EXPIRADA sem texto). Nunca revive DESCARTADA nem EXPIRADA.
   */
  registrar(ctx: ContextoAcesso, falha: NovaFalha): Promise<void>;
  /** REPROCESSANDO vira REPROCESSADA (o reprocesso terminou sem voltar a falhar). */
  concluirReprocesso(ctx: ContextoAcesso, agenteId: string, canalTipo: string, mensagemId: string): Promise<void>;
  listar(ctx: ContextoAcesso, filtro: FiltroFalhas, t?: TransacaoCtx): Promise<PaginaFalhas>;
  obter(ctx: ContextoAcesso, falhaId: string, t?: TransacaoCtx): Promise<FalhaRegistro | null>;
  /**
   * Transição atômica PENDENTE (não vencida) para REPROCESSANDO, que apaga o texto e conta a tentativa: um único vencedor entre
   * pedidos simultâneos. Devolve a falha e o texto cifrado que havia; `null` se nada mudou (outro pedido venceu, tratada ou vencida).
   */
  iniciarReprocesso(ctx: ContextoAcesso, falhaId: string, autorId: string | null, t: TransacaoCtx): Promise<{ falha: FalhaRegistro; payloadCifrado: string | null } | null>;
  /** PENDENTE (não vencida) vira DESCARTADA e o texto é apagado. `null` se nada mudou. */
  descartar(ctx: ContextoAcesso, falhaId: string, t: TransacaoCtx): Promise<FalhaRegistro | null>;
  /** Apaga o texto das falhas vencidas e as marca EXPIRADA; também encerra como EXPIRADA a que ficou em REPROCESSANDO (job FALHOU/CANCELADO) passada a folga do prazo. Com `ctx` de empresa, só dela; em escopo global, de todas. Devolve quantas. */
  expirarVencidas(ctx: ContextoAcesso): Promise<number>;
}

export const FALHAS_REPOSITORIO = Symbol('FalhasRepositorio');
