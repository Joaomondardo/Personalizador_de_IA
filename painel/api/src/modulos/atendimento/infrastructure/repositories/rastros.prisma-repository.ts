import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { ErroAplicacao, ErroIndisponivel, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import { identificadorValido, SNAPSHOT_CURSOR_MAX_CHARS } from '../../domain/rastro';
import type {
  FiltroConversas,
  LinhaRastro,
  NovoRastro,
  PaginaConversasRastro,
  RastrosRepositorio,
} from '../../application/ports/rastros-repositorio.port';

interface LinhaConversa {
  /** Sempre presentes (vêm da CTE de parâmetros, mesmo com a página vazia). */
  ate: string;
  snapshot: string;
  /** Nulos na linha única de uma página vazia. */
  conversa_id: string | null;
  canal_tipo: string;
  primeira_em: Date;
  ultima_em: Date;
  mensagens: number;
  falhas: number;
  ultima_id: string;
  ultima_categoria: string;
  ultima_versao: number;
  ultimo_conteudo: string;
  cursor_instante: string;
}

interface CursorConversas {
  /** `now()` do banco na primeira página: só para exibir ("Lista de 14:32"). A visibilidade é a do `snapshot`. */
  ate: string;
  /** `pg_current_snapshot()::text` da primeira página: todas as páginas veem exatamente as mesmas linhas. */
  snapshot: string;
  instante: string;
  conversaId: string;
  canalTipo: string;
}

/** Instante com microssegundos em UTC, como sai do `to_char(... 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')` do banco. Nada além disso chega ao SQL. */
const INSTANTE_US = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/**
 * Formato e data REAIS: `Date.parse` aceita 31/02 (rola para março) e o ano 0000, que o Postgres recusa (22008, virava 500). A ida e
 * volta pelo `Date` (até os milissegundos) tem de reproduzir o texto, e o ano tem de ser pelo menos 1.
 */
export function instanteValido(v: string): boolean {
  if (!INSTANTE_US.test(v) || Number(v.slice(0, 4)) < 1) return false;
  const ms = `${v.slice(0, 23)}Z`;
  const d = new Date(ms);
  return !Number.isNaN(d.getTime()) && d.toISOString() === ms;
}

const FORMATO_INSTANTE = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';
const MAX_SNAPSHOT = SNAPSHOT_CURSOR_MAX_CHARS;
const XID8_MAX = 2n ** 64n - 1n;

/**
 * `pg_snapshot` em texto (`xmin:xmax:xip,xip,...`) com as mesmas regras da entrada do Postgres: só dígitos, xmin >= 1, xmin <= xmax,
 * xip em ordem crescente e dentro de [xmin, xmax). Assim um cursor forjado nunca chega ao SQL como erro de sintaxe (seria 500).
 */
export function snapshotValido(v: string): boolean {
  if (v.length > MAX_SNAPSHOT) return false;
  const m = /^(\d{1,20}):(\d{1,20}):((?:\d{1,20})(?:,\d{1,20})*)?$/.exec(v);
  if (!m) return false;
  const xmin = BigInt(m[1]!);
  const xmax = BigInt(m[2]!);
  if (xmin < 1n || xmax > XID8_MAX || xmin > xmax) return false;
  let anterior = xmin;
  for (const parte of m[3] ? m[3].split(',') : []) {
    const xip = BigInt(parte);
    if (xip < anterior || xip >= xmax) return false;
    anterior = xip;
  }
  return true;
}

/** A quem o cursor pertence: entra na assinatura, então um cursor de outra empresa ou de outro agente é recusado. */
export interface EscopoCursor {
  tenantId: string;
  agenteId: string;
}

const ROTULO_CHAVE_CURSOR = 'cursor-conversas';

/**
 * Chave do HMAC do cursor: HKDF-SHA256 da CHAVE_CREDENCIAIS com rótulo próprio (separação de domínio: nunca é a chave que cifra o
 * conteúdo nem a de outro uso). Sem valor padrão: quem não tem a chave não forja cursor.
 */
export function chaveDoCursor(chaveCredenciaisBase64: string): Buffer {
  return Buffer.from(hkdfSync('sha256', Buffer.from(chaveCredenciaisBase64, 'base64'), Buffer.alloc(0), ROTULO_CHAVE_CURSOR, 32));
}

const assinar = (corpo: string, escopo: EscopoCursor, chave: Buffer): Buffer =>
  createHmac('sha256', chave).update(JSON.stringify([escopo.tenantId, escopo.agenteId, corpo])).digest();

/**
 * Cursor keyset (ate, snapshot, ultima_em, conversa_id, canal_tipo) em `<JSON base64url>.<HMAC-SHA256 base64url>`: o id da conversa vem
 * do canal e pode ter qualquer caractere. O HMAC cobre empresa, agente e o corpo, e é conferido em tempo constante ANTES de ler o corpo:
 * cursor adulterado, forjado, de outro agente ou de outra empresa, de formato antigo (sem assinatura) ou ilegível: null (400).
 * Os instantes vão com microssegundos (o `Date` do JS só tem milissegundos e repetiria ou pularia conversas). Mesmo assinado, o corpo
 * ainda é validado (data real, snapshot no formato do Postgres, ids sem NUL nem substituto isolado): defesa em profundidade.
 */
export function lerCursorConversas(cursor: string | undefined, chave: Buffer, escopo: EscopoCursor): CursorConversas | null {
  if (!cursor) return null;
  try {
    const partes = cursor.split('.');
    if (partes.length !== 2) return null;
    const [corpo, assinatura] = partes as [string, string];
    const esperada = assinar(corpo, escopo, chave);
    const recebida = Buffer.from(assinatura, 'base64url');
    if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return null;
    const v: unknown = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (!Array.isArray(v) || v.length !== 5 || !v.every((x) => typeof x === 'string')) return null;
    const [ate, snapshot, instante, conversaId, canalTipo] = v as [string, string, string, string, string];
    if (!instanteValido(ate) || !instanteValido(instante) || !snapshotValido(snapshot)) return null;
    if (!identificadorValido(conversaId) || !identificadorValido(canalTipo)) return null;
    return { ate, snapshot, instante, conversaId, canalTipo };
  } catch {
    return null;
  }
}

export function escreverCursorConversas(c: CursorConversas, chave: Buffer, escopo: EscopoCursor): string {
  const corpo = Buffer.from(JSON.stringify([c.ate, c.snapshot, c.instante, c.conversaId, c.canalTipo])).toString('base64url');
  return `${corpo}.${assinar(corpo, escopo, chave).toString('base64url')}`;
}

/** Idade máxima de um cursor: limita quantas conversas a lista precisa recalcular (ADR resumo-de-conversas §2.2). */
export const PRAZO_CURSOR_CONVERSAS = '30 minutes';

/** Rede de proteção da consulta da lista (docs/operacao.md, seção 8). */
export const TEMPO_MAXIMO_LISTA = '5s';
const SQLSTATE_CANCELADA_POR_TEMPO = '57014';

/**
 * SQLSTATE de uma falha do Prisma fora do `$queryRaw` (`createMany`): vem em `meta.code` ou só dentro da mensagem (`code: "55P03"`).
 * `P2034` e afins são códigos do Prisma, não do banco.
 */
export function sqlstateDe(erro: unknown): string | undefined {
  const e = erro as { message?: unknown; meta?: { code?: unknown } } | null;
  const naMensagem = typeof e?.message === 'string' ? /code: "([0-9A-Z]{5})"/.exec(e.message)?.[1] : undefined;
  return [e?.meta?.code, naMensagem].find((c): c is string => typeof c === 'string' && /^(?!P\d{4}$)[0-9A-Z]{5}$/.test(c));
}

/** Consulta cancelada pelo `statement_timeout` (SQLSTATE 57014), como o Prisma a entrega em `$queryRaw`. */
function foiCanceladaPorTempo(erro: unknown): boolean {
  const e = erro as { code?: unknown; meta?: { code?: unknown } } | null;
  return e?.meta?.code === SQLSTATE_CANCELADA_POR_TEMPO || e?.code === SQLSTATE_CANCELADA_POR_TEMPO;
}

/**
 * Roda a consulta da lista com `statement_timeout` de 5 s (`TEMPO_MAXIMO_LISTA`) só nesta transação (`set_config(..., true)`; o valor anterior volta
 * se a transação seguir em uso). Estouro (57014): 503 com mensagem fixa em português, sem texto da consulta nem dado de conversa.
 */
async function comTempoMaximo<T>(tx: Prisma.TransactionClient, consulta: () => Promise<T>): Promise<T> {
  const [{ anterior }] = await tx.$queryRaw<Array<{ anterior: string }>>`SELECT current_setting('statement_timeout') AS anterior`;
  await tx.$queryRaw`SELECT set_config('statement_timeout', ${TEMPO_MAXIMO_LISTA}, true)`;
  try {
    const resultado = await consulta();
    await tx.$queryRaw`SELECT set_config('statement_timeout', ${anterior}, true)`;
    return resultado;
  } catch (erro) {
    if (foiCanceladaPorTempo(erro)) {
      throw new ErroIndisponivel('A lista de conversas demorou demais para carregar. Tente novamente em instantes.', 'LISTA_DEMORADA');
    }
    throw erro;
  }
}

@Injectable()
export class RastrosPrismaRepository implements RastrosRepositorio {
  private readonly chaveCursor: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AMBIENTE) ambiente: Ambiente,
  ) {
    this.chaveCursor = chaveDoCursor(ambiente.CHAVE_CREDENCIAIS);
  }

  inserir(ctx: ContextoAcesso, r: NovoRastro, t?: TransacaoCtx): Promise<void> {
    return this.prisma.executar(ctx, t, async (tx) => {
      // ADR resumo-de-conversas §2.1: UMA linha por chamada, sem trocar o isolamento (READ COMMITTED). O resumo por conversa é
      // mantido pelo banco (gatilho) e não pode ser escrito aqui.
      // skipDuplicates = ON CONFLICT DO NOTHING no índice único: retry do job não duplica nem falha.
      await tx.executionTrace.createMany({
        data: [
          {
            tenantId: r.tenantId,
            agentId: r.agenteId,
            versaoId: r.versaoId,
            versaoNumero: r.versaoNumero,
            canalTipo: r.canalTipo,
            conversaId: r.conversaId,
            mensagemId: r.mensagemId,
            requestId: r.requestId,
            categoria: r.categoria,
            status: r.status,
            codigoFalha: r.codigoFalha,
            encerramento: r.encerramento,
            qtdFerramentas: r.qtdFerramentas,
            qtdFontes: r.qtdFontes,
            tokensEntrada: r.tokensEntrada,
            tokensSaida: r.tokensSaida,
            duracaoMs: r.duracaoMs,
            conteudoCifrado: r.conteudoCifrado,
          },
        ],
        skipDuplicates: true,
      }).catch((erro: unknown) => {
        // Só o SQLSTATE sobe junto, para o log distinguir trava, deadlock e falha do gatilho. Nunca a mensagem do erro.
        const sqlstate = sqlstateDe(erro);
        if (sqlstate && erro instanceof Error) Object.assign(erro, { sqlstate });
        throw erro;
      });
    });
  }

  listarConversas(ctx: ContextoAcesso, agenteId: string, filtro: FiltroConversas, t?: TransacaoCtx): Promise<PaginaConversasRastro> {
    const tenantId = ctx.exigirTenant();
    const escopo: EscopoCursor = { tenantId, agenteId };
    const cursor = lerCursorConversas(filtro.cursor, this.chaveCursor, escopo);
    // Cursor ilegível (lixo, formato antigo, instante falso): 400, nunca a lista do início em silêncio.
    if (filtro.cursor && !cursor) throw new ErroValidacao('Cursor inválido.', [{ campo: 'cursor', mensagem: 'Cursor inválido.' }]);
    return this.prisma.executar(ctx, t, async (tx) => {
      // Instantâneo EXATO: a primeira página captura o snapshot do Postgres e as seguintes o herdam do cursor. Só entram linhas
      // visíveis nele (`pg_visible_in_snapshot`), ou com `tx_id` >= xmax atual, que só existe em linha restaurada de dump.
      //
      // Desempenho (docs/arquitetura/resumo-de-conversas.md): a lista lê o resumo por conversa por índice. Conversa cujo resumo é
      // visível no snapshot está como estava nele (`estaveis`); a que mudou depois é recalculada do histórico (`recalculadas`).
      if (cursor) {
        // Relógio do banco, o mesmo que gravou `ate`.
        const [{ expirado }] = await tx.$queryRaw<Array<{ expirado: boolean }>>`
          SELECT clock_timestamp() - ${cursor.ate}::timestamptz > ${PRAZO_CURSOR_CONVERSAS}::interval AS expirado`;
        if (expirado) {
          throw new ErroAplicacao('LISTA_EXPIRADA', 'A lista ficou desatualizada. Recarregue para ver as conversas mais recentes.', 410);
        }
      }
      // Literal (não parâmetro) para o planejador usar o índice parcial de falhas.
      const soFalhas = filtro.somenteFalhas ? Prisma.sql`AND c.falhas > 0` : Prisma.empty;
      const depoisDoCursor = cursor
        ? Prisma.sql`AND c.ultima_em <= ${cursor.instante}::timestamptz AND (c.ultima_em, c.conversa_id, c.canal_tipo) < (${cursor.instante}::timestamptz, ${cursor.conversaId}::text, ${cursor.canalTipo}::text)`
        : Prisma.empty;
      const ordem = Prisma.sql`ORDER BY c.ultima_em DESC, c.conversa_id DESC, c.canal_tipo DESC LIMIT ${filtro.limite + 1}::int`;
      const linhas = await comTempoMaximo(tx, () => tx.$queryRaw<LinhaConversa[]>`
        WITH p AS (
          SELECT s.snapshot, s.snapshot::pg_snapshot AS snap, pg_snapshot_xmax(pg_current_snapshot()) AS xmax_agora, s.ate
          FROM (
            SELECT coalesce(${cursor?.snapshot ?? null}::text, pg_current_snapshot()::text) AS snapshot,
                   coalesce(${cursor?.ate ?? null}::text, to_char(clock_timestamp() AT TIME ZONE 'UTC', ${FORMATO_INSTANTE})) AS ate
          ) s
        ),
        estaveis AS (
          SELECT c.conversa_id, c.canal_tipo, c.primeira_em, c.ultima_em, c.mensagens, c.falhas, c.ultima_trace_id AS ultima_id
          FROM conversation_trace_summaries c
          WHERE c.tenant_id = ${tenantId}::uuid AND c.agent_id = ${agenteId}::uuid
            AND (c.tx_id >= (SELECT xmax_agora FROM p) OR pg_visible_in_snapshot(c.tx_id, (SELECT snap FROM p)))
            ${soFalhas} ${depoisDoCursor}
          ${ordem}
        ),
        alteradas AS (
          SELECT r.conversa_id, r.canal_tipo
          FROM conversation_trace_summaries r
          WHERE r.tenant_id = ${tenantId}::uuid AND r.agent_id = ${agenteId}::uuid
            AND r.tx_id >= (SELECT pg_snapshot_xmin(snap) FROM p) AND r.tx_id < (SELECT xmax_agora FROM p)
            AND NOT pg_visible_in_snapshot(r.tx_id, (SELECT snap FROM p))
            ${cursor ? Prisma.sql`AND r.primeira_em <= ${cursor.instante}::timestamptz` : Prisma.sql`AND false`}
        ),
        recalculadas AS (
          SELECT c.* FROM (
            SELECT a.conversa_id, a.canal_tipo, n.*
            FROM alteradas a
            CROSS JOIN LATERAL (
              SELECT min(e.criado_em) AS primeira_em, max(e.criado_em) AS ultima_em, count(*)::int AS mensagens,
                     count(*) FILTER (WHERE e.categoria = 'falha' OR e.status = 'falha')::int AS falhas,
                     (array_agg(e.id ORDER BY e.criado_em DESC, e.id DESC))[1] AS ultima_id
              FROM execution_traces e, p
              WHERE e.tenant_id = ${tenantId}::uuid AND e.agent_id = ${agenteId}::uuid
                AND e.conversa_id = a.conversa_id AND e.canal_tipo = a.canal_tipo
                AND (e.tx_id >= p.xmax_agora OR pg_visible_in_snapshot(e.tx_id, p.snap))
              HAVING count(*) > 0
            ) n
          ) c
          WHERE true ${soFalhas} ${depoisDoCursor}
        ),
        pagina AS (
          SELECT c.conversa_id, c.canal_tipo, c.primeira_em, c.ultima_em, c.mensagens, c.falhas,
                 u.id::text AS ultima_id, u.categoria AS ultima_categoria, u.versao_numero AS ultima_versao, u.conteudo_cifrado AS ultimo_conteudo,
                 to_char(c.ultima_em AT TIME ZONE 'UTC', ${FORMATO_INSTANTE}) AS cursor_instante
          FROM (
            SELECT * FROM (SELECT * FROM estaveis UNION ALL SELECT * FROM recalculadas) c
            ${ordem}
          ) c
          JOIN execution_traces u ON u.id = c.ultima_id AND u.tenant_id = ${tenantId}::uuid
        )
        SELECT p.ate, p.snapshot, pg.*
        FROM p LEFT JOIN pagina pg ON true
        ORDER BY pg.ultima_em DESC NULLS LAST, pg.conversa_id DESC, pg.canal_tipo DESC`);
      const { ate, snapshot } = linhas[0]!;
      const comConversa = linhas.filter((l) => l.conversa_id !== null);
      const pagina = comConversa.slice(0, filtro.limite);
      const ultima = pagina[pagina.length - 1];
      return {
        ate,
        itens: pagina.map((l) => ({
          conversaId: l.conversa_id!,
          canalTipo: l.canal_tipo,
          primeiraEm: l.primeira_em,
          ultimaEm: l.ultima_em,
          mensagens: l.mensagens,
          falhas: l.falhas,
          ultimaId: l.ultima_id,
          ultimaCategoria: l.ultima_categoria,
          ultimaVersao: l.ultima_versao,
          ultimoConteudoCifrado: l.ultimo_conteudo,
        })),
        proximoCursor:
          comConversa.length > filtro.limite && ultima
            ? escreverCursorConversas({ ate, snapshot, instante: ultima.cursor_instante, conversaId: ultima.conversa_id!, canalTipo: ultima.canal_tipo }, this.chaveCursor, escopo)
            : null,
      };
    });
  }

  linhasDaConversa(ctx: ContextoAcesso, agenteId: string, conversaId: string, limite: number, t?: TransacaoCtx): Promise<LinhaRastro[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // As mais recentes primeiro (o limite corta as antigas) e depois em ordem crescente para a linha do tempo.
      const linhas = await tx.executionTrace.findMany({
        where: { tenantId, agentId: agenteId, conversaId },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: limite,
      });
      return linhas.reverse().map((l) => ({
        id: l.id,
        criadoEm: l.criadoEm,
        canalTipo: l.canalTipo,
        conversaId: l.conversaId,
        versaoId: l.versaoId,
        versaoNumero: l.versaoNumero,
        requestId: l.requestId,
        categoria: l.categoria,
        status: l.status,
        codigoFalha: l.codigoFalha,
        encerramento: l.encerramento,
        tokensEntrada: l.tokensEntrada,
        tokensSaida: l.tokensSaida,
        duracaoMs: l.duracaoMs,
        conteudoCifrado: l.conteudoCifrado,
      }));
    });
  }
}
