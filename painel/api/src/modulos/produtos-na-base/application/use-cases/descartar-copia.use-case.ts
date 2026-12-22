import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { UsoDaBaseApi } from '../../../agentes/application/api/uso-da-base.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { BaseDeProdutosApi, CARD_DOS_PRODUTOS } from '../../../conhecimento/application/api/base-de-produtos.api';
import { ProdutosNaBaseApi } from '../../../empresas/application/api/produtos-na-base.api';
import { jaNaBase, naoCopiados, vinculados } from '../erros';
import { ConsultarProdutosNaBaseUseCase, type EstadoDosProdutos } from './consultar-produtos-na-base.use-case';

/** `COPIADO → ORIGEM` (seção 4.3, regra 11). A linha fica, como `DESCARTADO`: a próxima cópia reaproveita a base e o item. */
@Injectable()
export class DescartarCopiaUseCase {
  constructor(
    private readonly transacao: Transacao,
    @Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi,
    @Inject(BaseDeProdutosApi) private readonly base: BaseDeProdutosApi,
    @Inject(UsoDaBaseApi) private readonly uso: UsoDaBaseApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly consultar: ConsultarProdutosNaBaseUseCase,
  ) {}

  executar(ctxUpp: ContextoAcesso, tenantId: string): Promise<EstadoDosProdutos> {
    const ctx = ctxUpp.paraTenant(tenantId);
    return this.transacao.executar(ctx, async (t) => {
      const { linha } = await this.produtos.travar(ctx, tenantId, t);
      if (linha?.estado === 'CORTADO') throw jaNaBase();
      if (linha?.estado !== 'COPIADO') throw naoCopiados();
      const { baseId, itemLogicoId, revisaoId, hashOrigem, revisao } = linha;
      const agentes = (await this.uso.porAgente(ctx, { baseId, cardId: CARD_DOS_PRODUTOS, bloquear: true }, t)).filter((a) => a.revisaoNoRascunho || a.revisaoPublicada);
      if (agentes.length) throw vinculados(agentes.map(({ agenteId, nome }) => ({ agenteId, nome })));
      await this.base.arquivar(ctx, baseId, t);
      await this.produtos.gravar(ctx, tenantId, { estado: 'DESCARTADO', baseId, itemLogicoId, revisaoId, hashOrigem, marcar: 'descartadoEm', revisaoLida: revisao }, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.produtos_copia_descartada', entidade: 'tenant', entidadeId: tenantId, resumo: 'Cópia dos produtos e serviços descartada.', mudancas: { baseId, revisaoId } },
        t,
      );
      return this.consultar.executar(ctx, t);
    });
  }
}
