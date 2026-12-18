import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { RetencaoRepositorio } from '../../application/ports/retencao-repositorio.port';
import { CHAVE_RETENCAO_DIAS, type TabelaExpurgo } from '../../domain/prazos';

@Injectable()
export class RetencaoPrismaRepository implements RetencaoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async lerPrazos(ctx: ContextoAcesso): Promise<unknown> {
    // Dentro de executar(ctx): com RLS em settings, a leitura fora do contexto voltaria vazia e cairia sempre no padrão.
    const s = await this.prisma.executar(ctx, undefined, (tx) => tx.setting.findUnique({ where: { chave: CHAVE_RETENCAO_DIAS } }));
    return s?.valor ?? null;
  }

  async expurgar(ctx: ContextoAcesso, tabela: TabelaExpurgo, dias: number, lote: number): Promise<number> {
    // Casts explícitos: sem eles o Prisma manda bigint/numeric e o Postgres não acha a assinatura (text, integer, integer).
    // Uma transação por lote: curta, e o que já foi apagado fica apagado se um lote seguinte falhar.
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<{ apagadas: number | null }>>`
      SELECT expurgar_vencidos(${tabela}::text, ${dias}::integer, ${lote}::integer) AS apagadas`);
    return Number(linhas[0]?.apagadas ?? 0);
  }
}
