/**
 * Integração REAL com o motor Python (critério de aceite "Motor"): ExecucaoApi.executar -> motor (8100,
 * modo demonstração) -> ferramenta -> POST /internal/acoes desta API (3115) -> resposta.
 *
 * Só roda com E2E_MOTOR=1 (sobe o motor e uma API própria; as outras suítes não devem fazer isso).
 * `AgentesApi` é um DUBLÊ de teste (o módulo `agentes` é do Lote 2A): o resto é real (Nest, Postgres,
 * EmpresasApi, ExecucaoApi, CanaisApi em demonstração, gateway, fila desligada).
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { type INestApplication, Logger, Module } from '@nestjs/common';
import { Global } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompartilhadoModule } from '../../../compartilhado/compartilhado.module';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { configurarExpress } from '../../../compartilhado/http/configurar-express';
import { middlewareRequestId } from '../../../compartilhado/http/request-id.middleware';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { AgentesApi, type SnapshotAcao } from '../../agentes/application/api/agentes.api';
import { AtendimentoModule } from '../../atendimento/atendimento.module';
import { AuditoriaModule } from '../../auditoria/auditoria.module';
import { CanaisModule } from '../../canais/canais.module';
import { ConhecimentoModule } from '../../conhecimento/conhecimento.module';
import { EmpresasModule } from '../../empresas/empresas.module';
import { ExecucaoApi } from '../../execucao/application/api/execucao.api';
import { ExecucaoModule } from '../../execucao/execucao.module';
import { FilaModule } from '../../fila/fila.module';
import { HabilidadesModule } from '../../habilidades/habilidades.module';
import { PerfisModule } from '../../perfis/perfis.module';
import { ProvedoresModule } from '../../provedores/provedores.module';
import { TempoRealModule } from '../../tempo-real/tempo-real.module';
import { AcoesApi } from '../application/api/acoes.api';
import { AcoesModule } from '../acoes.module';

Logger.overrideLogger(false);

const PORTA_API = 3115;
const PORTA_MOTOR = Number(process.env.E2E_MOTOR_PORTA ?? 8100);
const URL_GATEWAY = `http://127.0.0.1:${PORTA_API}/internal/acoes`;
const URL_MOTOR = `http://127.0.0.1:${PORTA_MOTOR}`;
const RAIZ = resolve(__dirname, '../../../../../..');

const sufixo = randomUUID().slice(0, 8);
const tenantId = randomUUID();
const outroTenantId = randomUUID();
const perfilId = randomUUID();
const agenteId = randomUUID();
const versaoId = randomUUID();
const snapshotTesteId = randomUUID();

const manifesto = (habilidades: string[]) => ({
  versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'demo', esforco: null, formatacao: null,
  teto_tokens: null, tempo_limite_s: 30, habilidades, revisoes_base: [], fuso: 'America/Sao_Paulo',
});
const TODAS = ['consultar_base', 'consultar_contato'];

// Dublê de AgentesApi: devolve o que o módulo real devolveria para os snapshots que o teste criou.
const snapshots = new Map<string, SnapshotAcao>();
const agentesDuble = {
  obterSnapshotParaAcao: async (_ctx: ContextoAcesso, id: string) => snapshots.get(id) ?? null,
};

@Global()
@Module({ providers: [{ provide: AgentesApi, useValue: agentesDuble }], exports: [AgentesApi] })
class AgentesDubleModule {}

// Mesma ordem do AppModule de produção. Módulo real que o resto exige: `AtendimentoModule` fornece `AtendimentoApi` (`ExecutarAcaoUseCase`). Os timers deles não rodam aqui (WORKER_ATIVO=false).
@Module({
  imports: [CompartilhadoModule, FilaModule, AuditoriaModule, TempoRealModule, EmpresasModule, HabilidadesModule, ProvedoresModule, PerfisModule, ConhecimentoModule, CanaisModule, AgentesDubleModule, ExecucaoModule, AcoesModule, AtendimentoModule],
})
class AppModuleE2E {}

let app: INestApplication;
let motor: ChildProcess | null = null;
let snapBase: Omit<SnapshotAcao, 'snapshotId' | 'habilidades'>;
let dono: pg.Client;
let execucao: ExecucaoApi;
const ctx = () => ContextoAcesso.doJob(tenantId, `e2e-${randomUUID().slice(0, 6)}`);

async function esperarMotor(ms: number): Promise<void> {
  const limite = Date.now() + ms;
  for (;;) {
    try {
      const r = await fetch(`${URL_MOTOR}/saude`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return;
    } catch {
      // ainda subindo
    }
    if (Date.now() > limite) throw new Error('O motor não ficou de pé a tempo.');
    await new Promise((ok) => setTimeout(ok, 500));
  }
}

function pararMotor(): void {
  if (!motor?.pid) return;
  // `uv run` cria um processo filho: mata a árvore inteira (senão o python segura a porta).
  spawn('taskkill', ['/PID', String(motor.pid), '/T', '/F'], { stdio: 'ignore' });
  motor = null;
}

async function portaLivre(porta: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${porta}/saude`, { signal: AbortSignal.timeout(800) });
    return false;
  } catch {
    return true;
  }
}

const E2E = process.env.E2E_MOTOR === '1';

beforeAll(async () => {
  if (!E2E) return;
  process.env.WORKER_ATIVO = 'false';
  process.env.MODO_DEMONSTRACAO = 'true';
  process.env.API_PORTA = String(PORTA_API);
  process.env.MOTOR_URL = URL_MOTOR;
  const ambiente = carregarAmbiente();
  if (!(await portaLivre(PORTA_MOTOR)) || !(await portaLivre(PORTA_API))) throw new Error('As portas 3115 e 8100 precisam estar livres.');

  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'E2E motor', now()), ($3, $4, 'E2E motor outra', now())`, [tenantId, `teste-e2e-motor-${sufixo}`, outroTenantId, `teste-e2e-motor-b-${sufixo}`]);
  await dono.query(`INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, atualizado_em) VALUES ($1, $2, 'Atender', '[]', '{}', '{}', '[]', '{}', now())`, [perfilId, `Perfil e2e ${sufixo}`]);
  await dono.query(`INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em) VALUES ($1, $2, $3, 'Agente e2e', '{}', 'h', $4, now())`, [agenteId, tenantId, perfilId, randomUUID()]);
  for (const [id, habilidades, numero] of [[versaoId, TODAS, 1]] as const) {
    await dono.query(
      `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES ($1, $2, $3, $4, '{}', 'PROMPT', $5, $6, 'e2e', $7, 'E2E')`,
      [id, agenteId, tenantId, numero, JSON.stringify(manifesto([...habilidades])), randomUUID(), randomUUID()],
    );
  }
  await dono.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES ($1, $2, $3, $4, '{}', 'PROMPT', $5)`, [snapshotTesteId, agenteId, tenantId, randomUUID(), JSON.stringify(manifesto(TODAS))]);

  snapBase = { tenantId, agenteId, modo: 'producao' as const, assinatura: null, configAcoes: {} };
  snapshots.set(versaoId, { ...snapBase, snapshotId: versaoId, habilidades: TODAS });

  const nest = await NestFactory.create<NestExpressApplication>(AppModuleE2E, { logger: false });
  configurarExpress(nest, ambiente.PROXIES_CONFIAVEIS);
  nest.use(middlewareRequestId);
  nest.enableShutdownHooks();
  await nest.listen(PORTA_API, '127.0.0.1');
  app = nest;
  execucao = app.get<ExecucaoApi>(ExecucaoApi);
  // O módulo `teste` (Lote 3) faz este registro; aqui o teste faz o papel dele para o snapshot de teste criado por SQL.
  app.get<AcoesApi>(AcoesApi).registrarConsultaSnapshotTeste({
    obter: async (_c, id) => (id === snapshotTesteId ? { ...snapBase, snapshotId: id, modo: 'teste' as const, habilidades: TODAS } : null),
  });

  // Padrão: `uv run`. Onde o lançador da venv é bloqueado (Windows com Controle Inteligente de Aplicativos), E2E_MOTOR_PYTHON aponta o
  // interpretador do uv e E2E_MOTOR_PYTHONPATH o site-packages da venv (LEIAME do motor).
  const python = process.env.E2E_MOTOR_PYTHON;
  const [comando, args] = python ? [python, ['-m', 'motor']] : ['uv', ['run', 'python', '-m', 'motor']];
  const extra = process.env.E2E_MOTOR_PYTHONPATH ? { PYTHONPATH: process.env.E2E_MOTOR_PYTHONPATH, PYTHONDONTWRITEBYTECODE: '1' } : {};
  motor = spawn(comando, args, {
    cwd: resolve(RAIZ, 'motor'),
    env: { ...process.env, ...extra, MOTOR_MODO: 'demonstracao', MOTOR_PORTA: String(PORTA_MOTOR), GATEWAY_URL: URL_GATEWAY },
    stdio: 'ignore',
    windowsHide: true,
  });
  await esperarMotor(90_000);
}, 120_000);

afterAll(async () => {
  if (!E2E) return;
  pararMotor();
  await app?.close();
  if (dono) {
    await dono.query('SET session_replication_role = replica');
    for (const t of ['action_logs', 'token_audits', 'jobs', 'test_snapshots', 'agent_versions', 'agents']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantId, outroTenantId]]);
    await dono.query('DELETE FROM agent_profiles WHERE id = $1', [perfilId]);
    await dono.query('DELETE FROM audit_logs WHERE tenant_id = ANY($1)', [[tenantId, outroTenantId]]);
    await dono.query('SET session_replication_role = DEFAULT');
    await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantId, outroTenantId]]);
    await dono.end();
  }
}, 30_000);

const entrada = (mudancas: Record<string, unknown> = {}) => ({
  tenantId, agenteId, snapshotId: versaoId, modo: 'producao' as const, conversaId: `conv-${randomUUID().slice(0, 6)}`,
  mensagem: 'Quero falar com atendente', contato: { nome: 'Ana', telefone: '+5511999990000' }, tempoLimiteS: 30, ...mudancas,
});

const logs = async (conversaId: string) => (await dono.query('SELECT * FROM action_logs WHERE tenant_id = $1 AND conversa_id = $2 ORDER BY criado_em', [tenantId, conversaId])).rows;

describe.runIf(E2E)('motor Python real + gateway de ações', () => {
  it('saudeMotor enxerga o motor em demonstração', async () => {
    expect(await execucao.saudeMotor()).toMatchObject({ disponivel: true, modo: 'demonstracao' });
  });

  it('produção: o motor real responde pela base; mensagem pedindo atendente NÃO aciona transferência (a habilidade antiga de transferir foi retirada; transferir agora é por habilidade própria)', async () => {
    const e = entrada();
    const r = await execucao.executar(ctx(), e);
    expect(r).toMatchObject({ status: 'ok', codigoFalha: null, demonstracao: true, encerramento: null, acoes: [] });
    expect(await logs(e.conversaId)).toHaveLength(0);
    // O X-Request-Id viaja do painel ao motor: é o do token_audits.
    const t = await dono.query('SELECT * FROM token_audits WHERE tenant_id = $1 AND snapshot_id = $2 ORDER BY criado_em DESC LIMIT 1', [tenantId, versaoId]);
    expect(t.rows[0]).toMatchObject({ modo: 'PRODUCAO', status: 'ok', modelo: 'demonstracao', demonstracao: true, tokens_entrada: 0 });
    expect(JSON.stringify(t.rows)).not.toContain('atendente');
  });

  it('teste: sem ação alguma pelo gateway', async () => {
    const e = entrada({ modo: 'teste', snapshotId: snapshotTesteId });
    const r = await execucao.executar(ctx(), e);
    expect(r).toMatchObject({ status: 'ok', encerramento: null, acoes: [] });
    expect(await logs(e.conversaId)).toHaveLength(0);
  });

  it('snapshot de outra empresa: o motor recusa (erro_interno) e nenhuma ação é executada', async () => {
    const e = entrada({ tenantId: outroTenantId });
    const r = await execucao.executar(ContextoAcesso.doJob(outroTenantId, 'e2e-x'), e);
    expect(r).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno', encerramento: null });
    expect(r.acoes).toEqual([]);
  });

  it('gateway direto: token errado e ausente = 401; corpo inválido = 200 com sucesso=false; sucesso = 200 (não 201)', async () => {
    const corpo = { tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotTesteId, modo: 'teste', conversa_id: 'c-direto', acao: 'consultar_contato', parametros: {} };
    const semToken = await fetch(URL_GATEWAY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    expect(semToken.status).toBe(401);
    const errado = await fetch(URL_GATEWAY, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-errado' }, body: JSON.stringify(corpo) });
    expect(errado.status).toBe(401);
    expect(((await errado.json()) as { codigo: string }).codigo).toBe('TOKEN_SERVICO_INVALIDO');

    const cabecalhos = { 'Content-Type': 'application/json', Authorization: `Bearer ${carregarAmbiente().GATEWAY_TOKEN_SERVICO}`, 'X-Request-Id': `e2e-direto-${sufixo}` };
    const ok = await fetch(URL_GATEWAY, { method: 'POST', headers: cabecalhos, body: JSON.stringify(corpo) });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ sucesso: true, simulada: true });
    const invalido = await fetch(URL_GATEWAY, { method: 'POST', headers: cabecalhos, body: JSON.stringify({ ...corpo, equipe_id: randomUUID() }) });
    expect(invalido.status).toBe(200);
    expect(await invalido.json()).toMatchObject({ sucesso: false });
  });

  it('motor parado: erro_interno sem exceção, e a porta 8100 fica livre', async () => {
    pararMotor();
    for (let i = 0; i < 40 && !(await portaLivre(PORTA_MOTOR)); i++) await new Promise((ok) => setTimeout(ok, 250));
    const r = await execucao.executar(ctx(), entrada());
    expect(r).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno', resposta: '', encerramento: null });
    expect((await execucao.saudeMotor()).disponivel).toBe(false);
    expect(await portaLivre(PORTA_MOTOR)).toBe(true);
  });
}, 120_000);
