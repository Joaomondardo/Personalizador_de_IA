import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CredenciaisEmpresa, Empresa, EquipeEmpresa, VagasEmpresa } from '../../domain/empresa';

export type { CredenciaisEmpresa, Empresa, EquipeEmpresa, VagasEmpresa } from '../../domain/empresa';

export interface EmpresasApi {
  /** Leitura de uma conta por id (entrada por link e validação de sessão): roda em escopo global de sistema. `null` se não existe. */
  /** Encerra as sessões da conta (`sessoes_validas_desde = agora`). Só a conta Upp (escopo global). */
  revogarSessoes(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<void>;
  obterTenant(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<Empresa | null>;
  /** Equipe da empresa (destino de transferência). `null` se de outro tenant ou inativa. */
  /** Equipes ativas da empresa do contexto (fonte local; quem expõe é `canais`). */
  listarEquipes(ctx: ContextoAcesso): Promise<EquipeEmpresa[]>;
  obterEquipe(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeEmpresa | null>;
  /** Limite de agentes e liberação. O uso é contado por `agentes`, no mesmo lock do limite. */
  vagas(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<VagasEmpresa>;
  /** Adição ao documento: token UppChannel (decifrado), para `canais`/`atendimento`. */
  obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisEmpresa>;
}

export const EmpresasApi = Symbol('EmpresasApi');
