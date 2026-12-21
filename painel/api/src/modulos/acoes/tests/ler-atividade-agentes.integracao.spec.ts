// "Ler o que os agentes de IA fizeram" contra o Postgres real (GA-1): contagens, isolamento entre empresas e o que fica fora da conta.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { HABILIDADE_LER_ATIVIDADE } from '../domain/atividade-agentes';
import { AtividadeAgentesPrismaRepository } from '../infrastructure/repositories/atividade-agentes.prisma-repository';

const sufixo = randomUUID().slice(0, 8);
const [tenantA, tenantB, perfilId, perfilGestor, ana, bia, gestor, gestorSemHabilidade, agenteB] = Array.from({ length: 9 }, () => randomUUID()) as [string, string, string, string, string, string, string, string, string];
const ctxDe = (tenantId: string) => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'x', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'teste-atividade' });
const ctxA = ctxDe(tenantA);
const ctxB = ctxDe(tenantB);

const DE = new Date('2026-12-14T03:00:00Z');
const ATE = new Date('2026-12-21T03:00:00Z');
const DENTRO = '2026-12-16T15:00:00Z';
const janela = { de: DE, ate: ATE, comSimulados: false };

let prisma: PrismaService;
let dono: pg.Client;
let repo: AtividadeAgentesPrismaRepository;

async function agente(id: string, tenantId: string, nome: string, ativas: string[], perfil = perfilId) {
  const versao = randomUUID();
  await dono.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em) VALUES ($1, $2, $3, $4, $5, 'h', $6, now())`,
    [id, tenantId, perfil, nome, JSON.stringify({ habilidades: { ativas } }), randomUUID()],
  );
  await dono.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome, criado_em)
     VALUES ($1, $2, $3, 1, '{}', 'P', $4, $5, 'v1', $6, 'x', '2026-12-01T12:00:00Z')`,
    [versao, id, tenantId, JSON.stringify({ habilidades: ativas }), randomUUID(), randomUUID()],
  );
  await dono.query(`UPDATE agents SET versao_publicada_id = $2, status = 'PUBLICADO' WHERE id = $1`, [id, versao]);
}

const rastro = (tenantId: string, agentId: string, o: { conversa?: string; mensagem?: string; categoria?: string; status?: string | null; canal?: string; em?: string } = {}) =>
  dono.query(
    `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado, criado_em)
     VALUES ($1, $2, $2, 1, $3, $4, $5, gen_random_uuid()::text, $6, $7, 'cifrado', $8)`,
    [tenantId, agentId, o.canal ?? 'uppchannel', o.conversa ?? randomUUID(), o.mensagem ?? randomUUID(), o.categoria ?? 'respondido', o.status === undefined ? 'ok' : o.status, o.em ?? DENTRO],
  );
const acao = (tenantId: string, agentId: string, nome: string, o: { modo?: string; simulada?: boolean; sucesso?: boolean; em?: string } = {}) =>
  dono.query(
    `INSERT INTO action_logs (id, tenant_id, agent_id, snapshot_id, modo, conversa_id, acao, simulada, sucesso, request_id, criado_em)
     VALUES (gen_random_uuid(), $1, $2, $2, $3::"ModoExecucao", 'c', $4, $5, $6, gen_random_uuid()::text, $7)`,
    [tenantId, agentId, o.modo ?? 'PRODUCAO', nome, o.simulada ?? false, o.sucesso ?? true, o.em ?? DENTRO],
  );
const consumo = (tenantId: string, agentId: string, entrada: number, saida: number, o: { modo?: string; demonstracao?: boolean } = {}) =>
  dono.query(
    `INSERT INTO token_audits (id, tenant_id, agent_id, snapshot_id, modo, modelo, tokens_entrada, tokens_saida, chamadas_modelo, duracao_ms, status, demonstracao, criado_em)
     VALUES (gen_random_uuid(), $1, $2, $2, $3::"ModoExecucao", 'm', $4, $5, 1, 1, 'ok', $6, $7)`,
    [tenantId, agentId, o.modo ?? 'PRODUCAO', entrada, saida, o.demonstracao ?? false, DENTRO],
  );

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new AtividadeAgentesPrismaRepository(prisma);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'A', now()), ($3, $4, 'B', now())`, [tenantA, `d3-a-${sufixo}`, tenantB, `d3-b-${sufixo}`]);
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, atualizado_em) VALUES ($1, $2, 'Atender', '[]', '{}', '{}', '{}', '{}', now())`,
    [perfilId, `Perfil d3 ${sufixo}`],
  );
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, objetivos, atualizado_em) VALUES ($1, $2, 'Gerir', '[]', '{}', '{}', '{}', '{}', $3, now())`,
    [perfilGestor, `Perfil d3 gestor ${sufixo}`, JSON.stringify([{ id: 'resumir', titulo: 'Resumir', descricao: 'x', perguntas: [{ id: 'quem-pode', texto: 'Quem pode conversar com o Gestor?', tipo: 'texto' }] }])],
  );
  await agente(ana, tenantA, 'Ana', []);
  await agente(bia, tenantA, 'Bia', []);
  await agente(gestor, tenantA, 'Gestor', [HABILIDADE_LER_ATIVIDADE]);
  await agente(gestorSemHabilidade, tenantA, 'Gestor de Atendimento', [], perfilGestor);
  await agente(agenteB, tenantB, 'Agente da B', []);

  // Ana: duas conversas (uma com duas mensagens). Bia: uma, a mesma `compartilhada` que passou pela Ana.
  await rastro(tenantA, ana, { conversa: 'compartilhada' });
  await rastro(tenantA, ana, { conversa: 'compartilhada' });
  await rastro(tenantA, ana, { conversa: 'so-da-ana', categoria: 'encerrado' });
  await rastro(tenantA, bia, { conversa: 'compartilhada' });
  // Um problema reprocessado (duas linhas da mesma mensagem) conta uma vez; fora do horário não é atendimento nem problema.
  await rastro(tenantA, ana, { mensagem: 'reprocessada', categoria: 'falha', status: 'falha' });
  await rastro(tenantA, ana, { mensagem: 'reprocessada', categoria: 'falha', status: 'falha' });
  // Os outros dois tipos de problema (João, 21/12).
  await rastro(tenantA, bia, { categoria: 'acao_nao_confirmada' });
  await rastro(tenantA, bia, { categoria: 'execucao_interrompida' });
  await rastro(tenantA, ana, { categoria: 'fora_horario', status: null });
  // Fora: canal simulado e fora da janela (o fim é exclusivo).
  await rastro(tenantA, ana, { canal: 'simulado' });
  await rastro(tenantA, ana, { em: '2026-12-14T02:59:59Z' });
  await rastro(tenantA, ana, { em: ATE.toISOString() });

  await acao(tenantA, ana, 'transferir_atendimento');
  await acao(tenantA, ana, 'transferir_atendimento');
  await acao(tenantA, bia, 'concluir_atendimento');
  await acao(tenantA, bia, 'criar_card_crm');
  // Fora: sem sucesso, simulada, do painel Testar e leituras.
  await acao(tenantA, ana, 'transferir_atendimento', { sucesso: false });
  await acao(tenantA, ana, 'transferir_atendimento', { simulada: true });
  await acao(tenantA, ana, 'transferir_atendimento', { modo: 'TESTE' });
  await acao(tenantA, ana, 'consultar_contato');

  await consumo(tenantA, ana, 100, 20);
  await consumo(tenantA, ana, 5000, 5000, { modo: 'TESTE' });
  await consumo(tenantA, ana, 7000, 7000, { demonstracao: true });

  // A empresa B tem números bem maiores, para um vazamento aparecer.
  for (let i = 0; i < 9; i++) {
    await rastro(tenantB, agenteB);
    await acao(tenantB, agenteB, 'transferir_atendimento');
  }
  await consumo(tenantB, agenteB, 900_000, 0);
});

afterAll(async () => {
  // Tabelas imutáveis: a limpeza do teste desliga os gatilhos só na sessão do dono.
  await dono?.query('SET session_replication_role = replica');
  for (const t of ['conversation_trace_summaries', 'execution_traces', 'action_logs', 'token_audits', 'agent_versions', 'agents']) await dono?.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[tenantA, tenantB]]);
  await dono?.query('SET session_replication_role = DEFAULT');
  await dono?.query('DELETE FROM agent_profiles WHERE id = ANY($1)', [[perfilId, perfilGestor]]);
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('atividade dos agentes (Postgres real)', () => {
  it('lista só os agentes da empresa e reconhece os Gestores: pela habilidade publicada ou pelo modelo, mesmo sem a habilidade', async () => {
    const lista = await repo.agentes(ctxA);
    expect(lista.map((a) => [a.nome, a.gestor])).toEqual([['Ana', false], ['Bia', false], ['Gestor', true], ['Gestor de Atendimento', true]]);
    expect(lista[0]).toMatchObject({ id: ana, arquivado: false, publicadoDesde: new Date('2026-12-01T12:00:00Z') });
    expect((await repo.agentes(ctxB)).map((a) => a.nome)).toEqual(['Agente da B']);
  });

  it('conta conversas distintas e problemas por mensagem; a conversa que passou por dois agentes conta uma vez no total', async () => {
    const m = await repo.rastro(ctxA, [ana, bia], janela);
    expect(m.porAgente.get(ana)).toEqual({ conversas_atendidas: 2, problemas: 1 });
    expect(m.porAgente.get(bia)).toEqual({ conversas_atendidas: 1, problemas: 2 });
    expect(m.total).toEqual({ conversas_atendidas: 2, problemas: 3 });
  });

  it('conta só ação confirmada e real; teste, simulação e falha ficam fora', async () => {
    const m = await repo.acoes(ctxA, [ana, bia], janela);
    expect(m.porAgente.get(ana)).toEqual({ transferencias: 2, conclusoes: 0, cards_criados: 0 });
    expect(m.porAgente.get(bia)).toEqual({ transferencias: 0, conclusoes: 1, cards_criados: 1 });
    expect(m.total).toEqual({ transferencias: 2, conclusoes: 1, cards_criados: 1 });
    expect((await repo.consumo(ctxA, [ana, bia], janela)).total).toEqual({ tokens_ia: 120 });
  });

  it('na demonstração, o simulado entra; o painel Testar continua fora', async () => {
    const demo = { ...janela, comSimulados: true };
    expect((await repo.rastro(ctxA, [ana], demo)).total.conversas_atendidas).toBe(3);
    expect((await repo.acoes(ctxA, [ana], demo)).total.transferencias).toBe(3);
    expect((await repo.consumo(ctxA, [ana], demo)).total.tokens_ia).toBe(14_120);
  });

  it('ISOLAMENTO: com o id do agente de outra empresa, nenhuma leitura devolve número dela', async () => {
    for (const ids of [[agenteB], [ana, bia, agenteB]]) {
      const [r, a, c] = await Promise.all([repo.rastro(ctxA, ids, janela), repo.acoes(ctxA, ids, janela), repo.consumo(ctxA, ids, janela)]);
      for (const m of [r, a, c]) expect(m.porAgente.has(agenteB)).toBe(false);
      const so = ids.length === 1;
      expect(r.total.conversas_atendidas).toBe(so ? 0 : 2);
      expect(a.total.transferencias).toBe(so ? 0 : 2);
      expect(c.total.tokens_ia).toBe(so ? 0 : 120);
    }
    // Os números da B existem: só a B os vê.
    expect((await repo.rastro(ctxB, [agenteB], janela)).total.conversas_atendidas).toBe(9);
    expect((await repo.acoes(ctxB, [agenteB, ana], janela)).total.transferencias).toBe(9);
  });

  it('ISOLAMENTO: sem o filtro da consulta, o RLS do banco também barra a outra empresa', async () => {
    const vistos = await prisma.executar(ctxA, undefined, (tx) => tx.$queryRaw<Array<{ n: number }>>`
      SELECT (SELECT count(*) FROM execution_traces WHERE agent_id = ${agenteB}::uuid)::int
           + (SELECT count(*) FROM action_logs WHERE agent_id = ${agenteB}::uuid)::int
           + (SELECT count(*) FROM token_audits WHERE agent_id = ${agenteB}::uuid)::int AS n`);
    expect(vistos[0]!.n).toBe(0);
  });

  it('contexto sem empresa não lê nada: falha', async () => {
    const sistema = ContextoAcesso.sistema('teste-atividade');
    await expect(repo.agentes(sistema)).rejects.toThrow(/sem empresa/);
    await expect(repo.rastro(sistema, [ana], janela)).rejects.toThrow(/sem empresa/);
  });

  it('informa por quantos dias cada fonte fica guardada', async () => {
    const dias = await repo.diasDeGuarda(ctxA);
    for (const d of Object.values(dias)) expect(d).toBeGreaterThan(0);
    expect(Object.keys(dias).sort()).toEqual(['acoes', 'consumo', 'rastro']);
  });
});
