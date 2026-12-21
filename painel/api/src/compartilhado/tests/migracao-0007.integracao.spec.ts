// Migração 0007 (Frente C): o catálogo do servidor fica igual ao seed e às decisões do João de 20/12/2026. O servidor recebeu os perfis do
// catálogo pelo bootstrap antigo (perguntas-guia em texto), a 0005 converteu cada texto em pergunta `pergunta-N` e o bootstrap não atualiza
// linha que já existe. A 0007 troca as perguntas SÓ nos perfis em que elas ainda são as que a 0005 gerou, leva as respostas já gravadas para
// os ids novos e baixa o raciocínio padrão de SDR e Recepcionista / Triagem. Bancos DESCARTÁVEIS, migrações aplicadas na ordem.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

interface Pergunta {
  id: string;
  texto: string;
  tipo: string;
  instrucaoSim?: string;
  instrucaoNao?: string;
}
interface Objetivo {
  id: string;
  titulo: string;
  descricao: string;
  perguntas: Pergunta[];
  exemplos: string[];
}
interface Perfil {
  chave: string;
  nome: string;
  objetivos?: Objetivo[];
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
const M0007 = '0007_perguntas_do_catalogo_no_servidor';

/** As perguntas-guia que o bootstrap antigo gravou no servidor (seed de b40d133), por perfil e objetivo. */
const GUIAS: Record<string, Record<string, string[]>> = {
  'catalogo-financeiro': {
    'segunda-via': ['Quais documentos o contato costuma pedir?', 'Onde ficam as orientações oficiais de pagamento?'],
    comprovantes: ['Quem confere os comprovantes?'],
  },
  'catalogo-sdr': {
    qualificar: ['Que informações separam um interessado pronto para o comercial?', 'Quais regiões ou unidades a empresa atende?'],
    'registrar-crm': ['Em qual etapa do CRM o card deve nascer?'],
  },
  'catalogo-sdr-consultivo': {
    consultoria: ['Quais categorias de produto a empresa vende?', 'Que perguntas ajudam a entender a aplicação?'],
    'triagem-setores': ['Quais setores recebem atendimento?'],
  },
  'catalogo-recepcionista': { triagem: ['Quais setores recebem atendimento e o que cada um resolve?', 'O que conta como urgente?'] },
  'catalogo-vendedor': { vender: [] },
  'catalogo-customer-success': { acompanhar: [] },
  'catalogo-suporte': { resolver: [] },
  'catalogo-gestor': { resumir: [] },
};
const CATALOGO = Object.keys(GUIAS);
const NAO_TOCADOS = ['catalogo-customer-success', 'catalogo-suporte', 'catalogo-gestor'];
const COM_FAIXA = ['catalogo-sdr', 'catalogo-recepcionista'];

const PRECO: Pergunta = {
  id: 'passa-preco',
  texto: 'O agente pode passar preço?',
  tipo: 'sim_nao',
  instrucaoSim: 'Pode informar preço, mas só os que estiverem na base de conhecimento. Se o preço pedido não estiver lá, não invente: diga que a equipe comercial passa o valor e encaminhe o contato.',
  instrucaoNao: 'Não informe preço. Diga que a equipe comercial passa o valor e encaminhe o contato para ela. Nunca invente preço.',
};
const texto = (id: string, t: string): Pergunta => ({ id, texto: t, tipo: 'texto' });

/** O ANTES de cada perfil no servidor: o que a 0005 gerou a partir das perguntas-guia. */
const ANTES: Record<string, Record<string, Pergunta[]>> = Object.fromEntries(
  Object.entries(GUIAS).map(([chave, objs]) => [chave, Object.fromEntries(Object.entries(objs).map(([o, textos]) => [o, textos.map((t, i) => texto(`pergunta-${i + 1}`, t))]))]),
);
/** O DEPOIS de cada perfil (decisões do João de 20/12/2026). Customer Success, Suporte e Gestor de Atendimento ficam como estão. */
const DEPOIS: Record<string, Record<string, Pergunta[]>> = {
  'catalogo-financeiro': {
    'segunda-via': [texto('documentos-pedidos', 'Quais documentos o contato costuma pedir?'), texto('orientacoes-pagamento', 'Onde ficam as orientações oficiais de pagamento?')],
    comprovantes: [texto('quem-confere', 'Quem confere os comprovantes?')],
  },
  'catalogo-sdr': {
    qualificar: [texto('interessado-pronto', 'Que informações separam um interessado pronto para o comercial?'), PRECO],
    'registrar-crm': [PRECO],
  },
  'catalogo-sdr-consultivo': {
    consultoria: [texto('perguntas-aplicacao', 'Que perguntas ajudam a entender a aplicação?'), PRECO],
    'triagem-setores': [texto('setores-atendidos', 'Quais setores recebem atendimento?')],
  },
  'catalogo-recepcionista': {
    triagem: [texto('setores-e-assuntos', 'Quais setores recebem atendimento e o que cada um resolve?'), texto('o-que-e-urgente', 'O que conta como urgente?')],
  },
  'catalogo-vendedor': { vender: [PRECO] },
  'catalogo-customer-success': { acompanhar: [] },
  'catalogo-suporte': { resolver: [] },
  'catalogo-gestor': { resumir: [] },
};

const TENANT = '00000000-0000-4000-8000-0000000007a1';
const PESSOA = '00000000-0000-4000-8000-0000000007c1';
const id = (n: number) => `00000000-0000-4000-8000-0000000007${String(n).padStart(2, '0')}`;
const AGENTE = {
  sdrQualificar: id(1),
  sdrRegistrar: id(2),
  consultoria: id(3),
  triagemSetores: id(4),
  recepcionista: id(5),
  segundaVia: id(6),
  comprovantes: id(7),
  semObjetivo: id(8),
  outroPerfil: id(9),
  comVersao: id(10),
  jaComIdNovo: id(11),
};
const VERSAO = id(20);

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client; // como o servidor: bootstrap antigo + 0005 + 0006, padrões no gpt-6-luna médio, agentes com respostas `pergunta-N`
let editado: pg.Client; // igual, mas a Upp já mexeu nas perguntas de alguns perfis antes da 0007
let novo: pg.Client; // instalação nova desta versão (todas as migrações + bootstrap)
let antes: Linha[];
let agentesAntes: Linha[];
let editadoAntes: Linha[];
let editadoAgentesAntes: Linha[];
let versaoAntes: Linha;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const rascunho = (objetivoId: string | null, respostas: Record<string, string | boolean>) => ({
  identidade: { nome: 'A' },
  objetivo: { id: objetivoId, respostas },
  regras: { cliente: ['Seja gentil.'] },
  tom: { preset: 'formal' },
});

/** Tudo o que o bootstrap grava em cada perfil, menos as datas. */
async function catalogo(c: pg.Client): Promise<Linha[]> {
  const r = await c.query(
    `SELECT id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas,
            situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base, atualizado_em = criado_em AS sem_edicao
       FROM agent_profiles ORDER BY id`,
  );
  return r.rows;
}
const agentes = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT id, profile_id, nome, rascunho, rascunho_hash FROM agents ORDER BY id`)).rows;
const linhaDe = (linhas: Linha[], chave: string): Linha => linhas.find((l) => l.id === idDe(chave))!;
const perguntasDe = (linha: Linha): Record<string, Pergunta[]> => Object.fromEntries((linha.objetivos as Objetivo[]).map((o) => [o.id, o.perguntas]));
const respostasDe = (linhas: Linha[], agente: string) => linhas.find((l) => l.id === agente)!.rascunho.objetivo.respostas as Record<string, unknown>;

async function inserirAgente(c: pg.Client, agentId: string, chave: string, conteudo: unknown): Promise<void> {
  await c.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'hash-antigo', $6, now())`,
    [agentId, TENANT, idDe(chave), `Agente ${agentId.slice(-2)}`, JSON.stringify(conteudo), PESSOA],
  );
}
const definirIa = (c: pg.Client, chave: string, modelo: string, esforco: string) =>
  c.query(`UPDATE agent_profiles SET padroes = jsonb_set(jsonb_set(padroes, '{ia,modelo}', to_jsonb($2::text)), '{ia,esforco}', to_jsonb($3::text)) WHERE id = $1`, [idDe(chave), modelo, esforco]);
const definirObjetivos = (c: pg.Client, chave: string, objetivos: unknown) => c.query(`UPDATE agent_profiles SET objetivos = $2::jsonb WHERE id = $1`, [idDe(chave), JSON.stringify(objetivos)]);

/** O caminho do servidor: 0001 a 0004, o bootstrap antigo (perguntas-guia em texto), a 0005 e a 0006; depois a Upp pôs o gpt-6-luna médio como padrão. */
async function comoNoServidor(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ['0001_inicial', '0002_catalogo_e_cards_da_base', '0003_cards_dos_modelos_em_rascunho', '0004_horario_e_canais_da_empresa']) await c.query(sql(m));
  // O Financeiro tinha dois objetivos até a migração 0009 (QA de 21/12); o seed de hoje tem um só.
  const daEpoca = (p: Perfil): Objetivo[] =>
    p.chave === 'catalogo-financeiro' ? ['segunda-via', 'comprovantes'].map((id) => ({ ...(p.objetivos ?? [])[0]!, id })) : (p.objetivos ?? []);
  const antigos = seed.perfisDeProducao().map((p) => ({
    ...p,
    objetivos: daEpoca(p).map(({ perguntas: _novas, ...o }) => ({ ...o, perguntasGuia: GUIAS[p.chave]?.[o.id] ?? [] })),
  }));
  await seed.inserirPerfis(c, antigos, { todasEmpresas: false });
  await c.query(sql('0005_perguntas_por_agente'));
  await c.query(sql('0006_faixas_do_provedor'));
  for (const chave of [...COM_FAIXA, 'catalogo-financeiro']) await definirIa(c, chave, 'gpt-6-luna', 'medium');
  await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0007', now())`, [TENANT]);
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { aplicarCatalogoBase: base.aplicarCatalogoBase, inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  // --- servidor ---
  servidor = await comoNoServidor();
  await inserirAgente(servidor, AGENTE.sdrQualificar, 'catalogo-sdr', rascunho('qualificar', { 'pergunta-1': 'Tem CNPJ e orçamento', 'pergunta-2': 'Sul e Sudeste' }));
  await inserirAgente(servidor, AGENTE.sdrRegistrar, 'catalogo-sdr', rascunho('registrar-crm', { 'pergunta-1': 'Na etapa Novo' }));
  await inserirAgente(servidor, AGENTE.consultoria, 'catalogo-sdr-consultivo', rascunho('consultoria', { 'pergunta-1': 'Câmeras e alarmes', 'pergunta-2': 'Perguntar o local da instalação' }));
  await inserirAgente(servidor, AGENTE.triagemSetores, 'catalogo-sdr-consultivo', rascunho('triagem-setores', { 'pergunta-1': 'Financeiro e lojas' }));
  await inserirAgente(servidor, AGENTE.recepcionista, 'catalogo-recepcionista', rascunho('triagem', { 'pergunta-1': 'Vendas e suporte', 'pergunta-2': 'Sistema parado' }));
  await inserirAgente(servidor, AGENTE.segundaVia, 'catalogo-financeiro', rascunho('segunda-via', { 'pergunta-2': 'No site' }));
  await inserirAgente(servidor, AGENTE.comprovantes, 'catalogo-financeiro', rascunho('comprovantes', { 'pergunta-1': 'O financeiro' }));
  await inserirAgente(servidor, AGENTE.semObjetivo, 'catalogo-sdr', rascunho(null, {}));
  // Perfil fora da lista da 0007: mesmo com chave `pergunta-1`, o agente não é tocado.
  await inserirAgente(servidor, AGENTE.outroPerfil, 'atendimento-geral', rascunho('qualificar', { 'pergunta-1': 'Não é do catálogo' }));
  await inserirAgente(servidor, AGENTE.comVersao, 'catalogo-sdr', rascunho('qualificar', { 'pergunta-1': 'Resposta publicada' }));
  await inserirAgente(servidor, AGENTE.jaComIdNovo, 'catalogo-recepcionista', rascunho('triagem', { 'pergunta-1': 'Antiga', 'setores-e-assuntos': 'Já no id novo' }));
  await servidor.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE.comVersao, TENANT, JSON.stringify(rascunho('qualificar', { 'pergunta-1': 'Resposta publicada' })), PESSOA],
  );
  // O padrão do próprio perfil também pode ter respostas.
  await servidor.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{objetivo}', $2::jsonb) WHERE id = $1`, [
    idDe('catalogo-recepcionista'),
    JSON.stringify({ id: 'triagem', respostas: { 'pergunta-2': 'Padrão: sistema parado' } }),
  ]);
  antes = await catalogo(servidor);
  agentesAntes = await agentes(servidor);
  versaoAntes = (await servidor.query(`SELECT config, prompt_compilado, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0];
  await servidor.query(sql(M0007));

  // --- editado: a Upp já mexeu em perguntas antes da 0007 ---
  editado = await comoNoServidor();
  const objetivosDe = async (chave: string) => (await editado.query(`SELECT objetivos FROM agent_profiles WHERE id = $1`, [idDe(chave)])).rows[0].objetivos as Objetivo[];
  // SDR: mudou o TEXTO de uma pergunta e o id continuou `pergunta-2`.
  const sdr = await objetivosDe('catalogo-sdr');
  sdr[0].perguntas[1] = texto('pergunta-2', 'Quais cidades a empresa atende?');
  await definirObjetivos(editado, 'catalogo-sdr', sdr);
  // Recepcionista / Triagem: acrescentou uma pergunta; e o padrão da IA já é outro modelo.
  const recep = await objetivosDe('catalogo-recepcionista');
  recep[0].perguntas.push(texto('horario-de-atendimento', 'Qual é o horário de atendimento?'));
  await definirObjetivos(editado, 'catalogo-recepcionista', recep);
  await definirIa(editado, 'catalogo-recepcionista', 'gpt-6.2-sol', 'medium');
  // Vendedor: escreveu a própria pergunta.
  const vendedor = await objetivosDe('catalogo-vendedor');
  vendedor[0].perguntas = [texto('forma-de-pagamento', 'Quais formas de pagamento a empresa aceita?')];
  await definirObjetivos(editado, 'catalogo-vendedor', vendedor);
  // Financeiro: trocou só o id de uma pergunta.
  const financeiro = await objetivosDe('catalogo-financeiro');
  financeiro[1].perguntas[0] = texto('responsavel-comprovantes', 'Quem confere os comprovantes?');
  await definirObjetivos(editado, 'catalogo-financeiro', financeiro);
  // SDR consultivo: NÃO mexeu nas perguntas; mudou um título e criou um objetivo sem perguntas.
  const consultivo = await objetivosDe('catalogo-sdr-consultivo');
  consultivo[0].titulo = 'Título que a Upp escreveu';
  consultivo.push({ id: 'pos-venda', titulo: 'Acompanhar o pós-venda', descricao: 'Da Upp.', perguntas: [], exemplos: ['Exemplo da Upp'] });
  await definirObjetivos(editado, 'catalogo-sdr-consultivo', consultivo);
  await inserirAgente(editado, AGENTE.sdrQualificar, 'catalogo-sdr', rascunho('qualificar', { 'pergunta-1': 'Tem CNPJ e orçamento', 'pergunta-2': 'Curitiba' }));
  await inserirAgente(editado, AGENTE.comprovantes, 'catalogo-financeiro', rascunho('segunda-via', { 'pergunta-1': 'Boletos' }));
  await inserirAgente(editado, AGENTE.consultoria, 'catalogo-sdr-consultivo', rascunho('consultoria', { 'pergunta-2': 'Perguntar o local da instalação' }));
  editadoAntes = await catalogo(editado);
  editadoAgentesAntes = await agentes(editado);
  await editado.query(sql(M0007));

  // --- instalação nova ---
  novo = await conectar((await fabrica.novo()).urlDono);
  abertos.push(novo);
  await seed.aplicarCatalogoBase(novo, { apenasImplementadas: true });
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0007 sobre o banco do servidor (bootstrap antigo + 0005 + 0006)', () => {
  it('o cenário é o do servidor: antes da 0007 as perguntas são as que a 0005 gerou, com id pergunta-N', () => {
    for (const chave of CATALOGO) expect(perguntasDe(linhaDe(antes, chave)), chave).toEqual(ANTES[chave]);
    expect(perguntasDe(linhaDe(antes, 'catalogo-sdr')).qualificar.map((p) => p.id)).toEqual(['pergunta-1', 'pergunta-2']);
  });

  it('depois da 0007, cada perfil tem as perguntas das decisões de 20/12', async () => {
    const depois = await catalogo(servidor);
    for (const chave of CATALOGO) expect(perguntasDe(linhaDe(depois, chave)), chave).toEqual(DEPOIS[chave]);
  });

  it('SDR: saem as perguntas de regiões e de etapa do CRM; entra a de preço nos dois objetivos', async () => {
    const textos = Object.values(perguntasDe(linhaDe(await catalogo(servidor), 'catalogo-sdr'))).flat().map((p) => p.texto);
    expect(textos).not.toContain('Quais regiões ou unidades a empresa atende?');
    expect(textos).not.toContain('Em qual etapa do CRM o card deve nascer?');
    expect(textos).toEqual(['Que informações separam um interessado pronto para o comercial?', 'O agente pode passar preço?', 'O agente pode passar preço?']);
  });

  it('SDR consultivo: sai a pergunta de categorias de produto; entra a de preço', async () => {
    const perguntas = perguntasDe(linhaDe(await catalogo(servidor), 'catalogo-sdr-consultivo'));
    expect(perguntas.consultoria.map((p) => p.texto)).toEqual(['Que perguntas ajudam a entender a aplicação?', 'O agente pode passar preço?']);
    expect(perguntas['triagem-setores'].map((p) => p.id)).toEqual(['setores-atendidos']);
  });

  // O seed seguiu adiante (esteira por agente, 0008): a 0007 é comparada com as perguntas do seed de 20/12 (DEPOIS), congeladas aqui.
  it('Financeiro, SDR, SDR consultivo e Recepcionista / Triagem ficam com as perguntas do seed de 20/12', async () => {
    const depois = await catalogo(servidor);
    for (const chave of ['catalogo-financeiro', 'catalogo-sdr', 'catalogo-sdr-consultivo', 'catalogo-recepcionista']) {
      expect(perguntasDe(linhaDe(depois, chave)), chave).toEqual(DEPOIS[chave]);
    }
  });

  it('Vendedor: entra só a pergunta de preço, igual à do seed; as outras perguntas PROPOSTA não são gravadas', async () => {
    const vender = perguntasDe(linhaDe(await catalogo(servidor), 'catalogo-vendedor')).vender;
    expect(vender).toEqual([PRECO]);
  });

  it('Customer Success, Suporte e Gestor de Atendimento não são tocados (as perguntas PROPOSTA do seed não entram)', async () => {
    const depois = await catalogo(servidor);
    for (const chave of NAO_TOCADOS) {
      expect(linhaDe(depois, chave), chave).toEqual(linhaDe(antes, chave));
      expect(Object.values(perguntasDe(linhaDe(depois, chave))).flat(), chave).toEqual([]);
    }
  });

  it('faixa recomendada: SDR e Recepcionista / Triagem passam de gpt-6-luna médio para baixo; o Financeiro, com o mesmo padrão, não muda', async () => {
    const depois = await catalogo(servidor);
    for (const chave of COM_FAIXA) {
      expect(linhaDe(antes, chave).padroes.ia, chave).toMatchObject({ modelo: 'gpt-6-luna', esforco: 'medium' });
      expect(linhaDe(depois, chave).padroes.ia, chave).toEqual({ ...linhaDe(antes, chave).padroes.ia, esforco: 'low' });
    }
    expect(linhaDe(depois, 'catalogo-financeiro').padroes.ia).toMatchObject({ modelo: 'gpt-6-luna', esforco: 'medium' });
  });

  it('só mudam as perguntas, o raciocínio padrão dos 2 perfis e as respostas do padrão: situação no catálogo e todo o resto ficam como estavam', async () => {
    const depois = await catalogo(servidor);
    const semOQueMuda = (linhas: Linha[]) =>
      linhas.map((l) => ({
        ...l,
        objetivos: (l.objetivos as Objetivo[]).map((o) => ({ ...o, perguntas: null })),
        padroes: { ...l.padroes, ia: { ...l.padroes.ia, esforco: null }, objetivo: null },
      }));
    expect(depois).toHaveLength(antes.length);
    expect(semOQueMuda(depois)).toEqual(semOQueMuda(antes));
    expect(depois.map((l) => [l.id, l.situacao])).toEqual(antes.map((l) => [l.id, l.situacao]));
    // Os dois perfis que não são do catálogo de modelos ficam idênticos.
    for (const chave of ['atendimento-geral', 'pre-vendas']) expect(linhaDe(depois, chave), chave).toEqual(linhaDe(antes, chave));
  });

  it('aplicada de novo, não muda nada (perfis e agentes)', async () => {
    const perfis = await catalogo(servidor);
    const rascunhos = await agentes(servidor);
    await servidor.query(sql(M0007));
    expect(await catalogo(servidor)).toEqual(perfis);
    expect(await agentes(servidor)).toEqual(rascunhos);
  });
});

describe('0007: respostas já gravadas', () => {
  it('a resposta de pergunta que ficou vai para o id novo', async () => {
    const depois = await agentes(servidor);
    expect(respostasDe(depois, AGENTE.triagemSetores)).toEqual({ 'setores-atendidos': 'Financeiro e lojas' });
    expect(respostasDe(depois, AGENTE.recepcionista)).toEqual({ 'setores-e-assuntos': 'Vendas e suporte', 'o-que-e-urgente': 'Sistema parado' });
    expect(respostasDe(depois, AGENTE.segundaVia)).toEqual({ 'orientacoes-pagamento': 'No site' });
    expect(respostasDe(depois, AGENTE.comprovantes)).toEqual({ 'quem-confere': 'O financeiro' });
    expect(respostasDe(depois, AGENTE.comVersao)).toEqual({ 'interessado-pronto': 'Resposta publicada' });
  });

  it('a resposta de pergunta que saiu não é apagada: fica no rascunho, sem pergunta que a use', async () => {
    const depois = await agentes(servidor);
    expect(respostasDe(depois, AGENTE.sdrQualificar)).toEqual({ 'interessado-pronto': 'Tem CNPJ e orçamento', 'pergunta-2': 'Sul e Sudeste' });
    expect(respostasDe(depois, AGENTE.sdrRegistrar)).toEqual({ 'pergunta-1': 'Na etapa Novo' });
    expect(respostasDe(depois, AGENTE.consultoria)).toEqual({ 'pergunta-1': 'Câmeras e alarmes', 'perguntas-aplicacao': 'Perguntar o local da instalação' });
  });

  it('se o id novo já tem resposta, ela não é sobrescrita', async () => {
    expect(respostasDe(await agentes(servidor), AGENTE.jaComIdNovo)).toEqual({ 'pergunta-1': 'Antiga', 'setores-e-assuntos': 'Já no id novo' });
  });

  it('o resto do rascunho e o rascunho_hash não mudam; agente sem objetivo e agente de outro perfil ficam idênticos', async () => {
    const depois = await agentes(servidor);
    const semRespostas = (linhas: Linha[]) => linhas.map((l) => ({ ...l, rascunho: { ...l.rascunho, objetivo: { ...l.rascunho.objetivo, respostas: null } } }));
    expect(semRespostas(depois)).toEqual(semRespostas(agentesAntes));
    expect(depois.every((l) => l.rascunho_hash === 'hash-antigo')).toBe(true);
    for (const agente of [AGENTE.semObjetivo, AGENTE.outroPerfil]) {
      expect(depois.find((l) => l.id === agente)).toEqual(agentesAntes.find((l) => l.id === agente));
    }
  });

  it('a versão publicada (imutável) continua igual', async () => {
    expect((await servidor.query(`SELECT config, prompt_compilado, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0]).toEqual(versaoAntes);
  });

  it('as respostas do padrão do próprio perfil acompanham o id novo', async () => {
    expect(linhaDe(await catalogo(servidor), 'catalogo-recepcionista').padroes.objetivo).toEqual({ id: 'triagem', respostas: { 'o-que-e-urgente': 'Padrão: sistema parado' } });
  });
});

describe('0007 em perfil que a Upp já editou', () => {
  it('perfil com pergunta editada (texto, id, pergunta a mais ou pergunta própria) fica com os objetivos intactos', async () => {
    const depois = await catalogo(editado);
    for (const chave of ['catalogo-sdr', 'catalogo-recepcionista', 'catalogo-vendedor', 'catalogo-financeiro']) {
      expect(linhaDe(depois, chave).objetivos, chave).toEqual(linhaDe(editadoAntes, chave).objetivos);
    }
    // Recepcionista / Triagem com outro modelo e Vendedor e Financeiro: a linha inteira fica igual.
    for (const chave of ['catalogo-recepcionista', 'catalogo-vendedor', 'catalogo-financeiro']) expect(linhaDe(depois, chave), chave).toEqual(linhaDe(editadoAntes, chave));
  });

  it('os agentes de perfil que não foi alterado ficam com as respostas como estavam', async () => {
    const depois = await agentes(editado);
    for (const agente of [AGENTE.sdrQualificar, AGENTE.comprovantes]) expect(depois.find((l) => l.id === agente)).toEqual(editadoAgentesAntes.find((l) => l.id === agente));
  });

  it('perfil em que a Upp mudou só o título e criou um objetivo sem perguntas: as perguntas são trocadas e o que a Upp escreveu fica', async () => {
    const objetivos = linhaDe(await catalogo(editado), 'catalogo-sdr-consultivo').objetivos as Objetivo[];
    expect(objetivos.map((o) => o.id)).toEqual(['consultoria', 'triagem-setores', 'pos-venda']);
    expect(objetivos[0].titulo).toBe('Título que a Upp escreveu');
    expect(objetivos[0].perguntas).toEqual(DEPOIS['catalogo-sdr-consultivo'].consultoria);
    expect(objetivos[1].perguntas).toEqual(DEPOIS['catalogo-sdr-consultivo']['triagem-setores']);
    expect(objetivos[2]).toEqual({ id: 'pos-venda', titulo: 'Acompanhar o pós-venda', descricao: 'Da Upp.', perguntas: [], exemplos: ['Exemplo da Upp'] });
    expect(respostasDe(await agentes(editado), AGENTE.consultoria)).toEqual({ 'perguntas-aplicacao': 'Perguntar o local da instalação' });
  });

  it('a faixa não depende das perguntas: no SDR editado, o padrão gpt-6-luna médio passa a baixo; com outro modelo ou outro raciocínio, não muda', async () => {
    const depois = await catalogo(editado);
    expect(linhaDe(depois, 'catalogo-sdr').padroes.ia).toEqual({ ...linhaDe(editadoAntes, 'catalogo-sdr').padroes.ia, esforco: 'low' });
    expect(linhaDe(depois, 'catalogo-recepcionista').padroes.ia).toMatchObject({ modelo: 'gpt-6.2-sol', esforco: 'medium' });
    // Mesmo modelo, raciocínio que a Upp já escolheu: fica.
    await definirIa(editado, 'catalogo-sdr', 'gpt-6-luna', 'high');
    await editado.query(sql(M0007));
    expect(linhaDe(await catalogo(editado), 'catalogo-sdr').padroes.ia).toMatchObject({ modelo: 'gpt-6-luna', esforco: 'high' });
  });
});

describe('0007 em instalação nova', () => {
  it('o catálogo que o bootstrap grava hoje não é alterado', async () => {
    const catalogoNovo = await catalogo(novo);
    expect(catalogoNovo).toHaveLength(11);
    await novo.query(sql(M0007));
    expect(await catalogo(novo)).toEqual(catalogoNovo);
  });
});
