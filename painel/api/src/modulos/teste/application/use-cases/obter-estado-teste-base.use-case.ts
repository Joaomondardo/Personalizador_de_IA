import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { ExecucaoApi } from '../../../execucao/application/api/execucao.api';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import { type EstadoTesteBase, motivoIndisponivel } from '../../domain/teste-base';
import { exigirEmpresaFechada } from '../permissoes';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

/** `GET /knowledge-bases/:id/test`: o que a tela precisa para ligar ou desligar o chat. Sem IA e sem custo; nunca devolve texto de item. */
@Injectable()
export class ObterEstadoTesteBaseUseCase {
  constructor(
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(ExecucaoApi) private readonly execucao: ExecucaoApi,
    @Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string): Promise<EstadoTesteBase> {
    exigirEmpresaFechada(ctx);
    ctx.exigirTenant();
    const estado = await this.conhecimento.estadoParaTeste(ctx, baseId); // 404 se a base não é desta empresa
    const [provedor, limiteDiario, usadasHoje] = await Promise.all([
      this.provedores.provedorParaRespostaDeBase(ctx),
      this.repositorio.cotaDiariaPerguntasBase(ctx),
      this.execucao.contarConsultasDeBaseHoje(ctx),
    ]);
    const motivo = motivoIndisponivel(estado, provedor);
    return {
      disponivel: motivo === null,
      motivo,
      arquivada: estado.arquivada,
      itens: estado.itens,
      provedor: provedor ? { nome: provedor.nome, modelo: provedor.modelo } : null,
      limiteDiario,
      restanteHoje: Math.max(0, limiteDiario - usadasHoje),
    };
  }
}
