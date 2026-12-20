// Migração 0005 (perguntas por agente, Frente P): o campo "Detalhes do objetivo" (`objetivo.descricao`) vai para o início das regras do cliente
// nos rascunhos e nos padrões dos perfis; `perguntasGuia` vira `perguntas`; as permissões acompanham. Versões publicadas são imutáveis e não
// podem mudar. Bancos DESCARTÁVEIS; as migrações são aplicadas na ordem, como o `prisma migrate deploy`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const M0005 = '0005_perguntas_por_agente';

const TENANT = '00000000-0000-4000-8000-0000000000a1';
const PERFIL = '00000000-0000-4000-8000-0000000000b1';
const PERFIL_SO_LEGADO = '00000000-0000-4000-8000-0000000000b2';
const PESSOA = '00000000-0000-4000-8000-0000000000c1';
const id = (n: number) => `00000000-0000-4000-8000-0000000000d${n}`;
const AGENTE = { comTexto: id(1), semTexto: id(2), espacos: id(3), cheio: id(4), semRegras: id(5), jaMigrado: id(6), comVersao: id(7) };
const VERSAO = id(8);

const regras = (n: number) => Array.from({ length: n }, (_, i) => `Regra ${i + 1}`);
const rascunho = (descricao: unknown, cliente: string[] | undefined) => ({
  identidade: { nome: 'A' },
  objetivo: { id: 'qualificar', descricao },
  ...(cliente ? { regras: { cliente, protegidas: ['x'] } } : {}),
  tom: { preset: 'formal' },
});

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let c: pg.Client;
let versaoAntes: { config: unknown; hash: string };

async function inserirAgente(agentId: string, nome: string, conteudo: unknown): Promise<void> {
  await c.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'hash-antigo', $6, now())`,
    [agentId, TENANT, PERFIL, nome, JSON.stringify(conteudo), PESSOA],
  );
}
const rascunhoDe = async (agentId: string) => (await c.query(`SELECT rascunho, rascunho_hash FROM agents WHERE id = $1`, [agentId])).rows[0] as { rascunho: Record<string, any>; rascunho_hash: string };
const perfil = async (perfilId: string) =>
  (await c.query(`SELECT padroes, objetivos, permissoes, limites FROM agent_profiles WHERE id = $1`, [perfilId])).rows[0] as Record<string, any>;

beforeAll(async () => {
  await fabrica.iniciar();
  c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ['0001_inicial', '0002_catalogo_e_cards_da_base', '0003_cards_dos_modelos_em_rascunho', '0004_horario_e_canais_da_empresa']) await c.query(sql(m));

  await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0005', now())`, [TENANT]);
  const perfilSql = `INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, objetivos, atualizado_em)
                     VALUES ($1, $2, 'atender', '[]', $3::jsonb, $4::jsonb, '{}', $5::jsonb, $6::jsonb, now())`;
  await c.query(perfilSql, [
    PERFIL,
    'Perfil com tudo',
    JSON.stringify(rascunho('Padrão do modelo', ['Do padrão'])),
    JSON.stringify({ 'objetivo.id': 'leitura', 'objetivo.descricao': 'edicao', 'tom.preset': 'edicao' }),
    JSON.stringify({ 'objetivo.descricao': 300, 'identidade.saudacao': 119 }),
    JSON.stringify([
      { id: 'qualificar', titulo: 'Qualificar', descricao: 'd', perguntasGuia: ['Qual o foco?', 'Quem atender?'], exemplos: ['e1'] },
      { id: 'sem-guia', titulo: 'Sem guia', descricao: 'd', exemplos: [] },
      { id: 'ja-novo', titulo: 'Já novo', descricao: 'd', perguntas: [{ id: 'p', texto: 'T?', tipo: 'sim_nao' }], exemplos: [] },
    ]),
  ]);
  // Perfil gravado antes de `objetivo.id` existir: só a chave antiga da permissão.
  await c.query(perfilSql, [PERFIL_SO_LEGADO, 'Perfil só com a chave antiga', JSON.stringify({ tom: { preset: 'formal' } }), JSON.stringify({ 'objetivo.descricao': 'leitura' }), '{}', '[]']);

  await inserirAgente(AGENTE.comTexto, 'Com texto', rascunho('  Qualificar quem pede orçamento.  ', ['Seja gentil.', 'Sem desconto.']));
  await inserirAgente(AGENTE.semTexto, 'Sem texto', rascunho('', ['Seja gentil.']));
  await inserirAgente(AGENTE.espacos, 'Só espaços', rascunho(' \n ', ['Seja gentil.']));
  await inserirAgente(AGENTE.cheio, 'Lista cheia', rascunho('Texto do objetivo.', regras(50)));
  await inserirAgente(AGENTE.semRegras, 'Sem regras', rascunho('Texto sem regras ainda.', undefined));
  await inserirAgente(AGENTE.jaMigrado, 'Já migrado', { identidade: { nome: 'A' }, objetivo: { id: null, respostas: { foco: 'x' } }, regras: { cliente: ['Seja gentil.'] } });
  await inserirAgente(AGENTE.comVersao, 'Com versão publicada', rascunho('Texto da versão publicada.', ['Regra antiga']));
  await c.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE.comVersao, TENANT, JSON.stringify(rascunho('Texto da versão publicada.', ['Regra antiga'])), PESSOA],
  );
  versaoAntes = (await c.query(`SELECT config, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0];

  await c.query(sql(M0005));
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0005 perguntas por agente', () => {
  it('rascunho com texto: o texto (sem os espaços das pontas) vira a primeira regra do cliente, as outras seguem, e objetivo.descricao some', async () => {
    const { rascunho: r } = await rascunhoDe(AGENTE.comTexto);
    expect(r.regras.cliente).toEqual(['Qualificar quem pede orçamento.', 'Seja gentil.', 'Sem desconto.']);
    expect(r.objetivo).toEqual({ id: 'qualificar' });
    // O resto do rascunho não muda.
    expect(r.regras.protegidas).toEqual(['x']);
    expect(r.tom).toEqual({ preset: 'formal' });
    expect(r.identidade).toEqual({ nome: 'A' });
  });

  it('sem texto ou só espaços: nada entra nas regras, a chave some', async () => {
    for (const agente of [AGENTE.semTexto, AGENTE.espacos]) {
      const { rascunho: r } = await rascunhoDe(agente);
      expect(r.regras.cliente).toEqual(['Seja gentil.']);
      expect(r.objetivo).toEqual({ id: 'qualificar' });
    }
  });

  it('lista com 50 regras (o máximo): o texto entra na primeira regra, a lista continua com 50', async () => {
    const { rascunho: r } = await rascunhoDe(AGENTE.cheio);
    expect(r.regras.cliente).toHaveLength(50);
    expect(r.regras.cliente[0]).toBe('Texto do objetivo.\nRegra 1');
    expect(r.regras.cliente[1]).toBe('Regra 2');
  });

  it('agente sem a lista de regras: ela passa a existir com o texto', async () => {
    const { rascunho: r } = await rascunhoDe(AGENTE.semRegras);
    expect(r.regras.cliente).toEqual(['Texto sem regras ainda.']);
  });

  it('rascunho que já está no formato novo não é tocado', async () => {
    const { rascunho: r } = await rascunhoDe(AGENTE.jaMigrado);
    expect(r).toEqual({ identidade: { nome: 'A' }, objetivo: { id: null, respostas: { foco: 'x' } }, regras: { cliente: ['Seja gentil.'] } });
  });

  it('rascunho_hash NÃO é recalculado (o SQL não reproduz o hash da aplicação)', async () => {
    expect((await rascunhoDe(AGENTE.comTexto)).rascunho_hash).toBe('hash-antigo');
  });

  it('versão publicada é imutável: continua exatamente como foi publicada, com o texto no lugar de antes', async () => {
    const depois = (await c.query(`SELECT config, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0];
    expect(depois).toEqual(versaoAntes);
    expect(depois.config.objetivo.descricao).toBe('Texto da versão publicada.');
    // E o rascunho do mesmo agente, esse sim, já tem o texto nas regras.
    expect((await rascunhoDe(AGENTE.comVersao)).rascunho.regras.cliente).toEqual(['Texto da versão publicada.', 'Regra antiga']);
  });

  it('padrões do perfil: o texto padrão vai para o início das regras do cliente do padrão', async () => {
    const p = await perfil(PERFIL);
    expect(p.padroes.objetivo).toEqual({ id: 'qualificar' });
    expect(p.padroes.regras.cliente).toEqual(['Padrão do modelo', 'Do padrão']);
  });

  it('perguntasGuia vira perguntas de texto curto (pergunta-1, pergunta-2…); objetivo sem guia e objetivo já novo ficam como estão', async () => {
    const [qualificar, semGuia, jaNovo] = (await perfil(PERFIL)).objetivos;
    expect(qualificar).toEqual({
      id: 'qualificar',
      titulo: 'Qualificar',
      descricao: 'd',
      exemplos: ['e1'],
      perguntas: [
        { id: 'pergunta-1', texto: 'Qual o foco?', tipo: 'texto' },
        { id: 'pergunta-2', texto: 'Quem atender?', tipo: 'texto' },
      ],
    });
    expect(semGuia).toEqual({ id: 'sem-guia', titulo: 'Sem guia', descricao: 'd', exemplos: [] });
    expect(jaNovo.perguntas).toEqual([{ id: 'p', texto: 'T?', tipo: 'sim_nao' }]);
  });

  it('permissões: a chave antiga sai e objetivo.respostas herda o nível de objetivo.id; os outros níveis não mudam', async () => {
    const { permissoes, limites } = await perfil(PERFIL);
    expect(permissoes).toEqual({ 'objetivo.id': 'leitura', 'objetivo.respostas': 'leitura', 'tom.preset': 'edicao' });
    expect(limites).toEqual({ 'identidade.saudacao': 119 });
  });

  it('perfil que só tinha a chave antiga: o nível dela vai para objetivo.id e objetivo.respostas', async () => {
    expect((await perfil(PERFIL_SO_LEGADO)).permissoes).toEqual({ 'objetivo.id': 'leitura', 'objetivo.respostas': 'leitura' });
  });

  it('nenhuma pergunta nova é criada pela migração (os textos PROPOSTA entram só pelo seed e pela tela do catálogo)', async () => {
    const todas = (await c.query(`SELECT objetivos FROM agent_profiles`)).rows.flatMap((r) => r.objetivos as { perguntas?: unknown[] }[]);
    expect(todas.flatMap((o) => o.perguntas ?? []).map((p) => (p as { id: string }).id).sort()).toEqual(['p', 'pergunta-1', 'pergunta-2']);
  });

  it('aplicada de novo, não muda nada', async () => {
    const antes = { ag: (await c.query(`SELECT id, rascunho FROM agents ORDER BY id`)).rows, perf: (await c.query(`SELECT id, padroes, objetivos, permissoes, limites FROM agent_profiles ORDER BY id`)).rows };
    await c.query('DROP FUNCTION pg_temp.mover_detalhes_do_objetivo(jsonb)'); // a função temporária vive na sessão
    await c.query(sql(M0005));
    const depois = { ag: (await c.query(`SELECT id, rascunho FROM agents ORDER BY id`)).rows, perf: (await c.query(`SELECT id, padroes, objetivos, permissoes, limites FROM agent_profiles ORDER BY id`)).rows };
    expect(depois).toEqual(antes);
  });
});
