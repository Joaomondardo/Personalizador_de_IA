import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { LerNumerosUseCase } from '../application/use-cases/ler-numeros.use-case';
import { NumerosPrismaRepository } from '../infrastructure/repositories/numeros.prisma-repository';

/** Leitura dos números gravados: isolamento entre duas empresas, somas, filtros, idade e falta de coleta. */
const A = randomUUID();
const B = randomUUID();
const C = randomUUID();
const AGORA = new Date('2026-12-22T15:00:00Z');
let dono: pg.Client;
let app: pg.Client;
let prisma: PrismaService;
let leitura: LerNumerosUseCase;

const ctx = (id: string) => ContextoAcesso.sistema('teste').paraTenant(id);
const dia = (t: string, d: string, criado: string, x: Record<string, unknown>) => {
  const linha = { tenant_id: t, dia: d, dia_criacao: criado, ...x };
  const c = Object.keys(linha);
  return dono.query(`INSERT INTO service_metrics_daily (${c.join(',')}) VALUES (${c.map((_, i) => `$${i + 1}`).join(',')})`, Object.values(linha));
};
const coleta = (t: string, quando: string, situacao: string, motivo: string | null, foto: string | null, periodo: string | null) =>
  dono.query(
    `INSERT INTO service_metrics_collections (tenant_id, iniciada_em, terminada_em, situacao, motivo, foto_em, periodo_em) VALUES ($1,$2,$2,$3,$4,$5,$6)`,
    [t, quando, situacao, motivo, foto, periodo],
  );

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await dono.connect();
  await app.connect();
  for (const id of [A, B, C]) await dono.query('INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $2, now())', [id, `teste-num-${id.slice(0, 8)}`]);
  await dia(A, '2026-12-20', '2026-12-20', { department_id: 'e1', user_id: 'u1', recebidos: 5, concluidos: 3, concluidos_so_robo: 1, soma_tempo_atendimento_s: 900, qtd_tempo_atendimento: 3 });
  // Concluído no dia 20, criado no dia 10: outra linha do mesmo dia, somada na leitura.
  await dia(A, '2026-12-20', '2026-12-10', { department_id: 'e1', user_id: 'u1', concluidos: 2, soma_tempo_atendimento_s: 3_000_000_000, qtd_tempo_atendimento: 2 });
  await dia(A, '2026-12-21', '2026-12-21', { department_id: 'e2', recebidos: 9, outros: 1, soma_primeira_resposta_s: 60, qtd_primeira_resposta: 1 });
  await dia(B, '2026-12-20', '2026-12-20', { department_id: 'e1', recebidos: 1000 });
  for (const [t, e, u, n] of [[A, 'e1', 'u1', [4, 1, 2, 7]], [A, 'e2', '', [3, 3, 0, 1]], [B, 'e1', '', [500, 500, 0, 0]]] as const)
    await dono.query('INSERT INTO service_metrics_now (tenant_id, coletado_em, department_id, user_id, abertos, esperando, parados, nao_lidas) VALUES ($1, now(), $2, $3, $4, $5, $6, $7)', [t, e, u, ...n]);
  await coleta(A, '2026-12-22T14:00:00Z', 'ok', null, '2026-12-22T14:00:00Z', '2026-12-22T14:00:00Z');
  await coleta(A, '2026-12-22T14:30:00Z', 'parcial', 'limite_paginas', '2026-12-22T14:30:00Z', null);
  await coleta(A, '2026-12-22T14:45:00Z', 'token_invalido', 'token_invalido', null, null);
  prisma = new PrismaService(carregarAmbiente());
  await prisma.$connect();
  leitura = new LerNumerosUseCase(new NumerosPrismaRepository(prisma), () => AGORA);
});
afterAll(async () => {
  for (const t of ['service_metrics_daily', 'service_metrics_now', 'service_metrics_collections']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [[A, B, C]]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[A, B, C]]);
  await prisma?.$disconnect();
  await app?.end();
  await dono?.end();
});

describe('leitura dos números', () => {
  it('soma o período da própria empresa, inclusive o que foi criado antes do período', async () => {
    const r = await leitura.periodo(ctx(A), { de: '2026-12-20', ate: '2026-12-21' });
    expect(r.grupos).toEqual([]);
    expect(r.total).toEqual({
      recebidos: 14, concluidos: 5, concluidosSoRobo: 1, outros: 1,
      tempoAtendimento: { somaSegundos: 3_000_000_900, medidos: 5 }, primeiraResposta: { somaSegundos: 60, medidos: 1 },
    });
  });

  it('filtra e agrupa; por dia vem em ordem de dia e o resto por volume', async () => {
    const porDia = await leitura.periodo(ctx(A), { de: '2026-12-01', ate: '2026-12-31', agruparPor: ['dia'] });
    expect(porDia.grupos.map((g) => [g.chave, g.recebidos])).toEqual([[{ dia: '2026-12-20' }, 5], [{ dia: '2026-12-21' }, 9]]);
    const porEquipe = await leitura.periodo(ctx(A), { de: '2026-12-01', ate: '2026-12-31', agruparPor: ['equipe', 'atendente'] });
    expect(porEquipe.grupos.map((g) => g.chave)).toEqual([{ equipe: 'e2', atendente: '' }, { equipe: 'e1', atendente: 'u1' }]);
    expect((await leitura.periodo(ctx(A), { de: '2026-12-01', ate: '2026-12-31', filtro: { equipes: ['e1'] } })).total.recebidos).toBe(5);
    expect((await leitura.periodo(ctx(A), { de: '2026-12-01', ate: '2026-12-31', filtro: { equipes: [] } })).total.recebidos).toBe(0);
    expect((await leitura.periodo(ctx(A), { de: '2026-12-21', ate: '2026-12-21' })).total.recebidos).toBe(9);
  });

  it('recusa período inválido', async () => {
    for (const [de, ate] of [['2026-12-21', '2026-12-20'], ['21/12/2026', '2026-12-21'], ['2026-02-30', '2026-03-01']] as const)
      await expect(leitura.periodo(ctx(A), { de, ate })).rejects.toMatchObject({ codigo: 'PERIODO_INVALIDO' });
  });

  it('foto de agora: total, por equipe e com filtro', async () => {
    const r = await leitura.agora(ctx(A), { agruparPor: ['equipe'] });
    expect(r.total).toEqual({ abertos: 7, esperando: 4, parados: 2, naoLidas: 8 });
    expect(r.grupos).toEqual([
      { chave: { equipe: 'e1' }, abertos: 4, esperando: 1, parados: 2, naoLidas: 7 },
      { chave: { equipe: 'e2' }, abertos: 3, esperando: 3, parados: 0, naoLidas: 1 },
    ]);
    expect((await leitura.agora(ctx(A), { filtro: { atendentes: ['u1'] } })).total.abertos).toBe(4);
  });

  it('estado: a idade é a da última leitura completa de cada parte, não a da última tentativa', async () => {
    expect(await leitura.estado(ctx(A))).toEqual({
      foto: { coletadoEm: new Date('2026-12-22T14:30:00Z'), desatualizado: false },
      periodo: { coletadoEm: new Date('2026-12-22T14:00:00Z'), desatualizado: true },
      ultimaColeta: { situacao: 'token_invalido', motivo: 'token_invalido', iniciadaEm: new Date('2026-12-22T14:45:00Z'), terminadaEm: new Date('2026-12-22T14:45:00Z') },
      tokenInvalido: true,
      dadosDesde: '2026-12-20',
    });
  });

  it('empresa sem coleta nenhuma', async () => {
    const vazio = { coletadoEm: null, desatualizado: false };
    expect(await leitura.estado(ctx(C))).toEqual({ foto: vazio, periodo: vazio, ultimaColeta: null, tokenInvalido: false, dadosDesde: null });
    expect((await leitura.agora(ctx(C))).total).toEqual({ abertos: 0, esperando: 0, parados: 0, naoLidas: 0 });
  });
});

describe('isolamento no banco', () => {
  it('conectado como o painel, a empresa só vê e só grava as próprias linhas', async () => {
    await app.query('BEGIN');
    try {
      await app.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', 'tenant', true)", [A]);
      for (const t of ['service_metrics_daily', 'service_metrics_now', 'service_metrics_collections']) {
        const r = await app.query(`SELECT DISTINCT tenant_id FROM ${t} WHERE tenant_id = ANY($1)`, [[A, B]]);
        expect(r.rows).toEqual([{ tenant_id: A }]);
      }
      expect((await app.query('DELETE FROM service_metrics_daily WHERE tenant_id = $1', [B])).rowCount).toBe(0);
      await expect(app.query(`INSERT INTO service_metrics_daily (tenant_id, dia, dia_criacao) VALUES ($1, '2026-12-01', '2026-12-01')`, [B])).rejects.toThrow(/row-level security/);
    } finally {
      await app.query('ROLLBACK');
    }
  });
});
