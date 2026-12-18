import { Logger } from '@nestjs/common';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
import { chaveDoCursor, RastrosPrismaRepository } from '../infrastructure/repositories/rastros.prisma-repository';

/**
 * Rastro de execução (`execution_traces`, migração 0035) contra o Postgres real, com `painel_app` de verdade (RLS e permissões):
 * gravação idempotente e cifrada, isolamento por empresa, imutabilidade, lista de conversas (agrupamento, contagens, filtro, ordem,
 * cursor e instantâneo `ate`) e linha do tempo. Sem a migração aplicada, os casos ficam PULADOS (nunca aprovados em silêncio).
 */
Logger.overrideLogger(false);

async function migracao0035Aplicada(): Promise<boolean> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  try {
    await c.connect();
    // 0035 cria a tabela; 0036 acrescenta `tx_id` (a lista depende dela).
    const sql = `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'execution_traces' AND column_name = 'tx_id') AS ok`;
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
}): Promise<string> {
  const r = await dono.query(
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
  // Canal sem consulta: as conversas daqui são do canal simulado ou já guardam o telefone.
  const canais = { consultarTelefoneDaSessao: async () => null };
  conversas = new ConversasUseCase(repo, agentes as never, auditoria as never, empresas as never, cifra, canais as never);
});

afterEach(async () => {
  if (migrado) await dono.query('SELECT pg_advisory_unlock_all()');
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

describe('execution_traces: gravação (Postgres real)', () => {
  caso('inserir é idempotente pela chave única; reprocesso (outro request_id) cria outra linha', async () => {
    const agente = novoAgente();
    const r = novoRastro(agente);
    await repo.inserir(ctxJob(tenantA), r);
    await repo.inserir(ctxJob(tenantA), r);
    await repo.inserir(ctxJob(tenantA), { ...r, categoria: 'falha', status: 'falha', conteudoCifrado: 'outro' });
    const conta = async () => (await dono.query('SELECT categoria, request_id FROM execution_traces WHERE agent_id = $1 AND mensagem_id = $2', [agente, r.mensagemId])).rows;
    expect(await conta()).toEqual([{ categoria: 'respondido', request_id: r.requestId }]);
    await repo.inserir(ctxJob(tenantA), { ...r, requestId: `${r.requestId}-r1` });
    expect(await conta()).toHaveLength(2);
    // Mesma mensagem e mesmo request_id em outro canal também é outra linha (a chave inclui o canal).
    await repo.inserir(ctxJob(tenantA), { ...r, canalTipo: 'uppchannel' });
    expect(await conta()).toHaveLength(3);
  });

  caso('o conteúdo fica cifrado (sem texto, nome nem telefone na coluna) e decifra de volta', async () => {
    const agente = novoAgente();
    const registro = new RegistroRastro(repo, cifra);
    const p: PayloadProcessar = {
      canalTipo: 'simulado',
      agenteId: agente,
      conversaId: `conv-cifra-${sufixo}`,
      contato: { id: 'c1', nome: NOME, telefone: TELEFONE },
      mensagem: { id: `m-${randomUUID()}`, texto: TEXTO, tipo: 'texto' },
      recebidoEm: new Date().toISOString(),
    };
    const saida = {
      status: 'ok' as const,
      resposta: 'Resposta original',
      codigoFalha: null,
      encerramento: null,
      acoes: [],
      fontes: [{ tipo: 'documento', nome: 'Pedidos.pdf', revisao: 2 }],
      consumo: { tokensEntrada: 11, tokensSaida: 22, duracaoMs: 33 },
      detalhes: { ferramentas: [{ nome: 'consultar_contato', argumentos: { telefone: TELEFONE }, resultado: JSON.stringify({ nome: NOME, telefone: TELEFONE }) }], trechos: [] },
    };
    await registro.registrar(ctxJob(tenantA), p, { versaoId: randomUUID(), numero: 4 }, { categoria: 'respondido', texto: 'Resposta enviada', atrasoSegundos: 0 }, saida, 'req-cifra');
    const linhas = (await dono.query('SELECT * FROM execution_traces WHERE agent_id = $1', [agente])).rows;
    expect(linhas).toHaveLength(1);
    const l = linhas[0];
    expect(l).toMatchObject({ categoria: 'respondido', status: 'ok', versao_numero: 4, qtd_ferramentas: 1, qtd_fontes: 1, tokens_entrada: 11, tokens_saida: 22, duracao_ms: 33, request_id: 'req-cifra' });
    expect(l.conteudo_cifrado).toMatch(/^v1:/);
    // Nada sensível em claro em nenhuma coluna.
    const linhaInteira = JSON.stringify(l);
    for (const segredo of [TEXTO, NOME, TELEFONE, 'Resposta enviada', 'Pedidos.pdf']) expect(linhaInteira).not.toContain(segredo);
    const lido = JSON.parse(cifra.decifrar(l.conteudo_cifrado)) as ConteudoRastro;
    expect(lido).toMatchObject({ v: 1, contato: { nome: NOME }, mensagem: { texto: TEXTO }, resposta: { original: 'Resposta original', enviada: ['Resposta enviada'] } });
    // O número do contato fica só em `contato.telefone` (para a Upp conferir com o UppChannel); some de dentro do resto do conteúdo
    // cifrado (argumentos e resultado da ferramenta).
    expect(lido.contato.telefone).toBe(TELEFONE);
    expect(JSON.stringify({ ...lido, contato: { nome: lido.contato.nome } })).not.toContain(TELEFONE);
  });

  caso('a Upp lê o telefone do contato na lista e no detalhe; a conta cliente não recebe nem a chave', async () => {
    const agente = novoAgente();
    const conversaId = `conv-tel-${sufixo}`;
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId, conteudoCifrado: cifra.cifrar(JSON.stringify(conteudo({ contato: { nome: NOME, telefone: TELEFONE } }))) }));
    const upp = ctxUsuario('MASTER');
    const alvoUpp = { visao: 'upp', tenantId: tenantA } as const;
    const lista = await conversas.listar(upp, alvoUpp, agente, {});
    expect(lista.itens[0]).toMatchObject({ conversaId, contatoNome: NOME, contatoTelefone: TELEFONE });
    expect(await conversas.obter(upp, alvoUpp, agente, conversaId)).toMatchObject({ contatoTelefone: TELEFONE });
    const doCliente = await conversas.obter(gestorA(), CLIENTE, agente, conversaId);
    expect('contatoTelefone' in doCliente).toBe(false);
    expect(JSON.stringify(doCliente)).not.toContain(TELEFONE);
    expect(JSON.stringify(await conversas.listar(gestorA(), CLIENTE, agente, {}))).not.toContain(TELEFONE);
    // A auditoria registra que o telefone foi exibido, nunca o número.
    expect(auditados.some((e) => e.tipo === 'conversa.visualizada' && e.mudancas?.telefoneExibido === true)).toBe(true);
    expect(JSON.stringify(auditados)).not.toContain(TELEFONE);
  });
});

describe('execution_traces: isolamento e imutabilidade (painel_app)', () => {
  caso('RLS: a empresa B não lê as linhas da empresa A, nem pelo banco nem pelo repositório', async () => {
    const agente = novoAgente();
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'conv-rls' }));
    const visto = await prisma.comContexto(ctxJob(tenantB), (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM execution_traces WHERE tenant_id = ${tenantA}::uuid`);
    expect(visto[0]?.n).toBe(0);
    expect(await repo.linhasDaConversa(ctxJob(tenantB), agente, 'conv-rls', 10)).toEqual([]);
    expect((await repo.listarConversas(ctxJob(tenantB), agente, { limite: 10, somenteFalhas: false })).itens).toEqual([]);
    expect(await repo.linhasDaConversa(ctxJob(tenantA), agente, 'conv-rls', 10)).toHaveLength(1);
    // Nem gravar na empresa A estando na B (WITH CHECK).
    expect(await erroDoBanco(repo.inserir(ctxJob(tenantB), novoRastro(agente, { tenantId: tenantA })))).toMatch(/row-level security|42501/);
  });

  caso('painel_app não altera nem apaga, nem com app.expurgo ligado na mesma transação; TRUNCATE recusado', async () => {
  // `TRUNCATE` pede lock de acesso exclusivo mesmo quando o gatilho o recusa: se entrar na fila atrás de uma transação aberta de outro arquivo
  // (resumo-conversas), toda leitura da tabela espera atrás dele. O lock de sessão serializa os dois lados (mesmo número em resumo-conversas).
  await dono.query('SELECT pg_advisory_lock(9400001)');
    const agente = novoAgente();
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'conv-imutavel' }));
    const ctx = ctxJob(tenantA);
    expect(await erroDoBanco(prisma.comContexto(ctx, (tx) => tx.$executeRaw`UPDATE execution_traces SET categoria = 'falha' WHERE agent_id = ${agente}::uuid`))).toMatch(/permission denied|42501/);
    expect(await erroDoBanco(prisma.comContexto(ctx, (tx) => tx.$executeRaw`DELETE FROM execution_traces WHERE agent_id = ${agente}::uuid`))).toMatch(/permission denied|42501/);
    const comMarca = (sql: (tx: Parameters<Parameters<PrismaService['comContexto']>[1]>[0]) => Promise<number>) =>
      prisma.comContexto(ctx, async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.expurgo', 'on', true)`;
        return sql(tx);
      });
    expect(await erroDoBanco(comMarca((tx) => tx.$executeRaw`DELETE FROM execution_traces WHERE agent_id = ${agente}::uuid`))).toMatch(/permission denied|42501/);
    expect(await erroDoBanco(comMarca((tx) => tx.$executeRaw`UPDATE execution_traces SET status = 'falha' WHERE agent_id = ${agente}::uuid`))).toMatch(/permission denied|42501/);
    expect(await erroDoBanco(prisma.comContexto(ctx, (tx) => tx.$executeRaw`TRUNCATE execution_traces`))).toMatch(/permission denied|42501/);
    expect((await dono.query('SELECT categoria, status FROM execution_traces WHERE agent_id = $1', [agente])).rows).toEqual([{ categoria: 'respondido', status: 'ok' }]);
  });

  caso('até o dono das tabelas esbarra no gatilho: UPDATE, DELETE sem a marca e TRUNCATE são recusados', async () => {
  // `TRUNCATE` pede lock de acesso exclusivo mesmo quando o gatilho o recusa: se entrar na fila atrás de uma transação aberta de outro arquivo
  // (resumo-conversas), toda leitura da tabela espera atrás dele. O lock de sessão serializa os dois lados (mesmo número em resumo-conversas).
  await dono.query('SELECT pg_advisory_lock(9400001)');
    const agente = novoAgente();
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'conv-dono' }));
    await expect(dono.query(`UPDATE execution_traces SET categoria = 'falha' WHERE agent_id = $1`, [agente])).rejects.toThrow(/registro imutavel/);
    await expect(dono.query('DELETE FROM execution_traces WHERE agent_id = $1', [agente])).rejects.toThrow(/registro imutavel/);
    // Numa transação desfeita no fim: se o gatilho faltasse, nada se perderia no banco de desenvolvimento.
    await dono.query('BEGIN');
    try {
      await expect(dono.query('TRUNCATE execution_traces')).rejects.toThrow(/registro imutavel/);
    } finally {
      await dono.query('ROLLBACK');
    }
    expect((await dono.query('SELECT count(*)::int AS n FROM execution_traces WHERE agent_id = $1', [agente])).rows[0].n).toBe(1);
  });
});

describe('lista de conversas (Postgres real)', () => {
  const base = Date.now() - 3_600_000;
  const em = (s: number) => new Date(base + s * 1000);

  caso('agrupa por conversa e canal, conta mensagens e falhas, decifra o nome da última linha e ordena pela última mensagem', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 'c1', criadoEm: em(1), nome: 'Antigo' });
    await inserirLinha({ agenteId: agente, conversaId: 'c1', criadoEm: em(5), categoria: 'falha', status: 'falha' });
    await inserirLinha({ agenteId: agente, conversaId: 'c1', criadoEm: em(9), status: 'falha', categoria: 'respondido', nome: 'Carla', versao: 3 });
    await inserirLinha({ agenteId: agente, conversaId: 'c2', criadoEm: em(7), nome: 'Duda' });
    await inserirLinha({ agenteId: agente, conversaId: 'c1', criadoEm: em(8), canalTipo: 'uppchannel', nome: 'Outro canal' });
    await inserirLinha({ agenteId: agente, conversaId: 'c3', criadoEm: em(2), cifrado: 'v1:quebrado:quebrado:quebrado' });
    // De outro agente e de outra empresa: nunca entram.
    await inserirLinha({ agenteId: novoAgente(), conversaId: 'c1', criadoEm: em(20) });
    await inserirLinha({ agenteId: agente, tenantId: tenantB, conversaId: 'c9', criadoEm: em(30) });

    const p = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10 });
    expect(p.proximoCursor).toBeNull();
    expect(p.ate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
    expect(p.itens.map((i) => [i.conversaId, i.canalTipo])).toEqual([
      ['c1', 'simulado'],
      ['c1', 'uppchannel'],
      ['c2', 'simulado'],
      ['c3', 'simulado'],
    ]);
    expect(p.itens[0]).toMatchObject({ contatoNome: 'Carla', mensagens: 3, falhas: 2, ultimaCategoria: 'respondido', ultimaVersao: 3 });
    expect(p.itens[0]!.primeiraEm.getTime()).toBe(em(1).getTime());
    expect(p.itens[0]!.ultimaEm.getTime()).toBe(em(9).getTime());
    expect(p.itens[1]).toMatchObject({ contatoNome: 'Outro canal', mensagens: 1, falhas: 0 });
    expect(p.itens[2]).toMatchObject({ contatoNome: 'Duda', mensagens: 1, falhas: 0 });
    // Última linha que não decifra: nome nulo, sem derrubar a lista.
    expect(p.itens[3]).toMatchObject({ contatoNome: null, mensagens: 1 });

    const falhas = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10, somenteFalhas: true });
    expect(falhas.itens.map((i) => [i.conversaId, i.canalTipo, i.falhas])).toEqual([['c1', 'simulado', 2]]);
  });

  caso('o cursor percorre várias páginas sem repetir nem pular, com o filtro e com instantes iguais', async () => {
    const agente = novoAgente();
    const esperadas: string[] = [];
    for (let i = 0; i < 23; i++) {
      // Três conversas por instante (empate em ultima_em): o desempate é conversa_id e canal_tipo.
      const conversaId = `p-${String(i).padStart(2, '0')}`;
      await inserirLinha({ agenteId: agente, conversaId, criadoEm: em(Math.floor(i / 3)), ...(i % 4 === 0 ? { categoria: 'falha', status: 'falha' } : {}) });
      esperadas.push(conversaId);
    }
    for (const limite of [1, 4, 5, 23, 50]) {
      const paginas = await todasAsPaginas(gestorA(), agente, { limite });
      expect(paginas.every((pg) => pg.length <= limite)).toBe(true);
      const ids = paginas.flat().map((i) => i.conversaId);
      expect(new Set(ids).size, `limite ${limite}`).toBe(ids.length);
      expect([...ids].sort()).toEqual([...esperadas].sort());
      // Ordem global: ultimaEm decrescente, empate por conversa_id decrescente.
      const ordem = paginas.flat().map((i) => `${String(i.ultimaEm.getTime()).padStart(15, '0')}|${i.conversaId}`);
      expect(ordem).toEqual([...ordem].sort().reverse());
    }
    const soFalhas = (await todasAsPaginas(gestorA(), agente, { limite: 2, somenteFalhas: true })).flat().map((i) => i.conversaId);
    expect(soFalhas.sort()).toEqual(esperadas.filter((_, i) => i % 4 === 0).sort());
  });

  caso('instantâneo: mensagem nova numa conversa da página 2 entre as páginas não a faz sumir nem repetir; aparece ao recarregar', async () => {
    const agente = novoAgente();
    for (let i = 0; i < 6; i++) await inserirLinha({ agenteId: agente, conversaId: `s-${i}`, criadoEm: em(i) });
    const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 3 });
    expect(p1.itens.map((i) => i.conversaId)).toEqual(['s-5', 's-4', 's-3']);
    // Chegam, depois da página 1: uma mensagem na conversa s-1 (que está na página 2) e uma conversa nova.
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 's-1', categoria: 'falha', status: 'falha' }));
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 's-nova' }));
    const p2 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 3, cursor: p1.proximoCursor! });
    expect(p2.ate).toBe(p1.ate);
    expect(p2.itens.map((i) => i.conversaId)).toEqual(['s-2', 's-1', 's-0']);
    expect(p2.proximoCursor).toBeNull();
    // Congelada no instante da página 1: sem a mensagem nova na contagem, no "ultimaEm" e nas falhas.
    expect(p2.itens[1]).toMatchObject({ mensagens: 1, falhas: 0 });
    expect(p2.itens[1]!.ultimaEm.getTime()).toBe(em(1).getTime());
    const todas = [...p1.itens, ...p2.itens].map((i) => i.conversaId);
    expect(todas.filter((c) => c === 's-1')).toHaveLength(1);
    expect(todas).not.toContain('s-nova');

    // Recarregar (sem cursor): novo instante, a conversa nova e a mensagem nova aparecem.
    const recarregada = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10 });
    expect(recarregada.ate > p1.ate).toBe(true);
    expect(recarregada.itens.map((i) => i.conversaId).slice(0, 2).sort()).toEqual(['s-1', 's-nova']);
    expect(recarregada.itens.find((i) => i.conversaId === 's-1')).toMatchObject({ mensagens: 2, falhas: 1 });
    // O detalhe não tem corte: mostra tudo, inclusive o que chegou depois do instante da lista.
    expect((await conversas.obter(gestorA(), CLIENTE, agente, 's-1')).itens).toHaveLength(2);
  });

  caso('snapshot exato: transação que começou antes da página 1 e comitou depois não aparece em nenhuma página; aparece ao recarregar', async () => {
    const agente = novoAgente();
    for (let i = 0; i < 4; i++) await inserirLinha({ agenteId: agente, conversaId: `b-${i}`, criadoEm: em(i) });
    // Conexão A: grava três linhas numa transação aberta (criado_em anterior ao corte, como um now() de início de transação).
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
    await a.connect();
    try {
      await a.query('BEGIN');
      const inserirEmA = (conversaId: string, criadoEm: Date | null) =>
        a.query(
          `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
           VALUES ($1, $2, $3, 1, 'simulado', $4, $5, $6, 'falha', 'falha', $7, coalesce($8::timestamptz, now()))`,
          [tenantA, agente, randomUUID(), conversaId, `m-${randomUUID()}`, `req-${randomUUID()}`, cifra.cifrar(JSON.stringify(conteudo())), criadoEm],
        );
      await inserirEmA('b-0', em(0.5)); // conversa existente, que está na página 2
      await inserirEmA('b-velha', em(-5)); // conversa nova que ordenaria no fim (página 2)
      await inserirEmA('b-agora', null); // criado_em = now() do início da transação de A

      const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2 });
      expect(p1.itens.map((i) => i.conversaId)).toEqual(['b-3', 'b-2']);
      await a.query('COMMIT');

      const p2 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 2, cursor: p1.proximoCursor! });
      expect(p2.ate).toBe(p1.ate);
      expect(p2.itens.map((i) => i.conversaId)).toEqual(['b-1', 'b-0']);
      expect(p2.itens[1]).toMatchObject({ mensagens: 1, falhas: 0 });
      expect(p2.proximoCursor).toBeNull();
      expect([...p1.itens, ...p2.itens].map((i) => i.conversaId)).not.toEqual(expect.arrayContaining(['b-velha']));

      const recarregada = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10 });
      expect(recarregada.itens.map((i) => i.conversaId).sort()).toEqual(['b-0', 'b-1', 'b-2', 'b-3', 'b-agora', 'b-velha']);
      expect(recarregada.itens.find((i) => i.conversaId === 'b-0')).toMatchObject({ mensagens: 2, falhas: 1 });
    } finally {
      await a.query('ROLLBACK').catch(() => undefined);
      await a.end();
    }
  });

  caso('desempenho: milhares de conversas listam uma página em milissegundos (uma passada, sem reler a CTE por conversa)', async () => {
    const agente = novoAgente();
    const conversasN = 3000;
    // 3000 conversas x ~5 linhas, em dois canais. Com a consulta antiga (CTE relida por conversa) isto levava dezenas de segundos.
    await dono.query(
      `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
       SELECT $1, $2, gen_random_uuid(), 1, CASE WHEN i % 7 = 0 THEN 'uppchannel' ELSE 'simulado' END, 'perf-' || (i % $4::int), 'm-' || i, 'req-' || i,
              CASE WHEN i % 11 = 0 THEN 'falha' ELSE 'respondido' END, 'ok', $3, now() - make_interval(secs => (i * 7) % 900000)
       FROM generate_series(1, $5::int) AS i`,
      [tenantA, agente, cifra.cifrar(JSON.stringify(conteudo())), conversasN, conversasN * 5],
    );
    const t0 = Date.now();
    const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 25 });
    const p2 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 25, cursor: p1.proximoCursor! });
    const ms = Date.now() - t0;
    expect(p1.itens).toHaveLength(25);
    expect(p2.itens).toHaveLength(25);
    // Páginas disjuntas e fronteira estrita na ordem (ultimaEm desc, conversa_id desc, canal_tipo desc).
    const chave = (i: ItemConversa) => `${String(i.ultimaEm.getTime()).padStart(15, '0')}|${i.conversaId}|${i.canalTipo}`;
    const ids1 = p1.itens.map((i) => `${i.conversaId}|${i.canalTipo}`);
    const ids2 = p2.itens.map((i) => `${i.conversaId}|${i.canalTipo}`);
    expect(ids1.filter((x) => ids2.includes(x))).toEqual([]);
    expect(new Set([...ids1, ...ids2]).size).toBe(50);
    expect(chave(p1.itens.at(-1)!) > chave(p2.itens[0]!)).toBe(true);
    const todas = [...p1.itens, ...p2.itens].map(chave);
    expect(todas).toEqual([...todas].sort().reverse());
    expect(p1.itens[0]!.contatoNome).toBe(NOME);
    // Orçamento folgado (a consulta nova leva ~0,05 s por página; a antiga passaria de 20 s neste volume).
    expect(ms).toBeLessThan(4000);

    // Plano: execution_traces é lida UMA vez na agregação (sem SubPlan, loops = 1); a outra leitura é só a busca por chave primária
    // do conteúdo das até limite + 1 conversas da página. Mesmo texto da CTE `conversas` da consulta do repositório (sem cursor).
    const plano = await prisma.comContexto(ctxJob(tenantA), async (tx) => {
      const linhas = await tx.$queryRawUnsafe<Array<{ 'QUERY PLAN': unknown }>>(
        `EXPLAIN (ANALYZE, FORMAT JSON)
         WITH p AS (SELECT pg_current_snapshot()::text AS snapshot, pg_current_snapshot()::pg_snapshot AS snap, pg_snapshot_xmax(pg_current_snapshot()) AS xmax_agora),
         conversas AS (
           SELECT e.conversa_id, e.canal_tipo, max(e.criado_em) AS ultima_em, count(*)::int AS mensagens,
                  (array_agg(e.id ORDER BY e.criado_em DESC, e.id DESC))[1] AS ultima_id
           FROM execution_traces e, p
           WHERE e.tenant_id = $1::uuid AND e.agent_id = $2::uuid AND (e.tx_id >= p.xmax_agora OR pg_visible_in_snapshot(e.tx_id, p.snap))
           GROUP BY e.conversa_id, e.canal_tipo)
         SELECT u.id FROM (SELECT * FROM conversas ORDER BY ultima_em DESC, conversa_id DESC, canal_tipo DESC LIMIT 26) c
         JOIN execution_traces u ON u.id = c.ultima_id AND u.tenant_id = $1::uuid`,
        tenantA,
        agente,
      );
      return linhas[0]!['QUERY PLAN'] as Array<{ Plan: Record<string, unknown> }>;
    });
    const nos: Array<Record<string, unknown>> = [];
    const percorrer = (n: Record<string, unknown>) => {
      nos.push(n);
      for (const f of (n.Plans as Array<Record<string, unknown>> | undefined) ?? []) percorrer(f);
    };
    percorrer(plano[0]!.Plan);
    const leiturasDeE = nos.filter((n) => n['Relation Name'] === 'execution_traces' && n.Alias === 'e');
    expect(leiturasDeE).toHaveLength(1);
    expect(leiturasDeE[0]!['Actual Loops']).toBe(1);
    expect(nos.some((n) => n['Parent Relationship'] === 'SubPlan' || n['Subplan Name'] !== undefined && String(n['Subplan Name']).startsWith('SubPlan'))).toBe(false);
  });

  caso('desempate do array_agg: duas linhas da mesma conversa com criado_em igual: a última é a de maior id, sempre a mesma', async () => {
    const agente = novoAgente();
    const mesmoInstante = em(3);
    const nomes = ['Primeira Linha', 'Segunda Linha'] as const;
    const ids = [
      await inserirLinha({ agenteId: agente, conversaId: 'empate', criadoEm: mesmoInstante, nome: nomes[0] }),
      await inserirLinha({ agenteId: agente, conversaId: 'empate', criadoEm: mesmoInstante, nome: nomes[1] }),
    ];
    const maior = ids[0]! > ids[1]! ? 0 : 1;
    for (let i = 0; i < 3; i++) {
      const p = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 5 });
      expect(p.itens).toHaveLength(1);
      expect(p.itens[0]).toMatchObject({ mensagens: 2, contatoNome: nomes[maior] });
    }
  });

  caso('statement_timeout de 5 s é aplicado na transação da lista (só nela) e o estouro vira 503 sem dado sensível', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 'tempo', criadoEm: em(1) });
    const original = prisma.executar.bind(prisma);
    const vistos: string[] = [];
    let modo: 'observar' | 'estourar' = 'observar';
    const espiao = vi.spyOn(prisma, 'executar').mockImplementation((ctx, t, fn) =>
      original(ctx, t, (tx) =>
        fn(
          new Proxy(tx, {
            get(alvo, prop, receptor) {
              const valor = Reflect.get(alvo, prop, receptor) as unknown;
              if (prop !== '$queryRaw') return valor;
              return async (strings: TemplateStringsArray, ...valores: unknown[]) => {
                if (strings.join('?').includes('WITH p AS')) {
                  const [{ v }] = await alvo.$queryRaw<Array<{ v: string }>>`SELECT current_setting('statement_timeout') AS v`;
                  vistos.push(v);
                  if (modo === 'estourar') return alvo.$queryRaw`SELECT pg_sleep(10)`;
                }
                return (valor as (...a: unknown[]) => unknown).call(alvo, strings, ...valores);
              };
            },
          }),
        ),
      ),
    );
    try {
      const p = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 5 });
      expect(p.itens).toHaveLength(1);
      expect(vistos).toEqual(['5s']);
      modo = 'estourar';
      const t0 = Date.now();
      const erro = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 5 }).catch((e: unknown) => e as { status: number; codigo: string; message: string });
      expect(Date.now() - t0).toBeLessThan(9000);
      expect(erro).toMatchObject({ status: 503, codigo: 'LISTA_DEMORADA' });
      expect(String((erro as { message?: string }).message)).toMatch(/demorou demais/);
      expect(String((erro as { message?: string }).message)).not.toMatch(/SELECT|execution_traces|57014|tempo|statement/i);
    } finally {
      espiao.mockRestore();
    }
    // Fora da lista o timeout do banco não mudou (set_config local à transação).
    const fora = await prisma.comContexto(ctxJob(tenantA), (tx) => tx.$queryRaw<Array<{ v: string }>>`SELECT current_setting('statement_timeout') AS v`);
    expect(fora[0]!.v).not.toBe('5s');
  });

  caso('tx_id nunca vem da aplicação: o gatilho põe o xid da transação que grava', async () => {
    const agente = novoAgente();
    await prisma.comContexto(ctxJob(tenantA), (tx) => tx.$executeRaw`
      INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, categoria, conteudo_cifrado, tx_id)
      VALUES (${tenantA}::uuid, ${agente}::uuid, ${randomUUID()}::uuid, 1, 'simulado', 'forjada', ${`m-${randomUUID()}`}, 'respondido', 'x', '1'::xid8)`);
    const l = (await dono.query(`SELECT tx_id::text AS tx FROM execution_traces WHERE agent_id = $1`, [agente])).rows[0];
    expect(l.tx).not.toBe('1');
    expect(BigInt(l.tx)).toBeGreaterThan(1n);
  });

  caso('restauro de dump: linha com tx_id enorme (do cluster de origem) aparece na lista; o passo normalizar-tx-id.sql a traz para o passado sem religar a corrida', async () => {
    const agente = novoAgente();
    // Linhas "restauradas": o pg_restore carrega os dados sem os gatilhos, então o tx_id do cluster de origem fica (simulado com a
    // sessão em modo réplica, como a limpeza do teste). 10^15 está muito além do contador deste cluster.
    const GRANDE = '1000000000000000';
    const inserirRestaurada = async (conversaId: string, criadoEm: Date) => {
      await dono.query('SET session_replication_role = replica');
      try {
        await dono.query(
          `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em, tx_id)
           VALUES ($1, $2, $3, 1, 'simulado', $4, $5, $6, 'respondido', 'ok', $7, $8, $9::xid8)`,
          [tenantA, agente, randomUUID(), conversaId, `m-${randomUUID()}`, `req-${randomUUID()}`, cifra.cifrar(JSON.stringify(conteudo())), criadoEm, GRANDE],
        );
      } finally {
        await dono.query('SET session_replication_role = DEFAULT');
      }
    };
    await inserirRestaurada('r-0', em(0));
    await inserirRestaurada('r-1', em(1));
    // O dump também traz o resumo (0042), com o `tx_id` do cluster de origem.
    await dono.query(
      `INSERT INTO conversation_trace_summaries (tenant_id, agent_id, conversa_id, canal_tipo, primeira_em, ultima_em, ultima_trace_id, mensagens, falhas, tx_id)
       SELECT tenant_id, agent_id, conversa_id, canal_tipo, criado_em, criado_em, id, 1, 0, tx_id FROM execution_traces WHERE agent_id = $1`,
      [agente],
    );
    const visivelPeloSnapshot = async () =>
      (await dono.query(`SELECT bool_and(pg_visible_in_snapshot(tx_id, pg_current_snapshot())) AS ok FROM execution_traces WHERE agent_id = $1`, [agente])).rows[0].ok as boolean;
    expect(await visivelPeloSnapshot()).toBe(false);

    // Defesa da consulta: sem o passo de restauro, o histórico continua na lista.
    expect((await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10 })).itens.map((i) => i.conversaId)).toEqual(['r-1', 'r-0']);

    // Corrida segue fechada com linhas restauradas na lista: o que chega depois da página 1 não entra nas seguintes.
    const p1 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 1 });
    expect(p1.itens.map((i) => i.conversaId)).toEqual(['r-1']);
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'r-nova' }));
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'r-0' }));
    const p2 = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 5, cursor: p1.proximoCursor! });
    expect(p2.itens.map((i) => i.conversaId)).toEqual(['r-0']);
    expect(p2.itens[0]).toMatchObject({ mensagens: 1 });

    // Passo de restauro (o mesmo arquivo do restaurar.sh): normaliza e é idempotente; o gatilho de imutabilidade volta ligado.
    const sql = readFileSync(join(__dirname, '../../../../../../implantacao/normalizar-tx-id.sql'), 'utf8');
    await dono.query(sql);
    await dono.query(sql);
    expect(await visivelPeloSnapshot()).toBe(true);
    const tgs = (await dono.query(`SELECT tgenabled FROM pg_trigger WHERE tgrelid = 'execution_traces'::regclass AND tgname = 'execution_traces_imutavel'`)).rows;
    expect(tgs).toEqual([{ tgenabled: 'O' }]);
    await expect(dono.query(`UPDATE execution_traces SET categoria = 'falha' WHERE agent_id = $1`, [agente])).rejects.toThrow(/registro imutavel/);
    // Lista nova (sem cursor): restauradas e gravadas na corrida aparecem; o passo só tocou as de tx_id no "futuro" do contador.
    const lista = await conversas.listar(gestorA(), CLIENTE, agente, { limite: 10 });
    expect(lista.itens.map((i) => i.conversaId).sort()).toEqual(['r-0', 'r-1', 'r-nova']);
    expect(lista.itens.find((i) => i.conversaId === 'r-0')).toMatchObject({ mensagens: 2 });
  });

  caso('cursor ilegível (lixo, formato antigo sem ate, instante falso) é 400, nunca a lista do início', async () => {
    const agente = novoAgente();
    await inserirLinha({ agenteId: agente, conversaId: 'x', criadoEm: em(1) });
    const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const SNAP = '10:20:15';
    const ruins = [
      '!!!',
      b64(['2026-12-15T10:00:00.000000Z', 'x', 'simulado']),
      b64(['amanhã', '2026-12-15T10:00:00.000000Z', 'x', 'simulado']),
      b64(['2026-12-15', '2026-12-15T10:00:00.000000Z', 'x', 'simulado']),
      // Formato antigo de 4 posições (sem snapshot), mesmo com instantes válidos.
      b64(['2026-12-15T10:00:00.000000Z', '2026-12-14T10:00:00.000000Z', 'x', 'simulado']),
      // Datas impossíveis: passavam no Date.parse e o Postgres respondia 22008 (500).
      b64(['2026-02-28T00:00:00.000000Z', SNAP, '2026-02-31T00:00:00.000000Z', 'x', 'simulado']),
      b64(['2026-02-31T00:00:00.000000Z', SNAP, '2026-02-01T00:00:00.000000Z', 'x', 'simulado']),
      b64(['2026-01-01T00:00:00.000000Z', SNAP, '0000-01-01T00:00:00.000000Z', 'x', 'simulado']),
      // Snapshot forjado fora das regras do Postgres (xmin > xmax, xip fora da faixa, lixo).
      b64(['2026-12-15T10:00:00.000000Z', '20:10:', '2026-12-14T10:00:00.000000Z', 'x', 'simulado']),
      b64(['2026-12-15T10:00:00.000000Z', '10:20:25', '2026-12-14T10:00:00.000000Z', 'x', 'simulado']),
      b64(['2026-12-15T10:00:00.000000Z', "10:20:'; --", '2026-12-14T10:00:00.000000Z', 'x', 'simulado']),
    ];
    // Assinados de verdade (HMAC válido para este agente), mas com corpo inválido: NUL e substituto isolado em conversaId/canalTipo.
    const T0 = '2026-12-15T10:00:00.000000Z';
    const assinadoPara = (agenteDoCursor: string, tenantDoCursor: string, corpo: unknown) => {
      const b = b64(corpo);
      return `${b}.${createHmac('sha256', chaveCursor).update(JSON.stringify([tenantDoCursor, agenteDoCursor, b])).digest().toString('base64url')}`;
    };
    const assinado = (corpo: unknown) => assinadoPara(agente, tenantA, corpo);
    for (const [conversa, canal] of [['a\u0000b', 'simulado'], ['x', 'si\u0000mulado'], ['\ud800', 'simulado'], ['x', '\udc00'], ['', 'simulado'], ['c'.repeat(201), 'simulado']]) {
      ruins.push(assinado([T0, SNAP, T0, conversa, canal]));
    }
    // Sem assinatura (formato anterior ao deploy), assinatura trocada e cursor de outro agente ou de outra empresa.
    ruins.push(b64([T0, SNAP, T0, 'x', 'simulado']));
    const bom = assinado([T0, SNAP, T0, 'x', 'simulado']);
    ruins.push(bom.slice(0, -2) + (bom.endsWith('AA') ? 'BB' : 'AA'), `${bom}A`, bom.split('.')[0]!);
    ruins.push(assinadoPara(novoAgente(), tenantA, [T0, SNAP, T0, 'x', 'simulado']), assinadoPara(agente, tenantB, [T0, SNAP, T0, 'x', 'simulado']));
    for (const cursor of ruins) {
      await expect(conversas.listar(gestorA(), CLIENTE, agente, { limite: 5, cursor }), cursor.slice(0, 40)).rejects.toMatchObject({ status: 400 });
    }
    // Controle: o cursor assinado, válido e recente (menos de 30 min) para este agente passa (a lista volta sem erro).
    const agora = new Date().toISOString().replace('Z', '000Z');
    const recente = assinado([agora, SNAP, T0, 'x', 'simulado']);
    await expect(conversas.listar(gestorA(), CLIENTE, agente, { limite: 5, cursor: recente })).resolves.toHaveProperty('itens');
  });
});

describe('linha do tempo de uma conversa (Postgres real)', () => {
  caso('ordem crescente, no máximo as 500 mais recentes, e linha que não decifra vem indisponível', async () => {
    const agente = novoAgente();
    const total = MAX_LINHAS_CONVERSA + 10;
    const base = Date.now() - 86_400_000;
    const cifrado = cifra.cifrar(JSON.stringify(conteudo()));
    await dono.query(
      `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
       SELECT $1, $2, gen_random_uuid(), 1, 'simulado', 'longa', 'm-' || i, 'req-' || i, 'respondido', 'ok',
              CASE WHEN i = $5 THEN 'v1:AAAA:BBBB:CCCC' ELSE $3 END, to_timestamp($4::double precision / 1000) + make_interval(secs => i)
       FROM generate_series(1, $6::int) AS i`,
      [tenantA, agente, cifrado, base, total - 1, total],
    );
    const auditadosAntes = auditados.length;
    const r = await conversas.obter(gestorA(), CLIENTE, agente, 'longa');
    expect(r.itens).toHaveLength(MAX_LINHAS_CONVERSA);
    const instantes = r.itens.map((i) => i.criadoEm.getTime());
    expect(instantes).toEqual([...instantes].sort((a, b) => a - b));
    // As 10 mais antigas ficaram de fora: a primeira é a 11ª, a última é a mais recente.
    expect(instantes[0]).toBe(base + 11_000);
    expect(instantes[instantes.length - 1]).toBe(base + total * 1000);
    // A penúltima não decifra: vem indisponível e o resto continua legível.
    const penultima = r.itens[r.itens.length - 2]!;
    expect(penultima).toMatchObject({ indisponivel: true, mensagem: null, resposta: null, fontes: null, acoes: null });
    expect(r.itens[r.itens.length - 1]).toMatchObject({ indisponivel: false, mensagem: { texto: TEXTO } });
    expect(r.contatoNome).toBe(NOME);
    // Cliente: sem ferramentas nem trechos.
    expect('ferramentas' in r.itens[0]!).toBe(false);
    expect('trechos' in r.itens[0]!).toBe(false);
    expect(auditados.slice(auditadosAntes)).toEqual([expect.objectContaining({ tipo: 'conversa.visualizada', mudancas: expect.objectContaining({ mensagens: MAX_LINHAS_CONVERSA, conversaId: 'longa' }) })]);
  });

  caso('papéis: leitor e Upp na rota do cliente recebem 403; Upp (MASTER e UPP) na rota da Upp vê ferramentas e trechos; agente de outra empresa é 404', async () => {
    const agente = novoAgente();
    await repo.inserir(ctxJob(tenantA), novoRastro(agente, { conversaId: 'conv-papeis' }));
    await expect(conversas.obter(ctxUsuario('CLIENTE_LEITOR'), CLIENTE, agente, 'conv-papeis')).rejects.toMatchObject({ status: 403 });
    await expect(conversas.listar(ctxUsuario('CLIENTE_LEITOR'), CLIENTE, agente, {})).rejects.toMatchObject({ status: 403 });
    for (const papel of ['MASTER', 'UPP'] as const) {
      await expect(conversas.obter(ctxUsuario(papel), CLIENTE, agente, 'conv-papeis')).rejects.toMatchObject({ status: 403 });
      const r = await conversas.obter(ctxUsuario(papel), { visao: 'upp', tenantId: tenantA }, agente, 'conv-papeis');
      expect(r.itens[0]).toMatchObject({ ferramentas: [{ nome: 'consultar_contato' }], trechos: [{ fonte: 'Pedidos.pdf' }] });
      // A Upp pedindo o agente da A na empresa B: 404.
      await expect(conversas.obter(ctxUsuario(papel), { visao: 'upp', tenantId: tenantB }, agente, 'conv-papeis')).rejects.toMatchObject({ status: 404 });
    }
    // Gestor da empresa B pedindo o agente da A: 404, sem dizer qual.
    await expect(conversas.obter(ctxUsuario('CLIENTE_GESTOR', tenantB), CLIENTE, agente, 'conv-papeis')).rejects.toMatchObject({ status: 404 });
    await expect(conversas.listar(ctxUsuario('CLIENTE_GESTOR', tenantB), CLIENTE, agente, {})).rejects.toMatchObject({ status: 404 });
    // Conversa inexistente: 404.
    await expect(conversas.obter(gestorA(), CLIENTE, agente, 'nao-existe')).rejects.toMatchObject({ status: 404 });
  });
});
