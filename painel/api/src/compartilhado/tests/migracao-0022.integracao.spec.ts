// Migração 0022 (exemplos dos objetivos do catálogo, DEV-364, 21/12/2026): só dados. O banco tem todas as migrações anteriores e o catálogo como
// o servidor o tem: objetivos sem nenhum exemplo. Bancos DESCARTÁVEIS.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { objetivosSemExemplos } from './catalogo-como-na-0008';

interface Objetivo {
  id: string;
  exemplos?: string[];
  [k: string]: unknown;
}
interface Perfil {
  chave: string;
  objetivos?: Objetivo[];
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
const M0022 = '0022_exemplos_dos_objetivos';
const ANTERIORES = readdirSync(pastaMigracoes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0022).map((d) => d.name).sort();

// Textos aprovados pelo João em 21/12, copiados à mão: o teste não lê o seed, para pegar um erro em um dos dois.
const APROVADOS: Record<string, Record<string, string[]>> = {
  'catalogo-sdr': {
    qualificar: ['Descobrir o que a pessoa procura e para quando precisa.', 'Passar o interessado para vendas com um resumo da conversa.'],
    'registrar-crm': ['Registrar no CRM o interesse e o prazo da pessoa.', 'Encaminhar para vendas com o card já criado.'],
  },
  'catalogo-vendedor': { vender: ['Entender a necessidade antes de indicar um produto.', 'Explicar as condições oficiais e o próximo passo da compra.'] },
  'catalogo-recepcionista': { triagem: ['Pedido de segunda via de boleto: encaminhar para o financeiro.', 'Problema com um produto comprado: encaminhar para o suporte.'] },
  'catalogo-financeiro': { 'segunda-via': ['Reunir os dados de quem pede a segunda via do boleto e passar para a equipe.', 'Receber um comprovante e encaminhar para conferência.'] },
  'catalogo-suporte': { resolver: ['Orientar passo a passo um cliente que não consegue acessar o sistema.', 'Chamar um técnico quando os passos não resolverem.'] },
  'catalogo-customer-success': { acompanhar: ['Tirar dúvidas de um cliente que acabou de contratar.', 'Registrar uma sugestão ou reclamação e avisar a equipe.'] },
  'catalogo-gestor-relatorios': { 'relatorio-agentes': ['Quantas conversas cada agente atendeu neste mês?', 'Qual agente mais transferiu para a equipe?'] },
};

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const linhaDe = (linhas: Linha[], chave: string): Linha => linhas.find((l) => l.id === idDe(chave))!;
const perfis = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;

async function servidorNaAnterior(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  await seed.inserirPerfis(c, seed.perfisDeProducao().map((p) => ({ ...p, objetivos: objetivosSemExemplos(p.objetivos) })), { todasEmpresas: false });
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0022 sobre o catálogo do servidor', () => {
  it('cada objetivo aprovado ganha os seus exemplos e nada mais muda; rodar de novo não muda nada', async () => {
    const c = await servidorNaAnterior();
    const antes = await perfis(c);
    expect(antes.flatMap((l) => (l.objetivos as Objetivo[]).flatMap((o) => o.exemplos ?? []))).toEqual([]);
    await c.query(sql(M0022));
    const depois = await perfis(c);
    for (const a of antes) {
      const d = depois.find((l) => l.id === a.id)!;
      const { objetivos: oa, atualizado_em: _a, ...restoAntes } = a;
      const { objetivos: od, atualizado_em: _d, ...restoDepois } = d;
      expect(restoDepois, a.nome).toEqual(restoAntes);
      const chave = Object.keys(APROVADOS).find((k) => idDe(k) === a.id);
      expect(od, a.nome).toEqual((oa as Objetivo[]).map((o) => ({ ...o, exemplos: (chave && APROVADOS[chave]![o.id]) || [] })));
      if (!chave) expect(d.atualizado_em, a.nome).toEqual(a.atualizado_em);
    }
    await c.query(sql(M0022));
    expect(await perfis(c)).toEqual(depois);
  }, 120_000);

  it('o que a Upp editou fica: exemplos próprios, objetivo retirado e modelo sem objetivos', async () => {
    const c = await servidorNaAnterior();
    const doSdr = linhaDe(await perfis(c), 'catalogo-sdr').objetivos as Objetivo[];
    const editado = doSdr.map((o) => (o.id === 'qualificar' ? { ...o, exemplos: ['Exemplo da Upp.'] } : o));
    await c.query(`UPDATE agent_profiles SET objetivos = $2::jsonb WHERE id = $1`, [idDe('catalogo-sdr'), JSON.stringify(editado)]);
    await c.query(`UPDATE agent_profiles SET objetivos = '[]'::jsonb WHERE id = $1`, [idDe('catalogo-vendedor')]);
    const { exemplos: _fora, ...semChave } = (linhaDe(await perfis(c), 'catalogo-suporte').objetivos as Objetivo[])[0]!;
    await c.query(`UPDATE agent_profiles SET objetivos = $2::jsonb WHERE id = $1`, [idDe('catalogo-suporte'), JSON.stringify([semChave])]);
    await c.query(sql(M0022));
    const linhas = await perfis(c);
    const sdr = linhaDe(linhas, 'catalogo-sdr').objetivos as Objetivo[];
    expect(sdr.map((o) => o.exemplos)).toEqual([['Exemplo da Upp.'], APROVADOS['catalogo-sdr']!['registrar-crm']]);
    expect(linhaDe(linhas, 'catalogo-vendedor').objetivos).toEqual([]);
    expect(linhaDe(linhas, 'catalogo-suporte').objetivos).toEqual([{ ...semChave, exemplos: APROVADOS['catalogo-suporte']!.resolver }]);
  }, 120_000);

  it('em banco novo o seed já traz os mesmos exemplos, só nos objetivos aprovados', () => {
    const doSeed = Object.fromEntries(
      seed.perfisDeProducao().flatMap((p) => {
        const com = (p.objetivos ?? []).filter((o) => (o.exemplos ?? []).length > 0);
        return com.length > 0 ? [[p.chave, Object.fromEntries(com.map((o) => [o.id, o.exemplos]))]] : [];
      }),
    );
    expect(doSeed).toEqual(APROVADOS);
  });
});
