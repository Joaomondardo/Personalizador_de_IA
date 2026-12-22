import type { OrigemDaAlteracao } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { StatusAgente } from '../../domain/agente';
import type { ConfigAgente, ManifestoExecucao } from '../../domain/config-agente';
import type { VinculoBaseAgente } from '../../domain/hash';
import type { AgenteRegistro, MotivoRevisaoRascunho, RevisaoRascunhoRegistro, VersaoRegistro } from '../../domain/registros';

export const AGENTES_REPOSITORIO = Symbol('AGENTES_REPOSITORIO');

export interface NovoAgente {
  profileId: string;
  nome: string;
  rascunho: ConfigAgente;
  rascunhoHash: string;
  criadoPorId: string;
}

export interface AtualizacaoRascunho {
  rascunho?: ConfigAgente;
  rascunhoHash: string;
  nome?: string;
  rascunhoOrigemVersaoId?: string | null;
  testeHash?: null;
  avisoBase?: string | null;
}

export interface FiltroListaAgentes {
  busca?: string;
  /** `ATIVOS` (padrão): não arquivados. */
  estado: 'ATIVOS' | 'RASCUNHO' | 'PUBLICADO' | 'ARQUIVADO' | 'TODOS';
  pagina: number;
  porPagina: number;
}

export interface LinhaListaAgente {
  agente: AgenteRegistro;
  versao: { numero: number; criadoEm: Date; autorNome: string; rascunhoHash: string | null } | null;
}

export interface NovaRevisaoRascunho {
  config: unknown;
  motivo: MotivoRevisaoRascunho;
  restauradaVersaoId?: string | null;
  autorId: string;
  autorNome: string;
}

/** `origem`: de que lado veio a revisão (cliente ou equipe Upp). */
export interface FiltroRevisaoRascunho {
  origem?: OrigemDaAlteracao;
  motivo?: MotivoRevisaoRascunho;
}

export interface NovaVersao {
  numero: number;
  config: unknown;
  promptCompilado: string;
  execucao: ManifestoExecucao;
  hash: string;
  nota: string;
  origem: string;
  origemVersaoId?: string | null;
  autorId: string;
  autorNome: string;
}

export interface ResumoVersao {
  id: string;
  numero: number;
  autorNome: string;
  criadoEm: Date;
  nota: string;
  origem: string;
  hash: string;
  /** Alguém publicou esta versão mesmo com o aviso de regras em conflito (marca em `config.meta`, DEV-364). */
  publicadaComConflito?: boolean;
}

/**
 * Persistência do módulo `agentes`. Toda operação filtra por `ctx.tenantId`. Os métodos marcados com
 * `t` obrigatório rodam sob lock e só fazem sentido dentro de uma transação aberta pelo use case.
 */
/** Como um agente usa uma base: a revisão fixada no rascunho e a da versão publicada vigente. `null` = sem a base ali. */
export interface UsoDaBase {
  agenteId: string;
  nome: string;
  profileId: string;
  status: StatusAgente;
  versaoPublicadaId: string | null;
  revisaoNoRascunho: string | null;
  revisaoPublicada: string | null;
}

export interface AgentesRepositorio {
  criar(ctx: ContextoAcesso, dados: NovoAgente, t: TransacaoCtx): Promise<AgenteRegistro>;
  /** Com `bloquear`, `SELECT ... FOR UPDATE` na linha do agente (serializa edição e publicação). */
  obter(ctx: ContextoAcesso, agenteId: string, opcoes: { bloquear?: boolean }, t?: TransacaoCtx): Promise<AgenteRegistro | null>;
  listar(ctx: ContextoAcesso, filtro: FiltroListaAgentes, t?: TransacaoCtx): Promise<{ itens: LinhaListaAgente[]; total: number }>;
  atualizarRascunho(ctx: ContextoAcesso, agenteId: string, dados: AtualizacaoRascunho, t: TransacaoCtx): Promise<void>;
  definirAvisoBase(ctx: ContextoAcesso, agenteId: string, aviso: string | null, t: TransacaoCtx): Promise<void>;
  definirStatus(
    ctx: ContextoAcesso,
    agenteId: string,
    dados: { status: StatusAgente; arquivadoEm: Date | null },
    t: TransacaoCtx,
  ): Promise<void>;
  /** Grava (ou rotaciona) o webhook do agente. Só os campos informados mudam. */
  gravarWebhook(
    ctx: ContextoAcesso,
    agenteId: string,
    dados: { webhookId?: string; webhookGeradoEm?: Date; canalTipo?: string },
    t: TransacaoCtx,
  ): Promise<void>;
  limparWebhook(ctx: ContextoAcesso, agenteId: string, t: TransacaoCtx): Promise<void>;
  /** Agentes não arquivados da empresa do contexto, para a tela de webhooks da Upp. */
  listarComWebhook(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<AgenteRegistro[]>;
  /** Grava a identidade de comportamento do teste em `teste_hash` (o nome da coluna ficou). */
  registrarTeste(ctx: ContextoAcesso, agenteId: string, identidade: string, t: TransacaoCtx): Promise<void>;

  obterVinculos(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<VinculoBaseAgente[]>;
  substituirVinculos(ctx: ContextoAcesso, agenteId: string, vinculos: VinculoBaseAgente[], t: TransacaoCtx): Promise<void>;
  /** Agentes não arquivados do tenant que têm a base vinculada. */
  agentesDaBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<Array<{ agenteId: string; nome: string }>>;

  /** Todos os agentes do tenant (arquivados também), por nome, com o uso que cada um faz da base no rascunho e na versão publicada. */
  usoDaBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<UsoDaBase[]>;

  /** Quantos agentes não arquivados usam cada base, no rascunho ou na versão publicada vigente (cada agente conta uma vez). Base sem agente não vem. */
  contarAgentesPorBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<Array<{ baseId: string; agentes: number }>>;

  /** Trava (`FOR UPDATE`) as linhas dos agentes do tenant, em ordem fixa: vincular e publicar esperam quem corta ou descarta a cópia dos produtos. */
  travarAgentes(ctx: ContextoAcesso, t: TransacaoCtx): Promise<void>;

  inserirRevisaoRascunho(ctx: ContextoAcesso, agenteId: string, dados: NovaRevisaoRascunho, t: TransacaoCtx): Promise<void>;
  contarRevisoesRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<number>;
  /** A revisão mais nova do rascunho que atende ao filtro; `null` se não há. */
  ultimaRevisaoRascunho(ctx: ContextoAcesso, agenteId: string, filtro: FiltroRevisaoRascunho, t?: TransacaoCtx): Promise<Pick<RevisaoRascunhoRegistro, 'autorNome' | 'criadoEm'> | null>;
  listarRevisoesRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<RevisaoRascunhoRegistro[]>;

  proximoNumeroVersao(ctx: ContextoAcesso, agenteId: string, t: TransacaoCtx): Promise<number>;
  criarVersao(ctx: ContextoAcesso, agenteId: string, dados: NovaVersao, t: TransacaoCtx): Promise<VersaoRegistro>;
  definirVersaoPublicada(ctx: ContextoAcesso, agenteId: string, versaoId: string, t: TransacaoCtx): Promise<void>;
  obterVersaoPorNumero(ctx: ContextoAcesso, agenteId: string, numero: number, t?: TransacaoCtx): Promise<VersaoRegistro | null>;
  obterVersaoPorId(ctx: ContextoAcesso, versaoId: string, t?: TransacaoCtx): Promise<VersaoRegistro | null>;
  listarVersoes(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<ResumoVersao[]>;

  /** Webhook público: agente pelo endereço (uuid), sem filtro de empresa. Só em escopo global de sistema. */
  obterPorWebhook(ctx: ContextoAcesso, webhookId: string, t?: TransacaoCtx): Promise<AgenteRegistro | null>;
  /** Provedor referenciado por rascunho de agente não arquivado ou por versão publicada vigente (da empresa do contexto; em escopo global, todas). */
  provedorEmUso(ctx: ContextoAcesso, provedorId: string): Promise<boolean>;
}

/** `settings.motor.tempo_limite_s`: tabela global lida só para montar o manifesto. */
export interface ConfiguracaoMotor {
  tempoLimiteS(ctx: ContextoAcesso): Promise<number>;
}
export const CONFIGURACAO_MOTOR = Symbol('CONFIGURACAO_MOTOR');
