// Coleta dos números do atendimento contra o Postgres real, com um Uppchannel FALSO (nenhuma chamada sai da máquina).
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ContextoAcesso as Contexto } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import { CanalUppchannel } from '../../canais/infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../../canais/infrastructure/adapters/uppchannel/cliente-uppchannel';
import type { CanaisApi } from '../../canais/application/api/canais.api';
import type { EmpresasApi } from '../../empresas/application/api/empresas.api';
import { ColetarNumerosUseCase } from '../application/use-cases/coletar-numeros.use-case';
import { CHAVE_CONFIGURACAO } from '../domain/configuracao';
import { NumerosPrismaRepository } from '../infrastructure/repositories/numeros.prisma-repository';

const sufixo = randomUUID().slice(0, 8);
const TOKEN = 'token-super-secreto';
const AGORA = new Date('2026-12-21T17:00:00Z');
const minutosDepois = (m: number) => new Date(AGORA.getTime() + m * 60_000);

interface Sessao { id: string; status: string; type: string; origin: string; departmentId: string | null; userId: string | null; channelId: string; botId: string | null; createdAt: string; startAt: string | null; endAt: string | null; [k: string]: unknown }
const sessao = (createdAt: string, o: Partial<Sessao> = {}): Sessao => ({
  id: randomUUID(), status: 'COMPLETED', type: 'INDIVIDUAL', origin: 'Contato', departmentId: 'd1', userId: null, channelId: 'c1', botId: 'b1', createdAt, startAt: createdAt,
  endAt: new Date(Date.parse(createdAt) + 600_000).toISOString(), firstResponseAt: null, timeWait: null, lastInteractionDate: createdAt, unreadCount: 0,
  contactId: 'contato-secreto', contactDetails: { name: 'Fulano de Tal', phoneNumber: '+5548999991234' }, previewUrl: 'https://x/previa-secreta', lastMessageText: 'texto secreto', ...o,
});
const aberta = (createdAt: string, o: Partial<Sessao> = {}) => sessao(createdAt, { status: 'PENDING', endAt: null, ...o });

/** Imita a rota v2: página de até 100 (acima, 500), filtros de criação e status, ordem crescente, parâmetro desconhecido ignorado. */
class UppchannelFalso {
  sessoes: Sessao[] = [];
  chamadas: URL[] = [];
  metodos = new Set<string>();
  interceptar: ((url: URL, n: number) => Response | Promise<Response> | null) | null = null;
  readonly buscar = async (alvo: unknown, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(alvo));
    this.chamadas.push(url);
    this.metodos.add(init?.method ?? 'GET');
    const desviada = await this.interceptar?.(url, this.chamadas.length);
    if (desviada) return desviada;
    const q = url.searchParams;
    const tamanho = Number(q.get('PageSize') ?? 15);
    if (tamanho > 100) return new Response('{"key":"FORM_ERROR"}', { status: 500 });
    const [de, ate, status] = [q.get('CreatedAt.After'), q.get('CreatedAt.Before'), q.get('Status')];
    const lista = this.sessoes
      .filter((s) => (!de || s.createdAt > de) && (!ate || s.createdAt < ate) && (!status || s.status === status))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const pagina = Number(q.get('PageNumber'));
    return new Response(JSON.stringify({ items: lista.slice((pagina - 1) * tamanho, pagina * tamanho), pageNumber: pagina, totalPages: Math.ceil(lista.length / tamanho), hasMorePages: lista.length > pagina * tamanho }), { status: 200 });
  };
}

let prisma: PrismaService;
let dono: pg.Client;
let repo: NumerosPrismaRepository;
let settingOriginal: unknown;
const travas: TravaPostgres[] = [];
let falso: UppchannelFalso;
let tenant: string;
let avisos: string[];
const criados: string[] = [];

function coletor(o: { taxa?: () => Promise<void> } = {}) {
  const canal = new CanalUppchannel(new ClienteUppchannel(o.taxa ?? (async () => undefined), falso.buscar as unknown as typeof fetch, 200));
  const canais = { obter: () => canal, obterCredenciais: async (_c: ContextoAcesso, tenantId: string) => ({ tenantId, uppchannelToken: TOKEN, uppchannelApiUrl: 'https://api.exemplo.test' }) } as unknown as CanaisApi;
  const empresas = { dadosParaInstrucoes: async () => ({ nomeInterno: 'x', produtos: '', dados: null }) } as unknown as EmpresasApi;
  const trava = new TravaPostgres(carregarAmbiente());
  travas.push(trava);
  return new ColetarNumerosUseCase(repo, canais, empresas, trava);
}
async function empresa(): Promise<string> {
  const id = randomUUID();
  criados.push(id);
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'Coleta', now())`, [id, `coleta-${sufixo}-${criados.length}`]);
  return id;
}
const configurar = (valor: Record<string, unknown> | null) =>
  valor === null
    ? dono.query('DELETE FROM settings WHERE chave = $1', [CHAVE_CONFIGURACAO])
    : dono.query(`INSERT INTO settings (chave, valor, atualizado_em) VALUES ($1, $2, now()) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [CHAVE_CONFIGURACAO, JSON.stringify(valor)]);
const porDia = async (t = tenant) =>
  (await dono.query(`SELECT dia::text, sum(recebidos)::int AS recebidos, sum(concluidos)::int AS concluidos FROM service_metrics_daily WHERE tenant_id = $1 GROUP BY 1 ORDER BY 1`, [t])).rows as Array<{ dia: string; recebidos: number; concluidos: number }>;
const foto = async (t = tenant) => (await dono.query(`SELECT coletado_em, department_id, user_id, abertos, esperando, parados, nao_lidas, janela_perto_de_fechar FROM service_metrics_now WHERE tenant_id = $1 ORDER BY user_id`, [t])).rows;
const coletas = async (t = tenant) => (await dono.query(`SELECT *, recentes_continua_de::text AS recentes, releitura_continua_de::text AS releitura, releitura_concluida_em::text AS concluida FROM service_metrics_collections WHERE tenant_id = $1 ORDER BY iniciada_em`, [t])).rows;

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new NumerosPrismaRepository(prisma);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  settingOriginal = (await dono.query('SELECT valor FROM settings WHERE chave = $1', [CHAVE_CONFIGURACAO])).rows[0]?.valor ?? null;
});
beforeEach(async () => {
  falso = new UppchannelFalso();
  tenant = await empresa();
  await configurar(null);
  avisos = [];
  for (const nivel of ['log', 'warn', 'error'] as const) vi.spyOn(Logger.prototype, nivel).mockImplementation((m: unknown) => void avisos.push(String(m)));
});
afterAll(async () => {
  await configurar(settingOriginal as Record<string, unknown> | null);
  await dono.query('UPDATE agents SET versao_publicada_id = NULL WHERE tenant_id = ANY($1::uuid[])', [criados]);
  // Versão publicada é imutável: só nesta transação, e só para as empresas deste teste, os gatilhos não disparam.
  await dono.query('BEGIN');
  await dono.query(`SET LOCAL session_replication_role = 'replica'`);
  await dono.query('DELETE FROM agent_versions WHERE tenant_id = ANY($1::uuid[])', [criados]);
  await dono.query('COMMIT');
  await dono.query('DELETE FROM agents WHERE tenant_id = ANY($1::uuid[])', [criados]);
  await dono.query('DELETE FROM agent_profiles WHERE nome = $1', [`Perfil coleta ${sufixo}`]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [criados]);
  for (const t of travas) await t.onModuleDestroy();
  await dono.end();
  await prisma.onModuleDestroy();
});

describe('uma coleta inteira', () => {
  it('lê os não concluídos por status e os criados, em várias páginas, só com GET e página de 100', async () => {
    falso.sessoes = [
      ...Array.from({ length: 230 }, (_, i) => sessao(new Date(Date.parse('2026-12-18T12:00:00Z') + i * 1000).toISOString())),
      sessao('2026-11-03T12:00:00Z', { endAt: '2026-11-04T12:00:00Z' }),
      aberta('2026-12-21T16:00:00Z', { unreadCount: 2 }),
      aberta('2026-12-21T16:50:00Z', { status: 'IN_PROGRESS', userId: 'u1' }),
    ];
    expect(await coletor().executar(tenant, AGORA)).toMatchObject({ situacao: 'ok', motivo: null, atendimentosLidos: 235 });
    expect([...falso.metodos]).toEqual(['GET']);
    expect(falso.chamadas.every((u) => u.pathname === '/chat/v2/session' && u.searchParams.get('PageSize') === '100')).toBe(true);
    expect(falso.chamadas.map((u) => u.searchParams.get('Status')).filter(Boolean)).toEqual(['PENDING', 'STARTED', 'IN_PROGRESS']);
    expect(await porDia()).toEqual([
      { dia: '2026-11-03', recebidos: 1, concluidos: 0 },
      { dia: '2026-11-04', recebidos: 0, concluidos: 1 },
      { dia: '2026-12-18', recebidos: 230, concluidos: 230 },
      { dia: '2026-12-21', recebidos: 2, concluidos: 0 },
    ]);
    const base = { coletado_em: AGORA, department_id: 'd1', janela_perto_de_fechar: null };
    expect(await foto()).toEqual([
      { ...base, user_id: '', abertos: 1, esperando: 1, parados: 1, nao_lidas: 2 },
      { ...base, user_id: 'u1', abertos: 1, esperando: 0, parados: 0, nao_lidas: 0 },
    ]);
    expect(await coletas()).toMatchObject([{ situacao: 'ok', chamadas: 7, paginas: 7, recentes: null, releitura: null, concluida: '2026-12-21', foto_em: AGORA, recentes_em: AGORA }]);
  });

  it('nada de contato, telefone, prévia, texto de mensagem, id de atendimento ou token vai ao banco nem ao log', async () => {
    falso.sessoes = [sessao('2026-12-20T12:00:00Z', { id: 'id-do-atendimento', origin: 'Fulano (48) 99999-1234' }), aberta('2026-12-21T16:00:00Z', { id: 'id-do-atendimento-2' })];
    await coletor().executar(tenant, AGORA);
    const tudo = [];
    for (const t of ['service_metrics_daily', 'service_metrics_now', 'service_metrics_collections']) tudo.push(...(await dono.query(`SELECT * FROM ${t} WHERE tenant_id = $1`, [tenant])).rows);
    expect(JSON.stringify([tudo, avisos])).not.toMatch(/secret|Fulano|99999|id-do-atendimento|previa/);
  });

  it('repetida não duplica; o que mudou de equipe ou deixou de estar aberto é trocado', async () => {
    falso.sessoes = [aberta('2026-12-21T16:00:00Z')];
    await coletor().executar(tenant, AGORA);
    await coletor().executar(tenant, minutosDepois(15));
    expect(await porDia()).toEqual([{ dia: '2026-12-21', recebidos: 1, concluidos: 0 }]);
    Object.assign(falso.sessoes[0]!, { status: 'COMPLETED', departmentId: 'd2', endAt: '2026-12-21T17:20:00Z' });
    await coletor().executar(tenant, minutosDepois(30));
    expect(await porDia()).toEqual([{ dia: '2026-12-21', recebidos: 1, concluidos: 1 }]);
    expect((await dono.query('SELECT DISTINCT department_id FROM service_metrics_daily WHERE tenant_id = $1', [tenant])).rows).toEqual([{ department_id: 'd2' }]);
    expect(await foto()).toEqual([]);
  });

  it('a releitura longa roda uma vez por dia; a coleta de 15 minutos não apaga a conclusão de um atendimento antigo', async () => {
    falso.sessoes = [sessao('2026-11-20T12:00:00Z', { endAt: '2026-12-20T12:00:00Z' })];
    await coletor().executar(tenant, AGORA);
    const antes = falso.chamadas.length;
    await coletor().executar(tenant, minutosDepois(15));
    expect(falso.chamadas.slice(antes).some((u) => u.searchParams.has('CreatedAt.Before'))).toBe(false);
    expect(await porDia()).toEqual([{ dia: '2026-11-20', recebidos: 1, concluidos: 0 }, { dia: '2026-12-20', recebidos: 0, concluidos: 1 }]);
    const amanha = falso.chamadas.length;
    await coletor().executar(tenant, minutosDepois(24 * 60));
    expect(falso.chamadas.slice(amanha).some((u) => u.searchParams.has('CreatedAt.Before'))).toBe(true);
  });
});

describe('limite de páginas', () => {
  it('grava os dias inteiros que leu, marca parcial e continua na coleta seguinte até completar', async () => {
    await configurar({ maxPaginasPorColeta: 10 });
    // 40 dias com 60 atendimentos cada: 24 páginas, com só 10 por coleta.
    for (let dia = 0; dia < 40; dia++) for (let i = 0; i < 60; i++) falso.sessoes.push(sessao(new Date(Date.parse('2026-11-05T12:00:00Z') + dia * 86_400_000 + i * 1000).toISOString()));
    const c = coletor();
    expect(await c.executar(tenant, AGORA)).toMatchObject({ situacao: 'parcial', motivo: 'limite_paginas', paginas: 10 });
    const primeira = await porDia();
    expect(primeira.length).toBeGreaterThan(0);
    expect(primeira.length).toBeLessThan(40);
    expect(primeira.every((l) => l.recebidos === 60)).toBe(true);
    // O último é de 14/12, dos recentes; a releitura parou no penúltimo.
    expect((await coletas())[0].releitura).toBe(new Date(Date.parse(primeira.at(-2)!.dia) + 86_400_000).toISOString().slice(0, 10));
    let r;
    for (let n = 1; n < 8 && (r = await c.executar(tenant, minutosDepois(15 * n)))?.situacao === 'parcial'; n++);
    expect(r).toMatchObject({ situacao: 'ok' });
    expect((await porDia()).map((l) => l.recebidos)).toEqual(Array(40).fill(60));
  });

  it('abertos demais: a foto anterior fica, a coleta é parcial e os recentes ainda são lidos', async () => {
    falso.sessoes = [aberta('2026-12-21T16:00:00Z')];
    await coletor().executar(tenant, AGORA);
    await configurar({ maxPaginasPorColeta: 10 });
    falso.sessoes = [...Array.from({ length: 700 }, () => aberta('2026-10-01T12:00:00Z')), sessao('2026-12-21T16:30:00Z')];
    expect(await coletor().executar(tenant, minutosDepois(15))).toMatchObject({ situacao: 'parcial', motivo: 'limite_paginas' });
    expect(await foto()).toMatchObject([{ coletado_em: AGORA, abertos: 1 }]);
    expect(await porDia()).toEqual([{ dia: '2026-12-21', recebidos: 1, concluidos: 1 }]);
  });

  it('um dia sozinho maior que o limite não some em silêncio: motivo próprio', async () => {
    await configurar({ maxPaginasPorColeta: 10 });
    falso.sessoes = Array.from({ length: 1100 }, (_, i) => sessao(new Date(Date.parse('2026-12-20T12:00:00Z') + i * 1000).toISOString()));
    expect(await coletor().executar(tenant, AGORA)).toMatchObject({ situacao: 'parcial', motivo: 'dia_acima_do_limite' });
  });
});

describe('falhas', () => {
  beforeEach(async () => {
    falso.sessoes = [aberta('2026-12-21T16:00:00Z'), sessao('2026-12-20T12:00:00Z')];
    await coletor().executar(tenant, AGORA);
  });
  const resposta = (status: number) => () => new Response('{"key":"FORM_ERROR","detalhe":"corpo da API"}', { status });
  it.each([
    ['erro 500', resposta(500), 'falhou', 'http_500'],
    ['muitas chamadas', resposta(429), 'falhou', 'http_429'],
    ['token recusado', resposta(401), 'token_invalido', 'http_401'],
    ['token sem permissão', resposta(403), 'token_invalido', 'http_403'],
    ['tempo esgotado', () => new Promise<Response>((_, r) => setTimeout(() => r(Object.assign(new Error('x'), { name: 'TimeoutError' })), 5)), 'falhou', 'tempo_esgotado'],
    ['filtro ignorado', () => new Response(JSON.stringify({ items: [sessao('2020-01-01T00:00:00Z', { status: 'OUTRO' })], hasMorePages: false })), 'falhou', 'filtro_ignorado'],
  ])('%s: nada do que já foi coletado se perde, o motivo é um código e a próxima tenta de novo', async (_n, interceptar, situacao, motivo) => {
    const [dias, fotoAntes] = [await porDia(), await foto()];
    falso.interceptar = interceptar as never;
    expect(await coletor().executar(tenant, minutosDepois(15))).toMatchObject({ situacao, motivo });
    expect(await porDia()).toEqual(dias);
    expect(await foto()).toEqual(fotoAntes);
    expect((await coletas()).at(-1)).toMatchObject({ situacao, motivo, foto_em: AGORA, concluida: '2026-12-21' });
    expect(avisos.join()).toContain(motivo);
    expect(avisos.join()).not.toMatch(/token-super|corpo da API/);
    falso.interceptar = null;
    expect(await coletor().executar(tenant, minutosDepois(30))).toMatchObject({ situacao: 'ok' });
  });

  it('falha no meio dos recentes: a foto já lida vale e os dias não ficam pela metade', async () => {
    falso.sessoes = Array.from({ length: 150 }, (_, i) => sessao(new Date(Date.parse('2026-12-20T12:00:00Z') + i * 1000).toISOString()));
    falso.interceptar = (u) => (u.searchParams.get('PageNumber') === '2' ? resposta(500)() : null);
    await coletor().executar(tenant, minutosDepois(15));
    expect(await foto()).toEqual([]);
    expect(await porDia()).toEqual([{ dia: '2026-12-20', recebidos: 1, concluidos: 1 }, { dia: '2026-12-21', recebidos: 1, concluidos: 0 }]);
  });

  it('erro inesperado não sai do caso de uso: vira falha registrada', async () => {
    const quebrado = new ColetarNumerosUseCase(repo, { obter: () => { throw new Error('segredo no texto do erro'); } } as never, {} as never, travas[0]!);
    expect(await quebrado.executar(tenant, minutosDepois(15))).toMatchObject({ situacao: 'falhou', motivo: 'erro_interno' });
    expect(avisos.join()).not.toContain('segredo no texto');
  });
});

describe('valores desconhecidos, concorrência, taxa e isolamento', () => {
  it('status, tipo e origem desconhecidos não derrubam: contam em "outros" e avisam no log', async () => {
    falso.sessoes = [sessao('2026-12-20T12:00:00Z', { status: 'HIDDEN', type: 'GROUP', origin: 'Campanha' })];
    expect(await coletor().executar(tenant, AGORA)).toMatchObject({ situacao: 'ok' });
    expect((await dono.query('SELECT origin, type, recebidos, recebidos_status_outros FROM service_metrics_daily WHERE tenant_id = $1', [tenant])).rows).toEqual([{ origin: 'outros', type: 'outros', recebidos: 1, recebidos_status_outros: 1 }]);
    expect(avisos.join()).toMatch(/origem=Campanha.*status=HIDDEN.*tipo=GROUP/);
  });

  it('duas coletas ao mesmo tempo na mesma empresa: a segunda não começa nem espera', async () => {
    let soltar!: () => void;
    const porta = new Promise<void>((r) => { soltar = r; });
    falso.interceptar = async () => { await porta; return null as never; };
    const lenta = coletor({}).executar(tenant, AGORA);
    await vi.waitFor(() => expect(falso.chamadas).toHaveLength(1));
    expect(await coletor().executar(tenant, AGORA)).toBeNull();
    soltar();
    expect(await lenta).toMatchObject({ situacao: 'ok' });
    expect(await coletas()).toHaveLength(1);
  });

  it('cada chamada passa pelo limite de taxa da empresa', async () => {
    const taxa = vi.fn(async () => undefined);
    await coletor({ taxa }).executar(tenant, AGORA);
    expect(taxa).toHaveBeenCalledTimes(falso.chamadas.length);
  });

  it('uma empresa não lê nem troca o número da outra', async () => {
    falso.sessoes = [sessao('2026-12-20T12:00:00Z'), aberta('2026-12-21T16:00:00Z')];
    await coletor().executar(tenant, AGORA);
    const outra = await empresa();
    falso.sessoes = [];
    await coletor().executar(outra, AGORA);
    expect(await porDia()).toHaveLength(2);
    expect(await foto()).toHaveLength(1);
    const ctx = Contexto.doJob(outra, 'x');
    const visto = await prisma.executar(ctx, undefined, async (tx) => [await tx.numeroDiario.count(), await tx.numeroAgora.count(), await tx.coletaNumeros.count()]);
    expect(visto).toEqual([0, 0, 1]);
    await expect(prisma.executar(ctx, undefined, (tx) => tx.numeroAgora.create({ data: { tenantId: tenant, coletadoEm: AGORA, departmentId: 'x' } }))).rejects.toThrow();
  });
});

describe('leitura do que foi coletado', () => {
  it('soma os dias do período, sem os de fora, e não mistura empresas', async () => {
    falso.sessoes = [
      sessao('2026-12-19T15:00:00Z'), sessao('2026-12-20T15:00:00Z', { userId: 'u1' }), sessao('2026-12-20T16:00:00Z', { departmentId: null }), aberta('2026-12-21T15:00:00Z', { unreadCount: 3 }),
    ];
    await coletor().executar(tenant, AGORA);
    const ctx = Contexto.doJob(tenant, 'leitura');
    const lidas = await repo.periodo(ctx, '2026-12-19', '2026-12-20');
    expect(lidas.reduce((t, l) => t + l.recebidos, 0)).toBe(3);
    expect(lidas.find((l) => l.atendenteId === 'u1')).toEqual({
      equipeId: 'd1', atendenteId: 'u1', canalId: 'c1', origem: 'Contato', tipo: 'INDIVIDUAL', recebidos: 1, concluidos: 1, concluidosSoRobo: 0,
      somaTempoAtendimentoS: 600, qtdTempoAtendimento: 1, somaPrimeiraRespostaS: 0, qtdPrimeiraResposta: 0,
    });
    expect(lidas.some((l) => l.equipeId === '')).toBe(true);
    expect(await repo.primeiroDia(ctx)).toBe('2026-12-19');
    expect(await repo.foto(ctx)).toEqual([expect.objectContaining({ equipeId: 'd1', abertos: 1, esperando: 1, naoLidas: 3 })]);
    expect(await repo.ultimaColeta(ctx)).toMatchObject({ situacao: 'ok', fotoEm: AGORA });
    const outra = Contexto.doJob(await empresa(), 'leitura');
    expect([await repo.periodo(outra, '2026-12-01', '2026-12-31'), await repo.foto(outra), await repo.primeiroDia(outra), await repo.ultimaColeta(outra)]).toEqual([[], [], null, null]);
  });
});

describe('quais empresas são coletadas', () => {
  it('ativa, com token e com ao menos um agente não arquivado com a habilidade, na versão publicada ou no rascunho; e só passado o intervalo', async () => {
    const perfil = randomUUID();
    await dono.query(`INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, atualizado_em) VALUES ($1, $2, 'x', '[]', '{}', '{}', '{}', '{}', now())`, [perfil, `Perfil coleta ${sufixo}`]);
    const agente = async (t: string, ativas: string[], arquivado = false) =>
      dono.query(`INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, arquivado_em, atualizado_em) VALUES (gen_random_uuid(), $1, $2, 'G', $3, 'h', gen_random_uuid(), $4, now())`, [t, perfil, JSON.stringify({ habilidades: { ativas } }), arquivado ? AGORA : null]);
    const comToken = async (t: string) => dono.query(`UPDATE tenants SET uppchannel_token_cifrado = 'v1:x' WHERE id = $1`, [t]);
    const LER = 'ler_numeros_atendimento';
    const [boa, semToken, semHabilidade, arquivada, inativa] = [tenant, await empresa(), await empresa(), await empresa(), await empresa()];
    for (const t of [boa, semHabilidade, arquivada, inativa]) await comToken(t);
    await dono.query('UPDATE tenants SET ativo = false WHERE id = $1', [inativa]);
    await agente(boa, [LER]);
    await agente(semToken, [LER]);
    await agente(semHabilidade, ['consultar_base']);
    await agente(arquivada, [LER], true);
    await agente(inativa, [LER]);
    // Publicado com a habilidade e já desligado no rascunho: o WhatsApp ainda usa a versão publicada.
    const publicada = await empresa();
    await comToken(publicada);
    await agente(publicada, []);
    const { id: agenteId } = (await dono.query('SELECT id FROM agents WHERE tenant_id = $1', [publicada])).rows[0];
    await dono.query(
      `WITH v AS (INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES (gen_random_uuid(), $1, $2, 1, '{}', '', $3, 'h', '', gen_random_uuid(), 'x') RETURNING id)
       SELECT id FROM v`, [agenteId, publicada, JSON.stringify({ habilidades: [LER] })]);
    await dono.query('UPDATE agents SET versao_publicada_id = (SELECT id FROM agent_versions WHERE agent_id = $1) WHERE id = $1', [agenteId]);
    const minhas = async (o: { exigirToken: boolean; antesDe: Date }) => (await repo.empresasParaColetar(o)).filter((t) => criados.includes(t)).sort();
    expect(await minhas({ exigirToken: true, antesDe: AGORA })).toEqual([boa, publicada].sort());
    expect(await minhas({ exigirToken: false, antesDe: AGORA })).toEqual([boa, publicada, semToken].sort());
    await coletor().executar(boa, AGORA);
    expect(await minhas({ exigirToken: true, antesDe: new Date(AGORA.getTime() - 1) })).toEqual([publicada]);
    expect(await minhas({ exigirToken: true, antesDe: AGORA })).toEqual([boa, publicada].sort());
  });
});
