// Migração 0017 (cartão e selos do catálogo, Frente D, PR D5, item I1, 21/12/2026): esquema e dados. O banco é montado pelo caminho do servidor
// (migrações na ordem, catálogo com a descrição que a 0008 gravou). Bancos DESCARTÁVEIS.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { cardsComoNa0010, DESCRICAO_COMO_NA_0008, objetivosComoNa0008, obrigatoriosComoNa0010 } from './catalogo-como-na-0008';

interface Perfil {
  chave: string;
  descricao: string;
  selos?: string[];
  objetivos?: unknown[];
  obrigatorios?: string[];
  cardsBase?: unknown[];
  [k: string]: unknown;
}
interface Seed {
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(): Perfil[];
  idFixo(nome: string): string;
}
type Linha = Record<string, any>;

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const ANTERIORES = [
  '0001_inicial',
  '0002_catalogo_e_cards_da_base',
  '0003_cards_dos_modelos_em_rascunho',
  '0004_horario_e_canais_da_empresa',
  '0005_perguntas_por_agente',
  '0006_faixas_do_provedor',
  '0007_perguntas_do_catalogo_no_servidor',
  '0008_catalogo_da_esteira_por_agente',
  '0009_financeiro_com_um_objetivo',
  '0010_respostas_pelo_id_da_opcao',
  '0011_obrigatorio_se_do_catalogo',
];
const M0017 = '0017_cartao_e_selos_do_catalogo';

// Cartão e selos da esteira por agente (esteira-por-agente.md, seção 3), copiados à mão: o teste não lê o seed, para pegar um erro em um dos dois.
const GESTOR = ['Fala com o gestor', 'Não atende clientes'];
const ESTEIRA: Record<string, { cartao: string; selos: string[] }> = {
  'catalogo-sdr': { cartao: 'Recebe quem chega interessado, faz as primeiras perguntas e passa para o seu time de vendas.', selos: ['Não fecha venda'] },
  'catalogo-vendedor': { cartao: 'Conversa com quem quer comprar, apresenta os produtos, responde dúvidas e objeções e manda o link de compra quando o cliente diz sim.', selos: ['Fecha a venda'] },
  'catalogo-recepcionista': { cartao: 'É o primeiro atendimento: entende o que a pessoa precisa e passa para o setor certo da sua empresa, com uma pergunta por vez.', selos: ['Encaminha, não resolve'] },
  'catalogo-financeiro': { cartao: 'Atende dúvidas de boleto, nota fiscal e comprovante, confirma quem é a pessoa antes de falar de valores e passa para a sua equipe o que precisa de decisão.', selos: ['Não negocia'] },
  'catalogo-suporte': { cartao: 'Ajuda quem está com dúvida ou problema no seu produto ou serviço, orienta o passo a passo da sua base e passa para um técnico o que não resolver.', selos: ['Primeiro atendimento técnico'] },
  'catalogo-customer-success': { cartao: 'Acompanha quem já é cliente: tira dúvidas de uso, ajuda na implantação, ouve a opinião do cliente e passa para a equipe o que for reclamação ou risco.', selos: ['Depois da venda'] },
  'catalogo-gestor': { cartao: 'Conversa com você, gestor. Mostra como está o atendimento agora, aponta filas, atendimentos parados e gargalos, e sugere o que fazer. Quem decide é você.', selos: GESTOR },
  'catalogo-gestor-relatorios': { cartao: 'Conversa com você, gestor, e entrega o relatório de um período: como foi o atendimento e o que os seus agentes de IA fizeram, com comparação e destaques. Quem decide é você.', selos: GESTOR },
};
const TENANT = '00000000-0000-4000-8000-0000000017a1';
const PESSOA = '00000000-0000-4000-8000-0000000017c1';
const AGENTE = '00000000-0000-4000-8000-000000001701';
const VERSAO = '00000000-0000-4000-8000-000000001720';
const SNAPSHOT = '00000000-0000-4000-8000-000000001730';
const REVISAO = '00000000-0000-4000-8000-000000001740';

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client;
let antes: Linha[];
let depois: Linha[];
let imutaveisAntes: Linha[];
let agenteAntes: Linha;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const linhaDe = (linhas: Linha[], chave: string): Linha => linhas.find((l) => l.id === idDe(chave))!;

async function perfis(c: pg.Client): Promise<Linha[]> {
  return (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;
}
async function imutaveis(c: pg.Client): Promise<Linha[]> {
  const v = (await c.query(`SELECT id, config, prompt_compilado, hash FROM agent_versions ORDER BY id`)).rows;
  const s = (await c.query(`SELECT id, config, prompt_compilado, hash FROM test_snapshots ORDER BY id`)).rows;
  const r = (await c.query(`SELECT id, config FROM draft_revisions ORDER BY id`)).rows;
  return [...v, ...s, ...r];
}

/** Um servidor até a 0011, com o catálogo como o servidor o tem: a descrição que a 0008 gravou e sem a coluna de selos. */
async function servidorNa0011(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES.slice(0, 8)) await c.query(sql(m));
  const antigos = seed.perfisDeProducao().map((p) => ({
    ...p,
    descricao: DESCRICAO_COMO_NA_0008[p.chave] ?? p.descricao,
    objetivos: objetivosComoNa0008(p.objetivos),
    cardsBase: cardsComoNa0010(p.cardsBase),
    obrigatorios: obrigatoriosComoNa0010(p.chave, p.obrigatorios!),
  }));
  await seed.inserirPerfis(c, antigos, { todasEmpresas: false });
  for (const m of ANTERIORES.slice(8)) await c.query(sql(m));
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  servidor = await servidorNa0011();

  // A Upp editou a descrição do Vendedor depois da 0008: a migração não a troca, mas os selos entram.
  await servidor.query(`UPDATE agent_profiles SET descricao = 'Texto que a Upp escreveu para o Vendedor.' WHERE id = $1`, [idDe('catalogo-vendedor')]);

  await servidor.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0017', now())`, [TENANT]);
  const rascunho = { identidade: { nome: 'Ana' }, objetivo: { id: 'qualificar', respostas: {} } };
  await servidor.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, 'SDR da conta', $4::jsonb, 'hash-antigo', $5, '2026-12-20T10:00:00Z')`,
    [AGENTE, TENANT, idDe('catalogo-sdr'), JSON.stringify(rascunho), PESSOA],
  );
  await servidor.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE, TENANT, JSON.stringify(rascunho), PESSOA],
  );
  await servidor.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES ($1, $2, $3, 'hash-t', $4::jsonb, 'prompt', '{}')`, [SNAPSHOT, AGENTE, TENANT, JSON.stringify(rascunho)]);
  await servidor.query(`INSERT INTO draft_revisions (id, agent_id, tenant_id, config, motivo, autor_id, autor_nome) VALUES ($1, $2, $3, $4::jsonb, 'edicao', $5, 'Autor')`, [REVISAO, AGENTE, TENANT, JSON.stringify(rascunho), PESSOA]);

  antes = await perfis(servidor);
  imutaveisAntes = await imutaveis(servidor);
  agenteAntes = (await servidor.query(`SELECT rascunho, rascunho_hash, atualizado_em FROM agents WHERE id = $1`, [AGENTE])).rows[0];
  await servidor.query(sql(M0017));
  depois = await perfis(servidor);
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0017 sobre o banco do servidor', () => {
  it('antes: o perfil não tem a coluna de selos e a descrição é a da 0008', () => {
    expect(antes[0]).not.toHaveProperty('selos');
    for (const chave of Object.keys(ESTEIRA)) {
      if (chave === 'catalogo-vendedor') continue;
      expect(linhaDe(antes, chave).descricao, chave).toBe(DESCRICAO_COMO_NA_0008[chave]);
    }
  });

  it('a coluna nasce lista vazia e não aceita nulo', async () => {
    const c = (await servidor.query(`SELECT data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'agent_profiles' AND column_name = 'selos'`)).rows[0];
    expect(c.data_type).toBe('jsonb');
    expect(c.is_nullable).toBe('NO');
    expect(c.column_default).toContain("'[]'");
  });

  it('os modelos da esteira ganham o Cartão e os selos, palavra por palavra', () => {
    for (const [chave, { cartao, selos }] of Object.entries(ESTEIRA)) {
      const l = linhaDe(depois, chave);
      if (chave !== 'catalogo-vendedor') expect(l.descricao, chave).toBe(cartao);
      expect(l.selos, chave).toEqual(selos);
    }
  });

  it('descrição que a Upp editou fica como está, mas os selos entram', () => {
    const l = linhaDe(depois, 'catalogo-vendedor');
    expect(l.descricao).toBe('Texto que a Upp escreveu para o Vendedor.');
    expect(l.selos).toEqual(['Fecha a venda']);
  });

  it('o SDR consultivo e os perfis de demonstração ficam como estavam, sem selos', () => {
    // Fora da esteira (sem Cartão): o SDR consultivo, que sai do catálogo, e os dois perfis de demonstração.
    const semCartao = seed.perfisDeProducao().filter((x) => !(x.chave in ESTEIRA));
    expect(semCartao).toHaveLength(3);
    for (const p of semCartao) {
      const antesDele = antes.find((l) => l.id === idDe(p.chave))!;
      const depoisDele = depois.find((l) => l.id === idDe(p.chave))!;
      expect(depoisDele.descricao, p.chave).toBe(antesDele.descricao);
      expect(depoisDele.selos, p.chave).toEqual([]);
      expect(depoisDele.atualizado_em, p.chave).toEqual(antesDele.atualizado_em);
    }
  });

  it('só descrição, selos e atualizado_em mudam nos perfis: objetivos, cards, obrigatórios, permissões e padrões ficam iguais', () => {
    for (const a of antes) {
      const d = depois.find((l) => l.id === a.id)!;
      const { descricao: _d, atualizado_em: _u, ...restoAntes } = a;
      const { descricao: _d2, atualizado_em: _u2, selos: _s, ...restoDepois } = d;
      expect(restoDepois, a.nome).toEqual(restoAntes);
    }
  });

  it('não toca agentes, versões publicadas, testes salvos nem revisões do rascunho', async () => {
    expect(await imutaveis(servidor)).toEqual(imutaveisAntes);
    expect((await servidor.query(`SELECT rascunho, rascunho_hash, atualizado_em FROM agents WHERE id = $1`, [AGENTE])).rows[0]).toEqual(agenteAntes);
  });

  it('rodar de novo não muda nada (nem atualizado_em)', async () => {
    const antesDe2 = await perfis(servidor);
    await servidor.query(sql(M0017));
    expect(await perfis(servidor)).toEqual(antesDe2);
  });

  it('em banco novo (migração antes do seed) o seed insere os perfis já com o Cartão e os selos', async () => {
    const novo = await conectar((await fabrica.vazio()).urlDono);
    abertos.push(novo);
    for (const m of [...ANTERIORES, M0017]) await novo.query(sql(m));
    expect((await novo.query(`SELECT count(*)::int AS n FROM agent_profiles`)).rows[0].n).toBe(0);
    await seed.inserirPerfis(novo, seed.perfisDeProducao(), { todasEmpresas: false });
    const linhas = await perfis(novo);
    for (const [chave, { cartao, selos }] of Object.entries(ESTEIRA)) {
      const l = linhaDe(linhas, chave);
      expect(l.descricao, chave).toBe(cartao);
      expect(l.selos, chave).toEqual(selos);
    }
  });
});
