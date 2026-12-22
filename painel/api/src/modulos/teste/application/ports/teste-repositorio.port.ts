import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';

export interface NovoSnapshotTeste {
  agenteId: string;
  hash: string;
  config: unknown;
  promptCompilado: string;
  execucao: unknown;
}

export interface SnapshotTesteRegistro {
  id: string;
  tenantId: string;
  agenteId: string;
  hash: string;
  config: unknown;
  execucao: unknown;
}

export interface SessaoTesteRegistro {
  id: string;
  agenteId: string;
  usuarioId: string;
  snapshotId: string | null;
  /** Hash do snapshot da sessão (junção com `test_snapshots`). */
  hashDoSnapshot: string | null;
  /** Horário simulado da última mensagem (ISO) ou `null`. */
  horarioSimulado: string | null;
  contato: { nome: string; telefone: string };
}

/** Acesso a `test_snapshots` (imutável) e `test_sessions`. Toda consulta filtra por tenant. */
export interface TesteRepositorio {
  /** Idempotente por `(agente, hash)`: o mesmo hash reaproveita o snapshot existente (a tabela é imutável). */
  garantirSnapshot(ctx: ContextoAcesso, dados: NovoSnapshotTeste, t?: TransacaoCtx): Promise<SnapshotTesteRegistro>;
  obterSnapshot(ctx: ContextoAcesso, snapshotId: string, t?: TransacaoCtx): Promise<SnapshotTesteRegistro | null>;
  /** Sessão aberta (não encerrada) mais recente do usuário neste agente. */
  sessaoAberta(ctx: ContextoAcesso, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<SessaoTesteRegistro | null>;
  /** Sessão aberta com este id, do usuário e do agente; `null` se não existe, está encerrada ou é de outro. */
  obterSessaoAberta(ctx: ContextoAcesso, sessaoId: string, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<SessaoTesteRegistro | null>;
  /** A sessão nasce marcada como da equipe Upp quando quem testa é dela: é essa marca que separa as cotas. */
  criarSessao(ctx: ContextoAcesso, dados: { agenteId: string; usuarioId: string; snapshotId: string }, t?: TransacaoCtx): Promise<SessaoTesteRegistro>;
  /** Grava o horário simulado (ou `null`) e, se informado, o contato fictício da sessão. Só sessões da empresa do contexto. */
  atualizarSessao(
    ctx: ContextoAcesso,
    sessaoId: string,
    dados: { horarioSimulado: Date | null; contato?: { nome: string; telefone: string } },
    t?: TransacaoCtx,
  ): Promise<void>;
  /** Cota diária de mensagens de teste por empresa: a da equipe Upp, se quem testa é dela; senão, a do cliente (`settings.teste.cota_diaria_mensagens`); o padrão vale sem a linha. */
  cotaDiariaMensagens(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<number>;
  /** Cota diária de perguntas do "Testar base" por empresa: a da equipe Upp, se quem pergunta é dela; senão, a do cliente (`settings.teste.cota_diaria_perguntas_base`; o padrão vale sem a linha). */
  cotaDiariaPerguntasBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<number>;
  /** Encerra todas as sessões abertas do usuário neste agente. */
  encerrarSessoes(ctx: ContextoAcesso, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<string[]>;
}

export const TESTE_REPOSITORIO = Symbol('TesteRepositorio');
