import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { DadosEmpresa, RascunhoEmpresa, VersaoEmpresa } from '../dados-empresa';

export interface AutorRascunho {
  id: string | null;
  nome: string;
}

export type NovaVersaoEmpresa = Omit<VersaoEmpresa, 'id' | 'criadoEm'>;

/** Rascunho e versões dos dados da empresa (DEV-364). Sob RLS: o cliente só alcança a própria empresa. */
export interface DadosEmpresaRepositorio {
  /** Com `bloquear`, `SELECT ... FOR UPDATE` na linha do rascunho (serializa gravação, publicação, restauração e descarte). */
  obterRascunho(ctx: ContextoAcesso, tenantId: string, opcoes?: { bloquear?: boolean }, t?: TransacaoCtx): Promise<RascunhoEmpresa | null>;
  /** Cria o rascunho (revisão 0) se a empresa ainda não tiver um. Não mexe no que já existe. */
  criarRascunhoSeFaltar(ctx: ContextoAcesso, tenantId: string, dados: DadosEmpresa, t?: TransacaoCtx): Promise<void>;
  /**
   * Grava os seis campos se a revisão atual ainda for `revisaoBase` (sobe 1 e recalcula o hash). `null` quando a revisão mudou ou o
   * rascunho não é visível neste contexto: nada foi gravado.
   */
  gravarRascunho(ctx: ContextoAcesso, tenantId: string, dados: DadosEmpresa, revisaoBase: number, autor: AutorRascunho, t?: TransacaoCtx): Promise<RascunhoEmpresa | null>;
  ultimaVersao(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<VersaoEmpresa | null>;
  /** Da mais nova para a mais antiga, sem paginação. */
  listarVersoes(ctx: ContextoAcesso, tenantId: string): Promise<VersaoEmpresa[]>;
  obterVersao(ctx: ContextoAcesso, tenantId: string, numero: number, t?: TransacaoCtx): Promise<VersaoEmpresa | null>;
  criarVersao(ctx: ContextoAcesso, nova: NovaVersaoEmpresa, t?: TransacaoCtx): Promise<VersaoEmpresa>;
}

export const DADOS_EMPRESA_REPOSITORIO = Symbol('DADOS_EMPRESA_REPOSITORIO');
