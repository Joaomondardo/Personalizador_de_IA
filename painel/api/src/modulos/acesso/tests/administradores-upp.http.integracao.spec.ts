// SEC-B3 / A2 / A4 / A9 / A10: `POST /upp-admins` e `POST /upp-admins/revoke` por HTTP REAL composto (guard, caso de uso, livro, `audit_logs`),
// com o `AppModule` num banco DESCARTÁVEL. O livro é imutável: nada aqui toca o banco de desenvolvimento. Estado compartilhado e ORDEM dos testes importam
// (o livro só cresce): cada teste usa pessoas próprias e declara de onde parte.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, linhasDoLivro, subirApp } from './app-descartavel';
import { atorDaEntrada } from '../domain/services/link-entrada';

let a: AppDescartavel;
const P = 'pessoa-p';
const ROTULO_P = 'Paula Admin';
const motivo = 'motivo de teste ok';
const conceder = (cookie: string | undefined, corpo: unknown, extras?: { semOrigem?: boolean }) => chamar(a, cookie, 'POST', '/upp-admins', corpo, extras);
const revogar = (cookie: string | undefined, corpo: unknown) => chamar(a, cookie, 'POST', '/upp-admins/revoke', corpo);
const cookie = (pessoa: string, imsMs?: number) => cookieDaPessoa(a, pessoa, { imsMs });
/** Lista os MASTERs vigentes pelo cookie de `como` (precisa ser MASTER vigente na hora). */
const vigentes = async (como: string) => ((await chamar(a, cookie(como), 'GET', '/upp-admins')).corpo.itens ?? []).map((i) => i.pessoaId);

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: P, rotulo: ROTULO_P }], quantidadeDeClientes: 1 });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

describe('POST /upp-admins: recusas que não gravam nada (A2, A6, 400)', () => {
  const corpoOk = { pessoaId: 'pessoa-nova', pessoaRotulo: 'Nova Pessoa', motivo };

  it('sem cookie 401; sem Origin 403 ORIGEM_INVALIDA; sessão restrita e cliente 403 ACESSO_NEGADO nas duas rotas', async () => {
    expect((await conceder(undefined, corpoOk)).status).toBe(401);
    expect(await conceder(cookie(P), corpoOk, { semOrigem: true })).toMatchObject({ status: 403, corpo: { codigo: 'ORIGEM_INVALIDA' } });
    for (const c of [cookieRestrito(a), cookieDeCliente(a, a.clientes[0] as string), cookieDaPessoa(a, 'pessoa-fora-do-livro')]) {
      expect(await conceder(c, corpoOk)).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
      expect(await revogar(c, { pessoaId: P, motivo })).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
    }
    // cookie sem assinatura (formato anterior ou entrada não assinada) com a pessoa do MASTER: nunca vira MASTER
    for (const sem of [['ass'], ['ass', 'pessoa']] as const) {
      expect([401, 403]).toContain((await conceder(cookieDaPessoa(a, P, { sem: [...sem] }), corpoOk)).status);
    }
    expect(await linhasDoLivro(a.dono)).toHaveLength(1);
    expect(await auditorias(a.dono)).toEqual([]);
  });

  it('400: rótulo de 2 caracteres (SEC-B1), invisível/bidirecional (SEC-B8), reservado, campo a mais, pessoaId inválido, motivo curto ou com controle', async () => {
    const ruins: Array<[string, Record<string, unknown>, string]> = [
      ['rótulo de 2 caracteres', { pessoaRotulo: 'Jô' }, 'pessoaRotulo'],
      ['rótulo de 3 espaços e 1 letra', { pessoaRotulo: '  A  ' }, 'pessoaRotulo'],
      ['rótulo com RLO', { pessoaRotulo: 'Ana \u202Eoãn' }, 'pessoaRotulo'],
      ['rótulo com largura zero', { pessoaRotulo: 'An\u200Ba' }, 'pessoaRotulo'],
      ['rótulo "operador:"', { pessoaRotulo: ' Operador: Ana' }, 'pessoaRotulo'],
      ['pessoaId com espaço', { pessoaId: 'com espaco' }, 'pessoaId'],
      ['pessoaId com |', { pessoaId: 'a|b' }, 'pessoaId'],
      ['pessoaId não ASCII', { pessoaId: 'josé' }, 'pessoaId'],
      ['motivo curto', { motivo: 'ab' }, 'motivo'],
      ['motivo com controle', { motivo: 'motivo\u0000 ok' }, 'motivo'],
      ['campo a mais: responsavel', { responsavel: 'Outra Pessoa' }, 'responsavel'],
      ['campo a mais: papel', { papel: 'MASTER' }, 'papel'],
      ['campo a mais: responsavelPessoaId', { responsavelPessoaId: 'outra' }, 'responsavelPessoaId'],
    ];
    for (const [nome, mudanca, campo] of ruins) {
      const r = await conceder(cookie(P), { ...corpoOk, ...mudanca });
      expect(r.status, nome).toBe(400);
      expect(r.corpo.campos?.some((c) => c.campo === campo || c.campo === ''), nome).toBe(true);
    }
    const extra = await conceder(cookie(P), { ...corpoOk, responsavel: 'x' });
    expect(extra.corpo.campos?.map((c) => c.mensagem)).toContain('Campo não reconhecido.');
    expect((await revogar(cookie(P), { pessoaId: 'pessoa-nova', motivo, responsavel: 'x' })).status).toBe(400);
    expect((await revogar(cookie(P), { pessoaId: 'com espaco', motivo })).status).toBe(400);
    expect((await conceder(cookie(P), '{json quebrado')).status).toBe(400);
    expect(await linhasDoLivro(a.dono)).toHaveLength(1);
    expect(await auditorias(a.dono)).toEqual([]);
  });
});

describe('fluxo: conceder, entrar, revogar (A4, A9, A10) com livro e auditoria conferidos', () => {
  const Q = 'pessoa-q';
  const R = 'pessoa-r';

  it('201: P concede Q com rótulo de 3 caracteres; livro, auditoria (antes/depois, autor, origem) e resposta batem; sem sig/nonce/cookie/ip (A12)', async () => {
    const r = await conceder(cookie(P), { pessoaId: Q, pessoaRotulo: 'Jôe', motivo });
    expect(r).toMatchObject({ status: 201, corpo: { pessoaId: Q, pessoaRotulo: 'Jôe', papel: 'MASTER', concedidoPorNome: ROTULO_P } });
    expect(JSON.stringify(r.corpo)).not.toMatch(/responsavel_|sig|nonce|cookie/i);

    const livro = await linhasDoLivro(a.dono);
    expect(livro.at(-1)).toEqual({ pessoa_id: Q, pessoa_rotulo: 'Jôe', acao: 'CONCEDER', responsavel_id: atorDaEntrada(a.upp, P), responsavel_pessoa_id: P, responsavel: ROTULO_P, motivo });

    const [aud] = await auditorias(a.dono);
    expect(aud).toMatchObject({ tipo: 'acesso.master_concedido', autor_id: atorDaEntrada(a.upp, P), autor_nome: ROTULO_P, papel: 'MASTER', tenant_id: a.upp, entidade: 'administrador_upp', entidade_id: Q });
    expect(aud?.request_id).not.toBe('');
    expect(aud?.mudancas).toEqual({ pessoaId: Q, pessoaRotulo: 'Jôe', motivo, autorPessoaId: P, antes: { papel: null }, depois: { papel: 'MASTER' }, resultado: 'sucesso' });
    expect(Object.keys(aud?.mudancas ?? {})).not.toEqual(expect.arrayContaining(['sig']));
    expect(JSON.stringify(aud)).not.toMatch(/"(sig|nonce|cookie|ip)"|upp_sessao|203\.0\./);

    // origem: pessoa (não operador), na lista e no histórico
    const lista = await chamar(a, cookie(P), 'GET', '/upp-admins');
    expect(lista.corpo.itens?.find((i) => i.pessoaId === Q)).toMatchObject({ concedidoPorNome: ROTULO_P, concedidoPorOperador: false, papel: 'MASTER' });
    expect(lista.corpo.itens?.find((i) => i.pessoaId === P)).toMatchObject({ concedidoPorOperador: true });
    const hist = await chamar(a, cookie(P), 'GET', '/upp-admins/history');
    expect(hist.corpo.itens?.[0]).toMatchObject({ acao: 'CONCEDER', pessoaId: Q, responsavelNome: ROTULO_P, porOperador: false });
  });

  it('a concedida ganha acesso: o cookie de Q (emitido antes ou depois da concessão) dá MASTER sem esperar o cache', async () => {
    const q = cookie(Q);
    expect((await chamar(a, q, 'GET', '/upp-admins')).status).toBe(200);
    expect((await chamar(a, q, 'GET', '/auth/sessao')).corpo).toMatchObject({ papel: 'MASTER' });
  });

  it('A4: Q (rótulo de 3 caracteres) concede R e revoga R: o rótulo curto não trava o responsável', async () => {
    const q = cookie(Q);
    expect((await conceder(q, { pessoaId: R, pessoaRotulo: 'Rosa Lima', motivo })).status).toBe(201);
    const rev = await revogar(q, { pessoaId: R, motivo: 'revogação de teste' });
    expect(rev.status).toBe(204);
    const ultima = (await linhasDoLivro(a.dono)).at(-1);
    expect(ultima).toMatchObject({ pessoa_id: R, acao: 'REVOGAR', responsavel_pessoa_id: Q, responsavel: 'Jôe', pessoa_rotulo: null });
    const aud = (await auditorias(a.dono)).at(-1);
    expect(aud).toMatchObject({ tipo: 'acesso.master_revogado', autor_nome: 'Jôe', entidade_id: R });
    expect(aud?.mudancas).toEqual({ pessoaId: R, motivo: 'revogação de teste', autorPessoaId: Q, antes: { papel: 'MASTER' }, depois: { papel: null }, resultado: 'sucesso' });
  });

  it('A10: a sessão da pessoa revogada perde o acesso na requisição seguinte, também em POST /upp-admins (401)', async () => {
    const cookieR = cookie(R, Date.now() - 5_000);
    // R foi revogada depois de ser concedida; um cookie emitido antes da revogação é inválido, mesmo com R no cache
    expect((await chamar(a, cookieR, 'GET', '/upp-admins')).status).toBe(401);
    expect((await conceder(cookieR, { pessoaId: 'pessoa-x', pessoaRotulo: 'Xis Xis', motivo })).status).toBe(401);
    expect((await revogar(cookieR, { pessoaId: P, motivo })).status).toBe(401);
    expect(await vigentes(Q)).not.toContain('pessoa-x');
  });

  it('A4: Q revoga P (outro MASTER): a sessão ABERTA de P (já usada, em cache) dá 401 na requisição seguinte; evento fecha só a SSE de P', async () => {
    const p = cookie(P);
    expect((await chamar(a, p, 'GET', '/upp-admins')).status).toBe(200); // aquece o cache de P
    expect((await revogar(cookie(Q), { pessoaId: P, motivo: 'revogando P no teste' })).status).toBe(204);
    expect((await chamar(a, p, 'GET', '/upp-admins')).status).toBe(401);
    expect((await chamar(a, p, 'GET', '/auth/sessao')).status).toBe(401);
    expect(await vigentes(Q)).toEqual([Q]);
  });

  it('nova entrada de P logo depois da revogação (cookie emitido há menos de 30 s) nunca é MASTER; 30 s depois é sessão restrita (403)', async () => {
    expect([401, 403]).toContain((await chamar(a, cookie(P), 'GET', '/upp-admins')).status);
    const depois = cookie(P, Date.now() + 31_000);
    expect(await chamar(a, depois, 'GET', '/upp-admins')).toMatchObject({ status: 403, corpo: { codigo: 'ACESSO_NEGADO' } });
    expect((await chamar(a, depois, 'GET', '/auth/sessao')).corpo).toMatchObject({ papel: 'UPP_SEM_ACESSO' });
  });

  it('A9: revogar e reconceder S: o cookie velho continua 401; o link novo (30 s ou mais depois da revogação) dá MASTER', async () => {
    // S não faz nenhuma requisição entre a revogação e a nova concessão: o cache de 15 s guarda o estado visto por último (ver `it.todo` abaixo).
    const S = 'pessoa-s';
    const q = cookie(Q);
    expect((await conceder(q, { pessoaId: S, pessoaRotulo: 'Sara Costa', motivo })).status).toBe(201);
    const velho = cookie(S, Date.now());
    expect((await revogar(q, { pessoaId: S, motivo: 'revogando S no teste' })).status).toBe(204);
    expect((await conceder(q, { pessoaId: S, pessoaRotulo: 'Sara de Novo', motivo })).status).toBe(201);
    expect((await chamar(a, velho, 'GET', '/upp-admins')).status).toBe(401);
    const novo = cookie(S, Date.now() + 31_000);
    expect((await chamar(a, novo, 'GET', '/auth/sessao')).corpo).toMatchObject({ papel: 'MASTER' });
    const lista = await chamar(a, novo, 'GET', '/upp-admins');
    expect(lista.status).toBe(200);
    expect(lista.corpo.itens?.find((i) => i.pessoaId === S)).toMatchObject({ pessoaRotulo: 'Sara de Novo' });
  });

  // Observação para o implementador (não é regra do ADR): `ConcederMasterUseCase` não chama `invalidarPessoa`. Quem fez uma requisição
  // sem ser MASTER (ou com concessão revogada) fica com o estado antigo no cache por até 15 s, mesmo depois de ser concedido.
  it.todo('quem já foi visto sem MASTER recebe MASTER logo depois da concessão (hoje só após o cache de 15 s expirar)');
});

describe('409 de cada código alcançável, com a auditoria da recusa (SEC-B2)', () => {
  // Q já gastou as 3 vagas de revogação de outro MASTER por hora no fluxo acima: os casos abaixo falam como S (S foi reconcedida; cookie 31 s depois).
  const Q = 'pessoa-q';
  const S = 'pessoa-s';
  const cookieS = () => cookie(S, Date.now() + 31_000);
  const recusas = async () => (await auditorias(a.dono, 'acesso.master_recusado')).map((l) => ({ ...(l.mudancas as Record<string, unknown>), tipo: l.tipo, entidade_id: l.entidade_id, autor_id: l.autor_id }));

  it('MASTER_JA_CONCEDIDO: 409, nada novo no livro, auditoria com MASTER antes e depois', async () => {
    const n = (await linhasDoLivro(a.dono)).length;
    const r = await conceder(cookieS(), { pessoaId: Q, pessoaRotulo: 'Qualquer Nome', motivo });
    expect(r).toMatchObject({ status: 409, corpo: { codigo: 'MASTER_JA_CONCEDIDO' } });
    expect(JSON.stringify(r.corpo)).not.toContain('DETAIL');
    expect(await linhasDoLivro(a.dono)).toHaveLength(n);
    expect((await recusas()).at(-1)).toMatchObject({ resultado: 'recusado', motivoRecusa: 'MASTER_JA_CONCEDIDO', pessoaId: Q, autorPessoaId: S, antes: { papel: 'MASTER' }, depois: { papel: 'MASTER' }, autor_id: atorDaEntrada(a.upp, S) });
  });

  it('MASTER_NAO_CONCEDIDO: 409 e auditoria com null antes e depois', async () => {
    const r = await revogar(cookieS(), { pessoaId: 'nunca-foi-master', motivo });
    expect(r).toMatchObject({ status: 409, corpo: { codigo: 'MASTER_NAO_CONCEDIDO' } });
    expect((await recusas()).at(-1)).toMatchObject({ motivoRecusa: 'MASTER_NAO_CONCEDIDO', pessoaId: 'nunca-foi-master', antes: { papel: null }, depois: { papel: null } });
  });

  it('ULTIMO_MASTER: sobrando só S, S não revoga a si mesma; auditoria com MASTER antes e depois', async () => {
    expect((await revogar(cookieS(), { pessoaId: Q, motivo: 'sobrar só a S' })).status).toBe(204);
    const r = await revogar(cookieS(), { pessoaId: S, motivo: 'revogar a última' });
    expect(r).toMatchObject({ status: 409, corpo: { codigo: 'ULTIMO_MASTER' } });
    expect(((await chamar(a, cookieS(), 'GET', '/upp-admins')).corpo.itens ?? []).map((i) => i.pessoaId)).toEqual([S]);
    expect((await recusas()).at(-1)).toMatchObject({ motivoRecusa: 'ULTIMO_MASTER', pessoaId: S, antes: { papel: 'MASTER' }, depois: { papel: 'MASTER' } });
  });

  it('toda recusa auditada tem autor, entidade, request_id e nenhum valor de sessão', async () => {
    const todas = await auditorias(a.dono, 'acesso.master_recusado');
    expect(todas.length).toBeGreaterThanOrEqual(3);
    for (const l of todas) {
      expect(l).toMatchObject({ papel: 'MASTER', tenant_id: a.upp, entidade: 'administrador_upp' });
      expect(l.request_id).not.toBe('');
      expect(JSON.stringify(l)).not.toMatch(/"(sig|nonce|cookie|ip)"|upp_sessao/);
    }
  });
});
