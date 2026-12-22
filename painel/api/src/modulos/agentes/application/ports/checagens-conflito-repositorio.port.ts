import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { MotivoNaoRodou, RespostaChecada } from '../../domain/services/checagem-conflito';

export type SituacaoChecagem = 'SEM_CONFLITO' | 'COM_CONFLITO' | 'NAO_RODOU';

export interface ChecagemRegistro {
  id: string;
  tenantId: string;
  agentId: string;
  assinatura: string;
  rascunhoHash: string;
  situacao: SituacaoChecagem;
  motivoNaoRodou: MotivoNaoRodou | null;
  modo: 'REAL' | 'DEMONSTRACAO';
  modelo: string;
  versaoInstrucao: number;
  /** A frase da IA fica aqui (sob RLS) e nunca na auditoria nem no log. */
  resultado: RespostaChecada | null;
  tokensEntrada: number;
  tokensSaida: number;
  duracaoMs: number;
  provedorId: string | null;
  confirmadoPorId: string | null;
  confirmadoPorNome: string | null;
  confirmadoPorPapel: string | null;
  confirmadoEm: Date | null;
  versaoId: string | null;
  criadoEm: Date;
}

export type NovaChecagem = Omit<ChecagemRegistro, 'id' | 'tenantId' | 'confirmadoPorId' | 'confirmadoPorNome' | 'confirmadoPorPapel' | 'confirmadoEm' | 'versaoId' | 'criadoEm'>;

export interface ConfirmacaoChecagem {
  porId: string;
  porNome: string;
  porPapel: string;
}

export interface ChecagensConflitoRepositorio {
  obter(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<ChecagemRegistro | null>;
  /** A checagem que rodou (não `NAO_RODOU`) deste agente com esta assinatura, se ainda existe. */
  buscarFinal(ctx: ContextoAcesso, agenteId: string, assinatura: string, t?: TransacaoCtx): Promise<ChecagemRegistro | null>;
  /**
   * Grava a checagem. Duas checagens iguais ao mesmo tempo viram uma só (índice único parcial): devolve a que ficou.
   */
  registrar(ctx: ContextoAcesso, nova: NovaChecagem, t?: TransacaoCtx): Promise<ChecagemRegistro>;
  /** Liga a checagem à versão criada e, se alguém publicou mesmo assim, grava quem. Não mexe em nenhuma coluna de entrada. */
  definirVersao(ctx: ContextoAcesso, id: string, versaoId: string, confirmacao: ConfirmacaoChecagem | null, t?: TransacaoCtx): Promise<void>;
}

export const CHECAGENS_CONFLITO_REPOSITORIO = Symbol('CHECAGENS_CONFLITO_REPOSITORIO');
