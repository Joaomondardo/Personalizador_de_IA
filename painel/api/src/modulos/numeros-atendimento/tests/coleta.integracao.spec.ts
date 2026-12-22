import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import { ClienteUppchannel } from '../../canais/infrastructure/adapters/uppchannel/cliente-uppchannel';
import { LeitorAtendimentosUppchannel } from '../../canais/infrastructure/adapters/uppchannel/atendimentos-uppchannel.adapter';
import { ColetarNumerosUseCase } from '../application/use-cases/coletar-numeros.use-case';
import { LerNumerosUseCase } from '../application/use-cases/ler-numeros.use-case';
import type { AjustesNumeros } from '../domain/ajustes';
import { NumerosPrismaRepository } from '../infrastructure/repositories/numeros.prisma-repository';
import { sessao, UppchannelFalso } from './uppchannel-falso';

const A = randomUUID();
const B = randomUUID();
const TOKEN = 'token-que-nunca-vaza';
let dono: pg.Client;
let prisma: PrismaService;
let repositorio: NumerosPrismaRepository;
let falso: UppchannelFalso;
let agora: Date;
let ajustes: Partial<AjustesNumeros>;
let taxa: string[];
const registros: string[] = [];

const ctx = (id = A) => ContextoAcesso.sistema('teste').paraTenant(id);
const trava = new TravaMemoria();
const min = (n: number) => new Date(agora.getTime() + n * 60_000);
const avancar = (minutos: number) => { agora = min(minutos); };

function coletor(comToken = true) {
  // Os ajustes vêm do teste, e não de `settings`, que é de todas as empresas.
  const repo = Object.assign(Object.create(repositorio) as NumerosPrismaRepository, { lerAjustes: async () => ajustes });
  const cliente = new ClienteUppchannel(async (t) => { taxa.push(t); }, falso.fetch, 200);
  return new ColetarNumerosUseCase(
    repo,
    { abrir: async (c) => (comToken ? new LeitorAtendimentosUppchannel({ tenantId: c.tenantId!, uppchannelToken: TOKEN, uppchannelApiUrl: 'https://uppchannel.exemplo.test' }, cliente) : null) },
    { dadosParaInstrucoes: async () => null },
    trava,
    () => agora,
  );
}
const coletar = (id = A) => coletor().executar(ctx(id));
const leitura = () => new LerNumerosUseCase(repositorio, () => agora);
const periodo = async (de: string, ate: string, id = A) => (await leitura().periodo(ctx(id), { de, ate })).total;
const coletas = async () => (await dono.query('SELECT * FROM service_metrics_collections WHERE tenant_id = $1 ORDER BY iniciada_em', [A])).rows;
const limpar = async () => { for (const t of ['service_metrics_daily', 'service_metrics_now', 'service_metrics_collections']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[A, B]]); };

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const id of [A, B]) await dono.query('INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $2, now())', [id, `teste-coleta-${id.slice(0, 8)}`]);
  prisma = new PrismaService(carregarAmbiente());
  await prisma.$connect();
  repositorio = new NumerosPrismaRepository(prisma);
  Logger.overrideLogger({ log: (m: unknown) => registros.push(String(m)), warn: (m: unknown) => registros.push(String(m)), error: (m: unknown) => registros.push(String(m)) });
});
beforeEach(async () => {
  await limpar();
  falso = new UppchannelFalso();
  agora = new Date('2026-12-22T15:00:00Z');
  ajustes = {};
  taxa = [];
  registros.length = 0;
});
afterAll(async () => {
  Logger.overrideLogger(false);
  await limpar();
  await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[A, B]]);
  await prisma?.$disconnect();
  await dono?.end();
});

describe('coleta dos números', () => {
  it('primeira coleta: abertos por situação, 7 dias e desde o primeiro dia do mês anterior', async () => {
    falso.sessoes = [
      sessao({ createdAt: '2026-10-31T12:00:00Z' }), // antes do mês anterior: fora
      sessao({ createdAt: '2026-11-01T03:00:00Z' }),
      sessao({ createdAt: '2026-12-10T12:00:00Z', endAt: '2026-12-21T12:00:00.5Z' }),
      sessao({ createdAt: '2026-12-22T12:00:00.123456Z', endAt: '2026-12-22T12:10:00Z', firstResponseAt: '2026-12-22T12:01:00Z' }),
      sessao({ createdAt: '2026-01-05T12:00:00Z', endAt: null, unreadCount: 4 }), // aberto antigo: na foto, fora dos dias
      sessao({ createdAt: '2026-12-22T14:00:00Z', endAt: null, status: 'IN_PROGRESS', userId: 'u1' }),
      sessao({ createdAt: '2026-12-22T14:10:00Z', endAt: null, status: 'STARTED' }),
    ];
    expect(await coletar()).toBe('coletou');
    expect((await leitura().agora(ctx())).total).toMatchObject({ abertos: 3, esperando: 1, naoLidas: 4 });
    expect(await periodo('2026-11-01', '2026-12-22')).toMatchObject({ recebidos: 5, concluidos: 3, concluidosSoRobo: 3, primeiraResposta: { somaSegundos: 60, medidos: 1 } });
    expect((await periodo('2026-12-21', '2026-12-21')).concluidos).toBe(1);
    expect(falso.pedidos.map((p) => Object.fromEntries([...p].filter(([k]) => k !== 'PageSize')))).toEqual([
      { PageNumber: '1', Status: 'PENDING' },
      { PageNumber: '1', Status: 'IN_PROGRESS' },
      { PageNumber: '1', Status: 'STARTED' },
      { PageNumber: '1', 'CreatedAt.After': '2026-12-15T02:59:59.999Z' },
      { PageNumber: '1', 'CreatedAt.After': '2026-11-01T02:59:59.999Z', 'CreatedAt.Before': '2026-12-15T03:00:00.000Z' },
    ]);
    expect(falso.pedidos.every((p) => p.get('PageSize') === '100')).toBe(true);
    expect(taxa).toEqual(Array(5).fill(A));
    expect(await coletas()).toMatchObject([{ situacao: 'ok', motivo: null, chamadas: 5, paginas: 5, atendimentos_lidos: 6, continuacao: null }]);
    expect(await leitura().estado(ctx())).toMatchObject({ foto: { coletadoEm: agora, desatualizado: false }, periodo: { coletadoEm: agora }, tokenInvalido: false });
  });

  it('só começa outra depois do intervalo, e a diária é uma por dia no fuso da empresa', async () => {
    await coletar();
    avancar(10);
    expect(await coletar()).toBe('fora_de_hora');
    avancar(5);
    falso.pedidos = [];
    expect(await coletar()).toBe('coletou');
    expect(falso.pedidos.some((p) => p.has('CreatedAt.Before'))).toBe(false);
    agora = new Date('2026-12-23T03:00:00Z');
    falso.pedidos = [];
    await coletar();
    expect(falso.pedidos.filter((p) => p.has('CreatedAt.Before'))).toHaveLength(1);
  });

  it('repetir não duplica; quem mudou de situação ou de equipe sai do lugar antigo; o que foi criado antes da janela não se perde', async () => {
    const recente = sessao({ createdAt: '2026-12-21T12:00:00Z', endAt: null });
    falso.sessoes = [sessao({ createdAt: '2026-12-01T12:00:00Z', endAt: '2026-12-21T18:00:00Z' }), recente];
    await coletar();
    expect(await periodo('2026-12-21', '2026-12-21')).toMatchObject({ recebidos: 1, concluidos: 1 });
    Object.assign(recente, { status: 'COMPLETED', endAt: '2026-12-22T14:00:00Z', departmentId: 'e2' });
    for (let i = 0; i < 2; i += 1) {
      avancar(15);
      await coletar();
    }
    // A janela de 7 dias não vê o criado em 01/12: a conclusão dele em 21/12 continua contada.
    expect(await periodo('2026-12-21', '2026-12-21')).toMatchObject({ recebidos: 1, concluidos: 1 });
    expect(await periodo('2026-12-22', '2026-12-22')).toMatchObject({ recebidos: 0, concluidos: 1 });
    expect((await leitura().agora(ctx())).total.abertos).toBe(0);
    const porEquipe = await leitura().periodo(ctx(), { de: '2026-12-21', ate: '2026-12-22', agruparPor: ['equipe'] });
    expect(porEquipe.grupos.map((g) => [g.chave.equipe, g.recebidos, g.concluidos])).toEqual([['e2', 1, 1], ['e1', 0, 1]]);
  });

  it('várias páginas; no limite grava o que leu inteiro, marca parcial e continua até fechar a conta certa', async () => {
    ajustes = { maxPaginasPorColeta: 4 };
    // 7 dias com 60 atendimentos (cinco páginas) e 250 abertos (três).
    const inicio = Date.parse('2026-12-15T03:00:00Z');
    falso.sessoes = Array.from({ length: 7 * 60 }, (_, i) => sessao({ createdAt: new Date(inicio + i * 24 * 60_000).toISOString() }));
    falso.sessoes.push(...Array.from({ length: 250 }, (_, i) => sessao({ createdAt: new Date(Date.parse('2026-12-01T03:00:00Z') + i * 1000).toISOString(), endAt: null })));
    await coletar();
    const [primeira] = await coletas();
    expect(primeira).toMatchObject({ situacao: 'parcial', motivo: 'limite_paginas', foto_em: null, periodo_em: null });
    expect(primeira.paginas).toBeLessThanOrEqual(4);
    expect(JSON.stringify(primeira.continuacao)).not.toMatch(/SECRET|48999990000|s-\d/);
    expect((await leitura().agora(ctx())).total.abertos).toBe(0); // a foto só entra inteira
    let voltas = 1;
    // Com 4 páginas por vez a próxima leitura já começa cortada: o fim é cada parte ter fechado ao menos uma vez.
    const falta = async () => { const c = await coletas(); return !['foto_em', 'periodo_em', 'diaria_dia'].every((campo) => c.some((l) => l[campo] !== null)); };
    while ((await falta()) && voltas < 12) {
      avancar(15);
      falso.pedidos = [];
      await coletar();
      expect(falso.pedidos.length).toBeLessThanOrEqual(4);
      voltas += 1;
    }
    expect(voltas).toBeLessThan(12);
    expect((await leitura().agora(ctx())).total.abertos).toBe(250);
    expect(await periodo('2026-11-01', '2026-12-22')).toMatchObject({ recebidos: 7 * 60 + 250, concluidos: 7 * 60 });
    expect((await periodo('2026-12-17', '2026-12-17')).recebidos).toBe(60);
  });

  it.each([
    ['erro 500', () => new Response('{"key":"FORM_ERROR"}', { status: 500 }), 'falhou', 'http_500'],
    ['queda de rede', () => new Error('queda'), 'falhou', 'sem_resposta'],
    ['tempo esgotado', () => new DOMException('x', 'TimeoutError') as unknown as Error, 'falhou', 'tempo_esgotado'],
    ['token inválido', () => new Response('{}', { status: 401 }), 'token_invalido', 'token_invalido'],
    ['token sem permissão', () => new Response('{}', { status: 403 }), 'token_invalido', 'token_invalido'],
  ])('%s: grava o motivo, não apaga o que havia e volta a tentar no próximo intervalo', async (_n, falha, situacao, motivo) => {
    falso.sessoes = [sessao({ createdAt: '2026-12-21T12:00:00Z' }), sessao({ createdAt: '2026-12-22T12:00:00Z', endAt: null })];
    await coletar();
    const ultimaBoa = agora;
    avancar(15);
    falso.desvio = falha;
    expect(await coletar()).toBe('coletou');
    expect((await coletas()).at(-1)).toMatchObject({ situacao, motivo, atendimentos_lidos: 0, foto_em: null, periodo_em: null });
    expect((await leitura().agora(ctx())).total.abertos).toBe(1);
    expect((await periodo('2026-12-21', '2026-12-21')).recebidos).toBe(1);
    expect(await leitura().estado(ctx())).toMatchObject({ foto: { coletadoEm: ultimaBoa }, tokenInvalido: situacao === 'token_invalido' });
    expect(registros.join('\n')).toContain(motivo);
    expect(registros.join('\n')).toContain(A);
    falso.desvio = undefined;
    avancar(15);
    await coletar();
    expect((await coletas()).at(-1)).toMatchObject({ situacao: 'ok' });
  });

  it('falha no meio dos abertos não troca a foto; filtro ignorado em silêncio faz a coleta falhar', async () => {
    falso.sessoes = [sessao({ createdAt: '2026-12-22T12:00:00Z', endAt: null })];
    await coletar();
    avancar(15);
    falso.sessoes = [sessao({ createdAt: '2026-12-22T12:00:00Z' })];
    falso.desvio = (_n, p) => {
      if (p.get('Status') !== 'IN_PROGRESS') return undefined;
      return new Response(JSON.stringify({ items: [sessao({ createdAt: '2026-12-22T12:00:00Z' })], pageNumber: 1, hasMorePages: false }), { status: 200 });
    };
    await coletar();
    expect((await coletas()).at(-1)).toMatchObject({ situacao: 'falhou', motivo: 'filtro_ignorado' });
    expect((await leitura().agora(ctx())).total.abertos).toBe(1);
  });

  it('duas coletas ao mesmo tempo na mesma empresa: a segunda não começa nem espera', async () => {
    let soltar = () => {};
    const espera = new Promise<void>((r) => { soltar = r; });
    falso.desvio = async (n) => { if (n === 1) await espera; return undefined as unknown as Response; };
    const primeira = coletar();
    await vi.waitFor(() => expect(falso.pedidos.length).toBe(1), { interval: 5 });
    expect(await coletar()).toBe('em_andamento');
    soltar();
    expect(await primeira).toBe('coletou');
    expect(await coletas()).toHaveLength(1);
  });

  it('empresa sem token não é lida e não ganha linha', async () => {
    expect(await coletor(false).executar(ctx())).toBe('sem_token');
    expect(falso.pedidos).toEqual([]);
    expect(await coletas()).toEqual([]);
  });

  it('pedido de parada no meio: nada é gravado', async () => {
    const parar = new AbortController();
    // A página nunca responde: a parada não espera por ela.
    falso.desvio = () => { setTimeout(() => parar.abort(), 5); return new Promise<Response>(() => {}); };
    expect(await coletor().executar(ctx(), parar.signal)).toBe('interrompida');
    expect(await coletas()).toEqual([]);
  });

  it('situação desconhecida vai para "outros", com aviso; nada de contato, texto ou token no banco nem no log', async () => {
    falso.sessoes = [sessao({ createdAt: '2026-12-22T12:00:00Z', status: 'SNOOZED', endAt: null }), sessao({ createdAt: '2026-12-22T12:30:00Z', endAt: null })];
    await coletar();
    expect(await periodo('2026-12-22', '2026-12-22')).toMatchObject({ recebidos: 2, outros: 1 });
    expect(registros.join('\n')).toMatch(/SNOOZED/);
    const banco = JSON.stringify([
      (await dono.query('SELECT * FROM service_metrics_daily WHERE tenant_id = $1', [A])).rows,
      (await dono.query('SELECT * FROM service_metrics_now WHERE tenant_id = $1', [A])).rows,
      await coletas(),
    ]);
    for (const segredo of ['SECRET', '48999990000', TOKEN]) {
      expect(banco).not.toContain(segredo);
      expect(registros.join('\n')).not.toContain(segredo);
    }
  });

  it('a coleta de uma empresa não toca os números da outra', async () => {
    falso.sessoes = [sessao({ createdAt: '2026-12-22T12:00:00Z' }), sessao({ createdAt: '2026-12-22T13:00:00Z', endAt: null })];
    await coletar(B);
    falso.sessoes = [];
    await coletar(A);
    expect((await periodo('2026-12-22', '2026-12-22', B)).recebidos).toBe(2);
    expect((await leitura().agora(ctx(B))).total.abertos).toBe(1);
    expect((await periodo('2026-12-22', '2026-12-22')).recebidos).toBe(0);
  });
});
