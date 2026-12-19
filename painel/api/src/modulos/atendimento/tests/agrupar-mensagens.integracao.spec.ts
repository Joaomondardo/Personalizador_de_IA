import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { AgentesApi, VersaoPublicada } from '../../agentes/application/api/agentes.api';
import type { Canal, MensagemEntrante } from '../../canais/application/api/canais.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { FilaApiService } from '../../fila/application/api/fila-api.service';
import { RegistroHandlers } from '../../fila/application/registro-handlers';
import { EnfileirarJobUseCase } from '../../fila/application/use-cases/enfileirar-job.use-case';
import { FilaPrismaRepository } from '../../fila/infrastructure/repositories/fila.prisma-repository';
import { TetoWebhookEmpresa } from '../application/services/teto-webhook-empresa';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import { ReceberWebhookUseCase } from '../application/use-cases/receber-webhook.use-case';
import { JOB_PROCESSAR_MENSAGEM, JOB_RESPONDER_MENSAGEM } from '../domain/atendimento';
import { guardaEmMemoria } from './guarda-fake';

/**
 * Mensagens seguidas (agrupamento) com Postgres real: o webhook enfileira cada mensagem com a espera, e o "worker" deste teste roda os
 * jobs como o runner da fila faz (reivindica, chama o handler com id e tentativa, conclui). O motor é um fake que conta as chamadas.
 */
Logger.overrideLogger(false);

const ESPERA_MS = 12_000;
const TETO_MS = 45_000;
const sufixo = randomUUID().slice(0, 8);
const tenant = randomUUID();
const agente = randomUUID();
const versaoId = randomUUID();
const webhook = randomUUID();
const sistema = ContextoAcesso.sistema('teste-agrupar');
const ctxJob = () => ContextoAcesso.doJob(tenant, randomUUID());

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;

const versao = {
  versaoId, numero: 1, agenteId: agente, tenantId: tenant, hash: 'h', promptCompilado: 'p',
  execucao: { versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'm', esforco: null, formatacao: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo' },
  config: { ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } }, problemas: { mensagem: 'Tivemos um problema.' } },
} as unknown as VersaoPublicada;

const saida = (): SaidaExecucao => ({
  status: 'ok', resposta: 'Resposta única', acoes: [], fontes: [], codigoFalha: null, demonstracao: true, detalhes: null, encerramento: null,
  consumo: { modelo: 'd', tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 1 },
});

function montar() {
  const filaRepo = new FilaPrismaRepository(prisma);
  const fila = new FilaApiService(new EnfileirarJobUseCase(filaRepo), new RegistroHandlers(), filaRepo);
  const agentes = {
    obterAgentePorWebhook: vi.fn(async () => ({ agenteId: agente, tenantId: tenant, status: 'PUBLICADO' as const, versaoPublicadaId: versaoId, canalTipo: 'simulado' })),
    obterVersaoPublicada: vi.fn(async () => versao),
    dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: 'Dados da empresa:\nEmpresa: A', publicoAlvo: 'Contatos.' })),
  };
  const execucao = { executar: vi.fn(async (_ctx: unknown, _e: { mensagem: string }) => saida()) };
  const canal = { entrada: { validar: () => ({ valido: true }), normalizar: (p: unknown) => p as MensagemEntrante } } as unknown as Canal;
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const empresas = { obterTenant: vi.fn(async () => ({ id: tenant, nome: 'X', ativo: true, acessoHabilitado: true })) };
  const falhas = { guardar: vi.fn(async () => undefined), concluirReprocesso: vi.fn(async () => undefined) };
  const ambiente = { ...carregarAmbiente(), MODO_DEMONSTRACAO: true, ATENDIMENTO_ESPERA_AGRUPAR_MS: ESPERA_MS, ATENDIMENTO_TETO_AGRUPAR_MS: TETO_MS };
  const processar = new ProcessarMensagemUseCase(
    agentes as unknown as AgentesApi, execucao as never, fila, auditoria as never, travas, falhas as never, guardaEmMemoria().guarda,
    { registrar: async () => undefined } as never, ambiente,
  );
  const teto = new TetoWebhookEmpresa({ tetoPorMinutoEmpresa: async () => null });
  const receber = new ReceberWebhookUseCase(agentes as never, empresas as never, { obter: () => canal } as never, fila, auditoria as never, ambiente, teto, guardaEmMemoria().guarda);
  return { filaRepo, execucao, processar, receber };
}

type Montado = ReturnType<typeof montar>;

const evento = (id: string, conversaId: string, texto: string, tipo: 'texto' | 'audio' = 'texto') =>
  ({ canalRef: null, conversaId, contato: { id: 'c1', nome: 'Ana', telefone: '+5511' }, mensagem: { id, texto, tipo }, recebidoEm: new Date() }) as MensagemEntrante;

async function receber(m: Montado, id: string, conversaId: string, texto: string, tipo: 'texto' | 'audio' = 'texto'): Promise<string> {
  const r = await m.receber.executar(sistema, webhook, { headers: {}, corpo: evento(id, conversaId, texto, tipo), corpoBruto: null });
  expect(r).toMatchObject({ aceito: true });
  return r.jobId as string;
}

interface Linha {
  id: string;
  status: string;
  payload: Record<string, unknown>;
  executar_apos: Date;
  criado_em: Date;
  tentativas: number;
  campos_sensiveis: string[];
  chave_idempotencia: string;
}
const linha = async (id: string): Promise<Linha> => (await dono.query('SELECT * FROM jobs WHERE id = $1', [id])).rows[0] as Linha;
const respostas = async (conversaId: string) =>
  (await dono.query(`SELECT payload, chave_idempotencia FROM jobs WHERE tenant_id = $1 AND tipo = $2 AND payload->>'conversaId' = $3`, [tenant, JOB_RESPONDER_MENSAGEM, conversaId])).rows as Array<{ payload: Record<string, unknown>; chave_idempotencia: string }>;

/** O que o runner faz com um job: reivindica (EXECUTANDO, tentativa + 1), chama o handler com id e tentativa e conclui. `concluir: false` simula a queda antes de concluir. */
async function rodar(m: Montado, jobId: string, opcoes: { concluir?: boolean } = {}): Promise<void> {
  const r = await dono.query(
    `UPDATE jobs SET status = 'EXECUTANDO', tentativas = tentativas + 1, bloqueado_ate = now() + interval '1 minute' WHERE id = $1 AND status = 'PENDENTE' RETURNING payload, tentativas`,
    [jobId],
  );
  expect(r.rowCount, `job ${jobId} precisa estar PENDENTE`).toBe(1);
  const { payload, tentativas } = r.rows[0] as { payload: Record<string, unknown>; tentativas: number };
  await m.processar.executar(ctxJob(), payload, { id: jobId, tipo: JOB_PROCESSAR_MENSAGEM, tentativa: tentativas });
  if (opcoes.concluir !== false) expect(await m.filaRepo.concluir(ctxJob(), jobId, tentativas)).toBe(true);
}

/** Volta para a fila um job que "caiu" em EXECUTANDO (o que o worker faz quando o lease vence). */
const devolver = (jobId: string) => dono.query(`UPDATE jobs SET status = 'PENDENTE', bloqueado_ate = NULL WHERE id = $1`, [jobId]);

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  travas = new TravaPostgres(carregarAmbiente());
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [tenant, `teste-agrupar-${sufixo}`, 'Teste agrupar']);
});

afterAll(async () => {
  await dono?.query('SET session_replication_role = replica');
  for (const t of ['jobs', 'audit_logs']) await dono?.query(`DELETE FROM ${t} WHERE tenant_id = $1`, [tenant]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM tenants WHERE id = $1', [tenant]);
  await dono?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

describe('mensagens seguidas: espera e resposta única (Postgres real)', () => {
  it('3 mensagens em sequência: cada uma espera 12 s, as duas primeiras repassam o texto e a última responde tudo junto, uma vez só', async () => {
    const m = montar();
    const conversa = `conv-3-${sufixo}`;
    const j1 = await receber(m, `m1-${sufixo}`, conversa, 'Oi');
    const j2 = await receber(m, `m2-${sufixo}`, conversa, 'quero saber o preço');
    const j3 = await receber(m, `m3-${sufixo}`, conversa, 'do plano anual');

    // Cada mensagem só pode rodar 12 s depois de chegar: a mais nova recomeça a contagem.
    for (const id of [j1, j2, j3]) {
      const l = await linha(id);
      const chegou = Date.parse(l.payload.chegouEm as string);
      expect(l.executar_apos.getTime() - chegou).toBe(ESPERA_MS);
      expect(l.campos_sensiveis).toEqual(expect.arrayContaining(['mensagem', 'contato', 'anteriores']));
    }

    await rodar(m, j1);
    await rodar(m, j2);
    // As duas primeiras não chamaram o motor nem responderam: o texto delas está na mais nova, em ordem.
    expect(m.execucao.executar).not.toHaveBeenCalled();
    expect(await respostas(conversa)).toHaveLength(0);
    const alvo = await linha(j3);
    expect((alvo.payload.anteriores as Array<{ id: string; texto: string }>).map((a) => a.texto)).toEqual(['Oi', 'quero saber o preço']);
    expect(alvo.payload.inicioAgrupamento).toBe((await linha(j1)).payload.chegouEm);
    // O repasse não adiou a mais nova: ela continua a 12 s da própria chegada (dentro do teto de 45 s).
    expect(alvo.executar_apos.getTime() - Date.parse(alvo.payload.chegouEm as string)).toBe(ESPERA_MS);

    await rodar(m, j3);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect(m.execucao.executar.mock.calls[0]![1].mensagem).toBe('Oi\nquero saber o preço\ndo plano anual');
    const r = await respostas(conversa);
    expect(r).toHaveLength(1);
    // A resposta usa as chaves da mensagem mais nova.
    expect(r[0]!.chave_idempotencia).toBe(`ent:${agente}:simulado:m3-${sufixo}`);
    expect(r[0]!.payload).toMatchObject({ idExterno: `m3-${sufixo}`, categoria: 'respondido' });

    // Ao concluir, nenhum texto fica guardado: nem a mensagem nem as anteriores.
    for (const id of [j1, j2, j3]) {
      const l = await linha(id);
      expect(l.status).toBe('CONCLUIDO');
      expect(l.payload).not.toHaveProperty('mensagem');
      expect(l.payload).not.toHaveProperty('anteriores');
    }
    expect((await linha(j1)).payload.agrupadaEm).toBe(`m3-${sufixo}`);
  });

  it('teto de 45 s: o repasse antecipa a mais nova para no máximo 45 s da primeira; passado o teto, cada uma responde a sua', async () => {
    const m = montar();
    const conversa = `conv-teto-${sufixo}`;
    const j1 = await receber(m, `t1-${sufixo}`, conversa, 'primeira');
    // A primeira chegou há 40 s (o contato continua escrevendo): a próxima não pode esperar 12 s cheios.
    const primeira = Date.now() - 40_000;
    await dono.query(`UPDATE jobs SET payload = jsonb_set(payload, '{chegouEm}', to_jsonb($2::text)) WHERE id = $1`, [j1, new Date(primeira).toISOString()]);
    const j2 = await receber(m, `t2-${sufixo}`, conversa, 'segunda');
    await rodar(m, j1);
    const alvo = await linha(j2);
    expect(alvo.payload.inicioAgrupamento).toBe(new Date(primeira).toISOString());
    expect(alvo.executar_apos.getTime()).toBe(primeira + TETO_MS);

    // Passou do teto (a primeira chegou há 46 s): não repassa, responde o que tem; a seguinte responde a dela.
    const conversa2 = `conv-teto2-${sufixo}`;
    const k1 = await receber(m, `u1-${sufixo}`, conversa2, 'antiga');
    await dono.query(`UPDATE jobs SET payload = jsonb_set(payload, '{chegouEm}', to_jsonb($2::text)) WHERE id = $1`, [k1, new Date(Date.now() - 46_000).toISOString()]);
    const k2 = await receber(m, `u2-${sufixo}`, conversa2, 'nova');
    await rodar(m, k1);
    await rodar(m, k2);
    const mensagens = m.execucao.executar.mock.calls.map((c) => c[1].mensagem);
    expect(mensagens).toEqual(['antiga', 'nova']);
    expect(await respostas(conversa2)).toHaveLength(2);
    expect((await linha(k2)).payload).not.toHaveProperty('inicioAgrupamento');

    // E o grupo que chegou perto do teto também responde uma vez só, com as duas mensagens.
    await rodar(m, j2);
    expect(m.execucao.executar.mock.calls.at(-1)![1].mensagem).toBe('primeira\nsegunda');
    expect(await respostas(conversa)).toHaveLength(1);
  });

  it('idempotência: retry depois do repasse não responde de novo nem duplica o texto; reentrega do webhook continua DUPLICADA', async () => {
    const m = montar();
    const conversa = `conv-retry-${sufixo}`;
    const j1 = await receber(m, `r1-${sufixo}`, conversa, 'um');
    const j2 = await receber(m, `r2-${sufixo}`, conversa, 'dois');
    // Cai depois do repasse e antes de concluir: o worker devolve o job e ele roda de novo.
    await rodar(m, j1, { concluir: false });
    await devolver(j1);
    await rodar(m, j1);
    expect((await linha(j1)).tentativas).toBe(2);
    expect((await linha(j2)).payload.anteriores).toEqual([expect.objectContaining({ id: `r1-${sufixo}`, texto: 'um' })]);
    const reentrega = await m.receber.executar(sistema, webhook, { headers: {}, corpo: evento(`r1-${sufixo}`, conversa, 'um'), corpoBruto: null });
    expect(reentrega).toMatchObject({ aceito: true, motivo: 'DUPLICADA', jobId: j1 });

    // A mais nova cai depois de decidir e antes de concluir: o retry vê o marcador `exec:` e a chave `ent:` e não responde de novo.
    await rodar(m, j2, { concluir: false });
    await devolver(j2);
    await rodar(m, j2);
    expect(await respostas(conversa)).toHaveLength(1);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect(m.execucao.executar.mock.calls[0]![1].mensagem).toBe('um\ndois');
  });

  it('lease perdido: o repasse não grava nada (nem no alvo nem na marca) e a mensagem não se perde', async () => {
    const m = montar();
    const conversa = `conv-lease-${sufixo}`;
    const j1 = await receber(m, `l1-${sufixo}`, conversa, 'texto 1');
    const j2 = await receber(m, `l2-${sufixo}`, conversa, 'texto 2');
    await dono.query(`UPDATE jobs SET status = 'EXECUTANDO', tentativas = 1 WHERE id = $1`, [j1]);
    const { payload } = await linha(j1);
    // Tentativa 7 não é a dona do lease (a linha está na 1).
    await expect(m.processar.executar(ctxJob(), payload, { id: j1, tipo: JOB_PROCESSAR_MENSAGEM, tentativa: 7 })).rejects.toThrow();
    expect((await linha(j2)).payload).not.toHaveProperty('anteriores');
    expect((await linha(j1)).payload).not.toHaveProperty('agrupadaEm');
    expect(m.execucao.executar).not.toHaveBeenCalled();
  });

  it('a mais nova já em execução: não há repasse, cada uma responde a sua (nada se perde, nada responde duas vezes)', async () => {
    const m = montar();
    const conversa = `conv-exec-${sufixo}`;
    const j1 = await receber(m, `e1-${sufixo}`, conversa, 'antes');
    const j2 = await receber(m, `e2-${sufixo}`, conversa, 'depois');
    await dono.query(`UPDATE jobs SET status = 'EXECUTANDO', tentativas = 1 WHERE id = $1`, [j2]);
    await rodar(m, j1);
    expect((await linha(j2)).payload).not.toHaveProperty('anteriores');
    await dono.query(`UPDATE jobs SET status = 'PENDENTE', tentativas = 0 WHERE id = $1`, [j2]);
    await rodar(m, j2);
    expect(m.execucao.executar.mock.calls.map((c) => c[1].mensagem)).toEqual(['antes', 'depois']);
    expect(await respostas(conversa)).toHaveLength(2);
  });

  it('áudio no meio não entra no grupo: responde a sua (mensagem de problemas) e o texto anterior vai para o próximo texto', async () => {
    const m = montar();
    const conversa = `conv-audio-${sufixo}`;
    const j1 = await receber(m, `a1-${sufixo}`, conversa, 'olá');
    const j2 = await receber(m, `a2-${sufixo}`, conversa, '', 'audio');
    const j3 = await receber(m, `a3-${sufixo}`, conversa, 'tudo bem?');
    await rodar(m, j1);
    await rodar(m, j2);
    await rodar(m, j3);
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect(m.execucao.executar.mock.calls[0]![1].mensagem).toBe('olá\ntudo bem?');
    const r = await respostas(conversa);
    expect(r.map((x) => x.payload.categoria).sort()).toEqual(['nao_textual', 'respondido']);
  });

  it('mensagem de outra conversa nunca entra no grupo', async () => {
    const m = montar();
    const j1 = await receber(m, `o1-${sufixo}`, `conv-x-${sufixo}`, 'conversa x');
    const j2 = await receber(m, `o2-${sufixo}`, `conv-y-${sufixo}`, 'conversa y');
    await rodar(m, j1);
    expect(m.execucao.executar.mock.calls[0]![1].mensagem).toBe('conversa x');
    expect((await linha(j2)).payload).not.toHaveProperty('anteriores');
  });
});
