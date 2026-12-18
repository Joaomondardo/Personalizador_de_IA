import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { HabilidadeDaEmpresa } from '../../domain/habilidade';
import { HABILIDADES_REPOSITORIO, type HabilidadesRepositorio } from '../ports/habilidades-repositorio.port';

/** Habilidades vistas e escolhidas pela conta cliente (`/tenant/skills`). */
@Injectable()
export class HabilidadesDaEmpresaUseCase {
  constructor(
    @Inject(HABILIDADES_REPOSITORIO) private readonly repositorio: HabilidadesRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
  ) {}

  listar(ctx: ContextoAcesso): Promise<HabilidadeDaEmpresa[]> {
    return this.repositorio.listarDaEmpresa(ctx);
  }

  async alterar(ctx: ContextoAcesso, chave: string, habilitada: boolean): Promise<HabilidadeDaEmpresa> {
    if (ctx.papel !== 'CLIENTE_GESTOR') throw new ErroProibido();
    return this.transacao.executar(ctx, async (t) => {
      const lista = await this.repositorio.listarDaEmpresa(ctx, t);
      const antes = lista.find((h) => h.chave === chave);
      if (!antes) throw new ErroNaoEncontrado('Habilidade não encontrada.', 'HABILIDADE_NAO_ENCONTRADA');
      if (!antes.implementada) throw new ErroAplicacao('HABILIDADE_NAO_IMPLEMENTADA', 'Esta habilidade ainda não está disponível.', 409);
      if (!antes.liberadaPelaUpp) {
        throw new ErroAplicacao('HABILIDADE_BLOQUEADA_PELA_UPP', 'Esta habilidade está desligada pela Upp e não pode ser alterada pela empresa.', 409);
      }
      await this.repositorio.definirDaEmpresa(ctx, chave, habilitada, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'habilidade.empresa_alterada',
          tenantId: ctx.exigirTenant(),
          entidade: 'skill',
          entidadeId: chave,
          resumo: `Habilidade "${antes.nome}" ${habilitada ? 'habilitada' : 'desabilitada'} para a empresa.`,
          mudancas: { antes: { habilitadaNaEmpresa: antes.habilitadaNaEmpresa }, depois: { habilitadaNaEmpresa: habilitada } },
        },
        t,
      );
      return { ...antes, habilitadaNaEmpresa: habilitada, efetiva: antes.implementada && antes.liberadaPelaUpp && habilitada };
    });
  }
}
