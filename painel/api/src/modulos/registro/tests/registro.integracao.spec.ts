// DEV-361, entrega 7: o registro do que foi feito em cada empresa, só para a Upp (cenários 10, 15 e 22 da seção 9).
// `AppModule` inteiro, HTTP real, banco DESCARTÁVEL e duas empresas. Os cenários de acesso (1, 4, 5 e 7) das rotas do agente e da base também
// rodam em `upp-le-agentes.integracao.spec.ts`.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { simularLeitor } from '../../../compartilhado/tests/leitor-simulado';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, darAcessoDeEquipe, subirApp } from '../../acesso/tests/app-descartavel';
import { inserirPerfil } from '../../perfis/tests/perfil-no-banco';

type Json = any;
const MARINA = { pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' };
const UBIRATAN = { pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' };
const LEITOR = 'Leitor Fictício Barros';
const VENENO = { nota: 'CONTEUDO-SECRETO', prompt: 'CONTEUDO-SECRETO', telefone: '+5548999990000', token: 'TOKEN-SECRETO', chave: 'sk-ficticia-1234', de: 'CONTEUDO-SECRETO' };
const PROIBIDOS = ['CONTEUDO-SECRETO', '5548999990000', 'TOKEN-SECRETO', 'sk-ficticia-1234', 'RESUMO-SECRETO'];

let a: AppDescartavel;
let upp: Record<'MASTER' | 'UPP', string>;
interface Empresa { id: string; gestor: string; leitor: string; nomeGestor: string; agente: string; outroAgente: string; base: string; outraBase: string; item: string }
let A: Empresa;
let B: Empresa;

const pedir = (cookie: string, caminho: string) => chamar(a, cookie, 'GET', caminho);
async function ok(cookie: string, metodo: string, caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo as 'GET', caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}
/** Hora de cada linha lançada, sempre crescente: duas no mesmo milissegundo sairiam em ordem qualquer. */
let ultimaHora = 0;
const agora = () => new Date((ultimaHora = Math.max(Date.now(), ultimaHora + 1)));
async function lancar(tenantId: string | null, tipo: string, entidade: string, entidadeId: string, mudancas: unknown, criadoEm = agora(), autor = MARINA.nome, papel = 'MASTER') {
  await a.dono.query(
    `INSERT INTO audit_logs (id, tenant_id, autor_id, autor_nome, papel, tipo, entidade, entidade_id, resumo, mudancas, criado_em) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'RESUMO-SECRETO', $9, $10)`,
    [randomUUID(), tenantId, randomUUID(), autor, papel, tipo, entidade, entidadeId, JSON.stringify(mudancas), criadoEm],
  );
}
const url = {
  empresa: (e: Empresa) => `/tenants/${e.id}/empresa/registro`,
  agente: (e: Empresa, id = e.agente) => `/tenants/${e.id}/agents/${id}/registro`,
  base: (e: Empresa, id = e.base) => `/tenants/${e.id}/knowledge-bases/${id}/registro`,
};
const TRES = ['empresa', 'agente', 'base'] as const;

async function semear(id: string, marca: string): Promise<Empresa> {
  const nomeGestor = `Gestora ${marca}`;
  const gestor = cookieDeCliente(a, id, nomeGestor);
  const perfilId = await inserirPerfil(a.dono, { nome: `Modelo ${marca}`, tenantIds: [id] });
  const agente = await ok(gestor, 'POST', '/agents', { perfilId, nome: `Agente ${marca}` });
  const outro = await ok(gestor, 'POST', '/agents', { perfilId, nome: `Outro ${marca}` });
  const base = await ok(gestor, 'POST', '/knowledge-bases', { nome: `Base ${marca}`, tipo: 'FAQ' });
  const outraBase = await ok(gestor, 'POST', '/knowledge-bases', { nome: `Outra base ${marca}`, tipo: 'FAQ' });
  const faq = await ok(gestor, 'POST', `/knowledge-bases/${base.id}/items/faq`, { pergunta: 'CONTEUDO-SECRETO?', resposta: 'CONTEUDO-SECRETO.' });
  await ok(gestor, 'POST', `/knowledge-bases/${outraBase.id}/items/faq`, { pergunta: 'Outra?', resposta: 'Outra.' });
  return { id, gestor, leitor: cookieDeCliente(a, id, LEITOR), nomeGestor, agente: agente.id, outroAgente: outro.id, base: base.id, outraBase: outraBase.id, item: faq.item.id };
}

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: MARINA.pessoaId, rotulo: MARINA.nome }], quantidadeDeClientes: 2 });
  simularLeitor(a.app, LEITOR);
  await darAcessoDeEquipe(a, MARINA.pessoaId, UBIRATAN);
  upp = { MASTER: cookieDaPessoa(a, MARINA.pessoaId), UPP: cookieDaPessoa(a, UBIRATAN.pessoaId) };
  A = await semear(a.clientes[0]!, 'A');
  B = await semear(a.clientes[1]!, 'B');
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

const resumo = (itens: Json[]) => itens.map((l) => [l.origem, l.pessoa, l.acao]);

describe('dados da empresa (cenário 15)', () => {
  it('mostra quem editou, publicou, restaurou e descartou, com o nome da pessoa; o cliente continua lendo "Equipe Upp"', async () => {
    const rota = `/tenants/${A.id}/empresa`;
    const revisao = async () => (await ok(upp.UPP, 'GET', rota)).rascunho.revisao;
    const salvar = async (cookie: string, campos: object) => ok(cookie, 'PATCH', rota, { revisaoBase: await revisao(), ...campos });
    await ok(A.gestor, 'PATCH', '/tenants/atual/empresa', { revisaoBase: await revisao(), setor: 'CONTEUDO-SECRETO' });
    await salvar(upp.MASTER, { razaoSocial: 'Empresa Fictícia Ltda', nomeFantasia: 'Fictícia', cnpj: '11.222.333/0001-81' });
    await ok(upp.MASTER, 'POST', `${rota}/publish`, { nota: 'CONTEUDO-SECRETO', revisaoBase: await revisao() });
    await salvar(upp.UPP, { diferenciais: 'CONTEUDO-SECRETO' });
    await ok(upp.UPP, 'POST', `${rota}/discard`, { revisaoBase: await revisao() });
    await salvar(upp.UPP, { publicoAlvo: 'CONTEUDO-SECRETO' }); // sem diferença, restaurar não grava nada
    await ok(upp.UPP, 'POST', `${rota}/versions/1/restore`, { confirmar: true, revisaoBase: await revisao() });
    await ok(upp.MASTER, 'PATCH', `/tenants/${A.id}/dados`, { produtos: 'CONTEUDO-SECRETO' });
    // O que a mesma entidade guarda e NÃO entra no quadro, mais uma linha da outra empresa.
    await ok(upp.MASTER, 'PATCH', `/tenants/${A.id}/acesso`, { acessoHabilitado: true });
    for (const t of ['tenant.integracao_alterada', 'tenant.limite_visao_alterado', 'tenant.sessoes_encerradas', 'acesso.entrada', 'acesso.negado', 'empresa.publicada_x']) await lancar(A.id, t, 'tenant', A.id, VENENO);
    await lancar(B.id, 'empresa.publicada', 'tenant', B.id, { numero: 77 });
    await lancar(null, 'empresa.publicada', 'tenant', A.id, { numero: 78 });

    for (const cookie of Object.values(upp)) {
      const { itens, proximoCursor } = await ok(cookie, 'GET', url.empresa(A));
      expect(resumo(itens)).toEqual([
        ['UPP', MARINA.nome, 'Mudou o nome interno ou os produtos e serviços'],
        ['UPP', UBIRATAN.nome, 'Restaurou a versão 1 no rascunho'],
        ['UPP', UBIRATAN.nome, 'Editou o rascunho'],
        ['UPP', UBIRATAN.nome, 'Descartou o rascunho'],
        ['UPP', UBIRATAN.nome, 'Editou o rascunho'],
        ['UPP', MARINA.nome, 'Publicou a versão 1'],
        ['UPP', MARINA.nome, 'Editou o rascunho'],
        ['CLIENTE', A.nomeGestor, 'Editou o rascunho'],
      ]);
      expect(proximoCursor).toBeNull();
      expect(itens[6].campos.sort()).toEqual(['cnpj', 'nomeFantasia', 'razaoSocial']);
      expect(Date.now() - Date.parse(itens[0].quando)).toBeLessThan(120_000);
    }
    const doCliente = await ok(A.gestor, 'GET', '/tenants/atual/empresa/versions');
    expect(doCliente.itens[0].autorNome).toBe('Equipe Upp');
    expect(JSON.stringify(doCliente)).not.toContain(MARINA.nome);
  });
});

describe('agente (cenário 10)', () => {
  it('traz só o que é daquele agente e está na lista, sem conteúdo', async () => {
    await ok(A.gestor, 'POST', `/agents/${A.agente}/archive`);
    const agora = Date.now(); // horários distintos: no mesmo milissegundo, quem desempata é o id
    const em = (ms: number) => new Date(agora + ms);
    await lancar(A.id, 'agente.publicado', 'agent', A.agente, { versao: 4, ...VENENO }, em(1));
    await lancar(A.id, 'agente.conflito_confirmado', 'agent', A.agente, { versao: 4, quantidade: 1, ...VENENO }, em(2));
    await lancar(A.id, 'agente.checagem_nao_rodou', 'agent', A.agente, { versao: 4, motivo: 'TEMPO_ESGOTADO', ...VENENO }, em(3));
    await lancar(A.id, 'agente.alteracao_negada', 'agent', A.agente, { campos: ['ia.modelo', '+5548999990000'] }, em(4));
    for (const t of ['agente.webhook_gerado', 'agente.webhook_consultado', 'atendimento.concluido', 'agente.alerta_base']) await lancar(A.id, t, 'agent', A.agente, VENENO);
    await lancar(A.id, 'agente.publicado', 'agent', A.outroAgente, { versao: 91 });
    await lancar(B.id, 'agente.publicado', 'agent', A.agente, { versao: 92 });
    await lancar(A.id, 'agente.publicado', 'outra-entidade', A.agente, { versao: 93 });
    // O agente está arquivado: o registro continua abrindo.
    const { itens } = await ok(upp.UPP, 'GET', url.agente(A));
    expect(resumo(itens)).toEqual([
      ['UPP', MARINA.nome, 'Tentou mudar um campo bloqueado'],
      ['UPP', MARINA.nome, 'Checagem de conflito não rodou ao publicar a versão 4'],
      ['UPP', MARINA.nome, 'Confirmou o conflito de regras ao publicar a versão 4'],
      ['UPP', MARINA.nome, 'Publicou a versão 4'],
      ['CLIENTE', A.nomeGestor, 'Arquivou o agente'],
      ['CLIENTE', A.nomeGestor, 'Criou o agente'],
    ]);
    expect(itens[0].campos).toEqual(['ia.modelo']);
    expect(itens[1].versao).toBe(4);
  });
});

describe('base (cenário 22)', () => {
  it('junta o que é da base e o que é dos itens dela', async () => {
    await ok(A.gestor, 'POST', `/knowledge-bases/${A.base}/items/${A.item}/archive`);
    await ok(A.gestor, 'POST', `/knowledge-bases/${A.base}/archive`);
    await lancar(A.id, 'base.testada', 'knowledge_base', A.base, { revisaoId: 'x', ...VENENO }, agora(), UBIRATAN.nome, 'UPP');
    await lancar(A.id, 'conhecimento.item_lido_por_ia', 'knowledge_item', A.item, { baseId: A.base });
    await lancar(A.id, 'conhecimento.item_editado', 'knowledge_item', randomUUID(), { baseId: A.outraBase });
    await lancar(B.id, 'conhecimento.item_editado', 'knowledge_item', randomUUID(), { baseId: A.base });
    const { itens } = await ok(upp.MASTER, 'GET', url.base(A));
    expect(resumo(itens)).toEqual([
      ['UPP', UBIRATAN.nome, 'Testou a base'],
      ['CLIENTE', A.nomeGestor, 'Arquivou a base'],
      ['CLIENTE', A.nomeGestor, 'Arquivou um item'],
      ['CLIENTE', A.nomeGestor, 'Adicionou um item'],
      ['CLIENTE', A.nomeGestor, 'Criou a base'],
    ]);
  });
});

describe('as três rotas', () => {
  it('nada de conteúdo, telefone, chave, token, id de pessoa ou resumo sai na resposta', async () => {
    for (const q of TRES) {
      const { itens } = await ok(upp.MASTER, 'GET', url[q](A));
      expect(itens.length, q).toBeGreaterThan(3);
      const texto = JSON.stringify(itens);
      expect(PROIBIDOS.filter((p) => texto.includes(p)), q).toEqual([]);
      for (const l of itens) expect(Object.keys(l).sort()).toEqual(['acao', 'campos', 'id', 'origem', 'pessoa', 'quando', 'revisao', 'tipo', 'versao']);
    }
  });

  it('o cliente (gestor e leitor) e a conta Upp sem acesso recebem 403, na própria empresa e na outra', async () => {
    for (const cookie of [A.gestor, A.leitor, cookieRestrito(a), cookieDaPessoa(a, 'pessoa-sem-concessao')]) {
      for (const e of [A, B]) for (const q of TRES) expect((await pedir(cookie, url[q](e))).status, q).toBe(403);
    }
    expect((await pedir(A.gestor, '/tenants/atual/empresa/registro')).status).toBe(403);
    // Sem sessão, nem 403: 401.
    for (const q of TRES) expect((await chamar(a, undefined, 'GET', url[q](A))).status).toBe(401);
  });

  it('id de outra empresa, empresa inexistente, conta Upp e id malformado não abrem nada', async () => {
    const codigo = async (caminho: string) => {
      const r = await pedir(upp.MASTER, caminho);
      return [r.status, r.corpo.codigo];
    };
    expect(await codigo(url.agente(A, B.agente))).toEqual([404, 'AGENTE_NAO_ENCONTRADO']);
    expect(await codigo(url.agente(A, A.base))).toEqual([404, 'AGENTE_NAO_ENCONTRADO']);
    expect(await codigo(url.agente(A, 'nao-e-uuid'))).toEqual([404, 'AGENTE_NAO_ENCONTRADO']);
    expect(await codigo(url.base(A, B.base))).toEqual([404, 'BASE_NAO_ENCONTRADA']);
    expect(await codigo(url.base(A, 'nao-e-uuid'))).toEqual([404, 'NAO_ENCONTRADO']);
    for (const q of TRES) {
      for (const id of [randomUUID(), a.upp]) expect(await codigo(url[q]({ ...A, id })), q).toEqual([404, 'NAO_ENCONTRADO']);
      expect((await pedir(upp.MASTER, url[q]({ ...A, id: 'nao-e-uuid' }))).status).toBe(400);
    }
  });

  it('o filtro vem só do endereço: nada da consulta alarga o que aparece', async () => {
    for (const q of TRES) {
      const normal = await ok(upp.MASTER, 'GET', url[q](A));
      expect(await ok(upp.MASTER, 'GET', `${url[q](A)}?tenantId=${B.id}&tipo=tenant&entidade=tenant&entidadeId=${B.id}&baseId=${B.base}&usuarioId=${randomUUID()}`), q).toEqual(normal);
    }
  });

  it('pagina por cursor, do mais recente para o mais antigo, sem repetir nem pular, até com o mesmo horário; cursor ou limite ruim dá 400', async () => {
    const mesmoHorario = new Date('2026-01-10T12:00:00.123Z');
    for (let i = 1; i <= 7; i++) await lancar(B.id, 'agente.publicado', 'agent', B.agente, { versao: i }, i <= 4 ? mesmoHorario : new Date(mesmoHorario.getTime() + i * 1000));
    const inteiro = (await ok(upp.UPP, 'GET', url.agente(B))).itens;
    expect(inteiro).toHaveLength(8);
    const vistos: Json[] = [];
    let cursor: string | null = null;
    do {
      const p: Json = await ok(upp.UPP, 'GET', `${url.agente(B)}?limite=3${cursor ? `&cursor=${cursor}` : ''}`);
      expect(p.itens.length).toBeLessThanOrEqual(3);
      vistos.push(...p.itens);
      cursor = p.proximoCursor;
    } while (cursor && vistos.length < 20);
    expect(vistos).toEqual(inteiro);
    expect(vistos.map((l) => l.quando)).toEqual([...vistos.map((l) => l.quando)].sort().reverse());
    // Um cursor tirado de B, usado em A, continua mostrando só A.
    const deB = (await ok(upp.UPP, 'GET', `${url.agente(B)}?limite=1`)).proximoCursor;
    const emA = (await ok(upp.UPP, 'GET', `${url.agente(A)}?cursor=${deB}`)).itens as Json[];
    const idsDeA = new Set(((await ok(upp.UPP, 'GET', url.agente(A))).itens as Json[]).map((l) => l.id));
    expect(emA.every((l) => idsDeA.has(l.id))).toBe(true);
    for (const ruim of ['cursor=adulterado', 'limite=0', 'limite=201', 'limite=abc']) expect((await pedir(upp.UPP, `${url.agente(B)}?${ruim}`)).status, ruim).toBe(400);
  });

  it('ler o registro não grava nada na auditoria', async () => {
    const total = async () => (await a.dono.query('SELECT count(*)::int AS n FROM audit_logs')).rows[0].n;
    const antes = await total();
    for (const q of TRES) await ok(upp.UPP, 'GET', url[q](A));
    expect(await total()).toBe(antes);
  });
});
