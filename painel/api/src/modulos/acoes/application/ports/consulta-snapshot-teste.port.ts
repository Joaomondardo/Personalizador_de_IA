import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { SnapshotAcao } from '../../../agentes/application/api/agentes.api';

/**
 * Snapshot de teste (`test_snapshots`) pertence ao módulo `teste` (Lote 3). `AgentesApi.obterSnapshotParaAcao`
 * devolve `null` em modo teste, então o módulo `teste` registra esta consulta com
 * `AcoesApi.registrarConsultaSnapshotTeste` (mesmo padrão de `ProvedoresApi.registrarConsultaUso`).
 * Enquanto ninguém registrar, ação em modo teste é RECUSADA (sucesso=false, simulada): não há como validar o snapshot.
 */
export interface ConsultaSnapshotTeste {
  /** `null` se o snapshot não existe ou é de outra empresa. */
  obter(ctx: ContextoAcesso, snapshotId: string): Promise<SnapshotAcao | null>;
}

@Injectable()
export class RegistroConsultaSnapshotTeste {
  private consulta: ConsultaSnapshotTeste | null = null;

  registrar(consulta: ConsultaSnapshotTeste): void {
    this.consulta = consulta;
  }

  obter(): ConsultaSnapshotTeste | null {
    return this.consulta;
  }
}
