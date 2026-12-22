/**
 * Integração REAL com o motor Python (critério de aceite "Motor"): ExecucaoApi.executar -> motor (8100,
 * modo demonstração) -> ferramenta -> POST /internal/acoes desta API (3115) -> resposta.
 *
 * Exceção: o modelo de demonstração não sabe pedir as leituras dos Gestores. Elas são testadas direto no gateway (ver o bloco delas).
 *
 * Só roda com E2E_MOTOR=1 (sobe o motor e uma API própria; as outras suítes não devem fazer isso).
 * `AgentesApi` é um DUBLÊ de teste (o módulo `agentes` é do Lote 2A): o resto é real (Nest, Postgres,
 * EmpresasApi, ExecucaoApi, CanaisApi em demonstração, gateway, fila desligada).
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
import { empresaParaInstrucoes } from '../../agentes/domain/services/empresa-nas-instrucoes';
import { compilarPrompt, montarDadosEmpresaDoPrompt } from '../../agentes/domain/services/prompt-compiler';
import { configDeTeste, entradaDeTeste } from '../../agentes/tests/fixtures';
import { AgentesApi, type SnapshotAcao } from '../../agentes/application/api/agentes.api';
import { AtendimentoModule } from '../../atendimento/atendimento.module';
import { JOB_PROCESSAR_MENSAGEM } from '../../atendimento/domain/atendimento';
import { AuditoriaModule } from '../../auditoria/auditoria.module';
import { CanaisModule } from '../../canais/canais.module';
import { ConhecimentoModule } from '../../conhecimento/conhecimento.module';
import { EmpresasModule } from '../../empresas/empresas.module';
import { ExecucaoApi } from '../../execucao/application/api/execucao.api';
import { ExecucaoModule } from '../../execucao/execucao.module';
import { FilaModule } from '../../fila/fila.module';
import { HabilidadesModule } from '../../habilidades/habilidades.module';
import { NumerosAtendimentoModule } from '../../numeros-atendimento/numeros-atendimento.module';
import { PerfisModule } from '../../perfis/perfis.module';
import { ProvedoresModule } from '../../provedores/provedores.module';
import { TempoRealModule } from '../../tempo-real/tempo-real.module';
import { AcoesApi } from '../application/api/acoes.api';
import { AcoesModule } from '../acoes.module';
import { RECUSA_SEM_ACESSO } from '../domain/atividade-agentes';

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

/** O motor sobe por `motor/tests/motor_com_registro.py`: o mesmo serviço, que também grava aqui as mensagens que o modelo recebe (SAU-4). */
const pastaRegistro = mkdtempSync(join(tmpdir(), 'e2e-motor-'));
const REGISTRO_MODELO = join(pastaRegistro, 'modelo.jsonl');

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
  imports: [CompartilhadoModule, FilaModule, AuditoriaModule, TempoRealModule, EmpresasModule, HabilidadesModule, ProvedoresModule, PerfisModule, ConhecimentoModule, CanaisModule, AgentesDubleModule, ExecucaoModule, AcoesModule, NumerosAtendimentoModule, AtendimentoModule],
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

/** `uv run` cria um processo filho: encerra os dois (senão o python segura a porta). Quem chama espera a porta com `esperarPortaDoMotorLivre`. */
function pararMotor(): void {
  if (!motor?.pid) return;
  const pid = String(motor.pid);
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' });
  } else {
    // O filho primeiro: com o uv encerrado, não daria mais para achá-lo.
    spawnSync('pkill', ['-KILL', '-P', pid]);
    motor.kill('SIGKILL');
  }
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

/** O sistema leva um instante para soltar a porta depois de encerrar o motor. */
async function esperarPortaDoMotorLivre(): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (await portaLivre(PORTA_MOTOR)) return;
    await new Promise((ok) => setTimeout(ok, 250));
  }
  throw new Error(`A porta ${PORTA_MOTOR} continua ocupada depois de encerrar o motor.`);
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
  const [comando, args] = python ? [python, ['tests/motor_com_registro.py']] : ['uv', ['run', 'python', 'tests/motor_com_registro.py']];
  const extra = process.env.E2E_MOTOR_PYTHONPATH ? { PYTHONPATH: process.env.E2E_MOTOR_PYTHONPATH, PYTHONDONTWRITEBYTECODE: '1' } : {};
  motor = spawn(comando, args, {
    cwd: resolve(RAIZ, 'motor'),
    env: { ...process.env, ...extra, MOTOR_MODO: 'demonstracao', MOTOR_PORTA: String(PORTA_MOTOR), GATEWAY_URL: URL_GATEWAY, E2E_REGISTRO_MODELO: REGISTRO_MODELO },
    stdio: 'ignore',
    windowsHide: true,
  });
  await esperarMotor(90_000);
}, 120_000);

afterAll(async () => {
  rmSync(pastaRegistro, { recursive: true, force: true });
  if (!E2E) return;
  pararMotor();
  await app?.close();
  if (dono) {
    await dono.query('SET session_replication_role = replica');
    for (const t of ['conversation_trace_summaries', 'execution_traces', 'action_logs', 'token_audits', 'jobs', 'test_snapshots', 'agent_versions', 'agents']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantId, outroTenantId]]);
    await dono.query('DELETE FROM agent_profiles WHERE id = $1', [perfilId]);
    await dono.query('DELETE FROM audit_logs WHERE tenant_id = ANY($1)', [[tenantId, outroTenantId]]);
    await dono.query('SET session_replication_role = DEFAULT');
    await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantId, outroTenantId]]);
    await dono.end();
    await esperarPortaDoMotorLivre(); // por último: se falhar, a limpeza do banco já foi feita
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

  it('SAU-4: as instruções que chegam ao modelo têm a saudação e o encerramento já com o nome e a empresa, sem nenhum "{{"', async () => {
    const config = configDeTeste({ identidade: { nome: 'Lia', assinar: false, saudacao: 'Oi! Eu sou {{nome}}, da {{empresa}}. Pode falar com {{nome}}!', encerramento: 'A {{empresa}} agradece.' } });
    const { prompt } = compilarPrompt(entradaDeTeste(config));
    const versao = randomUUID();
    const teste = randomUUID();
    await dono.query(
      `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES ($1, $2, $3, 2, '{}', $4, $5, $6, 'e2e', $7, 'E2E')`,
      [versao, agenteId, tenantId, prompt, JSON.stringify(manifesto(TODAS)), randomUUID(), randomUUID()],
    );
    await dono.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES ($1, $2, $3, $4, '{}', $5, $6)`, [teste, agenteId, tenantId, randomUUID(), prompt, JSON.stringify(manifesto(TODAS))]);
    const empresa = (nomeFantasia: string) =>
      montarDadosEmpresaDoPrompt(empresaParaInstrucoes({ nomeInterno: 'Conta', produtos: '', dados: { razaoSocial: '', nomeFantasia, setor: '', diferenciais: '', publicoAlvo: '' } }));
    const instrucoes = async (mudancas: Record<string, unknown>): Promise<string> => {
      const mensagem = `oi ${randomUUID()}`;
      expect(await execucao.executar(ctx(), entrada({ mensagem, ...mudancas }))).toMatchObject({ status: 'ok', demonstracao: true });
      const chamadas = readFileSync(REGISTRO_MODELO, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Array<{ tipo: string; texto: string }>);
      const minha = chamadas.find((c) => c.some((m) => m.tipo === 'human' && m.texto === mensagem))!;
      return minha.find((m) => m.tipo === 'system')!.texto;
    };

    const atendimento = await instrucoes({ snapshotId: versao, empresa: empresa('Loja Publicada') });
    expect(atendimento).toContain('Saudação ao iniciar a conversa: Oi! Eu sou Lia, da Loja Publicada. Pode falar com Lia!\nEncerramento: A Loja Publicada agradece.');
    expect(atendimento).not.toContain('{{');
    expect(atendimento).not.toContain('\u2063');
    // Mesma versão publicada, outro nome de empresa: muda na mensagem seguinte.
    expect(await instrucoes({ snapshotId: versao, empresa: empresa('Loja Nova') })).toContain('Eu sou Lia, da Loja Nova.');
    // Painel que não manda o nome: texto neutro.
    expect(await instrucoes({ snapshotId: versao, empresa: { dados: '', publicoAlvo: 'P' } })).toContain('Eu sou Lia, da nossa empresa.');
    const noTeste = await instrucoes({ modo: 'teste', snapshotId: teste, empresa: empresa('Loja do Rascunho') });
    expect(noTeste).toContain('Eu sou Lia, da Loja do Rascunho.');
    expect(noTeste).not.toContain('{{');
  }, 60_000);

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

  // Contrato, §3.7. O modelo de demonstração só sabe pedir `consultar_base` (motor/motor/infrastructure/modelo_demonstracao.py), então o motor
  // nunca aciona esta habilidade aqui. Ela é testada direto no gateway, com o mesmo pedido HTTP que o motor faz (gateway_http.py).
  describe('ler_atividade_agentes, a habilidade do Gestor de Relatórios', () => {
    const gestorId = randomUUID();
    const versaoGestorId = randomUUID();
    const vendasId = randomUUID();
    /** Dia já encerrado em São Paulo, a qualquer hora em que o teste rode. */
    const DIA = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    /** O que o agente de vendas fez nesse dia. Valores todos diferentes, para um número trocado de lugar aparecer. */
    const NUMEROS = { conversas_atendidas: 4, problemas: 3, transferencias: 2, conclusoes: 1, cards_criados: 0, tokens_ia: 120 };
    const SEM_MEDIDA = Object.fromEntries(Object.keys(NUMEROS).map((indicador) => [indicador, null]));

    beforeAll(async () => {
      for (const [id, nome, versao, habilidades] of [[gestorId, 'Gestor', versaoGestorId, ['ler_atividade_agentes']], [vendasId, 'Vendas', randomUUID(), TODAS]] as const) {
        await dono.query(`INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em) VALUES ($1, $2, $3, $4, '{}', 'h', $5, now())`, [id, tenantId, perfilId, nome, randomUUID()]);
        await dono.query(
          `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome, criado_em) VALUES ($1, $2, $3, 1, '{}', 'PROMPT', $4, $5, 'e2e', $6, 'E2E', now() - interval '5 days')`,
          [versao, id, tenantId, JSON.stringify(manifesto([...habilidades])), randomUUID(), randomUUID()],
        );
        await dono.query('UPDATE agents SET versao_publicada_id = $2 WHERE id = $1', [id, versao]);
      }
      snapshots.set(versaoGestorId, { ...snapBase, agenteId: gestorId, snapshotId: versaoGestorId, habilidades: ['ler_atividade_agentes'], respostas: { 'quem-pode': '(11) 98888-0001' } });

      const quando = `${DIA}T15:00:00Z`;
      for (const [n, status] of ['ok', 'ok', 'ok', 'ok', 'falha', 'falha', 'falha'].entries()) {
        await dono.query(
          `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em) VALUES ($1, $2, $2, 1, 'uppchannel', $3, $3, $3, $4, $5, 'cifrado', $6)`,
          [tenantId, vendasId, `vendas-${n}`, status === 'ok' ? 'respondido' : 'falha', status, quando],
        );
      }
      for (const acao of ['transferir_atendimento', 'transferir_atendimento', 'concluir_atendimento']) {
        await dono.query(`INSERT INTO action_logs (id, tenant_id, agent_id, snapshot_id, modo, conversa_id, acao, simulada, sucesso, request_id, criado_em) VALUES (gen_random_uuid(), $1, $2, $2, 'PRODUCAO', 'c', $3, false, true, $4, $5)`, [tenantId, vendasId, acao, randomUUID(), quando]);
      }
      await dono.query(`INSERT INTO token_audits (id, tenant_id, agent_id, snapshot_id, modo, modelo, tokens_entrada, tokens_saida, chamadas_modelo, duracao_ms, status, demonstracao, criado_em) VALUES (gen_random_uuid(), $1, $2, $2, 'PRODUCAO', 'm', 100, 20, 1, 1, 'ok', false, $3)`, [tenantId, vendasId, quando]);
    });

    /** Põe a conversa em atendimento: é do job em execução que o gateway tira o telefone de quem pergunta. */
    const atender = async (telefone: string): Promise<string> => {
      const conversaId = `conv-${randomUUID().slice(0, 6)}`;
      await dono.query(`INSERT INTO jobs (id, tenant_id, tipo, payload, status, agente_id, bloqueado_ate, atualizado_em) VALUES (gen_random_uuid(), $1, $2, $3, 'EXECUTANDO', $4, now() + interval '10 minutes', now())`, [tenantId, JOB_PROCESSAR_MENSAGEM, JSON.stringify({ conversaId, contato: { id: 'ct-1', nome: 'Ana', telefone } }), gestorId]);
      return conversaId;
    };
    const lerPeloGateway = async (conversaId: string, mudancas: Record<string, unknown> = {}) => {
      const r = await fetch(URL_GATEWAY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${carregarAmbiente().GATEWAY_TOKEN_SERVICO}`, 'X-Request-Id': `e2e-gestor-${conversaId}` },
        body: JSON.stringify({ tenant_id: tenantId, agente_id: gestorId, snapshot_id: versaoGestorId, modo: 'producao', conversa_id: conversaId, acao: 'ler_atividade_agentes', parametros: { inicio: DIA, fim: DIA }, ...mudancas }),
      });
      expect(r.status).toBe(200);
      return r.json();
    };

    it('o motor real atende o Gestor, mas em demonstração não aciona a habilidade', async () => {
      const conversaId = await atender('+5511988880001');
      const r = await execucao.executar(ctx(), entrada({ agenteId: gestorId, snapshotId: versaoGestorId, conversaId, mensagem: 'Quantas conversas os agentes atenderam ontem?' }));
      expect(r).toMatchObject({ status: 'ok', codigoFalha: null, demonstracao: true, acoes: [] });
      expect(await logs(conversaId)).toHaveLength(0);
    });

    // `toEqual` na resposta inteira: um campo a mais (nome ou telefone do contato, id de conversa) também reprova.
    it('telefone autorizado: recebe os números do dia, sem o Gestor na conta, e a leitura fica registrada sem o telefone', async () => {
      const conversaId = await atender('+5511988880001');
      expect(await lerPeloGateway(conversaId)).toEqual({
        sucesso: true,
        simulada: true,
        detalhe: 'Números dos agentes de IA consultados.',
        dados: {
          situacao: 'ok',
          coletado_em: expect.any(String),
          fuso: 'America/Sao_Paulo',
          demonstracao: true,
          periodo: {
            nome: 'personalizado', inicio: DIA, fim: DIA, em_andamento: false,
            fontes: { rastro: { estado: 'completo' }, acoes: { estado: 'completo' }, consumo: { estado: 'completo' } },
            total: NUMEROS,
            // O "Agente e2e" só foi publicado agora: sem número medido (nulo), nunca zero.
            agentes: [{ nome: 'Vendas', ...NUMEROS }, { nome: 'Agente e2e', situacao: 'nao_publicado_no_periodo', ...SEM_MEDIDA }],
          },
          gestores_fora_da_conta: 1,
        },
      });
      const registro = await logs(conversaId);
      expect(registro).toMatchObject([{ acao: 'ler_atividade_agentes', modo: 'PRODUCAO', sucesso: true, simulada: true }]);
      expect(JSON.stringify(registro)).not.toContain('88880001');
    });

    // §3.8, o mesmo gateway e a mesma guarda. Sem coleta nesta empresa, a resposta é o texto pronto; com telefone de fora, só a recusa.
    it('ler_numeros_atendimento: autorizado recebe "sem coleta" enquanto não há leitura, e quem está fora da lista só a recusa', async () => {
      const versao = randomUUID();
      snapshots.set(versao, { ...snapBase, agenteId: gestorId, snapshotId: versao, habilidades: ['ler_numeros_atendimento'], respostas: { 'quem-pode': '(11) 98888-0001' } });
      const pedir = (conversaId: string) => lerPeloGateway(conversaId, { snapshot_id: versao, acao: 'ler_numeros_atendimento' });
      expect(await pedir(await atender('+5511988880001'))).toMatchObject({ sucesso: true, dados: { situacao: 'sem_coleta', avisos: [expect.stringContaining('Ainda não tenho os números')] } });
      expect(((await pedir(await atender('+5511977770002'))) as { dados: unknown }).dados).toEqual({ situacao: 'sem_acesso', resposta: RECUSA_SEM_ACESSO });
    });

    it.each([
      ['fora da lista', () => atender('+5511977770002')],
      ['desconhecido, sem atendimento em curso', async () => 'conv-sem-atendimento'],
    ])('telefone %s: recebe só a recusa aprovada, sem nenhum número', async (_caso, abrirConversa) => {
      expect(await lerPeloGateway(await abrirConversa())).toEqual({
        sucesso: true,
        simulada: true,
        detalhe: 'Acesso negado: o telefone do contato não está na lista de quem pode conversar com o Gestor.',
        dados: { situacao: 'sem_acesso', resposta: RECUSA_SEM_ACESSO },
      });
    });
  });

  it('motor parado: erro_interno sem exceção, e a porta 8100 fica livre', async () => {
    pararMotor();
    await esperarPortaDoMotorLivre();
    const r = await execucao.executar(ctx(), entrada());
    expect(r).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno', resposta: '', encerramento: null });
    expect((await execucao.saudeMotor()).disponivel).toBe(false);
    expect(await portaLivre(PORTA_MOTOR)).toBe(true);
  });
}, 120_000);
