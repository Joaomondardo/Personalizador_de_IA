import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { Canal, ResultadoEnvio } from '../../canais/application/api/canais.api';
import { EnfileirarEnvioUseCase } from '../../canais/application/use-cases/enfileirar-envio.use-case';
import { EnviarMensagemUseCase } from '../../canais/application/use-cases/enviar-mensagem.use-case';
import type { ObterCredenciaisCanalUseCase } from '../../canais/application/use-cases/obter-credenciais-canal.use-case';
import { JOB_ENVIAR_MENSAGEM } from '../../canais/domain/envio-job';
import type { AcoesApi } from '../application/api/acoes.api';
import { ExecutarAgenteUseCase } from '../../execucao/application/use-cases/executar-agente.use-case';
import { TokenAuditPrismaRepository } from '../../execucao/infrastructure/repositories/token-audit.prisma-repository';
import type { SaidaMotor } from '../../execucao/domain/execucao';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import type { FilaApi } from '../../fila/application/api/fila.api';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { ProcessarFilaUseCase } from '../../fila/application/use-cases/processar-fila.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import { ListarActionLogsUseCase } from '../application/use-cases/listar-action-logs.use-case';
import { AcaoLogPrismaRepository } from '../infrastructure/repositories/acao-log.prisma-repository';
import { ACAO_EFEITO, agenteId as agenteFake, FabricaDeTeste, montar, pedido, snapshotBase } from './fakes';
// Os testes não precisam do ruído do logger do Nest.
Logger.overrideLogger(false);

const semAcoes = { acoesDaExecucao: async () => [] } as unknown as AcoesApi;
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const ctxA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora A', tenantId: tenantA, papel: 'CLIENTE_GESTOR', requestId: 'teste-acoes' });
const ctxB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestor B', tenantId: tenantB, papel: 'CLIENTE_GESTOR', requestId: 'teste-acoes' });
const ctxLeitorA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Leitora A', tenantId: tenantA, papel: 'CLIENTE_LEITOR', requestId: 'teste-acoes' });
const ctxUppEmA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: tenantA, papel: 'UPP', requestId: 'teste-acoes' });
const sistema = ContextoAcesso.sistema('teste-acoes');

let prisma: PrismaService;
let dono: pg.Client;
let app: pg.Client;
let repoLogs: AcaoLogPrismaRepository;
let repoTokens: TokenAuditPrismaRepository;
let filaRepo: FilaPrismaRepository;

async function comoTenant<T>(tenantId: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  await app.query('BEGIN');
  try {
    await app.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantId]);
    return await fn(app);
  } finally {
    await app.query('ROLLBACK');
  }
}

async function falha(c: pg.Client, sql: string, params: unknown[] = []): Promise<pg.DatabaseError | null> {
  await c.query('SAVEPOINT s');
  try {
    await c.query(sql, params);
    await c.query('RELEASE SAVEPOINT s');
    return null;
  } catch (e) {
    await c.query('ROLLBACK TO SAVEPOINT s');
    return e as pg.DatabaseError;
  }
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repoLogs = new AcaoLogPrismaRepository(prisma);
  repoTokens = new TokenAuditPrismaRepository(prisma);
  filaRepo = new FilaPrismaRepository(prisma);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await app.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-2b-${n}-${sufixo}`, `Teste 2B ${n}`]);
  }
});

afterAll(async () => {
  // Tabelas imutáveis: a limpeza do teste desliga os gatilhos só na sessão do dono.
  await dono?.query('SET session_replication_role = replica');
  for (const t of ['action_logs', 'token_audits', 'jobs']) await dono?.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantA, tenantB]]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.end();
  await app?.end();
  await prisma?.onModuleDestroy();
});

describe('action_logs (Postgres real)', () => {
  it('o gateway grava o log; imutável (painel_app e dono); isolado por empresa (RLS)', async () => {
    const snapshot = snapshotBase({ tenantId: tenantA });
    const m = montar({ snapshot, repositorio: repoLogs });
    const p = pedido({ tenantId: tenantA, agenteId: agenteFake });
    const r = await m.uc.executar(sistema, p);
    expect(r.sucesso).toBe(true);

    const linhas = await dono.query('SELECT * FROM action_logs WHERE tenant_id = $1', [tenantA]);
    expect(linhas.rows).toHaveLength(1);
    expect(linhas.rows[0]).toMatchObject({ acao: ACAO_EFEITO, modo: 'PRODUCAO', sucesso: true, simulada: false, request_id: p.requestId, conversa_id: 'conv-1' });
    const id = linhas.rows[0].id as string;

    // Imutável: painel_app sem UPDATE/DELETE/TRUNCATE; o dono esbarra no gatilho.
    await app.query('BEGIN');
    expect((await falha(app, 'UPDATE action_logs SET sucesso = false WHERE id = $1', [id]))?.code).toBe('42501');
    expect((await falha(app, 'DELETE FROM action_logs WHERE id = $1', [id]))?.code).toBe('42501');
    expect((await falha(app, 'TRUNCATE action_logs'))?.code).toBe('42501');
    await app.query('ROLLBACK');
    await dono.query('BEGIN');
    expect((await falha(dono, 'UPDATE action_logs SET sucesso = false WHERE id = $1', [id]))?.message).toMatch(/imutavel/);
    expect((await falha(dono, 'DELETE FROM action_logs WHERE id = $1', [id]))?.message).toMatch(/imutavel/);
    await dono.query('ROLLBACK');

    // RLS: a empresa B não enxerga nem consegue gravar log com tenant_id de A.
    expect((await comoTenant(tenantB, (c) => c.query('SELECT 1 FROM action_logs WHERE tenant_id = $1', [tenantA]))).rowCount).toBe(0);
    expect((await comoTenant(tenantA, (c) => c.query('SELECT 1 FROM action_logs WHERE tenant_id = $1', [tenantA]))).rowCount).toBe(1);
    await app.query('BEGIN');
    await app.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)`, [tenantB]);
    const cruzado = await falha(app, `INSERT INTO action_logs (id, tenant_id, agent_id, snapshot_id, modo, conversa_id, acao, simulada, sucesso) VALUES (gen_random_uuid(), $1, $2, $2, 'PRODUCAO', 'c', 'x', false, true)`, [tenantA, agenteFake]);
    await app.query('ROLLBACK');
    expect(cruzado?.code).toBe('42501');
  });

  it('idempotência com repositório real: mesma execução (também em paralelo) chama o canal e grava uma vez', async () => {
    const m = montar({ snapshot: snapshotBase({ tenantId: tenantA }), repositorio: repoLogs });
    const p = pedido({ tenantId: tenantA, acao: ACAO_EFEITO });
    const resultados = await Promise.all([m.uc.executar(sistema, p), m.uc.executar(sistema, p)]);
    await m.uc.executar(sistema, p);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
    expect(resultados[0]).toEqual(resultados[1]);
    const n = await dono.query('SELECT count(*)::int AS n FROM action_logs WHERE tenant_id = $1 AND request_id = $2', [tenantA, p.requestId]);
    expect(n.rows[0].n).toBe(1);
  });

  it('índice único: o mesmo registro de ação com efeito grava uma vez e devolve false na repetição; consultar_contato pode repetir', async () => {
    const base = { tenantId: tenantA, agenteId: agenteFake, snapshotId: randomUUID(), modo: 'producao' as const, conversaId: 'conv-idx', simulada: false, sucesso: true, detalhe: 'ok', requestId: `idx-${sufixo}` };
    const c = sistema.paraTenant(tenantA);
    expect(await repoLogs.inserir(c, { ...base, acao: 'transferir_atendimento' })).toBe(true);
    expect(await repoLogs.inserir(c, { ...base, acao: 'transferir_atendimento', detalhe: 'outro' })).toBe(false);
    expect(await repoLogs.inserir(c, { ...base, acao: 'concluir_atendimento' })).toBe(true);
    expect(await repoLogs.inserir(c, { ...base, acao: 'consultar_contato' })).toBe(true);
    expect(await repoLogs.inserir(c, { ...base, acao: 'consultar_contato' })).toBe(true);
    const n = await dono.query('SELECT acao, count(*)::int AS n FROM action_logs WHERE tenant_id = $1 AND snapshot_id = $2 GROUP BY acao', [tenantA, base.snapshotId]);
    expect(Object.fromEntries(n.rows.map((r) => [r.acao, r.n]))).toEqual({ transferir_atendimento: 1, concluir_atendimento: 1, consultar_contato: 2 });
    // Mesma chave em outra empresa não conflita (o índice começa por tenant_id).
    expect(await repoLogs.inserir(sistema.paraTenant(tenantB), { ...base, tenantId: tenantB, acao: 'transferir_atendimento' })).toBe(true);
  });

  it('dois processos (travas independentes) pedindo a mesma ação ao mesmo tempo: o canal é chamado uma vez só', async () => {
    const travaA = new TravaPostgres(carregarAmbiente());
    const travaB = new TravaPostgres(carregarAmbiente());
    try {
      const snapshot = snapshotBase({ tenantId: tenantA });
        const a = montar({ snapshot, repositorio: repoLogs, trava: travaA });
      const b = montar({ snapshot, repositorio: repoLogs, trava: travaB });
      const p = pedido({ tenantId: tenantA, acao: ACAO_EFEITO });
      const [ra, rb] = await Promise.all([a.uc.executar(sistema, p), b.uc.executar(sistema, p)]);
      expect(a.canal.concluir.mock.calls.length + b.canal.concluir.mock.calls.length).toBe(1);
      expect(ra).toEqual(rb);
      const n = await dono.query('SELECT count(*)::int AS n FROM action_logs WHERE tenant_id = $1 AND request_id = $2', [tenantA, p.requestId]);
      expect(n.rows[0].n).toBe(1);
    } finally {
      await travaA.onModuleDestroy();
      await travaB.onModuleDestroy();
    }
  });

  it('se a trava falhar (corrida de verdade), o índice único descarta o segundo registro e vale o resultado do primeiro', async () => {
    const snapshot = snapshotBase({ tenantId: tenantA });
    // Repositório que "não vê" o registro anterior na checagem prévia: as duas execuções agem, e só uma grava.
    const cego = Object.create(repoLogs) as AcaoLogPrismaRepository;
    let cegas = 2; // a checagem prévia de cada execução não enxerga nada; a consulta posterior (do conflito) enxerga
    cego.buscarPorChave = async (...args) => (cegas-- > 0 ? null : repoLogs.buscarPorChave(...args));
    // Nem as travas por execução enxergam o registro da outra: só o índice único decide.
    cego.listarPorRequestId = async () => [];
    const a = montar({ snapshot, repositorio: cego });
    const b = montar({ snapshot, repositorio: cego });
    b.canal.concluir.mockResolvedValue({ sucesso: false, detalhe: 'divergente' });
    const p = pedido({ tenantId: tenantA, acao: ACAO_EFEITO });
    const ra = await a.uc.executar(sistema, p);
    const rb = await b.uc.executar(sistema, p);
    expect(a.canal.concluir).toHaveBeenCalledTimes(1);
    expect(b.canal.concluir).toHaveBeenCalledTimes(1);
    expect(ra.sucesso).toBe(true);
    // A segunda execução devolve o resultado gravado pela primeira, não o seu.
    expect(rb).toMatchObject({ sucesso: true, detalhe: ra.detalhe });
    const n = await dono.query('SELECT count(*)::int AS n FROM action_logs WHERE tenant_id = $1 AND request_id = $2', [tenantA, p.requestId]);
    expect(n.rows[0].n).toBe(1);
  });

  it('GET /action-logs: filtra por agente e conversa, pagina, e só vê a empresa ativa (Upp também) [título legado: a Upp não lê dado de cliente hoje; o caso exercita o escopo por empresa]', async () => {
    const listar = new ListarActionLogsUseCase(repoLogs);
    const agente = randomUUID();
    for (let i = 0; i < 3; i++) {
      await repoLogs.inserir(sistema.paraTenant(tenantA), { tenantId: tenantA, agenteId: agente, snapshotId: randomUUID(), modo: 'teste', conversaId: i < 2 ? 'conv-x' : 'conv-y', acao: 'concluir_atendimento', simulada: true, sucesso: true, detalhe: 'ok', requestId: `r-${i}` });
    }
    await repoLogs.inserir(sistema.paraTenant(tenantB), { tenantId: tenantB, agenteId: agente, snapshotId: randomUUID(), modo: 'teste', conversaId: 'conv-x', acao: 'concluir_atendimento', simulada: true, sucesso: true, detalhe: 'ok', requestId: 'r-b' });

    const todos = await listar.executar(ctxA, { agenteId: agente });
    expect(todos.itens).toHaveLength(3);
    expect(todos.itens.every((i) => i.tenantId === tenantA)).toBe(true);
    expect((await listar.executar(ctxA, { agenteId: agente, conversaId: 'conv-x' })).itens).toHaveLength(2);

    const p1 = await listar.executar(ctxA, { agenteId: agente }, 2);
    expect(p1.itens).toHaveLength(2);
    expect(p1.proximoCursor).not.toBeNull();
    const p2 = await listar.executar(ctxA, { agenteId: agente }, 2, p1.proximoCursor!);
    expect(p2.itens).toHaveLength(1);
    expect(p2.proximoCursor).toBeNull();
    expect(new Set([...p1.itens, ...p2.itens].map((i) => i.id)).size).toBe(3);

    // A conta Upp não lê dado de cliente (a rota é só de cliente e o caso de uso recusa); a empresa B só vê o que é dela.
    await expect(listar.executar(ctxUppEmA, { agenteId: agente })).rejects.toThrow();
    expect((await listar.executar(ctxB, { agenteId: agente })).itens.map((i) => i.requestId)).toEqual(['r-b']);
    await expect(listar.executar(ctxLeitorA, {})).rejects.toThrow();
  });
});

describe('acoesDaExecucao (Postgres real)', () => {
  it('devolve só as ações com efeito da execução, só da empresa do contexto', async () => {
    const { AcoesApiService } = await import('../application/api/acoes-api.service');
    const api = new AcoesApiService({} as never, {} as never, new FabricaDeTeste(), repoLogs);
    const rid = `exec-${randomUUID().slice(0, 8)}`;
    const base = { agenteId: randomUUID(), snapshotId: randomUUID(), modo: 'producao' as const, conversaId: 'c-rec', simulada: false, sucesso: true, detalhe: 'ok', requestId: rid };
    await repoLogs.inserir(sistema.paraTenant(tenantA), { ...base, tenantId: tenantA, acao: 'consultar_contato' });
    await repoLogs.inserir(sistema.paraTenant(tenantA), { ...base, tenantId: tenantA, acao: ACAO_EFEITO });
    await repoLogs.inserir(sistema.paraTenant(tenantB), { ...base, tenantId: tenantB, acao: ACAO_EFEITO });
    expect((await api.acoesDaExecucao(ctxA, tenantA, rid)).map((r) => r.acao)).toEqual([ACAO_EFEITO]);
    expect(await api.acoesDaExecucao(ctxA, tenantB, rid)).toEqual([]);
    expect((await api.acoesDaExecucao(sistema, tenantB, rid)).map((r) => r.acao)).toEqual([ACAO_EFEITO]);
  });
});

describe('token_audits (Postgres real)', () => {
  it('ExecucaoApi grava o consumo (sem texto), imutável e isolado por empresa', async () => {
    const saida: SaidaMotor = { status: 'ok', resposta: 'Resposta secreta', acoes: [], fontes: [], consumo: { modelo: 'gpt-x', tokensEntrada: 11, tokensSaida: 4, tokensEntradaCache: 0, chamadasModelo: 2, duracaoMs: 99 }, codigoFalha: null, demonstracao: false, detalhes: null };
    const uc = new ExecutarAgenteUseCase({ executar: async () => saida, saude: vi.fn(), consultarBase: vi.fn() }, repoTokens, semAcoes);
    const agente = randomUUID();
    const snap = randomUUID();
    const entrada = { tenantId: tenantA, agenteId: agente, snapshotId: snap, modo: 'teste' as const, conversaId: 'sessao-1', mensagem: 'Mensagem secreta', contato: { nome: 'Ana', telefone: '+55' }, tempoLimiteS: 30 };
    await uc.executar(ContextoAcesso.doJob(tenantA, 'job1'), entrada);
    // Motor fora do ar também deixa registro (falha, erro_interno).
    const caido = new ExecutarAgenteUseCase({ executar: async () => { throw new Error('fora'); }, saude: vi.fn(), consultarBase: vi.fn() }, repoTokens, semAcoes);
    await caido.executar(sistema, entrada);

    const r = await dono.query('SELECT * FROM token_audits WHERE tenant_id = $1 AND agent_id = $2 ORDER BY criado_em', [tenantA, agente]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ modo: 'TESTE', modelo: 'gpt-x', tokens_entrada: 11, tokens_saida: 4, chamadas_modelo: 2, duracao_ms: 99, status: 'ok', codigo_falha: null, demonstracao: false });
    expect(r.rows[0].request_id).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(r.rows[1]).toMatchObject({ status: 'falha', codigo_falha: 'erro_interno', modelo: 'indisponivel' });
    expect(JSON.stringify(r.rows)).not.toContain('secreta');

    const id = r.rows[0].id as string;
    await app.query('BEGIN');
    expect((await falha(app, 'UPDATE token_audits SET tokens_saida = 0 WHERE id = $1', [id]))?.code).toBe('42501');
    expect((await falha(app, 'DELETE FROM token_audits WHERE id = $1', [id]))?.code).toBe('42501');
    await app.query('ROLLBACK');
    await dono.query('BEGIN');
    expect((await falha(dono, 'UPDATE token_audits SET tokens_saida = 0 WHERE id = $1', [id]))?.message).toMatch(/imutavel/);
    await dono.query('ROLLBACK');

    expect((await comoTenant(tenantB, (c) => c.query('SELECT 1 FROM token_audits WHERE agent_id = $1', [agente]))).rowCount).toBe(0);
    expect((await comoTenant(tenantA, (c) => c.query('SELECT 1 FROM token_audits WHERE agent_id = $1', [agente]))).rowCount).toBe(2);
  });
});

describe('envio de mensagem pela fila (Postgres real)', () => {
  class EmissorFalso {
    eventos: EventoDominio[] = [];
    emitir(e: EventoDominio): void {
      this.eventos.push(e);
    }
  }

  function montarEnvio(respostas: ResultadoEnvio[]) {
    const enviar = vi.fn(async (): Promise<ResultadoEnvio> => respostas.shift() ?? { sucesso: true, detalhe: 'ok' });
    const canal = { saida: { enviarMensagem: enviar } } as unknown as Canal;
    const credenciais = { executar: async () => ({ tenantId: tenantA, uppchannelToken: 't', uppchannelApiUrl: 'https://x.test' }) } as unknown as ObterCredenciaisCanalUseCase;
    const usecase = new EnviarMensagemUseCase({ obter: () => canal }, credenciais, {} as never, { emitir: () => undefined }, {} as never);
    // Tipo exclusivo desta montagem: o worker de uma API de desenvolvimento no MESMO banco registra o tipo real
    // (`canais.enviar_mensagem`) e disputaria o job do teste. Nenhum worker real registra este tipo, então só
    // este teste o reivindica; o handler, o retry e o backoff exercitados são os mesmos.
    const tipoExclusivo = `${JOB_ENVIAR_MENSAGEM}.teste.${randomUUID()}`;
    const handlers = new RegistroHandlers();
    handlers.registrar(tipoExclusivo, (ctx, payload) => usecase.executar(ctx, payload));
    const emissor = new EmissorFalso();
    const processar = new ProcessarFilaUseCase(filaRepo, handlers, emissor as never);
    const filaReal = new FilaApiService(new EnfileirarJobUseCase(filaRepo), handlers, filaRepo);
    const fila = {
      enfileirar: (ctx, entrada, t) => filaReal.enfileirar(ctx, { ...entrada, tipo: tipoExclusivo }, t),
      registrar: (tipo, handler) => filaReal.registrar(tipo, handler),
      limitarTaxa: (chave, rps) => filaReal.limitarTaxa(chave, rps),
      existeAtividadeNaConversa: (ctx, conversa, apos, excl) => filaReal.existeAtividadeNaConversa(ctx, conversa, apos, excl),
      cancelarPendentes: (ctx, filtro, t) => filaReal.cancelarPendentes(ctx, filtro, t),
      resumirFilaDoAgente: (ctx, filtro, t) => filaReal.resumirFilaDoAgente(ctx, filtro, t),
      existeJobMaisNovoNaConversa: (ctx, filtro) => filaReal.existeJobMaisNovoNaConversa(ctx, filtro),
      chavesComJobMaisNovoNaConversa: (ctx, filtro) => filaReal.chavesComJobMaisNovoNaConversa(ctx, filtro),
      lerCampoDoJobEmExecucao: (ctx, filtro) => filaReal.lerCampoDoJobEmExecucao(ctx, filtro),
      repassarAoJobMaisNovo: (ctx, filtro, montar) => filaReal.repassarAoJobMaisNovo(ctx, filtro, montar),
    } satisfies FilaApi;
    return { enviar, processar, enfileirar: new EnfileirarEnvioUseCase(fila), emissor };
  }

  async function rodarJob(processar: ProcessarFilaUseCase, jobId: string): Promise<void> {
    await dono.query(`UPDATE jobs SET executar_apos = now() - interval '1 second' WHERE id = $1`, [jobId]);
    const jobs = (await processar.reivindicar(20)).filter((j) => ([tenantA, tenantB] as string[]).includes(j.tenantId));
    for (const j of jobs) await processar.executarJob(j);
  }

  const estado = async (id: string) => (await dono.query('SELECT status, tentativas, erro FROM jobs WHERE id = $1', [id])).rows[0] as { status: string; tentativas: number; erro: string | null };

  it('a mesma chave nunca enfileira (nem envia) duas vezes', async () => {
    const m = montarEnvio([]);
    const chave = `resposta:${randomUUID()}`;
    const a = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: chave });
    const b = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: chave });
    expect(b).toEqual({ jobId: a.jobId, duplicado: true });
    // Mesma chave em outra empresa é outro job (a chave é por empresa).
    const outra = await m.enfileirar.executar(ctxB, CANAL_UPPCHANNEL, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: chave });
    expect(outra.duplicado).toBe(false);
    await rodarJob(m.processar, a.jobId);
    await rodarJob(m.processar, outra.jobId);
    expect(m.enviar).toHaveBeenCalledTimes(2);
    const e = await estado(a.jobId);
    expect(e.status).toBe('CONCLUIDO');
  });

  it('depois do envio concluído o texto da resposta não fica mais em jobs.payload', async () => {
    const m = montarEnvio([]);
    const texto = `Resposta confidencial ${randomUUID()}`;
    const j = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c-sens', texto }, { chaveIdempotencia: `resposta:${randomUUID()}` });
    const antes = (await dono.query('SELECT payload FROM jobs WHERE id = $1', [j.jobId])).rows[0];
    expect(antes.payload.texto).toBe(texto);
    await rodarJob(m.processar, j.jobId);
    expect(m.enviar).toHaveBeenCalledTimes(1);
    const depois = (await dono.query('SELECT status, payload FROM jobs WHERE id = $1', [j.jobId])).rows[0];
    expect(depois.status).toBe('CONCLUIDO');
    expect(depois.payload.texto).toBeUndefined();
    expect(JSON.stringify(depois.payload)).not.toContain('confidencial');
    expect(depois.payload.conversaId).toBe('c-sens');
  });

  it('erro transitório repete com backoff e depois conclui, sem enviar o texto em jobs.erro', async () => {
    const m = montarEnvio([{ sucesso: false, detalhe: 'O Uppchannel está fora (HTTP 503).', transitorio: true }, { sucesso: false, detalhe: 'O Uppchannel está fora (HTTP 503).', transitorio: true }, { sucesso: true, detalhe: 'ok' }]);
    const { jobId } = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c2', texto: 'TEXTO-SECRETO' }, { chaveIdempotencia: `resposta:${randomUUID()}` });
    await rodarJob(m.processar, jobId);
    let e = await estado(jobId);
    expect(e).toMatchObject({ status: 'PENDENTE', tentativas: 1 });
    expect(e.erro).toContain('503');
    expect(e.erro).not.toContain('SECRETO');
    await rodarJob(m.processar, jobId);
    expect((await estado(jobId)).tentativas).toBe(2);
    await rodarJob(m.processar, jobId);
    e = await estado(jobId);
    expect(e).toMatchObject({ status: 'CONCLUIDO', tentativas: 3 });
    expect(m.enviar).toHaveBeenCalledTimes(3);
  });

  it('4xx (falha definitiva) vai direto a FALHOU, sem nova tentativa, com evento', async () => {
    const m = montarEnvio([{ sucesso: false, detalhe: 'O Uppchannel recusou o pedido (HTTP 400).' }]);
    const { jobId } = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c3', texto: 'Olá' }, { chaveIdempotencia: `resposta:${randomUUID()}` });
    await rodarJob(m.processar, jobId);
    expect(await estado(jobId)).toMatchObject({ status: 'FALHOU', tentativas: 1 });
    await rodarJob(m.processar, jobId);
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.emissor.eventos.some((e) => e.nome.includes('job') && e.tenantId === tenantA)).toBe(true);
  });

  it('envio com atraso fica agendado: não roda antes da hora', async () => {
    const m = montarEnvio([]);
    const { jobId } = await m.enfileirar.executar(ctxA, CANAL_UPPCHANNEL, { conversaId: 'c4', texto: 'Olá' }, { chaveIdempotencia: `resposta:${randomUUID()}`, atrasoSegundos: 120 });
    const antes = (await processarAgoraOuNada(m.processar, jobId));
    expect(antes).toBe(false);
    expect(m.enviar).not.toHaveBeenCalled();
    const j = await dono.query('SELECT executar_apos > now() + interval \'100 seconds\' AS futuro, prioridade FROM jobs WHERE id = $1', [jobId]);
    expect(j.rows[0]).toMatchObject({ futuro: true, prioridade: 0 });
    await rodarJob(m.processar, jobId);
    expect(m.enviar).toHaveBeenCalledTimes(1);
  });

  async function processarAgoraOuNada(processar: ProcessarFilaUseCase, jobId: string): Promise<boolean> {
    const jobs = (await processar.reivindicar(20)).filter((j) => ([tenantA, tenantB] as string[]).includes(j.tenantId));
    for (const j of jobs) await processar.executarJob(j);
    return jobs.some((j) => j.id === jobId);
  }
});
