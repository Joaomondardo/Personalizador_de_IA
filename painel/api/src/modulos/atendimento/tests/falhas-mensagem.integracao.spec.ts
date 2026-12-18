import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../compartilhado/domain/erros';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais } from '../../../compartilhado/infrastructure/cifra';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import { migracao0025Aplicada } from '../../../compartilhado/tests/migracao-0025';
import type { AgentesApi, ResumoAgente, VersaoPublicada } from '../../agentes/application/api/agentes.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import { RegistroFalhas } from '../application/services/registro-falhas';
import { FalhasMensagemUseCase } from '../application/use-cases/falhas-mensagem.use-case';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import { ResponderMensagemUseCase } from '../application/use-cases/responder-mensagem.use-case';
import { JOB_PROCESSAR_MENSAGEM, type PayloadProcessar } from '../domain/atendimento';
import { FalhasPrismaRepository } from '../infrastructure/repositories/falhas.prisma-repository';
import { guardaEmMemoria } from './guarda-fake';

Logger.overrideLogger(false);

let migrado = false;
/** Sem as migrações 0024/0025 no banco, os casos ficam PULADOS (não aprovados). */
const caso = (nome: string, fn: () => Promise<void>) =>
  it(nome, async (c) => {
    if (!migrado) c.skip();
    await fn();
  });

const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const agenteA = randomUUID();
const agenteB = randomUUID();
const TEXTO = 'Quero cancelar o pedido 778899 agora';
const NOME = 'Ana Sigilosa Teste';
const TELEFONE = '+5511977776666';

const master = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp Teste', tenantId: randomUUID(), papel: 'MASTER', requestId: 'teste-falhas' });
const upp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp Comum', tenantId: randomUUID(), papel: 'UPP', requestId: 'teste-falhas' });
const gestor = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestor', tenantId: tenantA, papel: 'CLIENTE_GESTOR', requestId: 'teste-falhas' });
const ctxJob = (tenantId: string) => ContextoAcesso.doJob(tenantId, randomUUID());

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;
let cifra: CifraCredenciais;
let fila: FilaApiService;
let repo: FalhasPrismaRepository;
let falhas: FalhasMensagemUseCase;
let processar: ProcessarMensagemUseCase;
let responder: ResponderMensagemUseCase;

// ---------- dublês ----------
let versaoAtual = randomUUID();
const resumos = new Map<string, ResumoAgente & { tenantId: string }>();
const agentesFake = {
  dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: '', publicoAlvo: 'Contatos.' })),
  obterVersaoPublicada: vi.fn(async (ctx: ContextoAcesso, agenteId: string): Promise<VersaoPublicada | null> => {
    const r = resumos.get(agenteId);
    if (!r || r.tenantId !== ctx.tenantId || !r.versaoPublicadaId) return null;
    return {
      versaoId: versaoAtual, numero: 3, agenteId, tenantId: r.tenantId, hash: 'h', promptCompilado: 'p',
      execucao: { tempo_limite_s: 60 },
      config: { ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } }, problemas: { mensagem: 'Tivemos um problema.' } },
    } as unknown as VersaoPublicada;
  }),
  obterResumos: vi.fn(async (ctx: ContextoAcesso, ids: string[]) =>
    ids.flatMap((id) => {
      const r = resumos.get(id);
      return r && r.tenantId === ctx.tenantId ? [{ agenteId: r.agenteId, nome: r.nome, status: r.status, versaoPublicadaId: r.versaoPublicadaId, webhookGeradoEm: r.webhookGeradoEm }] : [];
    }),
  ),
};
const execucao = { executar: vi.fn() };
const enviar = vi.fn(async () => ({ jobId: randomUUID(), duplicado: false }));
const canais = { enfileirarEnvio: enviar, enfileirarSequencia: vi.fn(async () => ({ jobId: randomUUID(), duplicado: false })) };
const auditados: Array<{ tipo: string; mudancas?: Record<string, unknown>; resumo?: string }> = [];
const auditoria = { registrar: vi.fn(async (_c: unknown, e: { tipo: string; mudancas?: Record<string, unknown>; resumo?: string }) => void auditados.push(e)) };
const empresas = { obterTenant: vi.fn(async (_c: unknown, id: string) => (id === tenantA || id === tenantB ? { id, nome: 'X', ativo: true, acessoHabilitado: true } : null)) };

const saida = (mudar: Partial<SaidaExecucao> = {}): SaidaExecucao =>
  ({ status: 'ok', resposta: 'Resposta do agente', acoes: [], fontes: [], codigoFalha: null, demonstracao: true, detalhes: null, encerramento: null, consumo: { modelo: 'd', tokensEntrada: 0, tokensSaida: 0, chamadasModelo: 1, duracaoMs: 1 }, ...mudar }) as SaidaExecucao;
const comFalha = (codigo: string | null) => saida({ status: 'falha', resposta: '', codigoFalha: codigo as never });

let contador = 0;
const novaMsg = () => `m-${sufixo}-${++contador}`;

function payload(agenteId: string, mensagemId: string, conversaId: string): PayloadProcessar {
  return {
    canalTipo: 'simulado',
    agenteId,
    conversaId,
    contato: { id: 'c1', nome: NOME, telefone: TELEFONE },
    mensagem: { id: mensagemId, texto: TEXTO, tipo: 'texto' },
    recebidoEm: new Date().toISOString(),
  };
}

/** Imita o webhook: enfileira o job de processar com a chave de hoje (para daqui a 1 h: nenhum worker o leva). */
function receber(tenantId: string, p: PayloadProcessar) {
  return fila.enfileirar(ctxJob(tenantId), {
    tipo: JOB_PROCESSAR_MENSAGEM,
    payload: p as unknown as Record<string, unknown>,
    prioridade: 0,
    executarApos: new Date(Date.now() + 3_600_000),
    chaveIdempotencia: `atendimento:${p.agenteId}:${p.canalTipo}:${p.mensagem.id}`,
    camposSensiveis: ['mensagem', 'contato'],
    agenteId: p.agenteId,
  });
}

/** Recebe e processa uma mensagem cujo motor falha com o código dado; devolve o id da falha guardada (ou null). */
async function falhar(codigo: string | null, opcoes: { tenantId?: string; agenteId?: string; conversaId?: string; ok?: string } = {}) {
  const tenantId = opcoes.tenantId ?? tenantA;
  const agenteId = opcoes.agenteId ?? agenteA;
  const p = payload(agenteId, novaMsg(), opcoes.conversaId ?? `conv-${sufixo}-${contador}`);
  await receber(tenantId, p);
  execucao.executar.mockResolvedValueOnce(opcoes.ok !== undefined ? saida({ resposta: opcoes.ok }) : comFalha(codigo));
  await processar.executar(ctxJob(tenantId), p as unknown as Record<string, unknown>);
  const r = await dono.query('SELECT id FROM failed_messages WHERE tenant_id = $1 AND agent_id = $2 AND mensagem_id = $3', [tenantId, agenteId, p.mensagem.id]);
  return { p, falhaId: (r.rows[0]?.id as string | undefined) ?? null };
}

const linhaFalha = async (id: string) => (await dono.query('SELECT * FROM failed_messages WHERE id = $1', [id])).rows[0];
const erro409 = async (p: Promise<unknown>, codigo: string) => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ErroAplicacao);
    expect((e as ErroAplicacao).status).toBe(409);
    expect((e as ErroAplicacao).codigo).toBe(codigo);
    return;
  }
  throw new Error(`esperava 409 ${codigo}`);
};

beforeAll(async () => {
  migrado = await migracao0025Aplicada();
  if (!migrado) return;
  const ambiente = carregarAmbiente();
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  travas = new TravaPostgres(ambiente);
  cifra = new CifraCredenciais(ambiente);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-falhas-${n}-${sufixo}`, `Teste falhas ${n}`]);
  }
  const filaRepo = new FilaPrismaRepository(prisma);
  fila = new FilaApiService(new EnfileirarJobUseCase(filaRepo), new RegistroHandlers(), filaRepo);
  repo = new FalhasPrismaRepository(prisma);
  const registro = new RegistroFalhas(repo, cifra);
  falhas = new FalhasMensagemUseCase(repo, fila, agentesFake as unknown as AgentesApi, auditoria as never, empresas as never, new TransacaoPrisma(prisma), cifra);
  processar = new ProcessarMensagemUseCase(agentesFake as unknown as AgentesApi, execucao as never, fila, auditoria as never, travas, registro, guardaEmMemoria().guarda, { registrar: async () => undefined } as never);
  responder = new ResponderMensagemUseCase(canais as never);
});

afterAll(async () => {
  if (migrado) {
    await dono.query('DELETE FROM failed_messages WHERE tenant_id = ANY($1)', [[tenantA, tenantB]]);
    await dono.query('SET session_replication_role = replica');
    for (const t of ['jobs', 'audit_logs']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantA, tenantB]]);
    await dono.query('SET session_replication_role = DEFAULT');
    await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  }
  await dono?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

beforeEach(() => {
  if (!migrado) return;
  versaoAtual = randomUUID();
  const publicado = (agenteId: string, tenantId: string) =>
    resumos.set(agenteId, { agenteId, tenantId, nome: `Agente ${agenteId.slice(0, 4)}`, status: 'PUBLICADO', versaoPublicadaId: randomUUID(), webhookGeradoEm: new Date(Date.now() - 2 * 86_400_000) });
  publicado(agenteA, tenantA);
  publicado(agenteB, tenantB);
  execucao.executar.mockReset();
  enviar.mockClear();
  auditados.length = 0;
});

describe('falhas de mensagem (Postgres real)', () => {
  caso('só erro_provedor, tempo_esgotado e erro_interno são guardados; o texto fica cifrado e expira em 24 h', async () => {
    for (const codigo of ['erro_provedor', 'tempo_esgotado', 'erro_interno']) {
      const { falhaId } = await falhar(codigo);
      expect(falhaId, codigo).not.toBeNull();
      const l = await linhaFalha(falhaId!);
      expect(l).toMatchObject({ status: 'PENDENTE', codigo_falha: codigo, tentativas_reprocesso: 0, canal_tipo: 'simulado' });
      // O que está no banco é o texto cifrado: nem o texto, nem o nome, nem o telefone aparecem em claro.
      expect(l.payload_cifrado).toMatch(/^v1:/);
      for (const segredo of [TEXTO, NOME, TELEFONE]) expect(l.payload_cifrado).not.toContain(segredo);
      expect(JSON.parse(cifra.decifrar(l.payload_cifrado))).toMatchObject({ mensagem: { texto: TEXTO }, contato: { nome: NOME, telefone: TELEFONE } });
      const horas = ((l.expira_em as Date).getTime() - (l.criado_em as Date).getTime()) / 3_600_000;
      expect(horas).toBeGreaterThan(23.9);
      expect(horas).toBeLessThan(24.1);
    }
  });

  caso('outros desfechos não guardam nada: limite_iteracoes, teto_tokens, resposta vazia sem código, sucesso', async () => {
    expect((await falhar('limite_iteracoes')).falhaId).toBeNull();
    expect((await falhar('teto_tokens')).falhaId).toBeNull();
    // `ok` com resposta vazia vira "falha" na decisão, mas sem código: não é falha de infraestrutura.
    expect((await falhar(null, { ok: '   ' })).falhaId).toBeNull();
    expect((await falhar(null, { ok: 'Tudo certo' })).falhaId).toBeNull();
  });

  caso('gravação idempotente: a mesma mensagem nunca cria duas linhas', async () => {
    const { p, falhaId } = await falhar('erro_provedor');
    const registro = new RegistroFalhas(repo, cifra);
    await registro.guardar(ctxJob(tenantA), p, versaoAtual, 'erro_provedor');
    await registro.guardar(ctxJob(tenantA), p, versaoAtual, 'tempo_esgotado');
    const r = await dono.query('SELECT id, codigo_falha FROM failed_messages WHERE tenant_id = $1 AND mensagem_id = $2', [tenantA, p.mensagem.id]);
    expect(r.rows).toEqual([{ id: falhaId, codigo_falha: 'erro_provedor' }]);
  });

  caso('RLS: outra empresa não enxerga nem altera a falha, nem pelo banco nem pelo repositório', async () => {
    const { falhaId } = await falhar('erro_interno');
    const visto = await prisma.comContexto(ctxJob(tenantB), (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM failed_messages WHERE tenant_id = ${tenantA}::uuid`);
    expect(visto[0]?.n).toBe(0);
    expect(await repo.obter(ctxJob(tenantB), falhaId!)).toBeNull();
    const alterou = await prisma.comContexto(ctxJob(tenantB), (tx) => tx.$executeRaw`UPDATE failed_messages SET status = 'DESCARTADA' WHERE id = ${falhaId}::uuid`);
    expect(alterou).toBe(0);
    expect((await linhaFalha(falhaId!)).status).toBe('PENDENTE');
    // Pela API, a falha de A pedida na empresa B some (404), e a lista de B não a traz.
    await expect(falhas.reprocessar(master, tenantB, falhaId!)).rejects.toMatchObject({ status: 404 });
    expect((await falhas.listar(master, tenantB, {})).itens.map((i) => i.id)).not.toContain(falhaId);
  });

  caso('a lista traz só metadados: nunca texto, nome, telefone, conversa ou mensagem; pagina por cursor', async () => {
    const criadas: string[] = [];
    for (let i = 0; i < 5; i++) criadas.push((await falhar('tempo_esgotado', { agenteId: agenteB, tenantId: tenantB })).falhaId!);
    const pagina1 = await falhas.listar(master, tenantB, { limite: 2 });
    expect(pagina1.itens).toHaveLength(2);
    expect(pagina1.proximoCursor).not.toBeNull();
    const todos = [...pagina1.itens];
    let cursor = pagina1.proximoCursor;
    while (cursor) {
      const p = await falhas.listar(master, tenantB, { limite: 2, cursor });
      todos.push(...p.itens);
      cursor = p.proximoCursor;
    }
    expect(todos.map((i) => i.id).sort()).toEqual([...criadas].sort());
    expect(new Set(todos.map((i) => i.id)).size).toBe(todos.length);
    expect(Object.keys(todos[0]!).sort()).toEqual(['agenteId', 'agenteNome', 'canalTipo', 'codigo', 'criadoEm', 'expiraEm', 'id', 'motivoBloqueio', 'reprocessavel', 'status', 'tentativasReprocesso']);
    const json = JSON.stringify(todos);
    for (const proibido of [TEXTO, NOME, TELEFONE, 'conv-', 'm-', 'payload', 'v1:']) expect(json).not.toContain(proibido);
    expect(todos[0]).toMatchObject({ agenteId: agenteB, canalTipo: 'simulado', codigo: 'tempo_esgotado', status: 'PENDENTE', reprocessavel: true, motivoBloqueio: null });
    expect((await falhas.listar(master, tenantB, { status: 'DESCARTADA' })).itens).toHaveLength(0);
    expect((await falhas.listar(master, tenantB, { agenteId: randomUUID() })).itens).toHaveLength(0);
  });

  caso('expiração: passou das 24 h, o texto é apagado (ao listar e na limpeza periódica) e o reprocesso é recusado', async () => {
    const a = (await falhar('erro_provedor')).falhaId!;
    const b = (await falhar('erro_provedor')).falhaId!;
    await dono.query(`UPDATE failed_messages SET expira_em = now() - interval '1 minute' WHERE id = ANY($1)`, [[a, b]]);
    // Antes de qualquer limpeza, o vencido já é recusado.
    await erro409(falhas.reprocessar(master, tenantA, a), 'FALHA_EXPIRADA');
    const lista = await falhas.listar(master, tenantA, { status: 'EXPIRADA' });
    expect(lista.itens.map((i) => i.id)).toContain(a);
    expect(lista.itens.find((i) => i.id === a)).toMatchObject({ reprocessavel: false, motivoBloqueio: 'FALHA_EXPIRADA' });
    expect(await linhaFalha(a)).toMatchObject({ status: 'EXPIRADA', payload_cifrado: null });
    // A limpeza do sistema cobre todas as empresas, sem alguém listar (a lista de A já limpou `a`; `b` ainda esperava).
    expect(await falhas.expirarVencidas()).toBeGreaterThanOrEqual(0);
    expect(await linhaFalha(b)).toMatchObject({ status: 'EXPIRADA', payload_cifrado: null });
  });

  caso('reprocesso preso: o job terminou em FALHOU/CANCELADO e a falha ficou em REPROCESSANDO; a limpeza a encerra como EXPIRADA depois do prazo e da folga', async () => {
    const { falhaId } = await falhar('erro_provedor');
    await falhas.reprocessar(master, tenantA, falhaId!);
    // O job de reprocesso foi cancelado (ou falhou de vez): nada mais vai tocar na linha.
    await dono.query(`UPDATE jobs SET status = 'CANCELADO' WHERE tenant_id = $1 AND chave_idempotencia LIKE $2`, [tenantA, `%:${(await linhaFalha(falhaId!)).mensagem_id}:r1`]);
    // Prazo vencido há pouco: ainda dentro da folga, um reprocesso em andamento não é rotulado como expirado.
    await dono.query(`UPDATE failed_messages SET expira_em = now() - interval '1 minute' WHERE id = $1`, [falhaId]);
    await falhas.expirarVencidas();
    expect(await linhaFalha(falhaId!)).toMatchObject({ status: 'REPROCESSANDO', payload_cifrado: null });
    await dono.query(`UPDATE failed_messages SET expira_em = now() - interval '2 hours' WHERE id = $1`, [falhaId]);
    await falhas.expirarVencidas();
    expect(await linhaFalha(falhaId!)).toMatchObject({ status: 'EXPIRADA', payload_cifrado: null });
  });

  caso('dois reprocessos simultâneos: um vencedor, um job, texto apagado, tentativa contada', async () => {
    const { falhaId } = await falhar('erro_provedor');
    const [x, y] = await Promise.allSettled([falhas.reprocessar(master, tenantA, falhaId!), falhas.reprocessar(master, tenantA, falhaId!)]);
    const ok = [x, y].filter((r) => r.status === 'fulfilled');
    const recusados = [x, y].filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(recusados).toHaveLength(1);
    expect((recusados[0]!.reason as ErroAplicacao).codigo).toBe('FALHA_JA_TRATADA');
    const l = await linhaFalha(falhaId!);
    expect(l).toMatchObject({ status: 'REPROCESSANDO', tentativas_reprocesso: 1, payload_cifrado: null });
    expect(l.reprocessado_por).toBe(master.usuarioId);
    const jobs = await dono.query('SELECT chave_idempotencia FROM jobs WHERE tenant_id = $1 AND chave_idempotencia LIKE $2', [tenantA, `atendimento:${agenteA}:simulado:${l.mensagem_id}:r%`]);
    expect(jobs.rows).toHaveLength(1);
    expect(jobs.rows[0].chave_idempotencia).toMatch(/:r1$/);
  });

  caso('o sufixo :r<n> deixa a cadeia rodar de novo: o motor é chamado outra vez, a resposta sai com chave nova e a falha vira REPROCESSADA', async () => {
    const { p, falhaId } = await falhar('erro_provedor');
    // A primeira tentativa já deixou os marcadores exec: e ent: sem sufixo.
    const antes = await dono.query('SELECT chave_idempotencia FROM jobs WHERE tenant_id = $1 AND (chave_idempotencia = $2 OR chave_idempotencia = $3)', [tenantA, `exec:${agenteA}:simulado:${p.mensagem.id}`, `ent:${agenteA}:simulado:${p.mensagem.id}`]);
    expect(antes.rows).toHaveLength(2);
    execucao.executar.mockClear();
    // Uma versão nova foi publicada desde a falha: o reprocesso usa a ATUAL.
    versaoAtual = randomUUID();
    const { jobId } = await falhas.reprocessar(master, tenantA, falhaId!);
    const job = (await dono.query('SELECT payload, agente_id FROM jobs WHERE id = $1', [jobId])).rows[0];
    expect(job.agente_id).toBe(agenteA);
    expect(job.payload).toMatchObject({ tentativaReprocesso: 1, mensagem: { texto: TEXTO }, contato: { nome: NOME } });

    execucao.executar.mockResolvedValueOnce(saida({ resposta: 'Agora deu certo' }));
    await processar.executar(ctxJob(tenantA), job.payload);
    expect(execucao.executar).toHaveBeenCalledTimes(1);
    expect(execucao.executar.mock.calls[0]![1]).toMatchObject({ snapshotId: versaoAtual, mensagem: TEXTO });
    const ent = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${agenteA}:simulado:${p.mensagem.id}:r1`])).rows[0];
    expect(ent.payload).toMatchObject({ categoria: 'respondido', texto: 'Agora deu certo', tentativaReprocesso: 1, versaoId: versaoAtual });
    await responder.executar(ctxJob(tenantA), ent.payload);
    expect(enviar).toHaveBeenCalledWith(expect.anything(), 'simulado', expect.objectContaining({ texto: 'Agora deu certo' }), { chaveIdempotencia: `resp:${p.mensagem.id}:r1`, atrasoSegundos: 0 });
    // O reprocesso terminou sem voltar a falhar: a falha deixa de esperar, e o texto continua apagado.
    expect(await linhaFalha(falhaId!)).toMatchObject({ status: 'REPROCESSADA', payload_cifrado: null });
  });

  caso('se o reprocesso falha de novo, a falha volta a PENDENTE com o texto e o mesmo prazo, e o contato não recebe outra mensagem de problemas', async () => {
    const { p, falhaId } = await falhar('tempo_esgotado');
    const original = await linhaFalha(falhaId!);
    const { jobId } = await falhas.reprocessar(master, tenantA, falhaId!);
    const job = (await dono.query('SELECT payload FROM jobs WHERE id = $1', [jobId])).rows[0];
    execucao.executar.mockResolvedValueOnce(comFalha('erro_provedor'));
    await processar.executar(ctxJob(tenantA), job.payload);
    const l = await linhaFalha(falhaId!);
    expect(l).toMatchObject({ status: 'PENDENTE', codigo_falha: 'erro_provedor', tentativas_reprocesso: 1 });
    expect((l.expira_em as Date).getTime()).toBe((original.expira_em as Date).getTime());
    expect(JSON.parse(cifra.decifrar(l.payload_cifrado))).toMatchObject({ mensagem: { texto: TEXTO } });
    const ent = (await dono.query('SELECT payload FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${agenteA}:simulado:${p.mensagem.id}:r1`])).rows[0];
    expect(ent.payload).toMatchObject({ categoria: 'falha', texto: null });
    // Pode reprocessar de novo: o segundo reprocesso usa a chave :r2.
    const segundo = await falhas.reprocessar(master, tenantA, falhaId!);
    expect((await dono.query('SELECT chave_idempotencia FROM jobs WHERE id = $1', [segundo.jobId])).rows[0].chave_idempotencia).toMatch(/:r2$/);
  });

  caso('se o reprocesso falha de novo depois de vencido o prazo, a falha expira sem guardar o texto', async () => {
    const { falhaId } = await falhar('erro_interno');
    const { jobId } = await falhas.reprocessar(master, tenantA, falhaId!);
    await dono.query(`UPDATE failed_messages SET expira_em = now() - interval '1 second' WHERE id = $1`, [falhaId]);
    const job = (await dono.query('SELECT payload FROM jobs WHERE id = $1', [jobId])).rows[0];
    execucao.executar.mockResolvedValueOnce(comFalha('erro_interno'));
    await processar.executar(ctxJob(tenantA), job.payload);
    expect(await linhaFalha(falhaId!)).toMatchObject({ status: 'EXPIRADA', payload_cifrado: null });
  });

  caso('cada recusa dá 409 com o seu código e deixa a falha PENDENTE, com o texto', async () => {
    const intacta = async (id: string) => expect(await linhaFalha(id)).toMatchObject({ status: 'PENDENTE', tentativas_reprocesso: 0, payload_cifrado: expect.stringMatching(/^v1:/) });

    // FALHA_JA_TRATADA: já descartada e já em reprocesso.
    const descartada = (await falhar('erro_provedor')).falhaId!;
    await falhas.descartar(master, tenantA, descartada);
    await erro409(falhas.reprocessar(master, tenantA, descartada), 'FALHA_JA_TRATADA');
    const emReprocesso = (await falhar('erro_provedor')).falhaId!;
    await falhas.reprocessar(master, tenantA, emReprocesso);
    await erro409(falhas.reprocessar(master, tenantA, emReprocesso), 'FALHA_JA_TRATADA');

    // FALHA_EXPIRADA já coberto acima. CONVERSA_SEGUIU: chegou mensagem mais nova da mesma conversa.
    const conversa = `conv-seguiu-${sufixo}`;
    const velha = await falhar('erro_provedor', { conversaId: conversa });
    await receber(tenantA, payload(agenteA, novaMsg(), conversa));
    await erro409(falhas.reprocessar(master, tenantA, velha.falhaId!), 'CONVERSA_SEGUIU');
    await intacta(velha.falhaId!);
    const naLista = (await falhas.listar(master, tenantA, {})).itens.find((i) => i.id === velha.falhaId);
    expect(naLista).toMatchObject({ reprocessavel: false, motivoBloqueio: 'CONVERSA_SEGUIU' });

    // AGENTE_NAO_PUBLICADO: agente arquivado depois da falha.
    const semAgente = (await falhar('tempo_esgotado')).falhaId!;
    resumos.set(agenteA, { ...resumos.get(agenteA)!, status: 'ARQUIVADO', versaoPublicadaId: null });
    await erro409(falhas.reprocessar(master, tenantA, semAgente), 'AGENTE_NAO_PUBLICADO');
    await intacta(semAgente);

    // WEBHOOK_TROCADO: gerado de novo depois da falha, e revogado.
    resumos.set(agenteA, { ...resumos.get(agenteA)!, status: 'PUBLICADO', versaoPublicadaId: randomUUID(), webhookGeradoEm: new Date(Date.now() + 60_000) });
    await erro409(falhas.reprocessar(master, tenantA, semAgente), 'WEBHOOK_TROCADO');
    resumos.set(agenteA, { ...resumos.get(agenteA)!, webhookGeradoEm: null });
    await erro409(falhas.reprocessar(master, tenantA, semAgente), 'WEBHOOK_TROCADO');
    await intacta(semAgente);
    expect((await falhas.listar(master, tenantA, {})).itens.find((i) => i.id === semAgente)).toMatchObject({ reprocessavel: false, motivoBloqueio: 'WEBHOOK_TROCADO' });
    // Falha que não existe: 404, não 409.
    await expect(falhas.reprocessar(master, tenantA, randomUUID())).rejects.toMatchObject({ status: 404 });
  });

  caso('lote: aceitos e recusados juntos, jobs escalonados 2 s, duplicados contam uma vez, 51 ids são recusados', async () => {
    const boas = [(await falhar('erro_provedor')).falhaId!, (await falhar('erro_provedor')).falhaId!, (await falhar('erro_provedor')).falhaId!];
    const tratada = (await falhar('erro_provedor')).falhaId!;
    await falhas.descartar(master, tenantA, tratada);
    const inexistente = randomUUID();
    const r = await falhas.reprocessarLote(master, tenantA, [boas[0]!, tratada, boas[1]!, inexistente, boas[2]!, boas[0]!]);
    expect(r.aceitos).toBe(3);
    expect(r.recusados).toEqual([
      { id: tratada, motivo: 'FALHA_JA_TRATADA' },
      { id: inexistente, motivo: 'FALHA_NAO_ENCONTRADA' },
    ]);
    const jobs = await dono.query(
      `SELECT j.executar_apos FROM jobs j JOIN failed_messages f ON j.payload->'mensagem'->>'id' = f.mensagem_id AND j.tenant_id = f.tenant_id
       WHERE j.tenant_id = $1 AND j.tipo = $2 AND j.payload ? 'tentativaReprocesso' AND f.id = ANY($3) ORDER BY j.executar_apos`,
      [tenantA, JOB_PROCESSAR_MENSAGEM, boas],
    );
    expect(jobs.rows).toHaveLength(3);
    const t = jobs.rows.map((j) => (j.executar_apos as Date).getTime());
    expect(t[1]! - t[0]!).toBeGreaterThanOrEqual(1990);
    expect(t[2]! - t[1]!).toBeGreaterThanOrEqual(1990);
    await expect(falhas.reprocessarLote(master, tenantA, Array.from({ length: 51 }, () => randomUUID()))).rejects.toMatchObject({ status: 400 });
    await expect(falhas.reprocessarLote(master, tenantA, [])).rejects.toMatchObject({ status: 400 });
  });

  caso('descartar apaga o texto, não repete e audita só ids e código', async () => {
    const { falhaId } = await falhar('erro_interno');
    await falhas.descartar(master, tenantA, falhaId!);
    expect(await linhaFalha(falhaId!)).toMatchObject({ status: 'DESCARTADA', payload_cifrado: null });
    await erro409(falhas.descartar(master, tenantA, falhaId!), 'FALHA_JA_TRATADA');
    await expect(falhas.descartar(master, tenantA, randomUUID())).rejects.toMatchObject({ status: 404 });
    const ev = auditados.find((e) => e.tipo === 'atendimento.falha_descartada')!;
    expect(Object.keys(ev.mudancas!).sort()).toEqual(['agenteId', 'autor', 'codigo', 'falhaId']);
    expect(ev.mudancas).toMatchObject({ falhaId, agenteId: agenteA, codigo: 'erro_interno', autor: master.usuarioId });
  });

  caso('só a conta Upp MASTER: gestor da empresa e papel UPP recebem 403 em tudo', async () => {
    const { falhaId } = await falhar('erro_provedor');
    for (const ctx of [gestor, upp]) {
      await expect(falhas.listar(ctx, tenantA, {})).rejects.toMatchObject({ status: 403 });
      await expect(falhas.reprocessar(ctx, tenantA, falhaId!)).rejects.toMatchObject({ status: 403 });
      await expect(falhas.reprocessarLote(ctx, tenantA, [falhaId!])).rejects.toMatchObject({ status: 403 });
      await expect(falhas.descartar(ctx, tenantA, falhaId!)).rejects.toMatchObject({ status: 403 });
    }
    expect((await linhaFalha(falhaId!)).status).toBe('PENDENTE');
    await expect(falhas.listar(master, randomUUID(), {})).rejects.toMatchObject({ status: 404 });
  });

  caso('nada de texto, nome, telefone ou ids de conversa na auditoria nem no log, nem quando a gravação falha', async () => {
    const { falhaId } = await falhar('erro_provedor');
    await falhas.reprocessar(master, tenantA, falhaId!);
    const reprocessado = auditados.find((e) => e.tipo === 'atendimento.reprocessado')!;
    expect(Object.keys(reprocessado.mudancas!).sort()).toEqual(['agenteId', 'autor', 'codigo', 'falhaId']);
    const tudo = JSON.stringify(auditados);
    for (const proibido of [TEXTO, NOME, TELEFONE, 'v1:']) expect(tudo).not.toContain(proibido);

    const espiao = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const quebrado = new RegistroFalhas({ ...repo, registrar: async () => { throw new Error(`falha ao gravar ${TEXTO} ${NOME}`); } } as never, cifra);
    await quebrado.guardar(ctxJob(tenantA), payload(agenteA, novaMsg(), 'conv-x'), versaoAtual, 'erro_provedor');
    expect(espiao).toHaveBeenCalled();
    const logado = JSON.stringify(espiao.mock.calls);
    for (const proibido of [TEXTO, NOME, TELEFONE]) expect(logado).not.toContain(proibido);
    espiao.mockRestore();
  });

  caso('na primeira tentativa a cadeia segue igual: chaves sem sufixo, jobs do agente na fila e marcador sem agente', async () => {
    const { p } = await falhar('erro_provedor');
    const ent = (await dono.query('SELECT payload, agente_id FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `ent:${agenteA}:simulado:${p.mensagem.id}`])).rows[0];
    expect(ent.agente_id).toBe(agenteA);
    expect(ent.payload).toMatchObject({ categoria: 'falha', texto: 'Tivemos um problema.' });
    expect(ent.payload).not.toHaveProperty('tentativaReprocesso');
    const marcador = (await dono.query('SELECT agente_id FROM jobs WHERE tenant_id = $1 AND chave_idempotencia = $2', [tenantA, `exec:${agenteA}:simulado:${p.mensagem.id}`])).rows[0];
    expect(marcador.agente_id).toBeNull();
  });
});
