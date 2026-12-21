// Migração 0013 (decisão do João, 21/12/2026): limite diário de páginas lidas por IA em cada empresa e páginas no registro de consumo.
// Bancos DESCARTÁVEIS, migrações aplicadas na ordem, sobre dados que já existiam.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, comoPainel, conectar } from '../../modulos/acesso/tests/banco-descartavel';

const M0013 = '0013_limite_da_leitura_por_ia';
const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const anteriores = () =>
  readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0013).map((d) => d.name).sort();

const EMPRESA = '00000000-0000-4000-8000-0000000013a1';
const OUTRA = '00000000-0000-4000-8000-0000000013a2';
const BASE = '00000000-0000-4000-8000-0000000013b1';
const ITEM = '00000000-0000-4000-8000-0000000013c1';

const fabrica = new FabricaDeBancos();
let dono: pg.Client;
let painel: pg.Client;

beforeAll(async () => {
  await fabrica.iniciar();
  const banco = await fabrica.vazio();
  dono = await conectar(banco.urlDono);
  for (const m of anteriores()) await dono.query(sql(m));
  await dono.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Um', 'um-0013', now()), ($2, 'Dois', 'dois-0013', now())`, [EMPRESA, OUTRA]);
  await dono.query('SET session_replication_role = replica'); // a base e o item não importam aqui
  await dono.query(
    `INSERT INTO vision_usages (tenant_id, base_id, item_id, modelo, midia, tokens_entrada, tokens_saida, duracao_ms) VALUES ($1, $2, $3, 'm', 'image/png', 1, 2, 3)`,
    [EMPRESA, BASE, ITEM],
  );
  await dono.query('SET session_replication_role = origin');
  await dono.query(sql(M0013));
  painel = await conectar(banco.urlPainel);
}, 240_000);
afterAll(async () => {
  await painel?.end().catch(() => undefined);
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});

const gravar = (tenant: string, paginas: number, escopo: string) =>
  comoPainel(painel, () => painel.query(`INSERT INTO vision_daily_pages (tenant_id, dia, paginas) VALUES ($1, '2026-12-21', $2)`, [tenant, paginas]), 'tenant', escopo);

describe('0013: limite da leitura por IA', () => {
  it('empresa que já existia e empresa nova começam com 100 páginas por dia; negativo é recusado', async () => {
    await dono.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES (gen_random_uuid(), 'Nova', 'nova-0013', now())`);
    const r = await dono.query('SELECT DISTINCT limite_paginas_visao AS limite FROM tenants');
    expect(r.rows).toEqual([{ limite: 100 }]);
    await expect(dono.query('UPDATE tenants SET limite_paginas_visao = -1 WHERE id = $1', [EMPRESA])).rejects.toMatchObject({ code: '23514' });
  });

  it('consumo antigo fica sem páginas (não se sabe quantas eram); zero é recusado', async () => {
    expect((await dono.query('SELECT paginas FROM vision_usages')).rows).toEqual([{ paginas: null }]);
    await expect(
      dono.query(`INSERT INTO vision_usages (tenant_id, base_id, item_id, modelo, midia, tokens_entrada, tokens_saida, duracao_ms, paginas) VALUES ($1, $2, $3, 'm', 'x', 1, 1, 1, 0)`, [EMPRESA, BASE, ITEM]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('a conta do dia é isolada por empresa e o painel não apaga', async () => {
    await gravar(EMPRESA, 7, EMPRESA);
    await expect(gravar(OUTRA, 1, EMPRESA)).rejects.toMatchObject({ code: '42501' });
    const vistas = await comoPainel(painel, () => painel.query('SELECT paginas FROM vision_daily_pages'), 'tenant', OUTRA);
    expect(vistas.rows).toEqual([]);
    const alteradas = await comoPainel(painel, () => painel.query('UPDATE vision_daily_pages SET paginas = 0'), 'tenant', OUTRA);
    expect(alteradas.rowCount).toBe(0);
    await expect(comoPainel(painel, () => painel.query('DELETE FROM vision_daily_pages'), 'tenant', EMPRESA)).rejects.toMatchObject({ code: '42501' });
    await expect(gravar(EMPRESA, 1, EMPRESA)).rejects.toMatchObject({ code: '23505' });
  });

  it('a empresa não muda o próprio limite nem pelo banco', async () => {
    const r = await comoPainel(painel, () => painel.query('UPDATE tenants SET limite_paginas_visao = 999 WHERE id = $1', [EMPRESA]), 'tenant', EMPRESA);
    expect(r.rowCount).toBe(0);
  });
});
