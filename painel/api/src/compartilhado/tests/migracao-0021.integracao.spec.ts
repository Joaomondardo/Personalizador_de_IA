// Migração 0021 (Gestores, PR D4): tabelas dos números do atendimento. Banco DESCARTÁVEL, migrações aplicadas na ordem.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoPainel, conectar, FabricaDeBancos } from '../../modulos/acesso/tests/banco-descartavel';

const M0021 = '0021_numeros_do_atendimento';
const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const EMPRESA = '00000000-0000-4000-8000-0000000021a1';
const OUTRA = '00000000-0000-4000-8000-0000000021a2';
const TABELAS = ['service_metrics_daily', 'service_metrics_now', 'service_metrics_collections'];

const fabrica = new FabricaDeBancos();
let dono: pg.Client;
let painel: pg.Client;

const gravar = (tabela: string, dona: string) =>
  ({
    service_metrics_daily: `INSERT INTO service_metrics_daily (tenant_id, dia, criado_dia) VALUES ('${dona}', '2026-12-01', '2026-12-01')`,
    service_metrics_now: `INSERT INTO service_metrics_now (tenant_id, coletado_em) VALUES ('${dona}', now())`,
    service_metrics_collections: `INSERT INTO service_metrics_collections (tenant_id, iniciada_em, terminada_em, situacao) VALUES ('${dona}', now(), now(), 'ok')`,
  })[tabela]!;

beforeAll(async () => {
  await fabrica.iniciar();
  const banco = await fabrica.vazio();
  dono = await conectar(banco.urlDono);
  const anteriores = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0021).map((d) => d.name).sort();
  for (const m of anteriores) await dono.query(sql(m));
  await dono.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Um', 'um-0021', now()), ($2, 'Dois', 'dois-0021', now())`, [EMPRESA, OUTRA]);
  await dono.query(sql(M0021));
  painel = await conectar(banco.urlPainel);
}, 240_000);
afterAll(async () => {
  await painel?.end().catch(() => undefined);
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0021: tabelas dos números do atendimento', () => {
  it.each(TABELAS)('%s: a empresa grava e lê só o que é dela', async (tabela) => {
    await comoPainel(painel, () => painel.query(gravar(tabela, EMPRESA)), 'tenant', EMPRESA);
    await expect(comoPainel(painel, () => painel.query(gravar(tabela, OUTRA)), 'tenant', EMPRESA)).rejects.toMatchObject({ code: '42501' });
    const ver = async (t: string) => (await comoPainel(painel, () => painel.query(`SELECT 1 FROM ${tabela}`), 'tenant', t)).rowCount;
    expect([await ver(EMPRESA), await ver(OUTRA)]).toEqual([1, 0]);
  });

  it('o painel troca os números, não edita, e não apaga o registro das coletas', async () => {
    const tenta = (q: string) => comoPainel(painel, () => painel.query(q), 'tenant', EMPRESA);
    for (const t of TABELAS) await expect(tenta(`UPDATE ${t} SET tenant_id = tenant_id`)).rejects.toMatchObject({ code: '42501' });
    await expect(tenta('DELETE FROM service_metrics_collections')).rejects.toMatchObject({ code: '42501' });
    await tenta('DELETE FROM service_metrics_daily');
    await tenta('DELETE FROM service_metrics_now');
  });

  it('nenhuma coluna guarda contato, telefone, prévia, mensagem ou id de atendimento', async () => {
    const colunas = (await dono.query(`SELECT column_name FROM information_schema.columns WHERE table_name = ANY($1)`, [TABELAS])).rows.map((r) => r.column_name as string);
    expect(colunas.length).toBeGreaterThan(30);
    expect(colunas.filter((c) => /contact|contato|phone|telefone|preview|message|mensagem|texto|session/.test(c))).toEqual([]);
  });

  it('coleta com problema tem motivo; situação fora da lista é recusada', async () => {
    const com = (situacao: string, motivo: string | null) => dono.query('INSERT INTO service_metrics_collections (tenant_id, iniciada_em, terminada_em, situacao, motivo) VALUES ($1, now(), now(), $2, $3)', [EMPRESA, situacao, motivo]);
    await com('falhou', 'http_500');
    for (const [s, m] of [['falhou', null], ['ok', 'x'], ['outra', 'x']] as const) await expect(com(s, m)).rejects.toMatchObject({ code: '23514' });
  });
});
