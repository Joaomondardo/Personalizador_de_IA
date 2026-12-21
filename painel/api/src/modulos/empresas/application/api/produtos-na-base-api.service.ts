import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EmpresaDetalhada } from '../../domain/empresa';
import type { GravacaoProdutosNaBase, ProdutosNaBase } from '../../domain/produtos-na-base';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import { PRODUTOS_NA_BASE_REPOSITORIO, type ProdutosNaBaseRepositorio } from '../../domain/repositories/produtos-na-base-repositorio';
import type { ProdutosNaBaseApi } from './produtos-na-base.api';

@Injectable()
export class ProdutosNaBaseApiService implements ProdutosNaBaseApi {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly empresas: EmpresaRepositorio,
    @Inject(PRODUTOS_NA_BASE_REPOSITORIO) private readonly repositorio: ProdutosNaBaseRepositorio,
  ) {}

  obter(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<ProdutosNaBase | null> {
    return this.repositorio.obter(ctx, tenantId, t);
  }

  async travar(ctx: ContextoAcesso, tenantId: string, t: TransacaoCtx): Promise<{ produtos: string; linha: ProdutosNaBase | null }> {
    await this.repositorio.travar(ctx, tenantId, t);
    const { produtos } = await this.empresa(ctx, tenantId, t);
    return { produtos, linha: await this.repositorio.obter(ctx, tenantId, t) };
  }

  gravar(ctx: ContextoAcesso, tenantId: string, dados: GravacaoProdutosNaBase, t: TransacaoCtx): Promise<void> {
    return this.repositorio.gravar(ctx, tenantId, dados, t);
  }

  async gravarTextoNoCadastro(ctx: ContextoAcesso, tenantId: string, texto: string, t: TransacaoCtx): Promise<void> {
    await this.empresas.atualizar(ctx, tenantId, { produtos: texto }, t);
  }

  async exigirEmpresa(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<void> {
    await this.empresa(ctx, tenantId, t);
  }

  private async empresa(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<EmpresaDetalhada> {
    const e = await this.empresas.buscarPorId(ctx, tenantId, t);
    // A conta Upp não é empresa: some, como em `contextoDaEmpresa` (feat/upp-le-agentes), que assume esta conferência quando entrar.
    if (!e || e.master) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return e;
  }
}
