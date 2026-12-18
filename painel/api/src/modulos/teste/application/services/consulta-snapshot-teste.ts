import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { SnapshotAcao } from '../../../agentes/application/api/agentes.api';
import type { ConsultaSnapshotTeste } from '../../../acoes/application/api/acoes.api';
import { nomeQueAssina } from '../../../../compartilhado/domain/assinatura';
import { configAcoesDe } from '../../../../compartilhado/domain/config-acoes';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

interface ConfigDoSnapshot {
  identidade?: { nome?: unknown; assinar?: unknown };
}

/** Registrada no `AcoesApi` (onModuleInit): o gateway valida ações de teste contra o `test_snapshots` da empresa. */
@Injectable()
export class ConsultaSnapshotTesteImpl implements ConsultaSnapshotTeste {
  constructor(@Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio) {}

  async obter(ctx: ContextoAcesso, snapshotId: string): Promise<SnapshotAcao | null> {
    const s = await this.repositorio.obterSnapshot(ctx, snapshotId);
    if (!s) return null;
    const config = s.config as ConfigDoSnapshot;
    const execucao = s.execucao as { habilidades?: string[]; acoes_por_habilidade?: unknown };
    return {
      snapshotId: s.id,
      modo: 'teste',
      tenantId: s.tenantId,
      agenteId: s.agenteId,
      habilidades: execucao.habilidades ?? [],
      assinatura: nomeQueAssina(config.identidade),
      configAcoes: configAcoesDe(config),
      ...(execucao.acoes_por_habilidade === true ? { acoesPorHabilidade: true } : {}),
    };
  }
}
