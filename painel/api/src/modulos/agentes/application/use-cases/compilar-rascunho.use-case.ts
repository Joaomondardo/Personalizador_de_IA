import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { SnapshotCompilado } from '../../domain/agente';
import { escopoDaEmpresa } from '../permissoes';
import { AvaliadorAgente } from '../services/avaliador-agente';
import { ServicoAgente } from '../services/servico-agente';

/** `AgentesApi.compilarRascunho`: usado pelo módulo `teste` para gravar o snapshot do teste. Não exige papel de escrita. */
@Injectable()
export class CompilarRascunhoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<SnapshotCompilado> {
    const ctx = escopoDaEmpresa(ctx0);
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {}, t);
    const vinculos = await this.servico.repositorio.obterVinculos(ctx, agente.id, t);
    const a = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, t);
    return {
      agenteId: agente.id,
      tenantId: agente.tenantId,
      perfilId: a.perfil.id,
      hash: a.compilacao.hash,
      identidade: a.compilacao.identidade,
      config: a.config,
      promptCompilado: a.compilacao.prompt,
      execucao: a.compilacao.execucao,
      pendencias: a.pendencias,
    };
  }
}
