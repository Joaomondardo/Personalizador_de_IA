import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { GravacaoProdutosNaBase, ProdutosNaBase } from '../../domain/produtos-na-base';

export type { EstadoProdutosNaBase, GravacaoProdutosNaBase, ProdutosNaBase } from '../../domain/produtos-na-base';

/** Limite do campo `tenants.produtos` (o mesmo do formulário). */
export const LIMITE_PRODUTOS = 5000;

/** Estado dos produtos da empresa (DEV-363). Escrita só pelo módulo `produtos-na-base`, nas ações da Upp. */
export interface ProdutosNaBaseApi {
  /** Linha da empresa; `null` = nunca copiada. Nunca devolva ao cliente sem projetar. */
  obter(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<ProdutosNaBase | null>;
  /** Trava a empresa e lê o texto do cadastro e a linha. 404 se a empresa não existe ou é a conta Upp. */
  travar(ctx: ContextoAcesso, tenantId: string, t: TransacaoCtx): Promise<{ produtos: string; linha: ProdutosNaBase | null }>;
  gravar(ctx: ContextoAcesso, tenantId: string, dados: GravacaoProdutosNaBase, t: TransacaoCtx): Promise<void>;
  /** Grava o texto no cadastro (só na reversão). `t` precisa ser de escopo global: o banco recusa escrita em `tenants` no escopo da empresa. */
  gravarTextoNoCadastro(ctx: ContextoAcesso, tenantId: string, texto: string, t: TransacaoCtx): Promise<void>;
  /** 404 se a empresa não existe ou é a conta Upp. */
  exigirEmpresa(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<void>;
}

export const ProdutosNaBaseApi = Symbol('ProdutosNaBaseApi');
