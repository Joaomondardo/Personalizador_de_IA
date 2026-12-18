import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import type { CredenciaisEmpresa, Empresa, EquipeEmpresa, VagasEmpresa } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import type { EmpresasApi } from './empresas.api';

@Injectable()
export class EmpresasApiService implements EmpresasApi {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly cifra: CifraCredenciais,
  ) {}

  async obterTenant(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<Empresa | null> {
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) return null;
    const { integracao: _integracao, criadoEm: _c, atualizadoEm: _a, ...empresa } = e;
    return empresa;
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

  async vagas(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<VagasEmpresa> {
    const e = await this.repositorio.buscarPorId(ctx, tenantId, t);
    if (!e) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return { tenantId: e.id, acessoHabilitado: e.ativo && e.acessoHabilitado, limiteAgentes: e.limiteAgentes };
  }

  async obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisEmpresa> {
    const s = await this.repositorio.lerSegredos(ctx, tenantId, t);
    if (!s) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return {
      uppchannelToken: s.uppchannelTokenCifrado ? this.cifra.decifrar(s.uppchannelTokenCifrado) : null,
    };
  }
}
