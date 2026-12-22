import { Injectable } from '@nestjs/common';
import { comoData, comoUtc } from '../../../../compartilhado/domain/calendario';
import { HABILIDADE_LER_NUMEROS } from '../../../../compartilhado/domain/config-acoes';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { NumerosRepositorio, UltimaColeta } from '../../application/ports/numeros-repositorio.port';
import type { LinhaAgora, LinhaDiaria } from '../../domain/agregacao';
import type { Coleta, PontoDaColeta, SituacaoColeta } from '../../domain/coleta';
import { CHAVE_CONFIGURACAO } from '../../domain/configuracao';
import type { LinhaPeriodo } from '../../domain/leitura';

/** Coluna `date`: o Prisma troca com `Date` à meia-noite UTC. */
const paraBanco = (dia: string): Date => new Date(comoUtc(dia));
const doBanco = (dia: Date): string => comoData(dia.getTime());
/** Linhas por INSERT: longe do limite de 65.535 parâmetros do Postgres. */
const LOTE = 1000;

@Injectable()
export class NumerosPrismaRepository implements NumerosRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async lerConfiguracao(): Promise<unknown> {
    const s = await this.prisma.executar(ContextoAcesso.sistema('coleta-numeros'), undefined, (tx) => tx.setting.findUnique({ where: { chave: CHAVE_CONFIGURACAO } }));
    return s?.valor ?? null;
  }

  async empresasParaColetar({ exigirToken, antesDe }: { exigirToken: boolean; antesDe: Date }): Promise<string[]> {
    // A habilidade vale na versão publicada (WhatsApp) e no rascunho (chat de teste).
    const linhas = await this.prisma.executar(ContextoAcesso.sistema('coleta-numeros'), undefined, (tx) => tx.$queryRaw<Array<{ id: string }>>`
      SELECT t.id::text AS id
        FROM tenants t
       WHERE t.ativo
         AND (NOT ${exigirToken}::boolean OR t.uppchannel_token_cifrado IS NOT NULL)
         AND EXISTS (
           SELECT 1 FROM agents a
             LEFT JOIN agent_versions p ON p.id = a.versao_publicada_id AND p.tenant_id = a.tenant_id
            WHERE a.tenant_id = t.id AND a.arquivado_em IS NULL
              AND (coalesce(a.rascunho #> '{habilidades,ativas}', '[]'::jsonb) ? ${HABILIDADE_LER_NUMEROS}::text
                OR coalesce(p.execucao -> 'habilidades', '[]'::jsonb) ? ${HABILIDADE_LER_NUMEROS}::text))
         AND NOT EXISTS (SELECT 1 FROM service_metrics_collections c WHERE c.tenant_id = t.id AND c.iniciada_em > ${antesDe}::timestamptz)
       ORDER BY (SELECT max(c.iniciada_em) FROM service_metrics_collections c WHERE c.tenant_id = t.id) NULLS FIRST, t.id`);
    return linhas.map((l) => l.id);
  }

  async ultimoPonto(ctx: ContextoAcesso): Promise<PontoDaColeta | null> {
    const ultima = await this.ultimaColeta(ctx);
    if (!ultima) return null;
    const { situacao: _situacao, ...ponto } = ultima;
    return ponto;
  }

  async ultimaColeta(ctx: ContextoAcesso): Promise<UltimaColeta | null> {
    const c = await this.prisma.executar(ctx, undefined, (tx) => tx.coletaNumeros.findFirst({ where: { tenantId: ctx.tenantId! }, orderBy: { iniciadaEm: 'desc' } }));
    if (!c) return null;
    const dia = (d: Date | null) => (d ? doBanco(d) : null);
    return { situacao: c.situacao as SituacaoColeta, fotoEm: c.fotoEm, recentesEm: c.recentesEm, recentesContinuaDe: dia(c.recentesContinuaDe), releituraContinuaDe: dia(c.releituraContinuaDe), releituraConcluidaEm: dia(c.releituraConcluidaEm) };
  }

  async trocarFoto(ctx: ContextoAcesso, coletadoEm: Date, linhas: readonly LinhaAgora[]): Promise<void> {
    const tenantId = ctx.tenantId!;
    await this.prisma.executar(ctx, undefined, async (tx) => {
      await tx.numeroAgora.deleteMany({ where: { tenantId } });
      for (const lote of emLotes(linhas)) {
        await tx.numeroAgora.createMany({ data: lote.map(({ equipeId, atendenteId, canalId, ...n }) => ({ tenantId, coletadoEm, departmentId: equipeId, userId: atendenteId, channelId: canalId, ...n })) });
      }
    });
  }

  async trocarDias(ctx: ContextoAcesso, de: string, ate: string, linhas: readonly LinhaDiaria[]): Promise<void> {
    const tenantId = ctx.tenantId!;
    await this.prisma.executar(ctx, undefined, async (tx) => {
      await tx.numeroDiario.deleteMany({ where: { tenantId, criadoDia: { gte: paraBanco(de), lte: paraBanco(ate) } } });
      for (const lote of emLotes(linhas)) {
        await tx.numeroDiario.createMany({
          data: lote.map(({ dia, criadoDia, equipeId, atendenteId, canalId, origem, tipo, ...n }) => ({
            tenantId, dia: paraBanco(dia), criadoDia: paraBanco(criadoDia), departmentId: equipeId, userId: atendenteId, channelId: canalId, origin: origem, type: tipo, ...n,
          })),
        });
      }
    });
  }

  async foto(ctx: ContextoAcesso): Promise<LinhaAgora[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.numeroAgora.findMany({ where: { tenantId: ctx.tenantId! } }));
    return linhas.map((l) => ({ equipeId: l.departmentId, atendenteId: l.userId, canalId: l.channelId, abertos: l.abertos, esperando: l.esperando, parados: l.parados, naoLidas: l.naoLidas }));
  }

  async periodo(ctx: ContextoAcesso, de: string, ate: string): Promise<LinhaPeriodo[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.numeroDiario.groupBy({
        by: ['departmentId', 'userId', 'channelId', 'origin', 'type'],
        where: { tenantId: ctx.tenantId!, dia: { gte: paraBanco(de), lte: paraBanco(ate) } },
        _sum: { recebidos: true, concluidos: true, concluidosSoRobo: true, somaTempoAtendimentoS: true, qtdTempoAtendimento: true, somaPrimeiraRespostaS: true, qtdPrimeiraResposta: true },
      }),
    );
    return linhas.map(({ _sum: s, ...g }) => ({
      equipeId: g.departmentId, atendenteId: g.userId, canalId: g.channelId, origem: g.origin, tipo: g.type,
      recebidos: Number(s.recebidos), concluidos: Number(s.concluidos), concluidosSoRobo: Number(s.concluidosSoRobo),
      somaTempoAtendimentoS: Number(s.somaTempoAtendimentoS), qtdTempoAtendimento: Number(s.qtdTempoAtendimento),
      somaPrimeiraRespostaS: Number(s.somaPrimeiraRespostaS), qtdPrimeiraResposta: Number(s.qtdPrimeiraResposta),
    }));
  }

  async primeiroDia(ctx: ContextoAcesso): Promise<string | null> {
    const r = await this.prisma.executar(ctx, undefined, (tx) => tx.numeroDiario.aggregate({ where: { tenantId: ctx.tenantId! }, _min: { criadoDia: true } }));
    return r._min.criadoDia ? doBanco(r._min.criadoDia) : null;
  }

  async registrarColeta(ctx: ContextoAcesso, { recentesContinuaDe, releituraContinuaDe, releituraConcluidaEm, ...c }: Coleta): Promise<void> {
    const dia = (d: string | null) => (d ? paraBanco(d) : null);
    await this.prisma.executar(ctx, undefined, (tx) =>
      tx.coletaNumeros.create({ data: { ...c, tenantId: ctx.tenantId!, recentesContinuaDe: dia(recentesContinuaDe), releituraContinuaDe: dia(releituraContinuaDe), releituraConcluidaEm: dia(releituraConcluidaEm) } }),
    );
  }
}

function* emLotes<T>(itens: readonly T[]): Generator<readonly T[]> {
  for (let i = 0; i < itens.length; i += LOTE) yield itens.slice(i, i + LOTE);
}
