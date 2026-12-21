import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { limparDrenagens } from '../../../compartilhado/infrastructure/encerramento';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { RegistroHandlers } from '../application/registro-handlers';
import { ProcessarFilaUseCase } from '../application/use-cases/processar-fila.use-case';
import { ErroJobPermanente, JobAdiado } from '../domain/job';
import { RunnerFila } from '../infrastructure/jobs/runner-fila';
import { FilaPrismaRepository } from '../infrastructure/repositories/fila.prisma-repository';

const tenantId = randomUUID();
const ctxTenant = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'teste-fila' });
const sistema = ContextoAcesso.sistema('teste-fila');
const sufixo = randomUUID().slice(0, 8);

let prisma: PrismaService;
let repo: FilaPrismaRepository;
let dono: pg.Client;

class EmissorFalso extends EmissorEventos {
  eventos: EventoDominio[] = [];
  emitir(evento: EventoDominio): void {
    this.eventos.push(evento);
  }
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new FilaPrismaRepository(prisma);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'Teste fila', now())`, [tenantId, `teste-fila-${sufixo}`]);
});

afterAll(async () => {
  await dono?.query('DELETE FROM jobs WHERE tenant_id = $1', [tenantId]);
  await dono?.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('fila (Postgres real)', () => {
  it('claim concorrente com FOR UPDATE SKIP LOCKED nunca entrega o mesmo job duas vezes', async () => {
    const tipo = `teste.claim.${sufixo}`;
    for (let i = 0; i < 8; i++) await repo.inserir(ctxTenant, tenantId, { tipo, payload: { i } });
    const lotes = await Promise.all([1, 2, 3, 4].map(() => repo.reivindicar(sistema, [tipo], 3, 60_000)));
    const ids = lotes.flat().map((j) => j.id);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    expect(lotes.flat().every((j) => j.tentativas === 1 && j.tenantId === tenantId)).toBe(true);
    expect(await repo.reivindicar(sistema, [tipo], 3, 60_000)).toHaveLength(0);
  });

  it('só reivindica tipos registrados, respeita executar_apos e a prioridade', async () => {
    const tipo = `teste.ordem.${sufixo}`;
    await repo.inserir(ctxTenant, tenantId, { tipo, payload: { n: 'baixa' }, prioridade: 5 });
    await repo.inserir(ctxTenant, tenantId, { tipo, payload: { n: 'alta' }, prioridade: 0 });
    await repo.inserir(ctxTenant, tenantId, { tipo, payload: { n: 'futuro' }, prioridade: 0, executarApos: new Date(Date.now() + 3_600_000) });
    expect(await repo.reivindicar(sistema, [`outro.${sufixo}`], 5, 60_000)).toHaveLength(0);
    const jobs = await repo.reivindicar(sistema, [tipo], 5, 60_000);
    expect(jobs.map((j) => j.payload.n)).toEqual(['alta', 'baixa']);
  });

  it('idempotência: a mesma chave não cria outro job', async () => {
    const tipo = `teste.idem.${sufixo}`;
    const a = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {}, chaveIdempotencia: 'msg-1' });
    const b = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {}, chaveIdempotencia: 'msg-1' });
    expect(a.duplicado).toBe(false);
    expect(b).toEqual({ id: a.id, duplicado: true });
  });

  it('o handler reentra no tenant do job; falha repete com backoff e, na 5ª, vai a FALHOU com evento', async () => {
    const tipo = `teste.retry.${sufixo}`;
    const handlers = new RegistroHandlers();
    const contextos: ContextoAcesso[] = [];
    handlers.registrar(tipo, async (ctx) => {
      contextos.push(ctx);
      throw new Error('falha simulada com Bearer abc.def');
    });
    const emissor = new EmissorFalso();
    const processar = new ProcessarFilaUseCase(repo, handlers, emissor);
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {} });

    for (let tentativa = 1; tentativa <= 5; tentativa++) {
      await dono.query(`UPDATE jobs SET executar_apos = now() - interval '1 second' WHERE id = $1`, [id]);
      const [job] = await processar.reivindicar(1);
      expect(job?.id).toBe(id);
      expect(job?.tentativas).toBe(tentativa);
      await processar.executarJob(job!);
      const estado = (await dono.query('SELECT status, erro, executar_apos FROM jobs WHERE id = $1', [id])).rows[0];
      if (tentativa < 5) {
        expect(estado.status).toBe('PENDENTE');
        expect(estado.executar_apos.getTime()).toBeGreaterThan(Date.now());
      } else {
        expect(estado.status).toBe('FALHOU');
        expect(estado.erro).not.toContain('abc.def');
      }
    }
    expect(contextos.every((c) => c.escopo === 'tenant' && c.tenantId === tenantId && c.papel === 'SISTEMA')).toBe(true);
    expect(emissor.eventos.map((e) => e.nome)).toEqual(['fila.job_falhou']);
  });

  it('JobAdiado volta a esperar, sem gastar tentativa, sem erro e sem evento, quantas vezes for', async () => {
    const tipo = `teste.adiado.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: { texto: 'x' }, camposSensiveis: ['texto'] });
    const registro = new RegistroHandlers();
    const tentativas: number[] = [];
    registro.registrar(tipo, async (_c, _p, job) => {
      tentativas.push(job.tentativa);
      if (tentativas.length <= 7) throw new JobAdiado(60_000);
    });
    const emissor = new EmissorFalso();
    const uc = new ProcessarFilaUseCase(repo, registro, emissor);
    for (let i = 0; i < 7; i++) {
      await uc.executarJob((await uc.reivindicar(1))[0]!);
      const { rows } = await dono.query('SELECT status, tentativas, erro, payload, bloqueado_ate, executar_apos > now() + interval \'50 seconds\' AS espera FROM jobs WHERE id = $1', [id]);
      expect(rows[0]).toEqual({ status: 'PENDENTE', tentativas: 0, erro: null, payload: { texto: 'x' }, bloqueado_ate: null, espera: true });
      expect(await uc.reivindicar(1)).toEqual([]);
      await dono.query('UPDATE jobs SET executar_apos = now() WHERE id = $1', [id]);
    }
    await uc.executarJob((await uc.reivindicar(1))[0]!);
    expect(tentativas).toEqual(Array(8).fill(1));
    expect((await dono.query('SELECT status FROM jobs WHERE id = $1', [id])).rows[0].status).toBe('CONCLUIDO');
    expect(emissor.eventos).toEqual([]);
  });

  it('ErroJobPermanente falha na primeira tentativa; sucesso conclui', async () => {
    const tipoRuim = `teste.perm.${sufixo}`;
    const tipoBom = `teste.ok.${sufixo}`;
    const handlers = new RegistroHandlers();
    handlers.registrar(tipoRuim, async () => {
      throw new ErroJobPermanente('payload inválido');
    });
    handlers.registrar(tipoBom, async () => undefined);
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso());
    const ruim = await repo.inserir(ctxTenant, tenantId, { tipo: tipoRuim, payload: {} });
    const bom = await repo.inserir(ctxTenant, tenantId, { tipo: tipoBom, payload: {} });
    for (const job of await processar.reivindicar(5)) await processar.executarJob(job);
    const estados = await dono.query('SELECT id, status FROM jobs WHERE id = ANY($1)', [[ruim.id, bom.id]]);
    const porId = Object.fromEntries(estados.rows.map((r) => [r.id, r.status]));
    expect(porId[ruim.id]).toBe('FALHOU');
    expect(porId[bom.id]).toBe('CONCLUIDO');
  });

  it('campos sensíveis do payload são apagados ao concluir e ao falhar de vez, e ficam enquanto o job pode repetir', async () => {
    const tipoOk = `teste.sens.ok.${sufixo}`;
    const tipoPerm = `teste.sens.perm.${sufixo}`;
    const tipoRetry = `teste.sens.retry.${sufixo}`;
    const handlers = new RegistroHandlers();
    handlers.registrar(tipoOk, async () => undefined);
    handlers.registrar(tipoPerm, async () => {
      throw new ErroJobPermanente('payload inválido');
    });
    handlers.registrar(tipoRetry, async () => {
      throw new Error('falha transitória');
    });
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso());
    const payload = { conversaId: 'c1', texto: 'segredo do contato', contato: { nome: 'Fulana' } };
    const ok = await repo.inserir(ctxTenant, tenantId, { tipo: tipoOk, payload, camposSensiveis: ['texto', 'contato'] });
    const perm = await repo.inserir(ctxTenant, tenantId, { tipo: tipoPerm, payload, camposSensiveis: ['texto', 'contato'] });
    const retry = await repo.inserir(ctxTenant, tenantId, { tipo: tipoRetry, payload, camposSensiveis: ['texto'] });
    for (const job of await processar.reivindicar(10)) await processar.executarJob(job);
    const linhas = await dono.query('SELECT id, status, payload FROM jobs WHERE id = ANY($1)', [[ok.id, perm.id, retry.id]]);
    const por = Object.fromEntries(linhas.rows.map((r) => [r.id, r]));
    expect(por[ok.id].status).toBe('CONCLUIDO');
    expect(por[ok.id].payload).toEqual({ conversaId: 'c1' });
    expect(por[perm.id].status).toBe('FALHOU');
    expect(por[perm.id].payload).toEqual({ conversaId: 'c1' });
    // Reagendado para nova tentativa: o texto ainda é necessário.
    expect(por[retry.id].status).toBe('PENDENTE');
    expect(por[retry.id].payload.texto).toBe('segredo do contato');
    expect(JSON.stringify(por[ok.id].payload)).not.toContain('segredo');
  });

  it('job abandonado que esgotou as tentativas vai a FALHOU sem o campo sensível', async () => {
    const tipo = `teste.sens.exp.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: { texto: 'segredo', n: 1 }, camposSensiveis: ['texto'] });
    await repo.reivindicar(sistema, [tipo], 1, 60_000);
    await dono.query(`UPDATE jobs SET bloqueado_ate = now() - interval '1 second', tentativas = 5 WHERE id = $1`, [id]);
    await repo.recuperarExpirados(sistema, 5);
    const estado = (await dono.query('SELECT status, payload FROM jobs WHERE id = $1', [id])).rows[0];
    expect(estado.status).toBe('FALHOU');
    expect(estado.payload).toEqual({ n: 1 });
  });

  it('o job que falha por lease expirado devolve o payload residual (sem o campo sensível) para a auditoria', async () => {
    const tipo = `teste.residual.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: { texto: 'segredo', sequencia: { indice: 1, total: 3 } }, camposSensiveis: ['texto'] });
    await repo.reivindicar(sistema, [tipo], 1, 60_000);
    await dono.query(`UPDATE jobs SET bloqueado_ate = now() - interval '1 second', tentativas = 5 WHERE id = $1`, [id]);
    const falhou = (await repo.recuperarExpirados(sistema, 5)).find((j) => j.id === id);
    expect(falhou).toMatchObject({ falhou: true, payloadResidual: { sequencia: { indice: 1, total: 3 } } });
    expect(JSON.stringify(falhou?.payloadResidual)).not.toContain('segredo');
  });

  it('existeAtividadeNaConversa: só job pendente ou em execução, da conversa, criado depois do instante e fora dos tipos excluídos', async () => {
    const conversaId = `conv-${sufixo}`;
    const antes = new Date(Date.now() - 5_000);
    expect(await repo.existeAtividadeNaConversa(ctxTenant, conversaId, antes, [])).toBe(false);
    const tipo = `teste.ativ.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: { conversaId } });
    await repo.inserir(ctxTenant, tenantId, { tipo: `teste.outra.${sufixo}`, payload: { conversaId: 'outra-conversa' } });
    expect(await repo.existeAtividadeNaConversa(ctxTenant, conversaId, antes, [])).toBe(true);
    expect(await repo.existeAtividadeNaConversa(ctxTenant, conversaId, antes, [tipo])).toBe(false);
    expect(await repo.existeAtividadeNaConversa(ctxTenant, conversaId, new Date(Date.now() + 60_000), [])).toBe(false);
    await dono.query(`UPDATE jobs SET status = 'CONCLUIDO' WHERE id = $1`, [id]);
    expect(await repo.existeAtividadeNaConversa(ctxTenant, conversaId, antes, [])).toBe(false);
  });

  it('lerCampoDoJobEmExecucao: só enquanto o job do agente e da conversa está EXECUTANDO, só na empresa do contexto; apagado ao concluir', async () => {
    const tipo = `teste.campo.${sufixo}`;
    const agenteId = randomUUID();
    const conversaId = `conv-campo-${sufixo}`;
    const filtro = { tipo, agenteId, conversaId, caminho: ['contato', 'telefone'] };
    const handlers = new RegistroHandlers();
    handlers.registrar(tipo, async () => undefined);
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso());
    const { id } = await repo.inserir(ctxTenant, tenantId, {
      tipo,
      agenteId,
      payload: { conversaId, contato: { id: 'ct', nome: 'Fulana', telefone: '+5548999990000' } },
      camposSensiveis: ['contato'],
    });
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, filtro)).toBeNull(); // pendente ainda não conta
    const [job] = (await repo.reivindicar(sistema, [tipo], 1, 60_000));
    expect(job?.id).toBe(id);
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, filtro)).toBe('+5548999990000');
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, { ...filtro, caminho: ['contato', 'inexistente'] })).toBeNull();
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, { ...filtro, agenteId: randomUUID() })).toBeNull();
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, { ...filtro, conversaId: 'outra' })).toBeNull();
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, { ...filtro, tipo: `${tipo}.outro` })).toBeNull();
    // Outra empresa não enxerga (RLS).
    const outraEmpresa = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Outra', tenantId: randomUUID(), papel: 'CLIENTE_GESTOR', requestId: 'teste-fila' });
    expect(await repo.lerCampoDoJobEmExecucao(outraEmpresa, filtro)).toBeNull();
    await processar.executarJob(job!);
    expect(await repo.lerCampoDoJobEmExecucao(ctxTenant, filtro)).toBeNull(); // concluído: o telefone foi apagado do payload
  });

  it('job abandonado (lease vencido) volta para a fila', async () => {
    const tipo = `teste.lease.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {} });
    await repo.reivindicar(sistema, [tipo], 1, 60_000);
    await dono.query(`UPDATE jobs SET bloqueado_ate = now() - interval '1 second' WHERE id = $1`, [id]);
    const recuperados = await repo.recuperarExpirados(sistema, 5);
    expect(recuperados.find((j) => j.id === id)).toMatchObject({ falhou: false, tentativas: 1 });
    const estado = (await dono.query('SELECT status FROM jobs WHERE id = $1', [id])).rows[0];
    expect(estado.status).toBe('PENDENTE');
  });

  it('escrita de execução antiga é ignorada: concluir/reagendar/falhar exigem EXECUTANDO e a mesma tentativa', async () => {
    const tipo = `teste.fence.${sufixo}`;
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {} });
    const [primeira] = await repo.reivindicar(sistema, [tipo], 1, 60_000);
    expect(primeira?.tentativas).toBe(1);
    // lease vence, o job volta e outra execução (tentativa 2) o reivindica
    await dono.query(`UPDATE jobs SET bloqueado_ate = now() - interval '1 second' WHERE id = $1`, [id]);
    await repo.recuperarExpirados(sistema, 5);
    const [segunda] = await repo.reivindicar(sistema, [tipo], 1, 60_000);
    expect(segunda?.tentativas).toBe(2);

    // a execução 1 acorda e tenta gravar o resultado dela: nada muda
    expect(await repo.concluir(sistema, id, 1)).toBe(false);
    expect(await repo.reagendar(sistema, id, 1, new Date(), 'x')).toBe(false);
    expect(await repo.falhar(sistema, id, 1, 'x')).toBe(false);
    expect(await repo.adiar(sistema, id, 1, new Date())).toBe(false);
    expect(await repo.estenderLease(sistema, id, 1, 60_000)).toBe(false);
    let estado = (await dono.query('SELECT status, tentativas FROM jobs WHERE id = $1', [id])).rows[0];
    expect(estado).toMatchObject({ status: 'EXECUTANDO', tentativas: 2 });

    expect(await repo.concluir(sistema, id, 2)).toBe(true);
    // depois de concluído, nenhuma escrita (nem da própria tentativa) reabre o job
    expect(await repo.falhar(sistema, id, 2, 'tarde')).toBe(false);
    estado = (await dono.query('SELECT status FROM jobs WHERE id = $1', [id])).rows[0];
    expect(estado.status).toBe('CONCLUIDO');
  });

  it('heartbeat renova o lease enquanto o handler roda: o job longo não é devolvido à fila', async () => {
    const tipo = `teste.heartbeat.${sufixo}`;
    const handlers = new RegistroHandlers();
    let execucoes = 0;
    handlers.registrar(tipo, async () => {
      execucoes++;
      await new Promise((ok) => setTimeout(ok, 1200));
    });
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso(), { leaseMs: 500, heartbeatMs: 150 });
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {} });
    const [job] = await processar.reivindicar(1);
    const rodando = processar.executarJob(job!);
    await new Promise((ok) => setTimeout(ok, 900)); // já passou do lease original de 500 ms
    expect(await repo.recuperarExpirados(sistema, 5)).toEqual([]);
    await rodando;
    expect(execucoes).toBe(1);
    expect((await dono.query('SELECT status FROM jobs WHERE id = $1', [id])).rows[0].status).toBe('CONCLUIDO');
  });

  it('falha ao gravar a conclusão NÃO reexecuta o handler que deu certo (nem reagenda)', async () => {
    const tipo = `teste.concluir.${sufixo}`;
    const handlers = new RegistroHandlers();
    let execucoes = 0;
    handlers.registrar(tipo, async () => {
      execucoes++;
    });
    let falhasRestantes = 2;
    const reagendar = vi.spyOn(repo, 'reagendar');
    const original = repo.concluir.bind(repo);
    const espiao = vi.spyOn(repo, 'concluir').mockImplementation(async (...args) => {
      if (falhasRestantes-- > 0) throw new Error('banco indisponível');
      return original(...args);
    });
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso(), { esperaConcluirMs: 10 });
    const { id } = await repo.inserir(ctxTenant, tenantId, { tipo, payload: {} });
    for (const job of await processar.reivindicar(1)) await processar.executarJob(job);
    expect(execucoes).toBe(1);
    expect(espiao).toHaveBeenCalledTimes(3); // 2 falhas + 1 sucesso
    expect(reagendar).not.toHaveBeenCalled();
    expect((await dono.query('SELECT status FROM jobs WHERE id = $1', [id])).rows[0].status).toBe('CONCLUIDO');

    // banco fora do ar de vez: o job fica EXECUTANDO (o lease o devolve depois), sem reagendar nem reexecutar agora
    const tipo2 = `teste.concluir2.${sufixo}`;
    handlers.registrar(tipo2, async () => {
      execucoes++;
    });
    falhasRestantes = 99;
    const outro = await repo.inserir(ctxTenant, tenantId, { tipo: tipo2, payload: {} });
    for (const job of await processar.reivindicar(1)) await processar.executarJob(job);
    expect(execucoes).toBe(2);
    expect(reagendar).not.toHaveBeenCalled();
    expect((await dono.query('SELECT status FROM jobs WHERE id = $1', [outro.id])).rows[0].status).toBe('EXECUTANDO');
    espiao.mockRestore();
    reagendar.mockRestore();
  });
});

describe('RunnerFila: desligamento', () => {
  it('beforeApplicationShutdown para de reivindicar e espera o ciclo e os jobs em andamento terminarem', async () => {
    limparDrenagens();
    const eventos: string[] = [];
    const job = { id: 'j1', tenantId: 't', tipo: 'x', payload: {}, tentativas: 1, prioridade: 5 };
    let reivindicacoes = 0;
    const processarFalso = {
      reivindicar: async () => {
        reivindicacoes++;
        await new Promise((ok) => setTimeout(ok, 100)); // ciclo em andamento durante o shutdown
        return reivindicacoes === 1 ? [job] : [];
      },
      executarJob: async () => {
        eventos.push('handler:inicio');
        await new Promise((ok) => setTimeout(ok, 400));
        eventos.push('handler:fim');
      },
    } as unknown as ProcessarFilaUseCase;
    const runner = new RunnerFila(processarFalso, { WORKER_ATIVO: true, JOBS_INTERVALO_MS: 50 } as never);
    runner.onApplicationBootstrap();
    await new Promise((ok) => setTimeout(ok, 40)); // ciclo 1 já começou a reivindicar
    await runner.beforeApplicationShutdown();
    eventos.push('shutdown:pronto');
    // o job reivindicado pelo ciclo em andamento terminou ANTES de o desligamento liberar o banco
    expect(eventos).toEqual(['handler:inicio', 'handler:fim', 'shutdown:pronto']);
    const antes = reivindicacoes;
    await new Promise((ok) => setTimeout(ok, 200));
    expect(reivindicacoes).toBe(antes); // nenhum claim novo depois do shutdown
  });
});
