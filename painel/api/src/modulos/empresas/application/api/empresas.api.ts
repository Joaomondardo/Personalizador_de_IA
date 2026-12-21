import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { DadosEmpresa } from '../../domain/dados-empresa';
import type { AcessoEmpresa, CredenciaisEmpresa, Empresa, EquipeEmpresa } from '../../domain/empresa';

export type { DadosEmpresa } from '../../domain/dados-empresa';
export type { AcessoEmpresa, CredenciaisEmpresa, Empresa, EquipeEmpresa } from '../../domain/empresa';

/** De onde vêm os dados da empresa nas instruções do agente (DEV-364, EMP-4): o atendimento real lê o publicado; o teste, o rascunho. */
export type FonteDadosEmpresa = 'publicado' | 'rascunho';

export interface DadosEmpresaParaInstrucoes {
  /** Nome interno da conta (`tenants.nome`). */
  nomeInterno: string;
  /** Produtos e serviços do cadastro (`tenants`), iguais nas duas fontes. Vazio quando a empresa já usa os da base (`CORTADO`): nunca as duas fontes. */
  produtos: string;
  /** Os seis campos da versão publicada ou do rascunho. `null` antes da 1ª publicação (`publicado`) ou sem rascunho (`rascunho`). */
  dados: DadosEmpresa | null;
}

export interface EmpresasApi {
  /** Leitura de uma conta por id (entrada por link e validação de sessão): roda em escopo global de sistema. `null` se não existe. */
  /** Encerra as sessões da conta (`sessoes_validas_desde = agora`). Só a conta Upp (escopo global). */
  revogarSessoes(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<void>;
  obterTenant(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<Empresa | null>;
  /**
   * Para as rotas da Upp em `/tenants/:id/...`: confere que a empresa existe e não é a conta Upp (404) e devolve o contexto fechado nela, com a
   * mesma pessoa e o mesmo papel. Sem isso, o caso de uso leria a própria conta Upp, em escopo global. Só MASTER e UPP (403).
   */
  contextoDaEmpresa(ctx: ContextoAcesso, tenantId: string): Promise<ContextoAcesso>;
  /** Dados da empresa para as instruções do agente, da fonte pedida. `null` se a empresa não existe neste contexto. Nunca vai a log. */
  dadosParaInstrucoes(ctx: ContextoAcesso, tenantId: string, fonte: FonteDadosEmpresa, t?: TransacaoCtx): Promise<DadosEmpresaParaInstrucoes | null>;
  /** Equipe da empresa (destino de transferência). `null` se de outro tenant ou inativa. */
  /** Equipes ativas da empresa do contexto (fonte local; quem expõe é `canais`). */
  listarEquipes(ctx: ContextoAcesso): Promise<EquipeEmpresa[]>;
  obterEquipe(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeEmpresa | null>;
  /** Liberação do acesso ao Personalizador (empresa ativa e acesso habilitado). */
  acesso(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<AcessoEmpresa>;
  /** Páginas que a IA pode ler por dia nesta empresa (imagem e PDF escaneado). Zero = leitura desligada. */
  limitePaginasVisao(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<number>;
  /** Adição ao documento: token Uppchannel (decifrado), para `canais`/`atendimento`. */
  obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisEmpresa>;
}

export const EmpresasApi = Symbol('EmpresasApi');
