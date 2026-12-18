import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { DefinicaoPerfil, PerfilCompleto } from '../../domain/perfil';

export interface DisponibilidadePerfil {
  todasEmpresas: boolean;
  tenantIds: string[];
}

export interface PerfisRepositorio {
  /** Todos os perfis, ativos ou não, sem filtro de empresa (visão da Upp). */
  listarTodos(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<PerfilCompleto[]>;
  /** Catálogo do cliente: perfis ativos, PUBLICADOS no catálogo e disponibilizados à empresa do contexto (`todasEmpresas` ou vínculo). */
  listarDisponiveis(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<PerfilCompleto[]>;
  /** Sem filtro de disponibilidade nem de ativo (visão da Upp). */
  obterPorId(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<PerfilCompleto | null>;
  /**
   * `null` se o perfil não existe, está inativo ou não é disponibilizado à empresa do contexto.
   * Com `noCatalogo`, também `null` se estiver em rascunho no catálogo (escolha de modelo para criar agente).
   */
  obterDisponivel(ctx: ContextoAcesso, id: string, t?: TransacaoCtx, opcoes?: { noCatalogo?: boolean }): Promise<PerfilCompleto | null>;
  criar(ctx: ContextoAcesso, def: DefinicaoPerfil, t?: TransacaoCtx): Promise<PerfilCompleto>;
  atualizar(ctx: ContextoAcesso, id: string, def: DefinicaoPerfil, t?: TransacaoCtx): Promise<PerfilCompleto | null>;
  /** Substitui os vínculos com empresas. Empresa inexistente vira ErroValidacao. Só em escopo global. */
  definirDisponibilidade(
    ctx: ContextoAcesso,
    id: string,
    disponibilidade: DisponibilidadePerfil,
    t?: TransacaoCtx,
  ): Promise<PerfilCompleto | null>;
}

export const PERFIS_REPOSITORIO = Symbol('PERFIS_REPOSITORIO');
