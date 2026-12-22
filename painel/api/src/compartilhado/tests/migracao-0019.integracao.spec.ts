// Migração 0019 (DEV-361, entrega 6): marca, no consumo, a pergunta de "Testar base" feita pela equipe Upp. Banco DESCARTÁVEL, migrações
// aplicadas na ordem, sobre um consumo que já existia.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoPainel, conectar, FabricaDeBancos } from '../../modulos/acesso/tests/banco-descartavel';

const M0019 = '0019_testar_base_pela_upp';
const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const EMPRESA = '00000000-0000-4000-8000-0000000019a1';
const OUTRA = '00000000-0000-4000-8000-0000000019a2';

const fabrica = new FabricaDeBancos();
let dono: pg.Client;
let painel: pg.Client;

const COLUNAS = 'tenant_id, modo, modelo, tokens_entrada, tokens_saida, chamadas_modelo, duracao_ms, status, origem';
const VALORES = `$1, 'TESTE', 'm', 1, 1, 1, 1, 'ok', 'teste_base'`;

beforeAll(async () => {
  await fabrica.iniciar();
  const banco = await fabrica.vazio();
  dono = await conectar(banco.urlDono);
  const anteriores = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0019).map((d) => d.name).sort();
  for (const m of anteriores) await dono.query(sql(m));
  await dono.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Um', 'um-0019', now()), ($2, 'Dois', 'dois-0019', now())`, [EMPRESA, OUTRA]);
  await dono.query(`INSERT INTO token_audits (id, ${COLUNAS}) VALUES (gen_random_uuid(), ${VALORES})`, [EMPRESA]);
  await dono.query(sql(M0019));
  painel = await conectar(banco.urlPainel);
}, 240_000);
afterAll(async () => {
  await painel?.end().catch(() => undefined);
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0019: Testar base pela Upp', () => {
  it('o consumo que já existia continua sendo do cliente, e a API anterior continua gravando sem a coluna', async () => {
    await comoPainel(painel, () => painel.query(`INSERT INTO token_audits (id, ${COLUNAS}) VALUES (gen_random_uuid(), ${VALORES})`, [EMPRESA]), 'tenant', EMPRESA);
    expect((await dono.query('SELECT da_upp FROM token_audits')).rows).toEqual([{ da_upp: false }, { da_upp: false }]);
    await expect(dono.query(`INSERT INTO token_audits (id, ${COLUNAS}, da_upp) VALUES (gen_random_uuid(), ${VALORES}, NULL)`, [EMPRESA])).rejects.toMatchObject({ code: '23502' });
  });

  it('o painel grava a marca na própria empresa, não vê a de outra e não altera depois', async () => {
    const gravar = (dona: string, escopo: string) =>
      comoPainel(painel, () => painel.query(`INSERT INTO token_audits (id, ${COLUNAS}, da_upp) VALUES (gen_random_uuid(), ${VALORES}, true)`, [dona]), 'tenant', escopo);
    await gravar(EMPRESA, EMPRESA);
    await expect(gravar(OUTRA, EMPRESA)).rejects.toMatchObject({ code: '42501' });
    expect((await comoPainel(painel, () => painel.query('SELECT 1 FROM token_audits WHERE da_upp'), 'tenant', OUTRA)).rowCount).toBe(0);
    await expect(comoPainel(painel, () => painel.query('UPDATE token_audits SET da_upp = false'), 'tenant', EMPRESA)).rejects.toMatchObject({ code: '42501' });
  });
});
