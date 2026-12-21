// Migração 0008 (esteira por agente, Ruda, 21/12/2026): o catálogo do servidor fica como a esteira. O servidor tem os perfis do catálogo
// gravados por um bootstrap antigo (o bootstrap não atualiza linha que já existe). A 0008 sobrescreve descrição, objetivos, cards,
// obrigatórios e situação dos 9 modelos com os do seed, trava e liga as ações do Customer Success e tira do catálogo os perfis de
// demonstração. Não toca os agentes. Bancos DESCARTÁVEIS, migrações aplicadas na ordem.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { cardsComoNa0010, DESCRICAO_COMO_NA_0008, objetivosComoNa0008, obrigatoriosComoNa0010 } from './catalogo-como-na-0008';

interface Perfil {
  chave: string;
  nome: string;
  descricao: string;
  situacaoCatalogo: string;
  objetivos?: unknown[];
  obrigatorios?: string[];
  cardsBase?: unknown[];
  habilidades: Record<string, string>;
  padroes: Record<string, any>;
}
interface Seed {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<unknown>;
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
];
const M0008 = '0008_catalogo_da_esteira_por_agente';

const TENANT = '00000000-0000-4000-8000-0000000008a1';
const PESSOA = '00000000-0000-4000-8000-0000000008c1';
const AGENTE = '00000000-0000-4000-8000-000000000801';
const VERSAO = '00000000-0000-4000-8000-000000000820';

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client;
let antes: Linha[];
let depois: Linha[];
let agenteAntes: Linha;
let versaoAntes: Linha;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const linhaDe = (linhas: Linha[], chave: string): Linha | undefined => linhas.find((l) => l.id === idDe(chave));
async function catalogo(c: pg.Client): Promise<Linha[]> {
  const r = await c.query(
    `SELECT id, nome, descricao, funcao, padroes, permissoes, habilidades, limites, todas_empresas, situacao_catalogo::text AS situacao,
            objetivos, obrigatorios, cards_base
       FROM agent_profiles ORDER BY id`,
  );
  return r.rows;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { aplicarCatalogoBase: base.aplicarCatalogoBase, inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  // --- servidor: migrações até a 0007 e o catálogo como estava antes da esteira (sem o Gestor de Relatórios) ---
  servidor = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(servidor);
  for (const m of ANTERIORES) await servidor.query(sql(m));
  const antigos = seed.perfisDeProducao()
    .filter((p) => p.chave !== 'catalogo-gestor-relatorios')
    .map((p) => ({
      ...p,
      descricao: `${p.descricao} (texto antigo)`,
      situacaoCatalogo: p.chave === 'catalogo-sdr-consultivo' || !p.chave.startsWith('catalogo-') ? 'PUBLICADO' : 'RASCUNHO',
      objetivos: (p.objetivos as Array<{ id: string }> | undefined)?.map((o) => ({ ...o, perguntas: [{ id: 'antiga', texto: 'Pergunta antiga?', tipo: 'texto' }] })),
      cardsBase: [],
      habilidades: Object.fromEntries(Object.keys(p.habilidades).map((h) => [h, 'edicao'])),
      padroes: { ...p.padroes, habilidades: { ativas: ['consultar_base'] } },
    }));
  await seed.inserirPerfis(servidor, antigos, { todasEmpresas: false });
  await servidor.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0008', now())`, [TENANT]);
  const rascunho = { identidade: { nome: 'A' }, objetivo: { id: 'qualificar', respostas: { antiga: 'Resposta antiga', 'passa-preco': true } } };
  await servidor.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, 'SDR da conta', $4::jsonb, 'hash-antigo', $5, now())`,
    [AGENTE, TENANT, idDe('catalogo-sdr'), JSON.stringify(rascunho), PESSOA],
  );
  await servidor.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE, TENANT, JSON.stringify(rascunho), PESSOA],
  );
  antes = await catalogo(servidor);
  agenteAntes = (await servidor.query(`SELECT rascunho, rascunho_hash FROM agents WHERE id = $1`, [AGENTE])).rows[0];
  versaoAntes = (await servidor.query(`SELECT config, prompt_compilado, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0];
  await servidor.query(sql(M0008));
  depois = await catalogo(servidor);
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0008 sobre o banco do servidor', () => {
  it('os 8 modelos que já existiam ficam com descrição, objetivos, cards, obrigatórios e situação do seed', () => {
    for (const p of seed.perfisDeProducao().filter((x) => x.chave.startsWith('catalogo-') && x.chave !== 'catalogo-gestor-relatorios')) {
      const l = linhaDe(depois, p.chave)!;
      // Neste ponto o servidor tem o texto que a 0008 gravou; o Cartão da esteira só chega com a 0017 (teste em migracao-0017.integracao.spec.ts).
      expect(l.descricao, p.chave).toBe(DESCRICAO_COMO_NA_0008[p.chave]);
      // O seed de hoje tem as opções com id (0010); a 0008 gravou o formato de antes. O Financeiro saiu da 0008 com dois objetivos de
      // perguntas iguais; o seed de hoje tem um só (QA de 21/12, migração 0009).
      const como0008 = objetivosComoNa0008(p.objetivos) as Array<{ perguntas: unknown[] }>;
      if (p.chave === 'catalogo-financeiro') {
        const objetivos = l.objetivos as Array<{ id: string; perguntas: unknown[] }>;
        expect(objetivos.map((o) => o.id)).toEqual(['segunda-via', 'comprovantes']);
        for (const o of objetivos) expect(o.perguntas).toEqual(como0008[0]!.perguntas);
      } else expect(l.objetivos, p.chave).toEqual(como0008);
      expect(l.cards_base, p.chave).toEqual(cardsComoNa0010(p.cardsBase));
      expect(l.obrigatorios, p.chave).toEqual(obrigatoriosComoNa0010(p.chave, p.obrigatorios!));
      expect(l.situacao, p.chave).toBe(p.situacaoCatalogo);
    }
    expect(linhaDe(depois, 'catalogo-sdr-consultivo')!.situacao).toBe('RASCUNHO');
    expect(linhaDe(depois, 'catalogo-vendedor')!.situacao).toBe('PUBLICADO');
  });

  it('nome, função, permissões, limites, padrões de IA e a disponibilidade para as empresas não mudam', () => {
    const fixo = (l: Linha) => ({ nome: l.nome, funcao: l.funcao, permissoes: l.permissoes, limites: l.limites, ia: l.padroes.ia, todas: l.todas_empresas });
    expect(depois.map(fixo)).toEqual(antes.map(fixo));
  });

  it('Customer Success: "Encerrar o atendimento" travada e as duas ações ligadas no padrão; os outros perfis não mudam as ações', () => {
    const cs = linhaDe(depois, 'catalogo-customer-success')!;
    expect(cs.habilidades.concluir_atendimento).toBe('leitura');
    expect(cs.padroes.habilidades.ativas).toEqual(['consultar_base', 'anotar_card', 'concluir_atendimento']);
    for (const l of depois.filter((x) => x.id !== idDe('catalogo-customer-success'))) {
      const a = antes.find((x) => x.id === l.id)!;
      expect([l.habilidades, l.padroes.habilidades]).toEqual([a.habilidades, a.padroes.habilidades]);
    }
  });

  it('Atendimento geral e Pré-vendas saem do catálogo do cliente', () => {
    for (const chave of ['atendimento-geral', 'pre-vendas']) {
      expect(linhaDe(antes, chave)!.situacao, chave).toBe('PUBLICADO');
      expect(linhaDe(depois, chave)!.situacao, chave).toBe('RASCUNHO');
    }
  });

  it('não toca os agentes nem as versões publicadas', async () => {
    expect((await servidor.query(`SELECT rascunho, rascunho_hash FROM agents WHERE id = $1`, [AGENTE])).rows[0]).toEqual(agenteAntes);
    expect((await servidor.query(`SELECT config, prompt_compilado, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0]).toEqual(versaoAntes);
  });

  // Antes do bootstrap: o bootstrap de hoje cria o Gestor de Relatórios com as opções com id (0010), e a 0008 o regravaria no formato
  // da época. No servidor a ordem foi 0008, bootstrap com o seed daquele dia, e só depois a 0010.
  it('aplicada de novo, não muda nada', async () => {
    const agora = await catalogo(servidor);
    await servidor.query(sql(M0008));
    expect(await catalogo(servidor)).toEqual(agora);
  });

  it('o bootstrap que roda depois cria o Gestor de Relatórios publicado, sem mexer no resto', async () => {
    expect(linhaDe(depois, 'catalogo-gestor-relatorios')).toBeUndefined();
    await seed.aplicarCatalogoBase(servidor, { apenasImplementadas: true });
    const comBootstrap = await catalogo(servidor);
    const gr = linhaDe(comBootstrap, 'catalogo-gestor-relatorios')!;
    expect(gr.nome).toBe('Gestor de Relatórios');
    expect(gr.situacao).toBe('PUBLICADO');
    expect(comBootstrap.filter((l) => l.id !== gr.id)).toEqual(depois);
  });
});
