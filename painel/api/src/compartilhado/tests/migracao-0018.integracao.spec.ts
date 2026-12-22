// Migração 0018 (DEV-361, P13): o livro `upp_role_grants` passa a aceitar o acesso de equipe (papel UPP), separado do de administrador.
// O que não pode acontecer: um administrador perder o acesso, ou a equipe valer como administrador em algum ponto do livro.
// Bancos DESCARTÁVEIS, com administradores gravados ANTES da migração.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type BancoTeste, comoPainel, conectar, FabricaDeBancos } from '../../modulos/acesso/tests/banco-descartavel';

const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const M0018 = '0018_acesso_de_equipe_upp';

type Papel = 'MASTER' | 'UPP';
type Acao = 'CONCEDER' | 'REVOGAR';
const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let b: BancoTeste;
let dono: pg.Client;
let painel: pg.Client;

const abrir = async (url: string) => {
  const c = await conectar(url);
  abertos.push(c);
  return c;
};
const gravar = (c: pg.Client, pessoa: string, acao: Acao, papel: string, responsavel: string | null, rotulo: string | null = acao === 'CONCEDER' ? `Nome ${pessoa}` : null) =>
  c.query(
    `INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo) VALUES ($1, $2, $3, $4, $5, 'Responsavel de teste', 'motivo de teste')`,
    [pessoa, rotulo, acao, papel, responsavel],
  );
/** Como a API grava: `painel_app`, escopo global, com responsável. */
const pelaApi = (pessoa: string, acao: Acao, papel: string, responsavel: string, rotulo?: string | null) =>
  comoPainel(painel, () => gravar(painel, pessoa, acao, papel, responsavel, rotulo));
const recusa = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    const erro = e as pg.DatabaseError;
    return erro.code === 'P0001' ? erro.message : String(erro.code);
  }
  return 'ACEITOU';
};
const livro = async () => (await dono.query('SELECT * FROM upp_role_grants ORDER BY ordem')).rows;
const masters = async () => (await dono.query('SELECT pessoa_id FROM upp_masters_vigentes_efetivos() ORDER BY 1')).rows.map((l) => l.pessoa_id as string);
const acessos = async () => (await dono.query('SELECT pessoa_id, papel FROM upp_acessos_vigentes_efetivos() ORDER BY 1')).rows.map((l) => `${l.pessoa_id}:${l.papel as Papel}`);

/** Banco como o do servidor antes da 0018: Paula e Quim administram, Rui já administrou e perdeu o acesso. */
async function antesDa0018(comAdministradores = true): Promise<void> {
  b = await fabrica.vazio();
  dono = await abrir(b.urlDono);
  for (const m of ['0001_inicial', '0002_catalogo_e_cards_da_base', '0003_cards_dos_modelos_em_rascunho', '0004_horario_e_canais_da_empresa', '0005_perguntas_por_agente', '0006_faixas_do_provedor', '0007_perguntas_do_catalogo_no_servidor', '0008_catalogo_da_esteira_por_agente', '0009_financeiro_com_um_objetivo']) await dono.query(sql(m));
  painel = await abrir(b.urlPainel);
  if (!comAdministradores) return;
  await gravar(dono, 'paula', 'CONCEDER', 'MASTER', null);
  await gravar(dono, 'quim', 'CONCEDER', 'MASTER', 'paula');
  await gravar(dono, 'rui', 'CONCEDER', 'MASTER', 'paula');
  await gravar(dono, 'rui', 'REVOGAR', 'MASTER', 'quim');
}
const comA0018 = async () => {
  await antesDa0018();
  await dono.query(sql(M0018));
};

beforeAll(async () => {
  await fabrica.iniciar();
}, 240_000);
beforeEach(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
});
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
}, 90_000);

describe('sobre um banco que já tem administradores', () => {
  it('nenhuma linha muda, os administradores são os mesmos e quem tinha perdido o acesso não volta', async () => {
    await antesDa0018();
    const antes = await livro();
    const mastersAntes = await masters();
    expect(mastersAntes).toEqual(['paula', 'quim']);
    await dono.query(sql(M0018));
    expect(await livro()).toEqual(antes);
    expect(await masters()).toEqual(mastersAntes);
    expect(await acessos()).toEqual(['paula:MASTER', 'quim:MASTER']);
  });

  it('administrador continua dando e tirando o acesso de administrador, com as mesmas recusas de antes', async () => {
    await comA0018();
    expect(await recusa(pelaApi('sara', 'CONCEDER', 'MASTER', 'paula'))).toBe('ACEITOU');
    expect(await recusa(pelaApi('sara', 'CONCEDER', 'MASTER', 'quim'))).toBe('MASTER_JA_CONCEDIDO');
    expect(await recusa(pelaApi('rui', 'REVOGAR', 'MASTER', 'paula'))).toBe('MASTER_NAO_CONCEDIDO');
    expect(await recusa(pelaApi('sara', 'REVOGAR', 'MASTER', 'quim'))).toBe('ACEITOU');
    expect(await recusa(pelaApi('quim', 'REVOGAR', 'MASTER', 'paula'))).toBe('ACEITOU');
    expect(await recusa(pelaApi('paula', 'REVOGAR', 'MASTER', 'paula'))).toBe('ULTIMO_MASTER');
    expect(await recusa(pelaApi('sara', 'CONCEDER', 'MASTER', 'rui'))).toBe('RESPONSAVEL_NAO_MASTER');
    expect(await masters()).toEqual(['paula']);
  });

  it('livro vazio (instalação nova): a primeira concessão é de administrador e nunca de equipe', async () => {
    await antesDa0018(false);
    await dono.query(sql(M0018));
    expect(await recusa(gravar(dono, 'eva', 'CONCEDER', 'UPP', null))).toBe('RESPONSAVEL_NAO_MASTER');
    expect(await recusa(gravar(dono, 'paula', 'CONCEDER', 'MASTER', null))).toBe('ACEITOU');
    expect(await masters()).toEqual(['paula']);
  });

  it('o livro continua imutável, e só o painel lê os acessos vigentes', async () => {
    await comA0018();
    await pelaApi('eva', 'CONCEDER', 'UPP', 'paula');
    expect(await recusa(dono.query(`UPDATE upp_role_grants SET papel = 'MASTER' WHERE pessoa_id = 'eva'`))).not.toBe('ACEITOU');
    expect(await recusa(dono.query(`DELETE FROM upp_role_grants WHERE pessoa_id = 'eva'`))).not.toBe('ACEITOU');
    expect((await comoPainel(painel, () => painel.query('SELECT count(*)::int AS n FROM upp_acessos_vigentes_efetivos()'))).rows[0].n).toBe(3);
    const motor = await abrir(b.urlMotor);
    expect(await recusa(motor.query('SELECT * FROM upp_acessos_vigentes_efetivos()'))).toBe('42501');
  });
});

describe('acesso de equipe no livro', () => {
  beforeEach(async () => {
    await comA0018();
    await pelaApi('eva', 'CONCEDER', 'UPP', 'paula');
  }, 60_000);

  it('quem tem o acesso de equipe aparece como UPP e não conta como administrador', async () => {
    expect(await acessos()).toEqual(['eva:UPP', 'paula:MASTER', 'quim:MASTER']);
    expect(await masters()).toEqual(['paula', 'quim']);
  });

  it('a equipe não grava nada no livro: nem para si, nem para outra pessoa, nem tirando o acesso de alguém', async () => {
    const antes = (await livro()).length;
    for (const [pessoa, acao, papel] of [
      ['eva', 'CONCEDER', 'MASTER'],
      ['fabio', 'CONCEDER', 'MASTER'],
      ['fabio', 'CONCEDER', 'UPP'],
      ['paula', 'REVOGAR', 'MASTER'],
      ['eva', 'REVOGAR', 'UPP'],
    ] as const) {
      expect(await recusa(pelaApi(pessoa, acao, papel, 'eva')), `${acao} ${papel} ${pessoa}`).toBe('RESPONSAVEL_NAO_MASTER');
    }
    expect(await livro()).toHaveLength(antes);
  });

  it('a pessoa tem um acesso só: trocar exige tirar o que ela tem', async () => {
    expect(await recusa(pelaApi('eva', 'CONCEDER', 'UPP', 'paula'))).toBe('EQUIPE_JA_CONCEDIDA');
    expect(await recusa(pelaApi('eva', 'CONCEDER', 'MASTER', 'paula'))).toBe('EQUIPE_JA_CONCEDIDA');
    expect(await recusa(pelaApi('quim', 'CONCEDER', 'UPP', 'paula'))).toBe('MASTER_JA_CONCEDIDO');
    expect(await recusa(pelaApi('eva', 'REVOGAR', 'MASTER', 'paula'))).toBe('MASTER_NAO_CONCEDIDO');
    expect(await recusa(pelaApi('quim', 'REVOGAR', 'UPP', 'paula'))).toBe('EQUIPE_NAO_CONCEDIDA');
    expect(await recusa(pelaApi('ninguem', 'REVOGAR', 'UPP', 'paula'))).toBe('EQUIPE_NAO_CONCEDIDA');
    expect(await acessos()).toEqual(['eva:UPP', 'paula:MASTER', 'quim:MASTER']);
    expect(await recusa(pelaApi('eva', 'REVOGAR', 'UPP', 'paula'))).toBe('ACEITOU');
    expect(await recusa(pelaApi('eva', 'CONCEDER', 'MASTER', 'paula'))).toBe('ACEITOU');
    expect(await masters()).toEqual(['eva', 'paula', 'quim']);
  });

  it('a equipe não segura a trava do último administrador, e tirar a equipe não esbarra nela', async () => {
    await pelaApi('quim', 'REVOGAR', 'MASTER', 'paula');
    expect(await recusa(pelaApi('paula', 'REVOGAR', 'MASTER', 'paula'))).toBe('ULTIMO_MASTER');
    expect(await recusa(pelaApi('eva', 'REVOGAR', 'UPP', 'paula'))).toBe('ACEITOU');
    expect(await acessos()).toEqual(['paula:MASTER']);
  });

  it('nome para exibição obrigatório também na equipe, e só existem os dois acessos', async () => {
    expect(await recusa(pelaApi('fabio', 'CONCEDER', 'UPP', 'paula', null))).toBe('23514');
    for (const papel of ['CLIENTE_GESTOR', 'UPP_SEM_ACESSO', 'upp', '']) expect(await recusa(pelaApi('fabio', 'CONCEDER', papel, 'paula')), papel).toBe('23514');
  });

  it('quebra de vidro: só dá o de administrador, inclusive a quem hoje é da equipe', async () => {
    const comVidro = async (papel: Papel, pessoa: string) => {
      await dono.query('BEGIN');
      await dono.query(`SELECT set_config('upp.quebra_de_vidro', 'sim', true), set_config('upp.quebra_de_vidro_operador', 'Operador de teste', true)`);
      const r = await recusa(gravar(dono, pessoa, 'CONCEDER', papel, null));
      await dono.query(r === 'ACEITOU' ? 'COMMIT' : 'ROLLBACK');
      return r;
    };
    expect(await comVidro('UPP', 'fabio')).toBe('RESPONSAVEL_NAO_MASTER');
    expect(await comVidro('MASTER', 'eva')).toBe('ACEITOU');
    expect(await masters()).toEqual(['eva', 'paula', 'quim']);
  });
});
