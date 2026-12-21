// DEV-361, P13: dar e tirar o acesso de EQUIPE da Upp (papel UPP) por HTTP REAL composto: guard, casos de uso, livro `upp_role_grants`,
// auditoria, sessão e SSE, com o `AppModule` num banco DESCARTÁVEL. Cada teste usa pessoas próprias.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { atorDaEntrada } from '../domain/services/link-entrada';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, linhasDoLivro, subirApp } from './app-descartavel';

let a: AppDescartavel;
const PAULA = 'paula';
const motivo = 'motivo de teste ok';
const cookie = (pessoa: string, imsMs?: number) => cookieDaPessoa(a, pessoa, { imsMs });
const dar = (c: string | undefined, corpo: unknown) => chamar(a, c, 'POST', '/upp-admins/team', corpo);
const tirar = (c: string | undefined, corpo: unknown) => chamar(a, c, 'POST', '/upp-admins/team/revoke', corpo);
const papelDe = async (c: string) => (await chamar(a, c, 'GET', '/auth/sessao')).corpo.papel;
const novaPessoa = async (pessoaId: string, pessoaRotulo = `Nome ${pessoaId}`) => {
  expect((await dar(cookie(PAULA), { pessoaId, pessoaRotulo, motivo })).status).toBe(201);
  return cookie(pessoaId);
};

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PAULA, rotulo: 'Paula Admin' }, { pessoaId: 'quim', rotulo: 'Quim Admin' }], quantidadeDeClientes: 1 });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

describe('dar o acesso', () => {
  it('201: a pessoa entra como UPP, aparece no mesmo cadastro com o nome dado, e o livro e a auditoria registram quem deu', async () => {
    const r = await dar(cookie(PAULA), { pessoaId: 'eva', pessoaRotulo: 'Eva Equipe', motivo });
    expect(r).toMatchObject({ status: 201, corpo: { pessoaId: 'eva', pessoaRotulo: 'Eva Equipe', papel: 'UPP', concedidoPorNome: 'Paula Admin' } });
    expect(await papelDe(cookie('eva'))).toBe('UPP');
    expect((await linhasDoLivro(a.dono)).at(-1)).toMatchObject({ pessoa_id: 'eva', pessoa_rotulo: 'Eva Equipe', acao: 'CONCEDER', responsavel_pessoa_id: PAULA, responsavel: 'Paula Admin' });

    const lista = (await chamar(a, cookie(PAULA), 'GET', '/upp-admins')).corpo.itens ?? [];
    expect(lista.map((i) => `${i.pessoaId}:${i.papel}`)).toEqual(['paula:MASTER', 'quim:MASTER', 'eva:UPP']);
    expect(lista.at(-1)).toMatchObject({ pessoaRotulo: 'Eva Equipe', concedidoPorNome: 'Paula Admin', concedidoPorOperador: false });
    expect((await chamar(a, cookie(PAULA), 'GET', '/upp-admins/history')).corpo.itens?.[0]).toMatchObject({ acao: 'CONCEDER', papel: 'UPP', pessoaId: 'eva' });

    const [aud] = await auditorias(a.dono, 'acesso.equipe_');
    expect(aud).toMatchObject({ tipo: 'acesso.equipe_concedida', autor_id: atorDaEntrada(a.upp, PAULA), autor_nome: 'Paula Admin', papel: 'MASTER', tenant_id: a.upp, entidade: 'administrador_upp', entidade_id: 'eva' });
    expect(aud?.mudancas).toEqual({ pessoaId: 'eva', pessoaRotulo: 'Eva Equipe', motivo, autorPessoaId: PAULA, antes: { papel: null }, depois: { papel: 'UPP' }, resultado: 'sucesso' });
  });

  it('o nome para exibição é obrigatório e é ele que assina o que a pessoa faz, não o nome do link', async () => {
    for (const pessoaRotulo of [undefined, '', '   ', 'Jô', 'operador: Eva']) {
      expect((await dar(cookie(PAULA), { pessoaId: 'sem-nome', pessoaRotulo, motivo })).status, String(pessoaRotulo)).toBe(400);
    }
    const nina = await novaPessoa('nina', 'Nina Equipe');
    const r = await chamar(a, nina, 'PATCH', `/tenants/${a.clientes[0]}/empresa`, { revisaoBase: 0, setor: 'Moda' });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    const [linha] = await auditorias(a.dono, 'tenant.dados_alterados');
    expect(linha).toMatchObject({ autor_nome: 'Nina Equipe', papel: 'UPP', autor_id: atorDaEntrada(a.upp, 'nina') });
  });

  it('o corpo não escolhe o papel nem o responsável', async () => {
    for (const extra of [{ papel: 'MASTER' }, { papel: 'UPP' }, { responsavel: 'Outra Pessoa' }, { responsavelPessoaId: 'quim' }]) {
      expect((await dar(cookie(PAULA), { pessoaId: 'gil', pessoaRotulo: 'Gil Equipe', motivo, ...extra })).status, JSON.stringify(extra)).toBe(400);
    }
    expect(await papelDe(cookie('gil'))).toBe('UPP_SEM_ACESSO');
  });

  it('uma pessoa tem um acesso só: repetir ou trocar sem tirar antes dá 409, com a recusa na auditoria', async () => {
    await novaPessoa('hugo');
    const casos = [
      [await dar(cookie(PAULA), { pessoaId: 'hugo', pessoaRotulo: 'Hugo', motivo }), 'EQUIPE_JA_CONCEDIDA'],
      [await chamar(a, cookie(PAULA), 'POST', '/upp-admins', { pessoaId: 'hugo', pessoaRotulo: 'Hugo', motivo }), 'EQUIPE_JA_CONCEDIDA'],
      [await dar(cookie(PAULA), { pessoaId: 'quim', pessoaRotulo: 'Quim', motivo }), 'MASTER_JA_CONCEDIDO'],
      [await chamar(a, cookie(PAULA), 'POST', '/upp-admins/revoke', { pessoaId: 'hugo', motivo }), 'MASTER_NAO_CONCEDIDO'],
      [await tirar(cookie(PAULA), { pessoaId: 'quim', motivo }), 'EQUIPE_NAO_CONCEDIDA'],
    ] as const;
    for (const [r, codigo] of casos) expect(r).toMatchObject({ status: 409, corpo: { codigo } });
    expect(await papelDe(cookie('hugo'))).toBe('UPP');
    expect(await papelDe(cookie('quim'))).toBe('MASTER');
    const recusas = (await auditorias(a.dono, 'acesso.')).filter((l) => l.tipo.endsWith('_recusado') || l.tipo.endsWith('_recusada')).map((l) => [l.tipo, l.entidade_id, l.mudancas?.motivoRecusa, l.mudancas?.antes, l.mudancas?.depois]);
    const [equipe, administrador] = [{ papel: 'UPP' }, { papel: 'MASTER' }];
    expect(recusas).toEqual([
      ['acesso.equipe_recusada', 'hugo', 'EQUIPE_JA_CONCEDIDA', equipe, equipe],
      ['acesso.master_recusado', 'hugo', 'EQUIPE_JA_CONCEDIDA', equipe, equipe],
      ['acesso.equipe_recusada', 'quim', 'MASTER_JA_CONCEDIDO', administrador, administrador],
      // Quem não tem AQUELE acesso pode ter o outro: a trilha permanente diz o que a pessoa tem de verdade.
      ['acesso.master_recusado', 'hugo', 'MASTER_NAO_CONCEDIDO', equipe, equipe],
      ['acesso.equipe_recusada', 'quim', 'EQUIPE_NAO_CONCEDIDA', administrador, administrador],
    ]);
  });
});

describe('quem não é administrador não dá nem tira acesso', () => {
  it('a equipe não se promove, não promove ninguém e não tira o acesso de ninguém', async () => {
    const ivo = await novaPessoa('ivo');
    const antes = await linhasDoLivro(a.dono);
    for (const [caminho, corpo] of [
      ['/upp-admins', { pessoaId: 'ivo', pessoaRotulo: 'Ivo Admin', motivo }],
      ['/upp-admins', { pessoaId: 'outra', pessoaRotulo: 'Outra Pessoa', motivo }],
      ['/upp-admins/revoke', { pessoaId: 'quim', motivo }],
      ['/upp-admins/team', { pessoaId: 'outra', pessoaRotulo: 'Outra Pessoa', motivo }],
      ['/upp-admins/team/revoke', { pessoaId: 'ivo', motivo }],
    ] as const) {
      expect(await chamar(a, ivo, 'POST', caminho, corpo), `${caminho} ${corpo.pessoaId}`).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
    }
    for (const caminho of ['/upp-admins', '/upp-admins/history']) expect((await chamar(a, ivo, 'GET', caminho)).status).toBe(403);
    expect(await linhasDoLivro(a.dono)).toEqual(antes);
    expect(await papelDe(ivo)).toBe('UPP');
  });

  it('sem cookie 401; sessão sem assinatura, pessoa sem acesso e cliente 403', async () => {
    const corpo = { pessoaId: 'outra', pessoaRotulo: 'Outra Pessoa', motivo };
    expect((await dar(undefined, corpo)).status).toBe(401);
    for (const c of [cookieRestrito(a), cookie('ninguem'), cookieDeCliente(a, a.clientes[0] as string)]) {
      expect((await dar(c, corpo)).status).toBe(403);
      expect((await tirar(c, { pessoaId: PAULA, motivo })).status).toBe(403);
    }
  });
});

describe('tirar o acesso', () => {
  it('encerra a sessão aberta: a próxima chamada dá 401, a conexão em tempo real cai, e fica na auditoria', async () => {
    const lia = await novaPessoa('lia');
    const outra = await novaPessoa('mara');
    expect((await chamar(a, lia, 'GET', '/tenants')).status).toBe(200); // sessão aberta e em cache
    const abrirSse = (c: string) => fetch(`${a.base}/eventos`, { headers: { cookie: c, 'x-forwarded-for': '203.0.113.77' }, signal: AbortSignal.timeout(20_000) });
    const [daLia, daMara] = await Promise.all([abrirSse(lia), abrirSse(outra)]);
    expect(daLia.headers.get('content-type')).toContain('text/event-stream');
    const fim = (r: Response) => r.text().then(() => 'caiu', () => 'caiu');
    const caiu = { lia: fim(daLia), mara: fim(daMara) };

    expect((await tirar(cookie('quim'), { pessoaId: 'lia', motivo: 'saída da equipe' })).status).toBe(204);
    const espera = (ms: number) => new Promise((r) => setTimeout(() => r('aberta'), ms));
    expect(await Promise.race([caiu.lia, espera(5_000)])).toBe('caiu');
    expect(await Promise.race([caiu.mara, espera(300)])).toBe('aberta');

    for (const caminho of ['/tenants', '/auth/sessao']) expect((await chamar(a, lia, 'GET', caminho)).status, caminho).toBe(401);
    expect((await chamar(a, outra, 'GET', '/tenants')).status).toBe(200);
    // Link novo depois da folga do relógio: entra, mas sem acesso.
    expect(await papelDe(cookie('lia', Date.now() + 31_000))).toBe('UPP_SEM_ACESSO');

    const linha = (await auditorias(a.dono, 'acesso.equipe_revogada')).at(-1);
    expect(linha).toMatchObject({ autor_nome: 'Quim Admin', entidade_id: 'lia' });
    expect(linha?.mudancas).toEqual({ pessoaId: 'lia', motivo: 'saída da equipe', autorPessoaId: 'quim', antes: { papel: 'UPP' }, depois: { papel: null }, resultado: 'sucesso' });
  });

  it('tirar e dar de novo não ressuscita a sessão antiga', async () => {
    const velho = await novaPessoa('nilo');
    expect((await tirar(cookie(PAULA), { pessoaId: 'nilo', motivo })).status).toBe(204);
    await novaPessoa('nilo');
    expect((await chamar(a, velho, 'GET', '/tenants')).status).toBe(401);
    expect(await papelDe(cookie('nilo', Date.now() + 31_000))).toBe('UPP');
  });

  it('o limite de 3 por hora protege os administradores e não atrasa a saída de pessoas da equipe', async () => {
    for (const p of ['eq-1', 'eq-2', 'eq-3', 'eq-4']) await novaPessoa(p);
    for (const p of ['eq-1', 'eq-2', 'eq-3', 'eq-4']) expect((await tirar(cookie(PAULA), { pessoaId: p, motivo })).status, p).toBe(204);
    expect((await chamar(a, cookie(PAULA), 'POST', '/upp-admins/revoke', { pessoaId: 'quim', motivo })).status).toBe(204);
  });
});
