// DEV-361, entrega 5 (P1, P4, P5 e P6, João, 21/12): a equipe Upp altera o rascunho, vincula bases, publica e restaura versão dos agentes de uma
// empresa. Os números dos cenários são os da seção 9 da especificação. `AppModule` inteiro, HTTP real, banco DESCARTÁVEL, duas empresas; MASTER e UPP
// são os de verdade (livro de concessões); provedor de demonstração, nenhuma chamada externa.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { AlterarConhecimentoUseCase } from '../../modulos/agentes/application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from '../../modulos/agentes/application/use-cases/alterar-rascunho.use-case';
import { PublicarAgenteUseCase } from '../../modulos/agentes/application/use-cases/publicar-agente.use-case';
import { RestaurarVersaoUseCase } from '../../modulos/agentes/application/use-cases/restaurar-versao.use-case';
import { HORARIO_DE_TESTE } from '../../modulos/agentes/tests/fixtures';
import { configBase } from '../../modulos/perfis/tests/fixtures';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { ContextoAcesso } from '../domain/contexto-acesso';

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' },
] as const;
/** Só a Upp vê e altera, em qualquer modelo. */
const CAMPO_OCULTO = 'ia.instrucoes';
const ROTAS = [['PATCH', '/draft'], ['PUT', '/knowledge'], ['POST', '/publish'], ['POST', '/versions/1/restore']] as const;
const SEGREDO = 'Segredo da Upp 4417';
type Rota = (typeof ROTAS)[number];

type Json = any;
interface Base { baseId: string; revisaoId: string }

let a: AppDescartavel;
let A: string;
let B: string;
let gestorA: string;
let gestorB: string;
let modelo: string;
/** Esconde a escolha do modelo de IA e parte de um que o provedor não tem mais. */
let modeloDeIaOculto: string;
let baseA: Base;
let baseB: Base;
let agente: string;

async function novaBase(tenantId: string, nome: string): Promise<Base> {
  const [baseId, revisaoId] = [randomUUID(), randomUUID()];
  await a.dono.query('INSERT INTO knowledge_bases (id, tenant_id, nome, atualizado_em) VALUES ($1,$2,$3,now())', [baseId, tenantId, nome]);
  await a.dono.query(`INSERT INTO knowledge_revisions (id, base_id, tenant_id, numero, modelo_embedding, autor_id) VALUES ($1,$2,$3,1,'demo-hash-v1',$4)`, [revisaoId, baseId, tenantId, randomUUID()]);
  await a.dono.query('UPDATE knowledge_bases SET revisao_atual_id = $1 WHERE id = $2', [revisaoId, baseId]);
  return { baseId, revisaoId };
}

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  [A, B] = a.clientes as [string, string];
  gestorA = cookieDeCliente(a, A, 'Gestora de A');
  gestorB = cookieDeCliente(a, B, 'Gestora de B');
  const master = cookieDaPessoa(a, PESSOAS[0].pessoaId);
  expect((await chamar(a, master, 'POST', '/upp-admins/team', { pessoaId: PESSOAS[1].pessoaId, pessoaRotulo: PESSOAS[1].nome, motivo: 'motivo de teste' })).status).toBe(201);
  const provedorId = randomUUID();
  await a.dono.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'Demonstração', 'demonstracao', true, $2::jsonb, now())`, [
    provedorId, JSON.stringify([{ id: 'demo', nome: 'Demonstração', raciocinio: false, esforcos: [], formatacao: true }]),
  ]);
  const c = configBase() as Json;
  const padroes = (modeloDeIa: string) => ({ ...c, habilidades: { ativas: [] }, formatacao: { ...c.formatacao, modelo: 'demo' }, ia: { ...c.ia, provedorId, modelo: modeloDeIa, esforco: null } });
  modelo = await inserirPerfil(a.dono, { nome: 'Modelo dos dois', tenantIds: [A, B], permissoes: { 'problemas.mensagem': 'leitura' }, padroes: padroes('demo') });
  modeloDeIaOculto = await inserirPerfil(a.dono, { nome: 'Modelo de IA oculto', tenantIds: [A], permissoes: { 'ia.modelo': 'oculto' }, padroes: padroes('saiu-do-ar') });
  [baseA, baseB] = [await novaBase(A, 'Base de A'), await novaBase(B, 'Base de B')];
  // Publicar o agente exige os dados da empresa publicados.
  const empresa = await ok(gestorA, 'GET', '/tenants/atual/empresa');
  await ok(gestorA, 'PATCH', '/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, razaoSocial: 'Empresa A Ltda', nomeFantasia: 'Empresa A', cnpj: '11222333000181' });
  await ok(gestorA, 'POST', '/tenants/atual/empresa/publish', { nota: 'Preparo do teste' });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);
beforeEach(async () => {
  agente = (await ok(gestorA, 'POST', '/agents', { perfilId: modelo, nome: `Ana ${randomUUID().slice(0, 6)}` })).id;
});

async function ok(cookie: string, metodo: Parameters<typeof chamar>[2], caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });
const corpoDa = ([, fim]: Rota, revisaoBase = 1): Record<string, unknown> => ({
  revisaoBase,
  ...(fim === '/draft' ? { patch: { 'identidade.saudacao': 'Oi! Aqui é a Upp.' } } : fim === '/knowledge' ? { vinculos: [] } : fim === '/publish' ? { nota: 'Nota' } : { confirmar: true }),
});
async function retrato(): Promise<unknown> {
  const r = await a.dono.query(
    `SELECT (SELECT coalesce(md5(string_agg(x::text, '|' ORDER BY x.id)), '') FROM agents x) AS agentes, (SELECT count(*)::int FROM draft_revisions) AS revisoes, (SELECT count(*)::int FROM agent_versions) AS versoes,
            (SELECT coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') FROM agent_knowledge_links x) AS vinculos`,
  );
  return r.rows[0];
}

describe.each(PESSOAS)('$papel', ({ papel, pessoaId, nome: nomeDaPessoa }) => {
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
  });
  const url = (fim = '', empresa = A) => `/tenants/${empresa}/agents/${agente}${fim}`;
  const ler = () => ok(upp, 'GET', url());
  const revisao = async (): Promise<number> => (await ler()).revisaoRascunho;
  const salvar = async (patch: Record<string, unknown>) => ok(upp, 'PATCH', url('/draft'), { patch, revisaoBase: await revisao() });
  const publicar = async (nota: string) => ok(upp, 'POST', url('/publish'), { nota, revisaoBase: await revisao() });
  /** O horário é obrigatório para publicar; `segredo` vai no campo que o cliente não vê. */
  const pronto = (segredo = 'Instrução interna um') => ({ 'horarios.faixas': HORARIO_DE_TESTE.faixas, [CAMPO_OCULTO]: { ativas: true, texto: segredo } });

  it('altera, vincula base, publica sem testar e restaura; o cliente só lê "Equipe Upp", e o registro guarda a pessoa (cenário 9)', async () => {
    const salvo = await salvar({ ...pronto(), 'identidade.saudacao': 'Oi! Versão um.' });
    expect(salvo).toMatchObject({ revisao: 2, alterado: true, config: { identidade: { saudacao: 'Oi! Versão um.' } } });
    expect(await publicar('Primeira pela Upp')).toMatchObject({ versao: { numero: 1, autorNome: 'Equipe Upp' } });
    expect(await ler()).toMatchObject({ status: 'PUBLICADO', versaoPublicada: { numero: 1 } });
    await salvar({ 'identidade.saudacao': 'Oi! Rascunho novo.' });
    const vinculado = await ok(upp, 'PUT', url('/knowledge'), { vinculos: [{ baseId: baseA.baseId }], revisaoBase: await revisao() });
    expect(vinculado.agente.conhecimento.vinculos).toMatchObject([baseA]);
    const restaurado = await ok(upp, 'POST', url('/versions/1/restore'), { confirmar: true, revisaoBase: await revisao() });
    expect(restaurado).toMatchObject({ config: { identidade: { saudacao: 'Oi! Versão um.' } }, conhecimento: { vinculos: [] }, camposNaoRestaurados: [], camposInternosNaoRestaurados: 0 });

    const lidas = [];
    for (const fim of ['', '/draft-revisions', '/versions', '/versions/1']) lidas.push(await ok(gestorA, 'GET', `/agents/${agente}${fim}`));
    expect(lidas[2].map((v: Json) => v.autorNome)).toEqual(['Equipe Upp']);
    expect(new Set(lidas[1].map((r: Json) => r.autorNome))).toEqual(new Set(['Equipe Upp', 'Gestora de A']));
    const autorId = (await a.dono.query<{ autor_id: string }>('SELECT autor_id FROM agent_versions WHERE agent_id = $1', [agente])).rows[0]!.autor_id;
    for (const segredo of [nomeDaPessoa, pessoaId, autorId]) expect(JSON.stringify(lidas), segredo).not.toContain(segredo);

    const registro = (await auditorias(a.dono, 'agente.')).filter((l) => l.entidade_id === agente).slice(1);
    expect(registro.map((l) => l.tipo)).toEqual(['agente.rascunho_alterado', 'agente.publicado', 'agente.rascunho_alterado', 'agente.conhecimento_alterado', 'agente.versao_restaurada']);
    for (const l of registro) expect(l, l.tipo).toMatchObject({ autor_nome: nomeDaPessoa, papel, tenant_id: A });
  });

  it('o detalhe e o resumo da versão dizem que a Upp pode editar e publicar; arquivado, não', async () => {
    await salvar(pronto());
    await publicar('Uma');
    expect((await ler()).permissoes).toEqual({ editar: true, publicar: true, arquivar: true, restaurar: false });
    const itens = async (cookie: string, base: string) => (await ok(cookie, 'GET', `${base}/versions/1`)).resumo.flatMap((e: Json) => e.itens) as Json[];
    const doResumo = await itens(upp, url());
    expect(doResumo.length).toBeGreaterThan(0);
    expect(doResumo.filter((i) => !i.editavel).map((i) => i.campo)).toEqual([]);
    expect((await itens(gestorA, `/agents/${agente}`)).map((i) => i.campo)).not.toContain(CAMPO_OCULTO);
    expect((await ok(upp, 'POST', url('/archive'))).permissoes).toEqual({ editar: false, publicar: false, arquivar: false, restaurar: true });
    for (const rota of ROTAS) expect(resumo(await chamar(a, upp, rota[0], url(rota[1]), corpoDa(rota, 2))), rota[1]).toEqual({ status: 409, codigo: 'AGENTE_ARQUIVADO' });
  });

  it('cenário 12: sem revisaoBase, as quatro dão 400 REVISAO_OBRIGATORIA; com ela antiga, 409 RASCUNHO_DESATUALIZADO', async () => {
    await salvar(pronto());
    await publicar('Uma');
    const antes = await retrato();
    for (const rota of ROTAS) {
      const { revisaoBase, ...sem } = corpoDa(rota);
      expect(resumo(await chamar(a, upp, rota[0], url(rota[1]), sem)), rota[1]).toEqual({ status: 400, codigo: 'REVISAO_OBRIGATORIA' });
      expect(resumo(await chamar(a, upp, rota[0], url(rota[1]), { ...sem, revisaoBase })), rota[1]).toEqual({ status: 409, codigo: 'RASCUNHO_DESATUALIZADO' });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 11: Upp e gestor salvam ao mesmo tempo com a mesma revisão: um grava, o outro recebe 409', async () => {
    const corpo = (saudacao: string) => ({ patch: { 'identidade.saudacao': saudacao }, revisaoBase: 1 });
    const rs = await Promise.all([chamar(a, upp, 'PATCH', url('/draft'), corpo('Oi! Da Upp.')), chamar(a, gestorA, 'PATCH', `/agents/${agente}/draft`, corpo('Oi! Da gestora.'))]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(rs.find((r) => r.status === 409)!.corpo.codigo).toBe('RASCUNHO_DESATUALIZADO');
    expect(await revisao()).toBe(2);
  });

  it('cenário 13: o campo oculto que a Upp altera não aparece para o cliente, nem no agente, nem nas versões, nem na comparação', async () => {
    await salvar(pronto());
    await publicar('Uma');
    await salvar({ ...pronto(SEGREDO), 'identidade.saudacao': 'Oi! Versão dois.' });
    await publicar('Duas');
    expect(JSON.stringify((await ler()).config)).toContain(SEGREDO);
    for (const fim of ['', '/versions/2', '/versions/compare?a=1&b=2', '/draft-revisions', '/validation']) {
      const texto = JSON.stringify(await ok(gestorA, 'GET', `/agents/${agente}${fim}`));
      expect(texto, fim).not.toContain(SEGREDO);
      expect(texto, fim).not.toContain(CAMPO_OCULTO);
    }
  });

  it('P5: a Upp restaura a versão inteira; o cliente, só o que pode editar', async () => {
    await salvar({ ...pronto(), 'problemas.mensagem': 'Falha um.' });
    await publicar('Uma');
    await salvar({ ...pronto(SEGREDO), 'problemas.mensagem': 'Falha dois.' });
    const doCliente = await ok(gestorA, 'POST', `/agents/${agente}/versions/1/restore`, { confirmar: true, revisaoBase: await revisao() });
    expect(doCliente).toMatchObject({ camposNaoRestaurados: [{ campo: 'problemas.mensagem', motivo: 'SOMENTE_LEITURA' }], camposInternosNaoRestaurados: 1 });
    expect((await ler()).config).toMatchObject({ problemas: { mensagem: 'Falha dois.' }, ia: { instrucoes: { texto: SEGREDO } } });
    await ok(upp, 'POST', url('/versions/1/restore'), { confirmar: true, revisaoBase: await revisao() });
    expect((await ler()).config).toMatchObject({ problemas: { mensagem: 'Falha um.' }, ia: { instrucoes: { texto: 'Instrução interna um' } } });
  });

  it('P5: o limite do modelo que baixou depois não corta o que a Upp restaura', async () => {
    await salvar(pronto('Instrução interna comprida'));
    await publicar('Uma');
    await salvar(pronto('Curta'));
    const limite = (n: number) => a.dono.query(`UPDATE agent_profiles SET limites = limites || jsonb_build_object('ia.instrucoes', $2::int) WHERE id = $1`, [modelo, n]);
    await limite(10);
    try {
      await ok(upp, 'POST', url('/versions/1/restore'), { confirmar: true, revisaoBase: await revisao() });
      expect((await ler()).config.ia.instrucoes.texto).toBe('Instrução interna comprida');
    } finally {
      await limite(90);
    }
  });

  it('a Upp não escapa dos limites do modelo, nem altera base pelo rascunho', async () => {
    const antes = await retrato();
    for (const patch of [{ 'identidade.nome': 'N'.repeat(21) }, { 'conhecimento.bases': [] }, { 'campo.inventado': 1 }, {}]) {
      expect(resumo(await chamar(a, upp, 'PATCH', url('/draft'), { patch, revisaoBase: 1 })), JSON.stringify(patch)).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('publicação bloqueada por um campo interno: a Upp vê qual é; o cliente só lê que é configuração interna', async () => {
    agente = (await ok(upp, 'POST', `/tenants/${A}/agents`, { perfilId: modeloDeIaOculto, nome: 'Bloqueado' })).id;
    await salvar(pronto());
    const antes = await retrato();
    const bloqueio = async (cookie: string, caminho: string) => {
      const r = await chamar(a, cookie, 'POST', caminho, { nota: 'Bloqueada', revisaoBase: 2 });
      expect(resumo(r)).toEqual({ status: 400, codigo: 'PUBLICACAO_BLOQUEADA' });
      return (r.corpo as Json).detalhes.pendencias as Json[];
    };
    expect((await bloqueio(upp, url('/publish'))).map((p) => p.campo)).toContain('ia.modelo');
    const doCliente = await bloqueio(gestorA, `/agents/${agente}/publish`);
    expect(doCliente.map((p) => p.codigo)).toContain('CONFIGURACAO_INTERNA');
    expect(JSON.stringify(doCliente)).not.toContain('ia.modelo');
    expect(await retrato()).toEqual(antes);
  });

  it('publicar de novo sem mudar nada dá 409 SEM_ALTERACOES; restaurar por cima de rascunho não publicado pede confirmação', async () => {
    await salvar(pronto());
    await publicar('Uma');
    expect(resumo(await chamar(a, upp, 'POST', url('/publish'), { nota: 'De novo', revisaoBase: await revisao() }))).toEqual({ status: 409, codigo: 'SEM_ALTERACOES' });
    await salvar({ 'identidade.saudacao': 'Oi! Não publicado.' });
    expect(resumo(await chamar(a, upp, 'POST', url('/versions/1/restore'), { revisaoBase: await revisao() }))).toEqual({ status: 409, codigo: 'CONFIRMACAO_NECESSARIA' });
  });

  it('com o acesso da empresa desligado, publicar é recusado com o texto para a Upp, e o rascunho segue editável', async () => {
    await salvar(pronto());
    await a.dono.query('UPDATE tenants SET acesso_habilitado = false WHERE id = $1', [A]);
    try {
      const r = await chamar(a, upp, 'POST', url('/publish'), { nota: 'Desligado', revisaoBase: await revisao() });
      expect({ ...resumo(r), mensagem: r.corpo.mensagem }).toEqual({
        status: 403, codigo: 'ACESSO_NAO_HABILITADO', mensagem: 'O acesso desta empresa está desligado. Um administrador da Upp precisa liberar na aba Acesso.',
      });
      expect((await salvar({ 'identidade.saudacao': 'Oi! Preparando.' })).alterado).toBe(true);
    } finally {
      await a.dono.query('UPDATE tenants SET acesso_habilitado = true WHERE id = $1', [A]);
    }
  });

  it('cenário 3: base de outra empresa não é vinculada, com ou sem a revisão, e nada é gravado', async () => {
    const antes = await retrato();
    for (const vinculo of [{ baseId: baseB.baseId }, baseB, { baseId: baseA.baseId, revisaoId: baseB.revisaoId }]) {
      const r = await chamar(a, upp, 'PUT', url('/knowledge'), { vinculos: [vinculo], revisaoBase: 1 });
      expect(resumo(r), JSON.stringify(vinculo)).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
      expect(JSON.stringify(r.corpo)).not.toContain('Base de B');
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenários 1 e 7: agente de A pela empresa B, empresa inexistente e a conta Upp dão 404; ids malformados não chegam ao banco', async () => {
    const antes = await retrato();
    for (const rota of ROTAS) {
      expect(resumo(await chamar(a, upp, rota[0], url(rota[1], B), corpoDa(rota))), rota[1]).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
      for (const empresa of [randomUUID(), a.upp]) expect(resumo(await chamar(a, upp, rota[0], url(rota[1], empresa), corpoDa(rota))), rota[1]).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO' });
      expect(resumo(await chamar(a, upp, rota[0], url(rota[1], 'nao-e-uuid'), corpoDa(rota))), rota[1]).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
      expect(resumo(await chamar(a, upp, rota[0], `/tenants/${A}/agents/nao-e-uuid${rota[1]}`, corpoDa(rota))), rota[1]).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
    }
    expect(resumo(await chamar(a, upp, 'POST', url('/versions/9/restore'), corpoDa(ROTAS[3])))).toEqual({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 8: caso de uso chamado sem fechar o contexto na empresa é recusado, e nada é gravado', async () => {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nomeDaPessoa, tenantId: a.upp, papel, requestId: 'teste-global' });
    const antes = await retrato();
    for (const chamada of [
      () => a.app.get(AlterarRascunhoUseCase).executar(ctx, agente, { patch: { 'identidade.nome': 'X' }, revisaoBase: 1 }),
      () => a.app.get(AlterarConhecimentoUseCase).executar(ctx, agente, { vinculos: [], revisaoBase: 1 }),
      () => a.app.get(PublicarAgenteUseCase).executar(ctx, agente, { nota: 'X', revisaoBase: 1 }),
      () => a.app.get(RestaurarVersaoUseCase).executar(ctx, agente, 1, { revisaoBase: 1 }),
    ]) await expect(chamada()).rejects.toMatchObject({ status: 403, codigo: 'ACESSO_NEGADO' });
    expect(await retrato()).toEqual(antes);
  });
});

it('cenários 4 e 5: conta Upp sem acesso e o cliente (na própria empresa e na outra) recebem 403, e nada é gravado', async () => {
  const antes = await retrato();
  for (const [quem, cookie] of Object.entries({ 'sem assinatura': cookieRestrito(a), 'sem concessão': cookieDaPessoa(a, 'pessoa-sem-concessao'), 'gestor de A': gestorA, 'gestor de B': gestorB })) {
    for (const rota of ROTAS) expect(resumo(await chamar(a, cookie, rota[0], `/tenants/${A}/agents/${agente}${rota[1]}`, corpoDa(rota))), `${quem}, ${rota[1]}`).toEqual({ status: 403, codigo: 'ACESSO_NEGADO' });
  }
  expect(await retrato()).toEqual(antes);
});
