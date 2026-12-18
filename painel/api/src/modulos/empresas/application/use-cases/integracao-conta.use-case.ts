import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { CifraCredenciais, ultimosQuatro } from '../../../../compartilhado/infrastructure/cifra';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio, type NovaIntegracao } from '../../domain/repositories/empresa-repositorio';

export interface IntegracaoDaConta {
  uppchannel: { configurada: boolean; tokenFinal: string | null };
}

/** Integração da própria conta cliente: só o token do Uppchannel. O token nunca é devolvido, nem ao gravar. */
@Injectable()
export class IntegracaoContaUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    private readonly cifra: CifraCredenciais,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async obter(ctx: ContextoAcesso): Promise<IntegracaoDaConta> {
    const empresa = await this.repositorio.buscarPorId(ctx, ctx.exigirTenant());
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return { uppchannel: { configurada: empresa.integracao.uppchannelConfigurada, tokenFinal: empresa.integracao.uppchannelTokenFinal } };
  }

  /** `uppchannelToken`: texto grava (cifrado), `null` remove, `undefined` mantém. */
  async gravar(ctx: ContextoAcesso, entrada: { uppchannelToken?: string | null }): Promise<IntegracaoDaConta> {
    // Validação antes da elevação: só conta cliente, e o tenant é SEMPRE o do contexto (nunca parâmetro).
    if (ctx.ehUpp || ctx.papel !== 'CLIENTE_GESTOR') throw new ErroProibido();
    const tenantId = ctx.exigirTenant();
    const dados: NovaIntegracao = {};
    if (entrada.uppchannelToken !== undefined) {
      const token = entrada.uppchannelToken?.trim() ?? null;
      dados.uppchannelTokenCifrado = token ? this.cifra.cifrar(token) : null;
      dados.uppchannelTokenFinal = token ? ultimosQuatro(token) : null;
    }
    // `tenants` só aceita escrita em escopo global (RLS): roda como sistema, depois das validações acima.
    const ctxEscrita = ContextoAcesso.sistema(ctx.requestId);
    const depois = await this.transacao.executar(ctxEscrita, async (t) => {
      const e = await this.repositorio.gravarIntegracao(ctxEscrita, tenantId, dados, t);
      // Auditoria sem o valor: só diz o que mudou.
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.integracao_alterada',
          tenantId,
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: `Integração de ${e.nome} alterada.`,
          mudancas: { uppchannel: entrada.uppchannelToken === undefined ? 'mantida' : entrada.uppchannelToken ? 'atualizada' : 'removida' },
        },
        t,
      );
      return e;
    });
    return { uppchannel: { configurada: depois.integracao.uppchannelConfigurada, tokenFinal: depois.integracao.uppchannelTokenFinal } };
  }
}
