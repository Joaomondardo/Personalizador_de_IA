// DEV-361, entrega 4 (P1, João, 21/12): a equipe Upp cria, duplica, arquiva e reativa os agentes de uma empresa. Os números dos cenários são os da
// seção 9 da especificação. `AppModule` inteiro, HTTP real, banco DESCARTÁVEL, duas empresas; MASTER e UPP são os de verdade (livro de concessões).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { AlterarArquivamentoUseCase } from '../../modulos/agentes/application/use-cases/alterar-arquivamento.use-case';
import { CriarAgenteUseCase } from '../../modulos/agentes/application/use-cases/criar-agente.use-case';
import { DuplicarAgenteUseCase } from '../../modulos/agentes/application/use-cases/duplicar-agente.use-case';
import { gravarVersoes } from '../../modulos/agentes/tests/versoes-no-banco';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { ContextoAcesso } from '../domain/contexto-acesso';

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' },
] as const;
/** As escritas da entrega. `:agentId` some na de criar. */
const ESCRITAS = ['', '/:agentId/duplicate', '/:agentId/archive', '/:agentId/restore'] as const;

type Json = any;

let a: AppDescartavel;
let A: string;
let B: string;
let gestorA: string;
let gestorB: string;
let modelo: { deA: string; deB: string; rascunho: string; inativo: string };

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  [A, B] = a.clientes as [string, string];
  gestorA = cookieDeCliente(a, A, 'Gestora de A');
  gestorB = cookieDeCliente(a, B, 'Gestora de B');
  modelo = {
    deA: await inserirPerfil(a.dono, { nome: 'Modelo de A', tenantIds: [A] }),
    deB: await inserirPerfil(a.dono, { nome: 'Modelo de B', tenantIds: [B] }),
    rascunho: await inserirPerfil(a.dono, { nome: 'Fora do catálogo', tenantIds: [A], situacaoCatalogo: 'RASCUNHO' }),
    inativo: await inserirPerfil(a.dono, { nome: 'Inativo', tenantIds: [A], ativo: false }),
  };
  const dada = await chamar(a, cookieDaPessoa(a, PESSOAS[0].pessoaId), 'POST', '/upp-admins/team', { pessoaId: PESSOAS[1].pessoaId, pessoaRotulo: PESSOAS[1].nome, motivo: 'motivo de teste' });
  expect(dada.status).toBe(201);
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

async function ok(cookie: string, metodo: 'GET' | 'POST' | 'PATCH', caminho: string, corpo?: unknown): Promise<Json> {
  const r = await chamar(a, cookie, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });
const escrever = (cookie: string, empresa: string, rota: (typeof ESCRITAS)[number], agente: string, corpo: unknown = rota === '' ? { perfilId: modelo.deA, nome: 'Não pode' } : {}) =>
  chamar(a, cookie, 'POST', `/tenants/${empresa}/agents${rota.replace(':agentId', agente)}`, corpo);
/** O que uma escrita recusada não pode mudar. */
async function retrato(): Promise<unknown> {
  const r = await a.dono.query(
    `SELECT (SELECT coalesce(md5(string_agg(x::text, '|' ORDER BY x.id)), '') FROM agents x) AS agentes, (SELECT count(*)::int FROM draft_revisions) AS revisoes, (SELECT count(*)::int FROM agent_versions) AS versoes,
            (SELECT count(*)::int FROM audit_logs WHERE tipo LIKE 'agente.%') AS registros`,
  );
  return r.rows[0];
}
async function semAcessoDaEmpresa(id: string, fazer: () => Promise<void>): Promise<void> {
  const definir = (v: boolean) => a.dono.query('UPDATE tenants SET acesso_habilitado = $2 WHERE id = $1', [id, v]);
  await definir(false);
  try {
    await fazer();
  } finally {
    await definir(true);
  }
}

describe.each(PESSOAS)('$papel', ({ papel, pessoaId, nome: nomeDaPessoa }) => {
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
  });
  const criar = (nome: string, empresa = A, perfilId = modelo.deA): Promise<Json> => ok(upp, 'POST', `/tenants/${empresa}/agents`, { perfilId, nome });

  it('cenário 19: cria, duplica, arquiva e reativa; o cliente vê o agente e só "Equipe Upp", e o registro guarda a pessoa', async () => {
    const criado = await criar(`Sofia ${papel}`);
    expect(criado).toMatchObject({ nome: `Sofia ${papel}`, status: 'RASCUNHO', revisaoRascunho: 1, config: { identidade: { nome: `Sofia ${papel}` } } });
    const copia = await ok(upp, 'POST', `/tenants/${A}/agents/${criado.id}/duplicate`, { nome: `Cópia ${papel}` });
    expect(copia).toMatchObject({ nome: `Cópia ${papel}`, status: 'RASCUNHO', perfil: { id: modelo.deA } });
    const arquivado = await ok(upp, 'POST', `/tenants/${A}/agents/${criado.id}/archive`);
    expect(arquivado).toMatchObject({ status: 'ARQUIVADO', permissoes: { arquivar: false, restaurar: true } });
    const reativado = await ok(upp, 'POST', `/tenants/${A}/agents/${criado.id}/restore`);
    expect(reativado).toMatchObject({ status: 'RASCUNHO', permissoes: { arquivar: true, restaurar: false } });

    // O cliente trabalha no mesmo agente, e a pessoa não aparece em nenhuma resposta.
    const respostas = [];
    for (const id of [criado.id, copia.id]) for (const fim of ['', '/draft-revisions', '/versions']) respostas.push(await ok(gestorA, 'GET', `/agents/${id}${fim}`));
    respostas.push(await ok(gestorA, 'GET', '/agents?estado=TODOS'));
    expect(respostas[1].map((r: Json) => r.autorNome ?? r.autor?.nome)).toEqual(['Equipe Upp']);
    const texto = JSON.stringify(respostas);
    const autorId = (await a.dono.query<{ autor_id: string }>('SELECT autor_id FROM draft_revisions WHERE agent_id = $1', [criado.id])).rows[0]!.autor_id;
    for (const segredo of [nomeDaPessoa, pessoaId, autorId]) expect(texto, segredo).not.toContain(segredo);

    const registro = (await auditorias(a.dono, 'agente.')).filter((l) => [criado.id, copia.id].includes(l.entidade_id));
    expect(registro.map((l) => [l.tipo, l.entidade_id])).toEqual([['agente.criado', criado.id], ['agente.duplicado', copia.id], ['agente.arquivado', criado.id], ['agente.restaurado', criado.id]]);
    for (const l of registro) expect(l, l.tipo).toMatchObject({ autor_nome: nomeDaPessoa, papel, tenant_id: A });
  });

  it('o agente publicado sai do ar ao ser arquivado e volta com a mesma versão', async () => {
    const criado = await criar(`No ar ${papel}`);
    const ctx = ContextoAcesso.deUsuario({ usuarioId: A, usuarioNome: 'Gestora de A', tenantId: A, papel: 'CLIENTE_GESTOR', requestId: 'teste-ciclo' });
    await gravarVersoes(a.app, ctx, criado.id, { id: modelo.deA, nome: 'Modelo de A' }, ['No ar']);
    expect((await ok(upp, 'POST', `/tenants/${A}/agents/${criado.id}/archive`)).status).toBe('ARQUIVADO');
    expect(await ok(upp, 'POST', `/tenants/${A}/agents/${criado.id}/restore`)).toMatchObject({ status: 'PUBLICADO', versaoPublicada: { numero: 1 } });
  });

  it('repetir a ação dá 409; o id do agente malformado dá 404 e o corpo inválido, 400', async () => {
    const { id } = await criar(`Repete ${papel}`);
    expect(resumo(await escrever(upp, A, '/:agentId/restore', id))).toEqual({ status: 409, codigo: 'AGENTE_NAO_ARQUIVADO' });
    await ok(upp, 'POST', `/tenants/${A}/agents/${id}/archive`);
    expect(resumo(await escrever(upp, A, '/:agentId/archive', id))).toEqual({ status: 409, codigo: 'AGENTE_JA_ARQUIVADO' });
    expect(resumo(await escrever(upp, A, '/:agentId/duplicate', id))).toEqual({ status: 409, codigo: 'AGENTE_ARQUIVADO' });
    const antes = await retrato();
    for (const rota of ESCRITAS.slice(1)) expect(resumo(await escrever(upp, A, rota, 'nao-e-uuid')), rota).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
    for (const corpo of [{}, { perfilId: 'x', nome: 'X' }, { perfilId: modelo.deA, nome: ' ' }, { perfilId: modelo.deA, nome: 'X', tenantId: B }]) {
      expect(resumo(await escrever(upp, A, '', '', corpo)), JSON.stringify(corpo)).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 18: modelo só de outra empresa, inativo, fora do catálogo ou inexistente dá 404 e nada é gravado', async () => {
    const antes = await retrato();
    for (const [qual, perfilId] of Object.entries({ 'só de B': modelo.deB, inativo: modelo.inativo, 'fora do catálogo': modelo.rascunho, inexistente: randomUUID() })) {
      const r = await escrever(upp, A, '', '', { perfilId, nome: 'Não pode' });
      expect({ ...resumo(r), mensagem: r.corpo.mensagem }, qual).toEqual({
        status: 404, codigo: 'PERFIL_NAO_ENCONTRADO', mensagem: 'Este modelo não está no catálogo desta empresa. Um administrador da Upp pode liberar em Perfis.',
      });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('duplicar agente cujo modelo deixou de ser da empresa é recusado, com o texto para a Upp', async () => {
    const { id } = await criar(`Sem modelo ${papel}`);
    await a.dono.query('DELETE FROM profile_tenants WHERE profile_id = $1 AND tenant_id = $2', [modelo.deA, A]);
    try {
      const r = await escrever(upp, A, '/:agentId/duplicate', id);
      expect({ ...resumo(r), mensagem: r.corpo.mensagem }).toEqual({
        status: 409, codigo: 'PERFIL_INDISPONIVEL', mensagem: 'O modelo deste agente não está mais liberado para esta empresa. Um administrador da Upp pode liberar em Perfis.',
      });
      expect((await chamar(a, gestorA, 'POST', `/agents/${id}/duplicate`)).corpo.mensagem).toBe('O perfil deste agente não está mais disponível para a sua empresa. Fale com a Upp.');
    } finally {
      await a.dono.query('INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1, $2)', [modelo.deA, A]);
    }
  });

  it('cenário 19: com o acesso da empresa desligado, criar, duplicar e reativar são recusados; arquivar continua valendo', async () => {
    const [ativo, arquivado] = [await criar(`Ativo ${papel}`), await criar(`Arquivado ${papel}`)];
    await ok(upp, 'POST', `/tenants/${A}/agents/${arquivado.id}/archive`);
    await semAcessoDaEmpresa(A, async () => {
      const antes = await retrato();
      for (const [rota, id] of [['', ''], ['/:agentId/duplicate', ativo.id], ['/:agentId/restore', arquivado.id]] as const) {
        const r = await escrever(upp, A, rota, id);
        expect({ ...resumo(r), mensagem: r.corpo.mensagem }, rota).toEqual({
          status: 403, codigo: 'ACESSO_NAO_HABILITADO', mensagem: 'O acesso desta empresa está desligado. Um administrador da Upp precisa liberar na aba Acesso.',
        });
      }
      expect(await retrato()).toEqual(antes);
      expect((await ok(upp, 'POST', `/tenants/${A}/agents/${ativo.id}/archive`)).status).toBe('ARQUIVADO');
    });
  });

  it('cenário 1: agente de B não é duplicado, arquivado nem reativado pela empresa A, e nada é gravado', async () => {
    const deB = await ok(gestorB, 'POST', '/agents', { perfilId: modelo.deB, nome: `De B ${papel}` });
    const antes = await retrato();
    for (const rota of ESCRITAS.slice(1)) expect(resumo(await escrever(upp, A, rota, deB.id)), rota).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
    expect(await retrato()).toEqual(antes);
    expect((await ok(upp, 'POST', `/tenants/${B}/agents/${deB.id}/archive`)).status).toBe('ARQUIVADO'); // o mesmo id, pela empresa certa
  });

  it('cenário 7: empresa que não existe e a própria conta Upp dão 404, e nada é gravado', async () => {
    const { id } = await criar(`Alvo ${papel}`);
    const antes = await retrato();
    for (const empresa of [randomUUID(), a.upp]) {
      for (const rota of ESCRITAS) {
        const r = await escrever(upp, empresa, rota, id);
        expect({ ...resumo(r), mensagem: r.corpo.mensagem }, `${rota} ${empresa}`).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO', mensagem: 'Empresa não encontrada.' });
      }
    }
    for (const rota of ESCRITAS) expect(resumo(await escrever(upp, 'nao-e-uuid', rota, id)), rota).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 8: caso de uso chamado sem fechar o contexto na empresa é recusado, e nada vai para a conta Upp', async () => {
    const { id } = await criar(`Global ${papel}`);
    const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: nomeDaPessoa, tenantId: a.upp, papel, requestId: 'teste-global' });
    expect(ctx.ehGlobal).toBe(true);
    const antes = await retrato();
    const arquivamento = a.app.get(AlterarArquivamentoUseCase);
    for (const chamada of [
      () => a.app.get(CriarAgenteUseCase).executar(ctx, { perfilId: modelo.deA, nome: 'Na conta Upp' }),
      () => a.app.get(DuplicarAgenteUseCase).executar(ctx, id, {}),
      () => arquivamento.arquivar(ctx, id),
      () => arquivamento.restaurar(ctx, id),
    ]) await expect(chamada()).rejects.toMatchObject({ status: 403, codigo: 'ACESSO_NEGADO' });
    expect(await retrato()).toEqual(antes);
  });
});

it('cenários 4 e 5: conta Upp sem acesso e o cliente (na própria empresa e na outra) recebem 403, e nada é gravado', async () => {
  const { id } = await ok(gestorA, 'POST', '/agents', { perfilId: modelo.deA, nome: 'Fechado' });
  const antes = await retrato();
  for (const [quem, cookie] of Object.entries({ 'sem assinatura': cookieRestrito(a), 'sem concessão': cookieDaPessoa(a, 'pessoa-sem-concessao'), 'gestor de A': gestorA, 'gestor de B': gestorB })) {
    for (const rota of ESCRITAS) expect(resumo(await escrever(cookie, A, rota, id)), `${quem}, ${rota}`).toEqual({ status: 403, codigo: 'ACESSO_NEGADO' });
  }
  expect(await retrato()).toEqual(antes);
});

it('os textos do cliente não mudam', async () => {
  expect((await chamar(a, gestorA, 'POST', '/agents', { perfilId: modelo.deB, nome: 'Não pode' })).corpo.mensagem).toBe('Este agente não está disponível no catálogo da sua empresa.');
  await semAcessoDaEmpresa(A, async () => {
    expect((await chamar(a, gestorA, 'POST', '/agents', { perfilId: modelo.deA, nome: 'Não pode' })).corpo.mensagem).toBe('O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.');
  });
});
