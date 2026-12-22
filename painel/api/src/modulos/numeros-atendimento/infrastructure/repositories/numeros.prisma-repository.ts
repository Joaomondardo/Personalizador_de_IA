import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { ColetaAnterior, ColetaNumerosRepositorio, GravacaoDaColeta } from '../../application/ports/coleta-numeros.port';
import type { LeituraNumerosRepositorio, MarcosDaColeta } from '../../application/ports/leitura-numeros.port';
import { CHAVE_AJUSTES_NUMEROS } from '../../domain/ajustes';
import type { ChaveFoto, ChavePeriodo, ContagemFoto, ContagemPeriodo, DimensaoFoto, DimensaoPeriodo, FiltroNumeros, SituacaoColeta } from '../../domain/numeros';

/** Lista fechada: o nome da coluna nunca vem de quem chama. */
const COLUNA: Readonly<Record<DimensaoPeriodo, Prisma.Sql>> = {
  dia: Prisma.sql`to_char(dia, 'YYYY-MM-DD')`,
  equipe: Prisma.sql`department_id`,
  atendente: Prisma.sql`user_id`,
  canal: Prisma.sql`channel_id`,
  origem: Prisma.sql`origin`,
  tipo: Prisma.sql`type`,
};

type Linha = Record<string, unknown>;
/** Coluna `date`: meia-noite UTC do dia. */
const data = (dia: string): Date => new Date(`${dia}T00:00:00Z`);
const n = (v: unknown): number => Number(v ?? 0);

function condicoes(tenantId: string, filtro: FiltroNumeros): Prisma.Sql {
  const partes = [Prisma.sql`tenant_id = ${tenantId}::uuid`];
  for (const [coluna, ids] of [[COLUNA.equipe, filtro.equipes], [COLUNA.atendente, filtro.atendentes], [COLUNA.canal, filtro.canais]] as const) {
    if (ids) partes.push(Prisma.sql`${coluna} = ANY(${[...ids]}::text[])`);
  }
  return Prisma.join(partes, ' AND ');
}

function agrupamento(dimensoes: readonly DimensaoPeriodo[]): { colunas: Prisma.Sql; grupo: Prisma.Sql } {
  if (dimensoes.length === 0) return { colunas: Prisma.empty, grupo: Prisma.empty };
  const colunas = dimensoes.map((d) => Prisma.sql`${COLUNA[d]} AS ${Prisma.raw(`"${d}"`)},`);
  return { colunas: Prisma.join(colunas, ' '), grupo: Prisma.sql`GROUP BY ${Prisma.join(dimensoes.map((_, i) => Prisma.raw(String(i + 1))))}` };
}

const chaveDe = (linha: Linha, dimensoes: readonly DimensaoPeriodo[]) => Object.fromEntries(dimensoes.map((d) => [d, String(linha[d])]));

@Injectable()
export class NumerosPrismaRepository implements LeituraNumerosRepositorio, ColetaNumerosRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async lerAjustes(ctx: ContextoAcesso): Promise<unknown> {
    const s = await this.prisma.executar(ctx, undefined, (tx) => tx.setting.findUnique({ where: { chave: CHAVE_AJUSTES_NUMEROS } }));
    return s?.valor ?? null;
  }

  marcos(ctx: ContextoAcesso): Promise<MarcosDaColeta> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, undefined, async (tx) => {
      const marcos = await tx.serviceMetricsCollection.aggregate({ where: { tenantId }, _max: { fotoEm: true, periodoEm: true } });
      const ultima = await tx.serviceMetricsCollection.findFirst({ where: { tenantId }, orderBy: { iniciadaEm: 'desc' } });
      const desde = await tx.serviceMetricsDaily.aggregate({ where: { tenantId }, _min: { dia: true } });
      return {
        fotoEm: marcos._max.fotoEm,
        periodoEm: marcos._max.periodoEm,
        ultima: ultima && { situacao: ultima.situacao as SituacaoColeta, motivo: ultima.motivo, iniciadaEm: ultima.iniciadaEm, terminadaEm: ultima.terminadaEm },
        dadosDesde: desde._min.dia?.toISOString().slice(0, 10) ?? null,
      };
    });
  }

  async foto(ctx: ContextoAcesso, filtro: FiltroNumeros, dimensoes: readonly DimensaoFoto[]): Promise<Array<ContagemFoto & { chave: ChaveFoto }>> {
    const { colunas, grupo } = agrupamento(dimensoes);
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Linha[]>`
      SELECT ${colunas} sum(abertos) AS abertos, sum(esperando) AS esperando, sum(parados) AS parados, sum(nao_lidas) AS nao_lidas
        FROM service_metrics_now WHERE ${condicoes(ctx.exigirTenant(), filtro)} ${grupo}
       ORDER BY sum(abertos) DESC NULLS LAST, 1`);
    return linhas.map((l) => ({ chave: chaveDe(l, dimensoes), abertos: n(l.abertos), esperando: n(l.esperando), parados: n(l.parados), naoLidas: n(l.nao_lidas) }));
  }

  async periodo(ctx: ContextoAcesso, de: string, ate: string, filtro: FiltroNumeros, dimensoes: readonly DimensaoPeriodo[]): Promise<Array<ContagemPeriodo & { chave: ChavePeriodo }>> {
    // O dia primeiro na ordem quando ele é uma das dimensões; as outras, por volume.
    const { colunas, grupo } = agrupamento(dimensoes);
    const ordemDoDia = dimensoes.includes('dia') ? Prisma.sql`"dia",` : Prisma.empty;
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Linha[]>`
      SELECT ${colunas} sum(recebidos) AS recebidos, sum(concluidos) AS concluidos, sum(concluidos_so_robo) AS so_robo, sum(outros) AS outros,
             sum(soma_tempo_atendimento_s) AS tempo_s, sum(qtd_tempo_atendimento) AS tempo_q,
             sum(soma_primeira_resposta_s) AS resposta_s, sum(qtd_primeira_resposta) AS resposta_q
        FROM service_metrics_daily
       WHERE ${condicoes(ctx.exigirTenant(), filtro)} AND dia BETWEEN ${de}::date AND ${ate}::date ${grupo}
       ORDER BY ${ordemDoDia} sum(recebidos) DESC NULLS LAST, 1`);
    return linhas.map((l) => ({
      chave: chaveDe(l, dimensoes),
      recebidos: n(l.recebidos),
      concluidos: n(l.concluidos),
      concluidosSoRobo: n(l.so_robo),
      outros: n(l.outros),
      tempoAtendimento: { somaSegundos: n(l.tempo_s), medidos: n(l.tempo_q) },
      primeiraResposta: { somaSegundos: n(l.resposta_s), medidos: n(l.resposta_q) },
    }));
  }

  anterior(ctx: ContextoAcesso): Promise<ColetaAnterior | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, undefined, async (tx) => {
      const ultima = await tx.serviceMetricsCollection.findFirst({ where: { tenantId }, orderBy: { iniciadaEm: 'desc' }, select: { iniciadaEm: true, continuacao: true } });
      if (!ultima) return null;
      const diaria = await tx.serviceMetricsCollection.aggregate({ where: { tenantId }, _max: { diariaDia: true } });
      return { ...ultima, ultimaDiaria: diaria._max.diariaDia?.toISOString().slice(0, 10) ?? null };
    });
  }

  gravar(ctx: ContextoAcesso, { foto, dias, coleta }: GravacaoDaColeta): Promise<void> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, undefined, async (tx) => {
      if (foto) {
        await tx.serviceMetricsNow.deleteMany({ where: { tenantId } });
        await tx.serviceMetricsNow.createMany({
          data: foto.linhas.map(({ equipeId, atendenteId, canalId, ...n }) => ({ tenantId, coletadoEm: foto.coletadoEm, departmentId: equipeId, userId: atendenteId, channelId: canalId, ...n })),
        });
      }
      for (const { de, ate, linhas } of dias) {
        await tx.serviceMetricsDaily.deleteMany({ where: { tenantId, diaCriacao: { gte: data(de), lt: data(ate) } } });
        await tx.serviceMetricsDaily.createMany({
          data: linhas.map(({ dia, diaCriacao, equipeId, atendenteId, canalId, origem, tipo, ...n }) => ({
            tenantId, dia: data(dia), diaCriacao: data(diaCriacao), departmentId: equipeId, userId: atendenteId, channelId: canalId, origin: origem, type: tipo, atualizadoEm: coleta.terminadaEm, ...n,
          })),
        });
      }
      const { diariaDia, continuacao, ...c } = coleta;
      await tx.serviceMetricsCollection.create({
        data: { tenantId, ...c, fotoEm: foto?.coletadoEm ?? null, diariaDia: diariaDia ? data(diariaDia) : null, continuacao: continuacao ? (continuacao as unknown as Prisma.InputJsonObject) : Prisma.DbNull },
      });
    });
  }
}
