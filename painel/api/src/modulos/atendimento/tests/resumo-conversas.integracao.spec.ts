import { Logger } from '@nestjs/common';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Papel } from '../../../compartilhado/domain/papeis';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais } from '../../../compartilhado/infrastructure/cifra';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import type { NovoRastro } from '../application/ports/rastros-repositorio.port';
import { RegistroRastro } from '../application/services/registro-rastro';
import { ConversasUseCase, type ItemConversa } from '../application/use-cases/conversas.use-case';
import type { PayloadProcessar } from '../domain/atendimento';
import { type ConteudoRastro, MAX_LINHAS_CONVERSA } from '../domain/rastro';
import { chaveDoCursor, escreverCursorConversas, RastrosPrismaRepository } from '../infrastructure/repositories/rastros.prisma-repository';

/** Resumo por conversa (migração 0042, docs/arquitetura/resumo-de-conversas.md). Sem a migração, os casos ficam PULADOS. */
Logger.overrideLogger(false);

async function migracao0035Aplicada(): Promise<boolean> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  try {
    await c.connect();
    // 0035 cria a tabela; 0036 acrescenta `tx_id` (a lista depende dela).
    const sql = `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'conversation_trace_summaries' AND column_name = 'tx_id') AS ok`;
    return (await c.query(sql)).rows[0]?.ok === true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => undefined);
  }
}

let migrado = false;
const caso = (nome: string, fn: () => Promise<void>) =>
  it(
    nome,
    async (c) => {
      if (!migrado) c.skip();
      await fn();
    },
    60_000,
  );

const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const TEXTO = 'Quero saber do pedido 554433 urgente';
const NOME = 'Beatriz Rastro Sigilosa';
const TELEFONE = '+5511966665555';

const ctxJob = (tenantId: string) => ContextoAcesso.doJob(tenantId, randomUUID());
const ctxUsuario = (papel: Papel, tenantId = tenantA) =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId: papel === 'MASTER' || papel === 'UPP' ? randomUUID() : tenantId, papel, requestId: 'teste-rastro' });
const gestorA = () => ctxUsuario('CLIENTE_GESTOR', tenantA);
const CLIENTE = { visao: 'cliente' } as const;

let prisma: PrismaService;
let dono: pg.Client;
let cifra: CifraCredenciais;
let repo: RastrosPrismaRepository;
let chaveCursor: Buffer;
let conversas: ConversasUseCase;
const auditados: Array<{ tipo: string; mudancas?: Record<string, unknown> }> = [];

/** Agentes "existentes" por empresa (o AgentesApi real precisaria de agentes, versões e bases). */
const agentesPorEmpresa = new Map<string, string>();
const novoAgente = (tenantId = tenantA) => {
  const id = randomUUID();
  agentesPorEmpresa.set(id, tenantId);
  return id;
};

const conteudo = (mudar: Partial<ConteudoRastro> = {}): ConteudoRastro => ({
  v: 1,
  contato: { nome: NOME },
  mensagem: { texto: TEXTO, tipo: 'texto' },
  resposta: { original: 'Seu pedido está a caminho.', enviada: ['Seu pedido está a caminho.'] },
  fontes: [{ tipo: 'documento', nome: 'Pedidos.pdf', revisao: 2 }],
  trechos: [{ fonte: 'Pedidos.pdf', texto: 'Prazo de entrega: 5 dias.' }],
  ferramentas: [{ nome: 'consultar_contato', argumentos: {}, resultado: '{"nome":"Beatriz"}' }],
  acoes: [],
  formatacao: null,
  ...mudar,
});

const novoRastro = (agenteId: string, mudar: Partial<NovoRastro> = {}): NovoRastro => ({
  tenantId: tenantA,
  agenteId,
  versaoId: randomUUID(),
  versaoNumero: 7,
  canalTipo: 'simulado',
  conversaId: `conv-${sufixo}`,
  mensagemId: `m-${randomUUID()}`,
  requestId: `req-${randomUUID()}`,
  categoria: 'respondido',
  status: 'ok',
  codigoFalha: null,
  encerramento: null,
  qtdFerramentas: 1,
  qtdFontes: 1,
  tokensEntrada: 10,
  tokensSaida: 20,
  duracaoMs: 30,
  conteudoCifrado: cifra.cifrar(JSON.stringify(conteudo())),
  ...mudar,
});

/** Linha gravada direto pelo dono, com instante escolhido (para a ordem da lista ser determinística). */
async function inserirLinha(o: {
  agenteId: string;
  conversaId: string;
  criadoEm: Date;
  tenantId?: string;
  canalTipo?: string;
  categoria?: string;
  status?: string | null;
  nome?: string;
  cifrado?: string;
  versao?: number;
  /** Outra conexão do dono, para os casos de concorrência. */
  cliente?: pg.Client;
}): Promise<string> {
  const r = await (o.cliente ?? dono).query(
    `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    [
      o.tenantId ?? tenantA,
      o.agenteId,
      randomUUID(),
      o.versao ?? 1,
      o.canalTipo ?? 'simulado',
      o.conversaId,
      `m-${randomUUID()}`,
      `req-${randomUUID()}`,
      o.categoria ?? 'respondido',
      o.status === undefined ? 'ok' : o.status,
      o.cifrado ?? cifra.cifrar(JSON.stringify(conteudo({ contato: { nome: o.nome ?? NOME } }))),
      o.criadoEm,
    ],
  );
  return r.rows[0].id as string;
}

/** Percorre todas as páginas da lista. */
async function todasAsPaginas(ctx: ContextoAcesso, agenteId: string, filtro: { limite: number; somenteFalhas?: boolean }) {
  const paginas: ItemConversa[][] = [];
  let cursor: string | undefined;
  let ate: string | undefined;
  do {
    const p = await conversas.listar(ctx, CLIENTE, agenteId, { ...filtro, ...(cursor ? { cursor } : {}) });
    if (ate) expect(p.ate).toBe(ate);
    ate = p.ate;
    paginas.push(p.itens);
    cursor = p.proximoCursor ?? undefined;
  } while (cursor);
  return paginas;
}

/** Erro do Postgres vindo pelo Prisma: o texto inclui a mensagem e o código. */
async function erroDoBanco(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return `${String(e)} ${JSON.stringify((e as { meta?: unknown }).meta ?? {})}`;
  }
  throw new Error('esperava erro do banco');
}

beforeAll(async () => {
  migrado = await migracao0035Aplicada();
  if (!migrado) return;
  const ambiente = carregarAmbiente();
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  cifra = new CifraCredenciais(ambiente);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-rastro-${n}-${sufixo}`, `Teste rastro ${n}`]);
  }
  repo = new RastrosPrismaRepository(prisma, ambiente);
  chaveCursor = chaveDoCursor(ambiente.CHAVE_CREDENCIAIS);
  const agentes = {
    obterResumos: async (ctx: ContextoAcesso, ids: string[]) => ids.filter((id) => agentesPorEmpresa.get(id) === ctx.tenantId).map((agenteId) => ({ agenteId })),
  };
  const auditoria = { registrar: async (_c: unknown, e: { tipo: string; mudancas?: Record<string, unknown> }) => void auditados.push(e) };
  const empresas = { obterTenant: async (_c: unknown, id: string) => (id === tenantA || id === tenantB ? { id } : null) };
  const canais = { consultarTelefoneDaSessao: async () => null };
  conversas = new ConversasUseCase(repo, agentes as never, auditoria as never, empresas as never, cifra, canais as never);
});

afterAll(async () => {
  if (migrado) {
    // As tabelas de registro são imutáveis até para o dono: a limpeza desliga os gatilhos só nesta sessão.
    await dono.query('SET session_replication_role = replica');
    await dono.query('DELETE FROM execution_traces WHERE tenant_id = ANY($1::uuid[])', [[tenantA, tenantB]]);
    await dono.query('SET session_replication_role = DEFAULT');
    await dono.query('DELETE FROM conversation_trace_summaries WHERE tenant_id = ANY($1::uuid[])', [[tenantA, tenantB]]);
    await dono.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]);
  }
  await dono?.end();
  await prisma?.onModuleDestroy();
});

/** A lista antiga (agregação direta do rastro), usada como oráculo. */
async function oraculo(agenteId: string, somenteFalhas = false): Promise<string[]> {
  const r = await dono.query(
    `SELECT conversa_id, canal_tipo, count(*)::int AS n, count(*) FILTER (WHERE categoria = 'falha' OR status = 'falha')::int AS f
     FROM execution_traces WHERE agent_id = $1 GROUP BY 1, 2
     HAVING NOT $2::boolean OR count(*) FILTER (WHERE categoria = 'falha' OR status = 'falha') > 0
     ORDER BY max(criado_em) DESC, 1 DESC, 2 DESC`,
    [agenteId, somenteFalhas],
  );
  return r.rows.map((l) => `${l.conversa_id}|${l.canal_tipo}|${l.n}|${l.f}`);
}
const chaveDe = (i: ItemConversa) => `${i.conversaId}|${i.canalTipo}|${i.mensagens}|${i.falhas}`;
const lista = async (agenteId: string, somenteFalhas = false) =>
  (await todasAsPaginas(gestorA(), agenteId, { limite: 2, somenteFalhas })).flat().map(chaveDe);
const hora = (min: number) => new Date(Date.UTC(2026, 11, 1, 10, min));

async function semear(agenteId: string): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await inserirLinha({ agenteId, conversaId: `c${i}`, criadoEm: hora(i) });
    if (i % 2) await inserirLinha({ agenteId, conversaId: `c${i}`, criadoEm: hora(10), status: 'falha' });
  }
  await inserirLinha({ agenteId, conversaId: 'c1', canalTipo: 'uppchannel', criadoEm: hora(10), categoria: 'falha', status: null });
}

/** Conexão própria (por padrão, do dono). `lock_timeout` curto: espera indevida por trava vira erro, não teste pendurado. */
async function conectar(url = process.env.DATABASE_URL_DONO): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query(`SET lock_timeout = '10s'`);
  return c;
}

const pidDe = async (c: pg.Client): Promise<number> => (await c.query('SELECT pg_backend_pid() AS p')).rows[0].p;
const xidDe = async (c: pg.Client): Promise<string> => (await c.query('SELECT pg_current_xact_id()::text AS x')).rows[0].x;

/** Espera a conexão `pid` ficar parada numa trava (prova que as duas transações de fato concorreram). */
async function esperarTrava(pid: number): Promise<void> {
  await vi.waitFor(
    async () => {
      const r = await dono.query('SELECT wait_event_type AS w FROM pg_stat_activity WHERE pid = $1', [pid]);
      expect(r.rows[0]?.w).toBe('Lock');
    },
    { timeout: 5_000, interval: 20 },
  );
}

/** Resumo gravado do agente, com o `tx_id`. */
async function resumos(agenteId: string) {
  const r = await dono.query(
    `SELECT conversa_id, canal_tipo, primeira_em, ultima_em, ultima_trace_id, mensagens, falhas, tx_id::text AS tx_id
     FROM conversation_trace_summaries WHERE agent_id = $1 ORDER BY conversa_id, canal_tipo`,
    [agenteId],
  );
  return r.rows as Array<{ conversa_id: string; canal_tipo: string; primeira_em: Date; ultima_em: Date; ultima_trace_id: string; mensagens: number; falhas: number; tx_id: string }>;
}
const resumoDe = async (agenteId: string, conversaId: string) => (await resumos(agenteId)).find((r) => r.conversa_id === conversaId);

/** Resumo = agregação do rastro (tudo menos `tx_id`, que não é derivável e é conferido à parte). */
async function conferirResumo(agenteId: string): Promise<void> {
  const r = await dono.query(
    `SELECT conversa_id, canal_tipo, min(criado_em) AS primeira_em, max(criado_em) AS ultima_em,
            (array_agg(id ORDER BY criado_em DESC, id DESC))[1] AS ultima_trace_id,
            count(*)::int AS mensagens, count(*) FILTER (WHERE categoria = 'falha' OR status = 'falha')::int AS falhas
     FROM execution_traces WHERE agent_id = $1 GROUP BY 1, 2 ORDER BY 1, 2`,
    [agenteId],
  );
  expect((await resumos(agenteId)).map(({ tx_id: _, ...resto }) => resto)).toEqual(r.rows);
}

/** A lista antiga restrita ao snapshot de um cursor: oráculo das páginas seguintes. */
async function oraculoNoSnapshot(agenteId: string, cursor: string): Promise<string[]> {
  const [, snapshot, instante, conversaId, canalTipo] = JSON.parse(Buffer.from(cursor.split('.')[0]!, 'base64url').toString('utf8')) as string[];
  const r = await dono.query(
    `SELECT conversa_id, canal_tipo, count(*)::int AS n, count(*) FILTER (WHERE categoria = 'falha' OR status = 'falha')::int AS f
     FROM execution_traces WHERE agent_id = $1 AND pg_visible_in_snapshot(tx_id, $2::pg_snapshot)
     GROUP BY 1, 2
     HAVING (max(criado_em), conversa_id, canal_tipo) < ($3::timestamptz, $4::text, $5::text)
     ORDER BY max(criado_em) DESC, 1 DESC, 2 DESC`,
    [agenteId, snapshot, instante, conversaId, canalTipo],
  );
  return r.rows.map((l) => `${l.conversa_id}|${l.canal_tipo}|${l.n}|${l.f}`);
}

async function paginasAPartirDe(agenteId: string, cursor: string | null): Promise<ItemConversa[]> {
  const itens: ItemConversa[] = [];
  while (cursor) {
    const p = await conversas.listar(gestorA(), CLIENTE, agenteId, { limite: 2, cursor });
    itens.push(...p.itens);
    cursor = p.proximoCursor;
  }
  return itens;
}

/** `expurgar_vencidos` apaga a tabela inteira: o lock serializa com o teste de retenção (mesmo número em expurgo.integracao.spec.ts). */
const LOCK_EXPURGO = 'SELECT pg_advisory_lock(9400001)';
// Os casos deste arquivo abrem transações e ficam esperando umas pelas outras; um `TRUNCATE` de outro arquivo na fila bloquearia as leituras.
beforeEach(async () => {
  if (migrado) await dono.query(LOCK_EXPURGO);
});
afterEach(async () => {
  if (migrado) await dono.query('SELECT pg_advisory_unlock_all()');
});

describe('resumo por conversa (Postgres real)', () => {
  caso('a lista é igual à agregação direta, com e sem "só falhas"', async () => {
    const agente = novoAgente();
    await semear(agente);
    expect(await lista(agente)).toEqual(await oraculo(agente));
    expect(await lista(agente, true)).toEqual(await oraculo(agente, true));
  });

  caso('o que muda depois da página 1 (inclusive commit atrasado e rollback) não aparece nem repete', async () => {
    const agente = novoAgente();
    await semear(agente);
    const antes = await oraculo(agente);
    const atrasada = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
    await atrasada.connect();
    const inserirAtrasada = (conversa: string) =>
      atrasada.query(
        `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, conteudo_cifrado)
         VALUES ($1, $2, gen_random_uuid(), 1, 'simulado', $3, gen_random_uuid()::text, 'r', 'respondido', $4)`,
        [tenantA, agente, conversa, cifra.cifrar(JSON.stringify(conteudo()))],
      );
    try {
      await atrasada.query('BEGIN');
      await inserirAtrasada('c0');
      const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2 });
      await atrasada.query('COMMIT');
      await atrasada.query('BEGIN');
      await inserirAtrasada('c2');
      await atrasada.query('ROLLBACK');
      await inserirLinha({ agenteId: agente, conversaId: 'c3', criadoEm: hora(30) });
      await inserirLinha({ agenteId: agente, conversaId: 'nova', criadoEm: hora(31) });
      const itens = [...p1.itens];
      let cursor = p1.proximoCursor;
      while (cursor) {
        const p = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2, cursor });
        itens.push(...p.itens);
        cursor = p.proximoCursor;
      }
      expect(itens.map(chaveDe)).toEqual(antes);
      expect(await lista(agente)).toEqual(await oraculo(agente));
    } finally {
      await atrasada.end();
    }
  });

  caso('cursor com mais de 30 min: 410 LISTA_EXPIRADA; com 29 min: aceito', async () => {
    const agente = novoAgente();
    const escopo = { tenantId: tenantA, agenteId: agente };
    const cursorDe = async (min: number) => {
      const ate = (await dono.query(`SELECT to_char((clock_timestamp() - make_interval(mins => $1)) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS a`, [min])).rows[0].a;
      return escreverCursorConversas({ ate, snapshot: '3:3:', instante: ate, conversaId: 'c', canalTipo: 'simulado' }, chaveCursor, escopo);
    };
    await expect(conversas.listar(gestorA(), CLIENTE, agente, { limite: 2, cursor: await cursorDe(31) })).rejects.toMatchObject({ codigo: 'LISTA_EXPIRADA', status: 410 });
    await expect(conversas.listar(gestorA(), CLIENTE, agente, { limite: 2, cursor: await cursorDe(29) })).resolves.toMatchObject({ itens: [] });
  });

  caso('painel_app só lê o resumo e não usa as funções dos gatilhos', async () => {
    const agente = novoAgente();
    await semear(agente);
    const ctx = ctxJob(tenantA);
    expect(await erroDoBanco(prisma.comContexto(ctx, (tx) => tx.$executeRaw`UPDATE conversation_trace_summaries SET mensagens = 0`))).toMatch(/permission denied|42501/);
    expect(await erroDoBanco(prisma.comContexto(ctx, async (tx) => {
      await tx.$executeRawUnsafe('CREATE TEMP TABLE x (id uuid) ON COMMIT DROP');
      await tx.$executeRawUnsafe('CREATE TRIGGER g AFTER INSERT ON x FOR EACH ROW EXECUTE FUNCTION public.execution_traces_resumo_inserir()');
    }))).toMatch(/permission denied|42501/);
    const deOutra = await prisma.comContexto(ctxJob(tenantB), (tx) => tx.conversationTraceSummary.count({ where: { agentId: agente } }));
    expect(deOutra).toBe(0);
  });

  caso('falha no gatilho leva o SQLSTATE ao erro, para o log', async () => {
    const agente = novoAgente();
    await semear(agente);
    const trava = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
    await trava.connect();
    try {
      await trava.query('BEGIN');
      await trava.query('SELECT 1 FROM conversation_trace_summaries WHERE agent_id = $1 FOR UPDATE', [agente]);
      await dono.query(`ALTER ROLE painel_app SET lock_timeout = '1s'`);
      await prisma.$disconnect();
      await expect(repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'c0' }))).rejects.toMatchObject({ sqlstate: '55P03' });
    } finally {
      await trava.query('ROLLBACK');
      await trava.end();
      await dono.query('ALTER ROLE painel_app RESET lock_timeout');
      await prisma.$disconnect();
    }
  });

  caso('o expurgo recalcula o resumo, apaga o da conversa vazia e exige READ COMMITTED', async () => {
    await dono.query(LOCK_EXPURGO);
    const agente = novoAgente();
    const velho = new Date(Date.now() - 400 * 86_400_000);
    await inserirLinha({ agenteId: agente, conversaId: 'mista', criadoEm: velho, status: 'falha' });
    await inserirLinha({ agenteId: agente, conversaId: 'mista', criadoEm: new Date() });
    await inserirLinha({ agenteId: agente, conversaId: 'velha', criadoEm: velho });
    const expurgar = `SELECT expurgar_vencidos('execution_traces', 365, 5000)`;
    await dono.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await expect(dono.query(expurgar)).rejects.toMatchObject({ code: '25000' });
    await dono.query('ROLLBACK');
    await dono.query(expurgar);
    const r = await dono.query('SELECT conversa_id, mensagens, falhas FROM conversation_trace_summaries WHERE agent_id = $1', [agente]);
    expect(r.rows).toEqual([{ conversa_id: 'mista', mensagens: 1, falhas: 0 }]);
  });

  caso('inserções e expurgo em paralelo durante a paginação: nada repete, some ou aparece fora do snapshot', async () => {
    await dono.query(LOCK_EXPURGO);
    const agente = novoAgente();
    const velho = (min: number) => new Date(Date.now() - 400 * 86_400_000 + min * 60_000);
    const estaveis: string[] = [];
    for (let i = 0; i < 8; i++) {
      // Metade das conversas tem uma linha vencida: o expurgo muda as contagens delas, não a posição.
      if (i % 2) await inserirLinha({ agenteId: agente, conversaId: `p${i}`, criadoEm: velho(i), status: 'falha' });
      await inserirLinha({ agenteId: agente, conversaId: `p${i}`, criadoEm: new Date(Date.now() - (60 - i) * 60_000) });
      estaveis.unshift(`p${i}`);
    }
    // Só linhas vencidas: ficam no fim da lista e somem quando expurgadas.
    for (let i = 0; i < 3; i++) await inserirLinha({ agenteId: agente, conversaId: `velha-${i}`, criadoEm: velho(i) });

    const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2 });
    expect(p1.proximoCursor).not.toBeNull();

    const expurgador = await conectar();
    let parar = false;
    let inseridas = 0;
    let expurgos = 0;
    const inserindo = (async () => {
      while (!parar) {
        const conversaId = inseridas % 2 ? `nova-${inseridas}` : `p${Math.floor(inseridas / 2) % 8}`;
        await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId }));
        inseridas++;
      }
    })();
    const expurgando = (async () => {
      while (!parar) {
        await expurgador.query(`SELECT expurgar_vencidos('execution_traces', 365, 1)`);
        expurgos++;
      }
    })();
    inserindo.catch(() => undefined);
    expurgando.catch(() => undefined);
    const itens = [...p1.itens];
    try {
      // Cada página só é pedida depois que os dois escritores avançaram.
      let cursor = p1.proximoCursor;
      while (cursor) {
        const [i0, e0] = [inseridas, expurgos];
        await vi.waitFor(() => expect(inseridas > i0 && expurgos > e0).toBe(true), { timeout: 10_000, interval: 5 });
        const p = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2, cursor });
        itens.push(...p.itens);
        cursor = p.proximoCursor;
      }
    } finally {
      parar = true;
      await Promise.allSettled([inserindo, expurgando]);
      await expurgador.end();
    }
    await Promise.all([inserindo, expurgando]); // erro (deadlock, trava) de qualquer escritor reprova o caso

    const ids = itens.map((i) => i.conversaId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !id.startsWith('velha-'))).toEqual(estaveis);
    for (const item of itens.filter((i) => i.conversaId.startsWith('p'))) {
      const par = Number(item.conversaId.slice(1)) % 2 === 0;
      expect(par ? [1] : [1, 2]).toContain(item.mensagens);
      expect(par ? [0] : [0, 1]).toContain(item.falhas);
    }

    // Sem escritores, o mesmo cursor da página 1 tem de bater exatamente com a consulta antiga sobre o mesmo snapshot.
    while ((await dono.query(`SELECT expurgar_vencidos('execution_traces', 365, 5000) AS n`)).rows[0].n > 0);
    const esperado = await oraculoNoSnapshot(agente, p1.proximoCursor!);
    expect((await paginasAPartirDe(agente, p1.proximoCursor)).map(chaveDe)).toEqual(esperado);
    await conferirResumo(agente);
    expect(await lista(agente)).toEqual(await oraculo(agente));
  });

  caso('mesma conversa em duas conexões: a segunda espera a primeira; resumo = rastro após COMMIT e após ROLLBACK', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 'm', criadoEm: hora(0) });
    const a = await conectar();
    const b = await conectar();
    try {
      for (const fimDeA of ['COMMIT', 'ROLLBACK'] as const) {
        const antes = (await resumoDe(agente, 'm'))!;
        await a.query('BEGIN');
        await b.query('BEGIN');
        await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'm', criadoEm: hora(1), status: 'falha' });
        const xidB = await xidDe(b);
        const pidB = await pidDe(b); // antes do INSERT: depois dele a conexão fica ocupada
        const deB = inserirLinha({ cliente: b, agenteId: agente, conversaId: 'm', criadoEm: hora(2) });
        deB.catch(() => undefined);
        await esperarTrava(pidB);
        await a.query(fimDeA);
        await deB;
        await b.query('COMMIT');
        await conferirResumo(agente);
        const depois = (await resumoDe(agente, 'm'))!;
        expect(depois.mensagens).toBe(antes.mensagens + (fimDeA === 'COMMIT' ? 2 : 1));
        expect(depois.tx_id).toBe(xidB);
      }

      // Só a transação que reverte: o resumo volta inteiro, inclusive o `tx_id`.
      const antes = await resumos(agente);
      await a.query('BEGIN');
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'm', criadoEm: hora(3), status: 'falha' });
      await a.query('ROLLBACK');
      expect(await resumos(agente)).toEqual(antes);
      await conferirResumo(agente);
    } finally {
      await a.end();
      await b.end();
    }
  });

  caso('conversas diferentes em duas conexões não se esperam; o ROLLBACK de uma não afeta a outra', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 'x', criadoEm: hora(0) });
    await inserirLinha({ agenteId: agente, conversaId: 'y', criadoEm: hora(0) });
    const xAntes = await resumoDe(agente, 'x');
    const a = await conectar();
    const b = await conectar();
    try {
      await a.query('BEGIN');
      await b.query('BEGIN');
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'x', criadoEm: hora(1), status: 'falha' });
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'so-em-a', criadoEm: hora(1) });
      const xidB = await xidDe(b);
      const pidB = await pidDe(b); // antes do INSERT: depois dele a conexão fica ocupada
      await inserirLinha({ cliente: b, agenteId: agente, conversaId: 'y', criadoEm: hora(2) });
      await b.query('COMMIT'); // com A ainda aberta
      await a.query('ROLLBACK');
      await conferirResumo(agente);
      expect(await resumoDe(agente, 'x')).toEqual(xAntes);
      expect(await resumoDe(agente, 'so-em-a')).toBeUndefined();
      expect(await resumoDe(agente, 'y')).toMatchObject({ mensagens: 2, tx_id: xidB });
    } finally {
      await a.end();
      await b.end();
    }
  });

  caso('ROLLBACK TO SAVEPOINT desfaz o resumo e o `tx_id`, e solta a trava para outra conexão', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 's', criadoEm: hora(0) });
    const antes = await resumoDe(agente, 's');
    const a = await conectar();
    const b = await conectar();
    try {
      await a.query('BEGIN');
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'fica', criadoEm: hora(1) });
      const xidA = await xidDe(a);
      await a.query('SAVEPOINT sp');
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 's', criadoEm: hora(1), status: 'falha' });
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 'some', criadoEm: hora(1) });
      await a.query('ROLLBACK TO SAVEPOINT sp');
      await inserirLinha({ cliente: b, agenteId: agente, conversaId: 'outra', criadoEm: hora(2) });
      await a.query('COMMIT');
      await conferirResumo(agente);
      expect(await resumoDe(agente, 's')).toEqual(antes);
      expect(await resumoDe(agente, 'some')).toBeUndefined();
      expect((await resumoDe(agente, 'fica'))!.tx_id).toBe(xidA);

      // Trava solta pelo ROLLBACK TO SAVEPOINT: B grava na mesma conversa com A ainda aberta.
      await a.query('BEGIN');
      await a.query('SAVEPOINT sp');
      await inserirLinha({ cliente: a, agenteId: agente, conversaId: 's', criadoEm: hora(3), status: 'falha' });
      await a.query('ROLLBACK TO SAVEPOINT sp');
      await b.query('BEGIN');
      const xidNovo = await xidDe(b);
      await inserirLinha({ cliente: b, agenteId: agente, conversaId: 's', criadoEm: hora(4) });
      await b.query('COMMIT');
      await a.query('COMMIT');
      await conferirResumo(agente);
      expect(await resumoDe(agente, 's')).toMatchObject({ mensagens: 2, falhas: 0, tx_id: xidNovo });
    } finally {
      await a.end();
      await b.end();
    }
  });

  caso('linha mais antiga que a última não muda `ultima_em`/`ultima_trace_id`, mas muda `mensagens` e `tx_id`', async () => {
    const agente = novoAgente();
    const ultimaId = await inserirLinha({ agenteId: agente, conversaId: 'o', criadoEm: hora(5) });
    const antes = (await resumoDe(agente, 'o'))!;
    await inserirLinha({ agenteId: agente, conversaId: 'o', criadoEm: hora(1) });
    const depois = (await resumoDe(agente, 'o'))!;
    expect(depois).toMatchObject({ ultima_em: hora(5), ultima_trace_id: ultimaId, primeira_em: hora(1), mensagens: 2 });
    expect(depois.tx_id).not.toBe(antes.tx_id);
    await conferirResumo(agente);
  });

  caso('`inserir` repetido (skipDuplicates) não muda o resumo', async () => {
    const agente = novoAgente();
    const rastro = novoRastro(agente);
    await repo.inserir(ctxJob(tenantA), rastro);
    const antes = await resumos(agente);
    await repo.inserir(ctxJob(tenantA), rastro);
    expect(await resumos(agente)).toEqual(antes);
    expect(antes).toMatchObject([{ mensagens: 1 }]);
    await conferirResumo(agente);
  });

  caso('permissões: painel_app não escreve no resumo nem usa a função do expurgo; motor_app sem acesso; policy só SELECT', async () => {
    const agente = novoAgente();
    await semear(agente);
    const antes = await resumos(agente);
    const negado = /permission denied|42501/;
    const comoPainel = (sql: string) => erroDoBanco(prisma.comContexto(ctxJob(tenantA), (tx) => tx.$executeRawUnsafe(sql)));
    expect(
      await comoPainel(
        `INSERT INTO conversation_trace_summaries (tenant_id, agent_id, conversa_id, canal_tipo, primeira_em, ultima_em, ultima_trace_id, mensagens, falhas, tx_id)
         VALUES ('${tenantA}', '${agente}', 'forjada', 'simulado', now(), now(), gen_random_uuid(), 1, 0, pg_current_xact_id())`,
      ),
    ).toMatch(negado);
    expect(await comoPainel(`DELETE FROM conversation_trace_summaries WHERE agent_id = '${agente}'`)).toMatch(negado);
    expect(await comoPainel('TRUNCATE conversation_trace_summaries')).toMatch(negado);
    expect(
      await erroDoBanco(prisma.comContexto(ctxJob(tenantA), async (tx) => {
        await tx.$executeRawUnsafe('CREATE TEMP TABLE y (id uuid) ON COMMIT DROP');
        await tx.$executeRawUnsafe('CREATE TRIGGER g AFTER DELETE ON y FOR EACH STATEMENT EXECUTE FUNCTION public.execution_traces_resumo_expurgo()');
      })),
    ).toMatch(negado);
    expect(await resumos(agente)).toEqual(antes);

    const execute = await dono.query(
      `SELECT r.papel, f.funcao, has_function_privilege(r.papel, f.funcao, 'EXECUTE') AS pode
       FROM unnest(ARRAY['painel_app', 'motor_app']) r(papel),
            unnest(ARRAY['public.execution_traces_resumo_inserir()', 'public.execution_traces_resumo_expurgo()']) f(funcao)`,
    );
    expect(execute.rows).toHaveLength(4);
    expect(execute.rows.filter((l) => l.pode)).toEqual([]);

    const motor = await conectar(process.env.MOTOR_DATABASE_URL);
    try {
      await expect(motor.query('SELECT 1 FROM conversation_trace_summaries LIMIT 1')).rejects.toMatchObject({ code: '42501' });
    } finally {
      await motor.end();
    }

    const policies = await dono.query(`SELECT cmd, roles::text[] AS roles FROM pg_policies WHERE schemaname = 'public' AND tablename = 'conversation_trace_summaries'`);
    expect(policies.rows).toEqual([{ cmd: 'SELECT', roles: ['painel_app'] }]);
  });
});
