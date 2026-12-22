import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { BaseDeProdutosApi } from '../../../conhecimento/application/api/base-de-produtos.api';
import { ProdutosNaBaseApi } from '../../../empresas/application/api/produtos-na-base.api';
import { apararProdutos, hashDoTexto } from '../../domain/texto-produtos';
import { jaNaBase } from '../erros';

export interface ResultadoCopia {
  acao: 'criada' | 'atualizada' | 'nenhuma' | 'sem_texto';
  baseId: string | null;
  revisaoId: string | null;
  numeroRevisao: number | null;
}

/** `ORIGEM → COPIADO` (seção 4.3). Repetir não duplica nada. O texto do cadastro não muda. */
@Injectable()
export class CopiarProdutosUseCase {
  constructor(
    private readonly transacao: Transacao,
    @Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi,
    @Inject(BaseDeProdutosApi) private readonly base: BaseDeProdutosApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  executar(ctxUpp: ContextoAcesso, tenantId: string): Promise<ResultadoCopia> {
    const ctx = ctxUpp.paraTenant(tenantId);
    return this.transacao.executar(ctx, async (t) => {
      const { produtos, linha } = await this.produtos.travar(ctx, tenantId, t);
      if (linha?.estado === 'CORTADO') throw jaNaBase();

      let resultado: ResultadoCopia;
      const texto = apararProdutos(produtos);
      if (linha?.estado === 'COPIADO') {
        const revisao = (await this.base.revisoes(ctx, linha.itemLogicoId, [linha.revisaoId], t)).get(linha.revisaoId);
        resultado = { acao: 'nenhuma', baseId: linha.baseId, revisaoId: linha.revisaoId, numeroRevisao: revisao?.numero ?? null };
      } else if (!texto) {
        resultado = { acao: 'sem_texto', baseId: null, revisaoId: null, numeroRevisao: null };
      } else {
        const hash = hashDoTexto(texto);
        const { itemLogicoId, ...copia } = await this.base.copiar(ctx, { texto, hash, anterior: linha ? { baseId: linha.baseId, itemLogicoId: linha.itemLogicoId } : null }, t);
        await this.produtos.gravar(
          ctx,
          tenantId,
          { estado: 'COPIADO', baseId: copia.baseId, itemLogicoId, revisaoId: copia.revisaoId, hashOrigem: hash, marcar: 'copiadoEm', revisaoLida: linha?.revisao ?? null },
          t,
        );
        resultado = copia;
      }
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.produtos_copiados', entidade: 'tenant', entidadeId: tenantId, resumo: 'Produtos e serviços copiados para a base.', mudancas: { ...resultado } },
        t,
      );
      return resultado;
    });
  }
}
