import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { nomeParaOCliente } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  ChunkParaGravar,
  ConhecimentoRepositorio,
  ItemOrfao,
  NovaRevisao,
  NovoUsoVisao,
  ResumoUsoVisao,
  RevisaoBasica,
} from '../../application/ports/conhecimento-repositorio.port';
import type { ItemRef } from '../../domain/nova-revisao';
import type { ItensNaoProntosDoCard } from '../../domain/revisao';
import {
  type BaseConhecimento,
  type CartaoSelecao,
  calcularDisponibilidade,
  type FiltroBases,
  type ItemConhecimento,
  type ItemParaProcessar,
  JOB_PROCESSAR_ITEM,
  type NovoItem,
  type ResumoBase,
  type RevisaoHistorico,
  type StatusItem,
  type TipoBase,
  type TipoItem,
} from '../../domain/tipos';

/** Colunas do item sem `conteudo` (texto extraído, potencialmente grande). */
const SEM_CONTEUDO = {
  id: true, baseId: true, itemLogicoId: true, tipo: true, titulo: true, origem: true, pergunta: true, resposta: true,
  status: true, erro: true, tamanhoBytes: true, cardId: true, criadoEm: true, atualizadoEm: true,
} as const;

type LinhaItem = Prisma.KnowledgeItemGetPayload<{ select: typeof SEM_CONTEUDO }>;

interface LinhaResumo {
  id: string;
  nome: string;
  descricao: string;
  tipo: string;
  revisao_atual_id: string | null;
  numero_revisao: number | null;
  total: number;
  prontos: number;
  processando: number;
  erros: number;
  tamanho: number;
  arquivada_em: Date | null;
  criado_em: Date;
  atualizado_em: Date;
}

const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);
const vetorLiteral = (v: number[]) => `[${v.join(',')}]`;
const LOTE_CHUNKS = 200;

const paraItem = (l: LinhaItem): ItemConhecimento => ({
  id: l.id,
  baseId: l.baseId,
  itemLogicoId: l.itemLogicoId,
  tipo: l.tipo as TipoItem,
  titulo: l.titulo,
  origem: l.origem,
  pergunta: l.pergunta,
  resposta: l.resposta,
  status: l.status as StatusItem,
  erro: l.erro,
  tamanhoBytes: l.tamanhoBytes,
  cardId: l.cardId,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

const paraBase = (b: Prisma.KnowledgeBaseGetPayload<object>): BaseConhecimento => ({ ...b, tipo: b.tipo as TipoBase });

const paraResumo = (l: LinhaResumo): ResumoBase => {
  const contagem = { total: l.total, prontos: l.prontos, processando: l.processando, erros: l.erros };
  return {
    id: l.id,
    nome: l.nome,
    descricao: l.descricao,
    tipo: l.tipo as TipoBase,
    revisaoAtualId: l.revisao_atual_id,
    numeroRevisao: l.numero_revisao,
    quantidadeItens: l.total,
    itensProntos: l.prontos,
    itensProcessando: l.processando,
    itensComErro: l.erros,
    tamanhoBytes: Number(l.tamanho),
    disponibilidade: calcularDisponibilidade(l.arquivada_em !== null, contagem),
    arquivadaEm: l.arquivada_em,
    criadoEm: l.criado_em,
    atualizadoEm: l.atualizado_em,
  };
};

/** Toda consulta repete `tenant_id = ctx.tenantId`: MASTER e UPP rodam em escopo global e o RLS sozinho não os limita. */
@Injectable()
export class ConhecimentoPrismaRepository implements ConhecimentoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Bases ----------

  criarBase(ctx: ContextoAcesso, dados: { nome: string; descricao: string; tipo: TipoBase }, t?: TransacaoCtx): Promise<BaseConhecimento> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => paraBase(await tx.knowledgeBase.create({ data: { tenantId, ...dados } })));
  }

  async registrarUsoVisao(ctx: ContextoAcesso, uso: NovoUsoVisao, t?: TransacaoCtx): Promise<void> {
    await this.prisma.executar(ctx, t, async (tx) => {
      // createMany: INSERT sem RETURNING; a tabela é só de inserção.
      await tx.visionUsage.createMany({ data: [uso] });
    });
  }

  reservarPaginasVisao(ctx: ContextoAcesso, r: { paginas: number; limite: number; agora: Date }, t?: TransacaoCtx): Promise<string | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // Uma instrução só: a segunda leitura espera a trava da linha do dia e confere a condição já com a soma da primeira.
      const linhas = await tx.$queryRaw<Array<{ dia: string }>>`
        INSERT INTO vision_daily_pages (tenant_id, dia, paginas)
        SELECT ${tenantId}::uuid, (${r.agora}::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date, ${r.paginas}::int
         WHERE ${r.paginas}::int <= ${r.limite}::int
        ON CONFLICT (tenant_id, dia) DO UPDATE
           SET paginas = vision_daily_pages.paginas + EXCLUDED.paginas, atualizado_em = now()
         WHERE vision_daily_pages.paginas + EXCLUDED.paginas <= ${r.limite}::int
        RETURNING dia::text AS dia`;
      return linhas[0]?.dia ?? null;
    });
  }

  paginasVisaoDoDia(ctx: ContextoAcesso, agora: Date, t?: TransacaoCtx): Promise<number> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ paginas: number }>>`
        SELECT paginas FROM vision_daily_pages
         WHERE tenant_id = ${tenantId}::uuid AND dia = (${agora}::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date`;
      return linhas[0]?.paginas ?? 0;
    });
  }

  async devolverPaginasVisao(ctx: ContextoAcesso, r: { paginas: number; dia: string }, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.$executeRaw`
      UPDATE vision_daily_pages SET paginas = greatest(paginas - ${r.paginas}::int, 0), atualizado_em = now()
       WHERE tenant_id = ${tenantId}::uuid AND dia = ${r.dia}::date`);
  }

  resumirUsoVisao(ctx: ContextoAcesso, de: Date, ate: Date): Promise<ResumoUsoVisao> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, undefined, async (tx) => {
      const a = await tx.visionUsage.aggregate({
        where: { tenantId, criadoEm: { gte: de, lt: ate } },
        _count: { _all: true },
        _sum: { tokensEntrada: true, tokensSaida: true },
      });
      return { arquivos: a._count._all, tokensEntrada: a._sum.tokensEntrada ?? 0, tokensSaida: a._sum.tokensSaida ?? 0 };
    });
  }

  obterBase(ctx: ContextoAcesso, baseId: string, opcoes: { bloquear?: boolean } = {}, t?: TransacaoCtx): Promise<BaseConhecimento | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      if (opcoes.bloquear) {
        // Serializa quem cria revisão da mesma base: o número da revisão é sequencial e único.
        const linhas = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id::text AS id FROM knowledge_bases WHERE id = ${baseId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
        if (!linhas.length) return null;
      }
      const base = await tx.knowledgeBase.findFirst({ where: { id: baseId, tenantId } });
      return base ? paraBase(base) : null;
    });
  }

  async atualizarBase(ctx: ContextoAcesso, baseId: string, dados: { nome?: string; descricao?: string }, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.knowledgeBase.updateMany({ where: { id: baseId, tenantId }, data: dados }));
  }

  async definirArquivamento(ctx: ContextoAcesso, baseId: string, arquivadaEm: Date | null, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.knowledgeBase.updateMany({ where: { id: baseId, tenantId }, data: { arquivadaEm } }));
  }

  private async consultarResumos(
    tx: Prisma.TransactionClient,
    tenantId: string,
    f: { baseId?: string; busca?: string; tipo?: TipoBase; arquivadas: boolean; somenteSelecionaveis?: boolean },
  ): Promise<ResumoBase[]> {
    const condicoes: Prisma.Sql[] = [Prisma.sql`b.tenant_id = ${tenantId}::uuid`];
    if (f.baseId) condicoes.push(Prisma.sql`b.id = ${f.baseId}::uuid`);
    if (!f.arquivadas) condicoes.push(Prisma.sql`b.arquivada_em IS NULL`);
    if (f.tipo) condicoes.push(Prisma.sql`b.tipo = ${f.tipo}`);
    if (f.somenteSelecionaveis) condicoes.push(Prisma.sql`b.revisao_atual_id IS NOT NULL`);
    if (f.busca) {
      const padrao = `%${escaparLike(f.busca)}%`;
      condicoes.push(Prisma.sql`(b.nome ILIKE ${padrao} OR b.descricao ILIKE ${padrao})`);
    }
    const linhas = await tx.$queryRaw<LinhaResumo[]>`
      SELECT b.id::text AS id, b.nome, b.descricao, b.tipo, b.revisao_atual_id::text AS revisao_atual_id,
             r.numero AS numero_revisao,
             count(i.id)::int AS total,
             (count(i.id) FILTER (WHERE i.status = 'PRONTO'))::int AS prontos,
             (count(i.id) FILTER (WHERE i.status = 'PROCESSANDO'))::int AS processando,
             (count(i.id) FILTER (WHERE i.status = 'ERRO'))::int AS erros,
             coalesce(sum(i.tamanho_bytes), 0)::float8 AS tamanho,
             b.arquivada_em, b.criado_em, b.atualizado_em
      FROM knowledge_bases b
      LEFT JOIN knowledge_revisions r ON r.id = b.revisao_atual_id AND r.tenant_id = b.tenant_id
      LEFT JOIN knowledge_revision_items ri ON ri.revisao_id = b.revisao_atual_id AND ri.tenant_id = b.tenant_id
      LEFT JOIN knowledge_items i ON i.id = ri.item_id AND i.tenant_id = b.tenant_id
      WHERE ${Prisma.join(condicoes, ' AND ')}
      GROUP BY b.id, r.numero
      ORDER BY ${f.somenteSelecionaveis ? Prisma.sql`lower(b.nome) ASC` : Prisma.sql`b.atualizado_em DESC, b.id`}`;
    return linhas.map(paraResumo);
  }

  listarBases(ctx: ContextoAcesso, filtro: FiltroBases, t?: TransacaoCtx): Promise<ResumoBase[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, (tx) => this.consultarResumos(tx, tenantId, filtro));
  }

  obterResumoBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<ResumoBase | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => (await this.consultarResumos(tx, tenantId, { baseId, arquivadas: true }))[0] ?? null);
  }

  listarParaSelecao(ctx: ContextoAcesso, busca: string | undefined, t?: TransacaoCtx): Promise<CartaoSelecao[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const resumos = await this.consultarResumos(tx, tenantId, { busca, arquivadas: false, somenteSelecionaveis: true });
      return resumos.map((r) => ({
        baseId: r.id,
        nome: r.nome,
        descricao: r.descricao,
        tipo: r.tipo,
        revisaoAtualId: r.revisaoAtualId!,
        numeroRevisao: r.numeroRevisao!,
        quantidadeItens: r.quantidadeItens,
        itensProntos: r.itensProntos,
        tamanhoBytes: r.tamanhoBytes,
        disponibilidade: r.disponibilidade,
        atualizadoEm: r.atualizadoEm,
      }));
    });
  }

  // ---------- Itens ----------

  inserirItem(ctx: ContextoAcesso, item: NovoItem, t?: TransacaoCtx): Promise<ItemConhecimento> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) =>
      paraItem(
        await tx.knowledgeItem.create({
          data: { tenantId, ...item, origem: item.origem ?? '', pergunta: item.pergunta ?? '', resposta: item.resposta ?? '', cardId: item.cardId ?? null, status: 'PROCESSANDO' },
          select: SEM_CONTEUDO,
        }),
      ),
    );
  }

  obterItem(ctx: ContextoAcesso, baseId: string, itemId: string, t?: TransacaoCtx): Promise<ItemConhecimento | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const item = await tx.knowledgeItem.findFirst({ where: { id: itemId, baseId, tenantId }, select: SEM_CONTEUDO });
      return item ? paraItem(item) : null;
    });
  }

  obterItemParaProcessar(ctx: ContextoAcesso, itemId: string, t?: TransacaoCtx): Promise<ItemParaProcessar | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const item = await tx.knowledgeItem.findFirst({ where: { id: itemId, tenantId } });
      return item ? { ...paraItem(item), tenantId: item.tenantId, conteudo: item.conteudo } : null;
    });
  }

  listarItensDaRevisao(ctx: ContextoAcesso, revisaoId: string, t?: TransacaoCtx): Promise<ItemConhecimento[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const itens = await tx.knowledgeItem.findMany({
        where: { tenantId, revisoes: { some: { revisaoId, tenantId } } },
        select: SEM_CONTEUDO,
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
      });
      return itens.map(paraItem);
    });
  }

  async salvarConteudoExtraido(ctx: ContextoAcesso, itemId: string, conteudo: string, tamanhoBytes: number, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.knowledgeItem.updateMany({ where: { id: itemId, tenantId }, data: { conteudo, tamanhoBytes } }));
  }

  async gravarChunks(ctx: ContextoAcesso, itemId: string, chunks: ChunkParaGravar[], t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, async (tx) => {
      for (let i = 0; i < chunks.length; i += LOTE_CHUNKS) {
        const lote = chunks.slice(i, i + LOTE_CHUNKS);
        // Vetores não passam pelo Prisma (Unsupported): texto '[...]' com cast ::vector.
        await tx.$executeRaw`
          INSERT INTO knowledge_chunks (id, item_id, tenant_id, ordem, texto, embedding)
          SELECT gen_random_uuid(), ${itemId}::uuid, ${tenantId}::uuid, x.ordem, x.texto, x.vetor::vector
          FROM unnest(${lote.map((c) => c.ordem)}::int[], ${lote.map((c) => c.texto)}::text[], ${lote.map((c) => vetorLiteral(c.embedding))}::text[])
            AS x(ordem, texto, vetor)
          ON CONFLICT (item_id, ordem) DO UPDATE SET texto = EXCLUDED.texto, embedding = EXCLUDED.embedding`;
      }
    });
  }

  async transitarItem(ctx: ContextoAcesso, itemId: string, de: StatusItem, para: StatusItem, erro: string | null, t?: TransacaoCtx): Promise<boolean> {
    const tenantId = ctx.exigirTenant();
    const alterados = await this.prisma.executar(ctx, t, (tx) => tx.$executeRaw`
      UPDATE knowledge_items SET status = ${para}::"StatusItem", erro = ${erro}, atualizado_em = now()
      WHERE id = ${itemId}::uuid AND tenant_id = ${tenantId}::uuid AND status = ${de}::"StatusItem"`);
    return alterados > 0;
  }

  marcarOrfaosComoErro(ctx: ContextoAcesso, erro: string): Promise<ItemOrfao[]> {
    // Rotina de sistema (partida do processo): única consulta que atravessa tenants, em escopo global.
    return this.prisma.comContexto(ctx, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ item_id: string; tenant_id: string; base_id: string }>>`
        UPDATE knowledge_items i SET status = 'ERRO'::"StatusItem", erro = ${erro}, atualizado_em = now()
        WHERE i.status = 'PROCESSANDO'::"StatusItem"
          AND NOT EXISTS (
            SELECT 1 FROM jobs j
            WHERE j.tenant_id = i.tenant_id AND j.tipo = ${JOB_PROCESSAR_ITEM}
              AND j.status IN ('PENDENTE'::"StatusJob", 'EXECUTANDO'::"StatusJob")
              AND j.payload->>'itemId' = i.id::text)
        RETURNING i.id::text AS item_id, i.tenant_id::text AS tenant_id, i.base_id::text AS base_id`;
      return linhas.map((l) => ({ itemId: l.item_id, tenantId: l.tenant_id, baseId: l.base_id }));
    });
  }

  async dadosDoJobDeProcessamento(ctx: ContextoAcesso, jobId: string): Promise<{ baseId: string; itemId: string; arquivo?: string } | null> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.comContexto(ctx, (tx) => tx.$queryRaw<Array<{ payload: Record<string, unknown> }>>`
      SELECT payload FROM jobs
      WHERE id = ${jobId}::uuid AND tenant_id = ${tenantId}::uuid AND tipo = ${JOB_PROCESSAR_ITEM}`);
    const p = linhas[0]?.payload;
    if (!p || typeof p.itemId !== 'string' || typeof p.baseId !== 'string') return null;
    return { baseId: p.baseId, itemId: p.itemId, ...(typeof p.arquivo === 'string' ? { arquivo: p.arquivo } : {}) };
  }

  // ---------- Revisões ----------

  ultimaRevisao(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<RevisaoBasica | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const r = await tx.knowledgeRevision.findFirst({ where: { baseId, tenantId }, orderBy: { numero: 'desc' } });
      return r ? { id: r.id, baseId: r.baseId, numero: r.numero, modeloEmbedding: r.modeloEmbedding } : null;
    });
  }

  referenciasDaRevisao(ctx: ContextoAcesso, revisaoId: string, t?: TransacaoCtx): Promise<ItemRef[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ item_id: string; item_logico_id: string }>>`
        SELECT i.id::text AS item_id, i.item_logico_id::text AS item_logico_id
        FROM knowledge_revision_items ri
        JOIN knowledge_items i ON i.id = ri.item_id AND i.tenant_id = ri.tenant_id
        WHERE ri.revisao_id = ${revisaoId}::uuid AND ri.tenant_id = ${tenantId}::uuid
        ORDER BY i.criado_em ASC, i.id ASC`;
      return linhas.map((l) => ({ itemId: l.item_id, itemLogicoId: l.item_logico_id }));
    });
  }

  cardsProntosDasRevisoes(ctx: ContextoAcesso, revisaoIds: string[], t?: TransacaoCtx): Promise<string[]> {
    const tenantId = ctx.exigirTenant();
    if (!revisaoIds.length) return Promise.resolve([]);
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ card_id: string }>>`
        SELECT DISTINCT i.card_id
        FROM knowledge_revision_items ri
        JOIN knowledge_items i ON i.id = ri.item_id AND i.tenant_id = ri.tenant_id
        WHERE ri.revisao_id = ANY(${revisaoIds}::uuid[]) AND ri.tenant_id = ${tenantId}::uuid
          AND i.status = 'PRONTO' AND i.card_id IS NOT NULL
        ORDER BY i.card_id`;
      return linhas.map((l) => l.card_id);
    });
  }

  itensNaoProntosDosCards(ctx: ContextoAcesso, revisaoIds: string[], t?: TransacaoCtx): Promise<ItensNaoProntosDoCard[]> {
    const tenantId = ctx.exigirTenant();
    if (!revisaoIds.length) return Promise.resolve([]);
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ card_id: string; base_id: string; processando: number; com_erro: number }>>`
        SELECT i.card_id, i.base_id::text AS base_id,
               (count(*) FILTER (WHERE i.status = 'PROCESSANDO'))::int AS processando,
               (count(*) FILTER (WHERE i.status = 'ERRO'))::int AS com_erro
        FROM knowledge_revision_items ri
        JOIN knowledge_items i ON i.id = ri.item_id AND i.tenant_id = ri.tenant_id
        WHERE ri.revisao_id = ANY(${revisaoIds}::uuid[]) AND ri.tenant_id = ${tenantId}::uuid
          AND i.status IN ('PROCESSANDO', 'ERRO') AND i.card_id IS NOT NULL
        GROUP BY i.card_id, i.base_id
        ORDER BY i.card_id, i.base_id`;
      return linhas.map((l) => ({ cardId: l.card_id, baseId: l.base_id, processando: l.processando, comErro: l.com_erro }));
    });
  }

  inserirRevisao(ctx: ContextoAcesso, nova: NovaRevisao, t?: TransacaoCtx): Promise<RevisaoBasica> {
    const tenantId = ctx.exigirTenant();
    const autorId = ctx.usuarioId;
    if (!autorId) throw new Error('Revisão de base exige um usuário autor.');
    return this.prisma.executar(ctx, t, async (tx) => {
      const revisao = await tx.knowledgeRevision.create({
        data: { baseId: nova.baseId, tenantId, numero: nova.numero, modeloEmbedding: nova.modeloEmbedding, resumo: nova.resumo, autorId, autorNome: nomeParaOCliente(ctx).slice(0, 200) },
      });
      if (nova.itens.length) {
        await tx.knowledgeRevisionItem.createMany({ data: nova.itens.map((i) => ({ revisaoId: revisao.id, itemId: i.itemId, tenantId })) });
      }
      await tx.knowledgeBase.updateMany({ where: { id: nova.baseId, tenantId }, data: { revisaoAtualId: revisao.id } });
      return { id: revisao.id, baseId: revisao.baseId, numero: revisao.numero, modeloEmbedding: revisao.modeloEmbedding };
    });
  }

  listarRevisoes(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<RevisaoHistorico[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<
        Array<{ id: string; numero: number; resumo: string; autor_id: string; autor_nome: string | null; modelo_embedding: string; itens: number; atual: boolean; criado_em: Date }>
      >`
        SELECT r.id::text AS id, r.numero, r.resumo, r.autor_id::text AS autor_id, r.autor_nome, r.modelo_embedding,
               (SELECT count(*)::int FROM knowledge_revision_items ri WHERE ri.revisao_id = r.id AND ri.tenant_id = r.tenant_id) AS itens,
               (b.revisao_atual_id = r.id) AS atual, r.criado_em
        FROM knowledge_revisions r
        JOIN knowledge_bases b ON b.id = r.base_id AND b.tenant_id = r.tenant_id
        WHERE r.base_id = ${baseId}::uuid AND r.tenant_id = ${tenantId}::uuid
        ORDER BY r.numero DESC`;
      return linhas.map((l) => ({
        id: l.id,
        numero: l.numero,
        resumo: l.resumo,
        autorId: l.autor_id,
        autorNome: l.autor_nome,
        modeloEmbedding: l.modelo_embedding,
        quantidadeItens: l.itens,
        atual: l.atual === true,
        criadoEm: l.criado_em,
      }));
    });
  }

  basesPorIds(ctx: ContextoAcesso, ids: string[], t?: TransacaoCtx): Promise<BaseConhecimento[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => (await tx.knowledgeBase.findMany({ where: { tenantId, id: { in: ids } } })).map(paraBase));
  }

  revisoesPorIds(ctx: ContextoAcesso, ids: string[], t?: TransacaoCtx): Promise<RevisaoBasica[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const revisoes = await tx.knowledgeRevision.findMany({ where: { tenantId, id: { in: ids } } });
      return revisoes.map((r) => ({ id: r.id, baseId: r.baseId, numero: r.numero, modeloEmbedding: r.modeloEmbedding }));
    });
  }
}
