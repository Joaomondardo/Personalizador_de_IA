import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { BaseDeProdutosApi, type SituacaoBaseDeProdutos } from '../../../conhecimento/application/api/base-de-produtos.api';
import { LIMITE_PRODUTOS, ProdutosNaBaseApi } from '../../../empresas/application/api/produtos-na-base.api';
import { apararProdutos, hashDoTexto } from '../../domain/texto-produtos';
import { naoCabem, naoCortados } from '../erros';
import { ConsultarProdutosNaBaseUseCase, type EstadoDosProdutos } from './consultar-produtos-na-base.use-case';

/** O texto que o cadastro consegue guardar inteiro. Se não couber, a reversão é recusada: nada é cortado nem juntado (João, 21/12/2026). */
function textoQueCabe({ item, outrosItens }: SituacaoBaseDeProdutos): string {
  if (!item?.texto) throw naoCabem('SEM_O_ITEM');
  if (outrosItens > 0) throw naoCabem('MAIS_DE_UM_ITEM');
  if (item.texto.length > LIMITE_PRODUTOS) throw naoCabem('PASSA_DO_LIMITE');
  return item.texto;
}

/** `CORTADO → COPIADO` (seção 4.6): o cadastro recebe o texto ATUAL da base, com o que foi editado depois do corte. */
@Injectable()
export class ReverterProdutosUseCase {
  constructor(
    private readonly transacao: Transacao,
    @Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi,
    @Inject(BaseDeProdutosApi) private readonly base: BaseDeProdutosApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly consultar: ConsultarProdutosNaBaseUseCase,
  ) {}

  executar(ctxUpp: ContextoAcesso, tenantId: string): Promise<EstadoDosProdutos> {
    const ctx = ctxUpp.paraTenant(tenantId);
    // Transação em escopo global (o da Upp): `tenants` não aceita escrita no escopo da empresa. As consultas filtram pelo tenant de `ctx`.
    return this.transacao.executar(ctxUpp, async (t) => {
      const { produtos, linha } = await this.produtos.travar(ctx, tenantId, t);
      if (linha?.estado !== 'CORTADO') throw naoCortados();
      const situacao = await this.base.situacao(ctx, linha.baseId, linha.itemLogicoId, { bloquear: true }, t);
      const texto = textoQueCabe(situacao);
      const cadastroMudou = apararProdutos(produtos) !== texto;
      if (cadastroMudou) await this.produtos.gravarTextoNoCadastro(ctx, tenantId, texto, t);
      const revisaoId = situacao.revisaoAtual.id;
      await this.produtos.gravar(
        ctx,
        tenantId,
        { estado: 'COPIADO', baseId: linha.baseId, itemLogicoId: linha.itemLogicoId, revisaoId, hashOrigem: hashDoTexto(texto), marcar: 'revertidoEm', revisaoLida: linha.revisao },
        t,
      );
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.produtos_revertidos', entidade: 'tenant', entidadeId: tenantId, resumo: 'A empresa voltou a usar os produtos e serviços do cadastro.', mudancas: { baseId: linha.baseId, revisaoId, cadastroMudou } },
        t,
      );
      return this.consultar.executar(ctx, t);
    });
  }
}
