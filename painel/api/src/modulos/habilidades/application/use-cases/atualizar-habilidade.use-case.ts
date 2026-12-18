import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { Habilidade } from '../../domain/habilidade';
import {
  type AlteracaoHabilidade,
  HABILIDADES_REPOSITORIO,
  type HabilidadesRepositorio,
} from '../ports/habilidades-repositorio.port';

@Injectable()
export class AtualizarHabilidadeUseCase {
  constructor(
    @Inject(HABILIDADES_REPOSITORIO) private readonly repositorio: HabilidadesRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
  ) {}

  /** Só `habilitada`, `nome` e `descricao`: marcar `implementada` é decisão de código, não da API. */
  async executar(ctx: ContextoAcesso, chave: string, alteracao: AlteracaoHabilidade): Promise<Habilidade> {
    // SEC-3: a checagem de MASTER não depende só do guard da rota.
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return this.transacao.executar(ctx, async (t) => {
      const antes = await this.repositorio.obter(ctx, chave, t);
      if (!antes) throw new ErroNaoEncontrado('Habilidade não encontrada.', 'HABILIDADE_NAO_ENCONTRADA');
      const depois = await this.repositorio.atualizar(ctx, chave, alteracao, t);
      if (!depois) throw new ErroNaoEncontrado('Habilidade não encontrada.', 'HABILIDADE_NAO_ENCONTRADA');

      const campos = (Object.keys(alteracao) as Array<keyof AlteracaoHabilidade>).filter((c) => antes[c] !== depois[c]);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'habilidade.atualizada',
          entidade: 'skill',
          entidadeId: chave,
          resumo: `Habilidade "${depois.nome}" atualizada (${campos.join(', ') || 'sem mudanças'}).`,
          mudancas: { campos, antes: Object.fromEntries(campos.map((c) => [c, antes[c]])), depois: Object.fromEntries(campos.map((c) => [c, depois[c]])) },
          tenantId: null,
        },
        t,
      );
      return depois;
    });
  }
}
