import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { EstadoBaseParaTeste } from '../../domain/revisao';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';

/** Estado da base para o "Testar base" (módulo `teste`). Só lê; nunca devolve texto de item. Base de outra empresa = 404. */
@Injectable()
export class ConsultarEstadoParaTesteUseCase {
  constructor(@Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio) {}

  async executar(ctx: ContextoAcesso, baseId: string): Promise<EstadoBaseParaTeste> {
    ctx.exigirTenant();
    const base = await this.repositorio.obterBase(ctx, baseId);
    if (!base) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    const vazio = { prontos: 0, processando: 0, comErro: 0 };
    if (!base.revisaoAtualId) return { baseId: base.id, arquivada: base.arquivadaEm !== null, revisaoAtualId: null, modeloEmbedding: null, itens: vazio };
    const [[revisao], itens] = await Promise.all([
      this.repositorio.revisoesPorIds(ctx, [base.revisaoAtualId]),
      this.repositorio.listarItensDaRevisao(ctx, base.revisaoAtualId),
    ]);
    return {
      baseId: base.id,
      arquivada: base.arquivadaEm !== null,
      revisaoAtualId: base.revisaoAtualId,
      modeloEmbedding: revisao?.modeloEmbedding ?? null,
      itens: {
        prontos: itens.filter((i) => i.status === 'PRONTO').length,
        processando: itens.filter((i) => i.status === 'PROCESSANDO').length,
        comErro: itens.filter((i) => i.status === 'ERRO').length,
      },
    };
  }
}
