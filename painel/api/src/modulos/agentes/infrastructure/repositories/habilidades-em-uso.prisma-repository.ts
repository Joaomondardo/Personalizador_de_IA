import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { HabilidadesEmUsoApi } from '../../application/api/habilidades-em-uso.api';

@Injectable()
export class HabilidadesEmUsoPrismaRepository implements HabilidadesEmUsoApi {
  constructor(private readonly prisma: PrismaService) {}

  async empresasCom(ctx: ContextoAcesso, habilidade: string): Promise<string[]> {
    const procurada = JSON.stringify([habilidade]);
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<{ tenant_id: string }>>`
      SELECT DISTINCT a.tenant_id::text AS tenant_id
        FROM agents a
        LEFT JOIN agent_versions v ON v.id = a.versao_publicada_id AND v.tenant_id = a.tenant_id
       WHERE a.arquivado_em IS NULL
         AND (a.rascunho #> '{habilidades,ativas}' @> ${procurada}::jsonb OR v.config #> '{habilidades,ativas}' @> ${procurada}::jsonb)
       ORDER BY 1`);
    return linhas.map((l) => l.tenant_id);
  }
}
