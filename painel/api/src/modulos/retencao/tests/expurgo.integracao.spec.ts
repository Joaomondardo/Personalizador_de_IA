import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { ExpurgarVencidosUseCase } from '../application/use-cases/expurgar-vencidos.use-case';
import { CHAVE_RETENCAO_DIAS, PISO_DIAS, PRAZO_MAXIMO_DIAS, type TabelaExpurgo } from '../domain/prazos';
import { RetencaoPrismaRepository } from '../infrastructure/repositories/retencao.prisma-repository';

Logger.overrideLogger(false);

/**
 * Expurgo por prazo contra o Postgres real (migração 0035): função `expurgar_vencidos`, pisos, lote, papéis e gatilhos de
 * imutabilidade. Sem a migração aplicada no banco dos testes, o arquivo fica PULADO (nunca aprovado em silêncio).
 *
 * A função apaga por idade em TODAS as empresas. Para não tocar em dado de outros testes:
 * - quase tudo roda numa transação do dono desfeita no fim (as linhas de teste nascem e morrem nela; o que a função apagar de
 *   outras empresas volta no ROLLBACK);
 * - o que precisa ser visto por outra conexão (painel_app, use case via Prisma) usa linhas com criado_em de mais de 3650 dias
 *   (o prazo máximo configurável) numa empresa própria. A pré-condição abaixo exige que o banco não tenha outras linhas tão antigas.
 */
const TABELAS: readonly TabelaExpurgo[] = ['execution_traces', 'test_messages', 'token_audits', 'vision_usages', 'action_logs', 'audit_logs'];
const DIAS_ANTIGO = PRAZO_MAXIMO_DIAS + 50; // 3700: vence até com o maior prazo configurável
const DIAS_GUARDADO = PRAZO_MAXIMO_DIAS - 50; // 3600: vencido no padrão, guardado com prazo de 3650

async function migracao0035Aplicada(): Promise<boolean> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  try {
    await c.connect();
    return (await c.query(`SELECT to_regprocedure('expurgar_vencidos(text,integer,integer)') IS NOT NULL AS ok`)).rows[0]?.ok === true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => undefined);
  }
}

let migrado = false;
const sufixo = randomUUID().slice(0, 8);
const tenant = randomUUID();
const agente = randomUUID();
const sessao = randomUUID();

let dono: pg.Client;
let app: pg.Client;
let prisma: PrismaService;
let settingOriginal: unknown = null;
/** Linhas gravadas de verdade (fora de transação) para o painel_app e o use case. */
const fixas = { tracesAntigo: '', tracesGuardado: '' };

/** Insere uma linha de `tabela` na empresa de teste com criado_em = now() - `dias` dias. Devolve o id. */
async function inserir(c: pg.Client, tabela: TabelaExpurgo, dias: number): Promise<string> {
  const id = randomUUID();
  const quando = `now() - make_interval(days => $2::int)`;
  switch (tabela) {
    case 'execution_traces':
      await c.query(
        `INSERT INTO execution_traces (id, tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, categoria, conteudo_cifrado, criado_em)
         VALUES ($1, $3, $4, gen_random_uuid(), 1, 'simulado', 'conv-ret', $5, 'respondido', 'v1:x', ${quando})`,
        [id, dias, tenant, agente, `msg-${id}`]);
      break;
    case 'test_messages':
      await c.query(`INSERT INTO test_messages (id, tenant_id, sessao_id, papel, texto, criado_em) VALUES ($1, $3, $4, 'usuario', 'oi', ${quando})`, [id, dias, tenant, sessao]);
      break;
    case 'token_audits':
      await c.query(
        `INSERT INTO token_audits (id, tenant_id, agent_id, snapshot_id, modo, modelo, tokens_entrada, tokens_saida, chamadas_modelo, duracao_ms, status, criado_em)
         VALUES ($1, $3, $4, gen_random_uuid(), 'PRODUCAO', 'm', 1, 1, 1, 1, 'ok', ${quando})`,
        [id, dias, tenant, agente]);
      break;
    case 'vision_usages':
      await c.query(
        `INSERT INTO vision_usages (id, tenant_id, base_id, item_id, modelo, midia, tokens_entrada, tokens_saida, duracao_ms, criado_em)
         VALUES ($1, $3, gen_random_uuid(), gen_random_uuid(), 'm', 'image/png', 1, 1, 1, ${quando})`,
        [id, dias, tenant]);
      break;
    case 'action_logs':
      await c.query(
        `INSERT INTO action_logs (id, tenant_id, agent_id, snapshot_id, modo, conversa_id, acao, simulada, sucesso, criado_em)
         VALUES ($1, $3, $4, gen_random_uuid(), 'PRODUCAO', 'conv-ret', 'teste', false, true, ${quando})`,
        [id, dias, tenant, agente]);
      break;
    case 'audit_logs':
      await c.query(`INSERT INTO audit_logs (id, tenant_id, tipo, criado_em) VALUES ($1, $3, 'teste.retencao', ${quando})`, [id, dias, tenant]);
      break;
  }
  return id;
}

async function existe(c: pg.Client, tabela: TabelaExpurgo, id: string): Promise<boolean> {
  return ((await c.query(`SELECT 1 FROM ${tabela} WHERE id = $1`, [id])).rowCount ?? 0) > 0;
}

async function expurgar(c: pg.Client, tabela: string, dias: number | null, lote: number | null): Promise<number> {
  return (await c.query('SELECT expurgar_vencidos($1::text, $2::int, $3::int) AS n', [tabela, dias, lote])).rows[0].n;
}

/** Roda `fn` numa transação de `c` e desfaz tudo no fim. */
async function desfeito<T>(c: pg.Client, fn: () => Promise<T>): Promise<T> {
  await c.query('BEGIN');
  try {
    return await fn();
  } finally {
    await c.query('ROLLBACK');
  }
}

/** Executa esperando falha sem abortar a transação do teste. */
async function falha(c: pg.Client, sql: string, params: unknown[] = []): Promise<{ code?: string; message: string } | null> {
  await c.query('SAVEPOINT tentativa');
  try {
    await c.query(sql, params);
    await c.query('RELEASE SAVEPOINT tentativa');
    return null;
  } catch (erro) {
    await c.query('ROLLBACK TO SAVEPOINT tentativa');
    return erro as { code?: string; message: string };
  }
}

/** Apaga as linhas da empresa de teste pela mesma porta da função (marca `app.expurgo`), como dono. */
async function limpar(): Promise<void> {
  await dono.query('BEGIN');
  await dono.query(`SELECT set_config('app.expurgo', 'on', true)`);
  for (const t of TABELAS) await dono.query(`DELETE FROM ${t} WHERE tenant_id = $1`, [tenant]);
  await dono.query('COMMIT');
}

beforeAll(async () => {
  migrado = await migracao0035Aplicada();
  if (!migrado) return;
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await dono.connect();
  await app.connect();
  // Outros arquivos de teste (resumo-conversas) também chamam `expurgar_vencidos` na tabela inteira, o que apagaria as linhas vencidas
  // criadas aqui. O lock de sessão serializa os dois (liberado ao fim do arquivo).
  await dono.query('SELECT pg_advisory_lock(9400001)');
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'Teste retenção', now())`, [tenant, `teste-ret-${sufixo}`]);
  await dono.query(`INSERT INTO test_sessions (id, agent_id, tenant_id, user_id) VALUES ($1, $2, $3, gen_random_uuid())`, [sessao, agente, tenant]);
  settingOriginal = (await dono.query('SELECT valor FROM settings WHERE chave = $1', [CHAVE_RETENCAO_DIAS])).rows[0]?.valor ?? null;
  fixas.tracesAntigo = await inserir(dono, 'execution_traces', DIAS_ANTIGO);
  fixas.tracesGuardado = await inserir(dono, 'execution_traces', DIAS_GUARDADO);
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
});

afterAll(async () => {
  if (!migrado) return;
  if (settingOriginal === null) await dono.query('DELETE FROM settings WHERE chave = $1', [CHAVE_RETENCAO_DIAS]);
  else await dono.query('UPDATE settings SET valor = $2::jsonb, atualizado_em = now() WHERE chave = $1', [CHAVE_RETENCAO_DIAS, JSON.stringify(settingOriginal)]);
  await limpar();
  await dono.query('DELETE FROM test_sessions WHERE id = $1', [sessao]);
  await dono.query('DELETE FROM conversation_trace_summaries WHERE tenant_id = ANY($1::uuid[])', [[tenant]]);
  await dono.query('DELETE FROM tenants WHERE id = $1', [tenant]);
  await dono.query('SELECT pg_advisory_unlock_all()');
  await dono.end();
  await app.end();
  await prisma?.onModuleDestroy?.();
});

describe('expurgar_vencidos no Postgres', () => {
  beforeEach((c) => {
    if (!migrado) c.skip();
  });

  it('pré-condição: fora da empresa de teste, nenhuma linha com mais de 3650 dias (senão o teste apagaria dado alheio)', async () => {
    for (const t of TABELAS) {
      const n = (await dono.query(`SELECT count(*)::int AS n FROM ${t} WHERE tenant_id IS DISTINCT FROM $1 AND criado_em < now() - make_interval(days => $2)`, [tenant, PRAZO_MAXIMO_DIAS])).rows[0].n;
      expect(n, `${t} tem ${n} linha(s) antigas de outra empresa`).toBe(0);
    }
  });

  it.each(TABELAS)('%s: apaga só o que passou do prazo e mantém o recente', async (tabela) => {
    await desfeito(dono, async () => {
      const velha = await inserir(dono, tabela, DIAS_ANTIGO);
      const guardada = await inserir(dono, tabela, DIAS_GUARDADO);
      const nova = await inserir(dono, tabela, 0);
      expect(await expurgar(dono, tabela, PRAZO_MAXIMO_DIAS, 10_000)).toBeGreaterThanOrEqual(1);
      expect(await existe(dono, tabela, velha)).toBe(false);
      expect(await existe(dono, tabela, guardada)).toBe(true);
      expect(await existe(dono, tabela, nova)).toBe(true);
    });
  });

  it.each(TABELAS)('%s: prazo de 1 dia vale o piso (o recente abaixo do piso fica)', async (tabela) => {
    const piso = PISO_DIAS[tabela];
    await desfeito(dono, async () => {
      const dentroDoPiso = await inserir(dono, tabela, tabela === 'audit_logs' ? 100 : piso - 2);
      const alemDoPiso = await inserir(dono, tabela, piso + 10);
      await expurgar(dono, tabela, 1, 10_000);
      expect(await existe(dono, tabela, dentroDoPiso)).toBe(true);
      expect(await existe(dono, tabela, alemDoPiso)).toBe(false);
      // Prazo nulo também cai no piso.
      const outra = await inserir(dono, tabela, piso - 1);
      await expurgar(dono, tabela, null, 10_000);
      expect(await existe(dono, tabela, outra)).toBe(true);
    });
  });

  it('os pisos do banco são os documentados em PISO_DIAS', () => {
    expect(PISO_DIAS).toEqual({ execution_traces: 7, test_messages: 7, token_audits: 90, vision_usages: 90, action_logs: 90, audit_logs: 180, checagens_conflito: 90, service_metrics_daily: 62, service_metrics_collections: 7 });
  });

  it.each(['agent_versions', 'tenants', 'settings', 'audit_logs; DROP TABLE tenants', ''])('recusa tabela fora da lista: %s', async (tabela) => {
    await desfeito(dono, async () => {
      const e = await falha(dono, 'SELECT expurgar_vencidos($1::text, 1, 1)', [tabela]);
      expect(e?.code).toBe('22023');
      expect(e?.message).toMatch(/fora do expurgo/);
    });
  });

  it('lote limita a quantidade e apaga as mais antigas primeiro', async () => {
    await desfeito(dono, async () => {
      const d3900 = await inserir(dono, 'action_logs', 3900);
      const d3800 = await inserir(dono, 'action_logs', 3800);
      const d3700 = await inserir(dono, 'action_logs', 3700);
      expect(await expurgar(dono, 'action_logs', PRAZO_MAXIMO_DIAS, 2)).toBe(2);
      expect(await existe(dono, 'action_logs', d3900)).toBe(false);
      expect(await existe(dono, 'action_logs', d3800)).toBe(false);
      expect(await existe(dono, 'action_logs', d3700)).toBe(true);
      // Lote 0 ou negativo vale 1 (nunca "sem limite").
      expect(await expurgar(dono, 'action_logs', PRAZO_MAXIMO_DIAS, 0)).toBe(1);
      expect(await existe(dono, 'action_logs', d3700)).toBe(false);
    });
  });

  it('o dono não apaga direto sem passar pela função (gatilho de imutabilidade)', async () => {
    await desfeito(dono, async () => {
      for (const t of TABELAS) {
        await inserir(dono, t, DIAS_ANTIGO); // gatilho por linha: precisa de linha para disparar
        const e = await falha(dono, `DELETE FROM ${t} WHERE tenant_id = $1`, [tenant]);
        expect(e?.message, t).toMatch(/registro imutavel/);
        expect((await falha(dono, `UPDATE ${t} SET criado_em = criado_em WHERE tenant_id = $1`, [tenant]))?.message, t).toMatch(/registro imutavel/);
      }
    });
  });

  it('TRUNCATE continua recusado em todas, mesmo com a marca app.expurgo ligada', async () => {
    await desfeito(dono, async () => {
      for (const t of TABELAS) {
        expect((await falha(dono, `TRUNCATE ${t}`))?.message, t).toMatch(/registro imutavel: TRUNCATE/);
      }
      await dono.query(`SELECT set_config('app.expurgo', 'on', true)`);
      for (const t of TABELAS) {
        expect((await falha(dono, `TRUNCATE ${t}`))?.message, t).toMatch(/registro imutavel: TRUNCATE/);
      }
    });
  });
});

describe('números do atendimento (0021): cada tabela pela sua coluna de data', () => {
  beforeEach((c) => {
    if (!migrado) c.skip();
  });

  it.each([
    ['service_metrics_daily', 'dia', 'criado_dia', 62],
    ['service_metrics_collections', 'iniciada_em', 'terminada_em', 7],
  ])('%s: apaga pelo %s, respeita o prazo e nunca passa do piso', async (tabela, coluna, outraColuna, piso) => {
    await desfeito(dono, async () => {
      const inserirDe = async (dias: number) => {
        const extra = tabela === 'service_metrics_collections' ? [', situacao', `, 'ok'`] : ['', ''];
        // A outra data fica no presente: se a função olhasse a coluna errada, nada sairia.
        await dono.query(`INSERT INTO ${tabela} (tenant_id, ${coluna}, ${outraColuna}${extra[0]}) VALUES ($1, now() - make_interval(days => $2::int), now()${extra[1]})`, [tenant, dias]);
      };
      const guardados = async () => (await dono.query(`SELECT (now()::date - ${coluna}::date) AS dias FROM ${tabela} WHERE tenant_id = $1 ORDER BY 1`, [tenant])).rows.map((r) => r.dias as number);
      for (const dias of [1, piso - 2, piso + 5, 500]) await inserirDe(dias);
      await expurgar(dono, tabela, 400, 10_000);
      expect(await guardados()).toEqual([1, piso - 2, piso + 5]);
      await expurgar(dono, tabela, 1, 10_000);
      expect(await guardados()).toEqual([1, piso - 2]);
    });
  });
});

describe('expurgar_vencidos como painel_app', () => {
  beforeEach((c) => {
    if (!migrado) c.skip();
  });

  it('chama a função e apaga o vencido; a marca app.expurgo volta vazia depois', async () => {
    await desfeito(app, async () => {
      await app.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)", [tenant]);
      expect(await expurgar(app, 'execution_traces', PRAZO_MAXIMO_DIAS, 10_000)).toBe(1);
      expect(await existe(app, 'execution_traces', fixas.tracesAntigo)).toBe(false);
      expect(await existe(app, 'execution_traces', fixas.tracesGuardado)).toBe(true);
      expect((await app.query(`SELECT coalesce(current_setting('app.expurgo', true), '') AS m`)).rows[0].m).toBe('');
      // Mesmo que quem chama tenha ligado a marca antes, ela sai desligada.
      await app.query(`SELECT set_config('app.expurgo', 'on', true)`);
      await expurgar(app, 'execution_traces', PRAZO_MAXIMO_DIAS, 10_000);
      expect((await app.query(`SELECT current_setting('app.expurgo', true) AS m`)).rows[0].m).toBe('');
    });
    // Desfeito: a linha antiga segue lá para o teste do use case.
    expect(await existe(dono, 'execution_traces', fixas.tracesAntigo)).toBe(true);
  });

  it('não consegue DELETE direto, nem com app.expurgo ligada na mesma transação', async () => {
    await desfeito(app, async () => {
      await app.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'global', true)", [tenant]);
      for (const t of TABELAS) {
        expect((await falha(app, `DELETE FROM ${t} WHERE tenant_id = $1`, [tenant]))?.code, t).toBe('42501');
      }
      await app.query(`SELECT set_config('app.expurgo', 'on', true)`);
      for (const t of TABELAS) {
        expect((await falha(app, `DELETE FROM ${t} WHERE tenant_id = $1`, [tenant]))?.code, t).toBe('42501');
        expect((await falha(app, `TRUNCATE ${t}`))?.code, t).toBe('42501');
      }
    });
    expect(await existe(dono, 'execution_traces', fixas.tracesAntigo)).toBe(true);
  });
});

describe('ExpurgarVencidosUseCase com o repositório Prisma', () => {
  beforeEach((c) => {
    if (!migrado) c.skip();
  });

  it('lê settings.retencao.dias e respeita um prazo maior configurado', async () => {
    const maximo = Object.fromEntries(['rastro', 'testeMensagens', 'consumo', 'consumoVisao', 'acoes', 'auditoria', 'checagensConflito', 'numerosAtendimento', 'coletasAtendimento'].map((c) => [c, PRAZO_MAXIMO_DIAS]));
    await dono.query(
      `INSERT INTO settings (chave, valor, atualizado_em) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()`,
      [CHAVE_RETENCAO_DIAS, JSON.stringify(maximo)]);
    const uc = new ExpurgarVencidosUseCase(new RetencaoPrismaRepository(prisma));
    const r = await uc.executar();
    expect(r.map((t) => [t.tabela, t.dias, t.erro])).toEqual([...TABELAS, 'checagens_conflito', 'service_metrics_daily', 'service_metrics_collections'].map((t) => [t, PRAZO_MAXIMO_DIAS, undefined]));
    expect(r.find((t) => t.tabela === 'execution_traces')?.apagadas).toBe(1);
    expect(await existe(dono, 'execution_traces', fixas.tracesAntigo)).toBe(false);
    // 3600 dias: o padrão (90) apagaria; o prazo configurado (3650) guarda.
    expect(await existe(dono, 'execution_traces', fixas.tracesGuardado)).toBe(true);
  });
});
