import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import type { CredenciaisEmpresa, Empresa, EquipeEmpresa, AcessoEmpresa } from '../../domain/empresa';
import { DADOS_EMPRESA_REPOSITORIO, type DadosEmpresaRepositorio } from '../../domain/repositories/dados-empresa-repositorio';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import { PRODUTOS_NA_BASE_REPOSITORIO, type ProdutosNaBaseRepositorio } from '../../domain/repositories/produtos-na-base-repositorio';
import type { DadosEmpresaParaInstrucoes, EmpresasApi, FonteDadosEmpresa } from './empresas.api';

@Injectable()
export class EmpresasApiService implements EmpresasApi {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    @Inject(DADOS_EMPRESA_REPOSITORIO) private readonly dadosEmpresa: DadosEmpresaRepositorio,
    private readonly cifra: CifraCredenciais,
    @Inject(PRODUTOS_NA_BASE_REPOSITORIO) private readonly produtosNaBase?: ProdutosNaBaseRepositorio,
  ) {}

  async dadosParaInstrucoes(ctx: ContextoAcesso, tenantId: string, fonte: FonteDadosEmpresa, t?: TransacaoCtx): Promise<DadosEmpresaParaInstrucoes | null> {
    // O estado é lido ANTES do texto: numa reversão ao mesmo tempo, nunca sai o texto antigo do cadastro.
    const cortado = (await this.produtosNaBase?.obter(ctx, tenantId, t))?.estado === 'CORTADO';
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) return null;
    const dados = fonte === 'publicado' ? (await this.dadosEmpresa.ultimaVersao(ctx, tenantId, t))?.dados : (await this.dadosEmpresa.obterRascunho(ctx, tenantId, {}, t))?.dados;
    return { nomeInterno: e.nomeInterno, produtos: cortado ? '' : e.produtos, dados: dados ?? null };
  }

  async obterTenant(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<Empresa | null> {
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) return null;
    const { integracao: _integracao, limitePaginasVisao: _limite, criadoEm: _c, atualizadoEm: _a, ...empresa } = e;
    return empresa;
  }

  async contextoDaEmpresa(ctx: ContextoAcesso, tenantId: string): Promise<ContextoAcesso> {
    if (!ctx.ehUpp) throw new ErroProibido('Só a Upp consulta outras empresas.');
    const e = await this.repositorio.buscarPorId(ctx, tenantId);
    if (!e || e.master) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return ctx.paraTenant(e.id);
  }

  async revogarSessoes(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<void> {
    await this.repositorio.revogarSessoes(ctx, tenantId, t);
  }

  listarEquipes(ctx: ContextoAcesso): Promise<EquipeEmpresa[]> {
    return this.repositorio.listarEquipes(ctx, ctx.exigirTenant(), true);
  }

  async obterEquipe(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeEmpresa | null> {
    const equipe = await this.repositorio.buscarEquipe(ctx, ctx.exigirTenant(), equipeId, t);
    return equipe?.ativa ? equipe : null;
  }

  async acesso(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<AcessoEmpresa> {
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return { tenantId: e.id, acessoHabilitado: e.ativo && e.acessoHabilitado };
  }

  async limitePaginasVisao(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<number> {
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return e.limitePaginasVisao;
  }

  async obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisEmpresa> {
    const s = await this.repositorio.lerSegredos(ctx, tenantId, t);
    if (!s) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return {
      uppchannelToken: s.uppchannelTokenCifrado ? this.cifra.decifrar(s.uppchannelTokenCifrado) : null,
    };
  }
}
