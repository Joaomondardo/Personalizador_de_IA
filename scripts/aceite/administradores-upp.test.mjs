// Aceite da P9 (somente leitura: o livro de papéis é imutável, então nenhuma concessão nem revogação é gravada aqui).
// A1, A2, A6, A8 (laço pelas rotas da Upp) e F4 (entrada sem assinatura recusada). Concessão e revogação (A4, A9 a A11, A15) ficam nos testes de integração da API, em banco descartável (painel/api/src/modulos/acesso/tests/administradores-upp.*).
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { before, describe, it } from 'node:test';
import { COMPANY, corpoDeEntrada, exigirApi, lerEnv } from './ajudantes.mjs';
import { entrarAlfa, entrarUpp, novoCliente } from './ajudantes-acesso.mjs';

const env = lerEnv();
const ROTAS_DA_UPP = [
  ['GET', '/upp-admins'],
  ['GET', '/upp-admins/history'],
  ['GET', '/tenants'],
  ['GET', '/profiles'],
  ['GET', '/skills'],
  ['GET', '/providers'],
  ['GET', '/ambiente'],
  ['GET', '/agents'],
];

describe('P9: papel MASTER só por concessão', () => {
  let master;
  before(async () => {
    await exigirApi();
    master = await entrarUpp();
  });

  it('A1: aceite-upp (concedida, link assinado com o segredo de administrador) é MASTER e lê as rotas da Upp', async () => {
    const s = await master.get('/auth/sessao');
    assert.equal(s.corpo.papel, 'MASTER');
    assert.equal(s.corpo.assinada, true);
    const admins = await master.get('/upp-admins');
    assert.equal(admins.status, 200);
    assert.ok(admins.corpo.itens.some((i) => i.pessoaId === 'aceite-upp' && i.papel === 'MASTER'));
  });

  it('SEC-4: o segredo do Uppchannel não abre a conta Upp; o de administrador não abre conta cliente', async () => {
    const outro = { segredo: env.UPPCHANNEL_SEGREDO_ENTRADA };
    assert.equal((await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.upp, { pessoaId: 'aceite-upp', ...outro }))).status, 401);
    assert.equal((await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.alfa, { segredo: env.SEGREDO_ENTRADA_ADMIN }))).status, 401);
  });

  it('assinada de pessoa fora do livro: sessão restrita (UPP_SEM_ACESSO) e 403 em todas as rotas da Upp', async () => {
    const c = novoCliente();
    const r = await c.entrar(COMPANY.upp, { pessoaId: 'aceite-upp-sem-master', pessoaNome: 'Sem Master' });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const s = await c.get('/auth/sessao');
    assert.equal(s.status, 200);
    assert.equal(s.corpo.papel, 'UPP_SEM_ACESSO');
    assert.equal(s.corpo.assinada, true);
    for (const [metodo, rota] of ROTAS_DA_UPP) {
      const x = await c[metodo.toLowerCase()](rota);
      assert.equal(x.status, 403, `${metodo} ${rota}`);
    }
    assert.equal((await c.post('/upp-admins', { pessoaId: 'qualquer', pessoaRotulo: 'Qualquer', motivo: 'tentativa' })).status, 403);
    assert.equal((await c.post('/upp-admins/revoke', { pessoaId: 'aceite-upp', motivo: 'tentativa' })).status, 403);
    assert.equal((await c.post('/upp-admins/team', { pessoaId: 'aceite-upp-sem-master', pessoaRotulo: 'Sem Master', motivo: 'tentativa' })).status, 403);
    assert.equal((await c.post('/upp-admins/team/revoke', { pessoaId: 'aceite-upp', motivo: 'tentativa' })).status, 403);
  });

  it('F4: entrada sem assinatura é recusada (401) na conta Upp, mesmo com a pessoaId de um MASTER, e na conta cliente', async () => {
    // Na v2 a entrada é sempre assinada, em qualquer modo (docs/fundacao.md, F4). No antigo, o modo demonstração liberava.
    const upp = await novoCliente().entrarComCorpo({ company: COMPANY.upp, pessoaId: 'aceite-upp', pessoaNome: 'Quem Informou' });
    assert.equal(upp.status, 401, JSON.stringify(upp.corpo));
    assert.equal((await novoCliente().entrarComCorpo({ company: COMPANY.alfa })).status, 401);
  });

  it('A6: a conta cliente recebe 403 em /upp-admins (isolamento)', async () => {
    const alfa = await entrarAlfa();
    assert.equal((await alfa.get('/upp-admins')).status, 403);
    assert.equal((await alfa.get('/upp-admins/history')).status, 403);
    assert.equal((await alfa.post('/upp-admins/revoke', { pessoaId: 'aceite-upp', motivo: 'tentativa' })).status, 403);
    assert.equal((await alfa.post('/upp-admins/team', { pessoaId: 'aceite-alfa', pessoaRotulo: 'Pessoa da Alfa', motivo: 'tentativa' })).status, 403);
    assert.equal((await alfa.post('/upp-admins/team/revoke', { pessoaId: 'aceite-upp', motivo: 'tentativa' })).status, 403);
  });

  it('A5: cookie no formato anterior (assinado de verdade, sem o claim `ass`) nunca dá MASTER', async () => {
    // Assina de fato um cookie com o SESSAO_SEGREDO do ambiente (lido do .env/ambiente, nunca impresso) e o envia como cabeçalho.
    const segredo = env.SESSAO_SEGREDO;
    assert.ok(segredo && segredo.length >= 32, 'SESSAO_SEGREDO ausente: o aceite precisa dele para assinar o cookie antigo');
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const assinar = (payload) => {
      const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300 })}`;
      return `${corpo}.${createHmac('sha256', segredo).update(corpo).digest('base64url')}`;
    };
    const base = { tid: COMPANY.upp, tipo: 'UPP', nome: 'Aceite Upp', ims: Date.now() };
    const sessao = (cookie) => novoCliente().get('/auth/sessao', { Cookie: `upp_sessao=${cookie}` });

    // Controle: o formato novo SEM assinatura da entrada (ass:false, sub = conta), mesmo com a pessoa do MASTER, é aceito e é só sessão restrita.
    // Prova que o segredo e o formato estão certos: os 401 abaixo valem por causa do cookie antigo, não por erro de assinatura.
    const controle = await sessao(assinar({ ...base, sub: COMPANY.upp, ass: false, pessoa: { id: 'aceite-upp' } }));
    assert.equal(controle.status, 200, JSON.stringify(controle.corpo));
    assert.equal(controle.corpo.papel, 'UPP_SEM_ACESSO');

    // Formato anterior: sem `ass` (o claim não existe), com pessoa. `sub` = conta ou ator derivado qualquer.
    const sem = await sessao(assinar({ ...base, sub: COMPANY.upp, pessoa: { id: 'aceite-upp' } }));
    if (sem.status === 200) assert.equal(sem.corpo.papel, 'UPP_SEM_ACESSO');
    else assert.equal(sem.status, 401);
    const semAtor = await sessao(assinar({ ...base, sub: '11111111-1111-4111-8111-111111111111', pessoa: { id: 'aceite-upp' } }));
    assert.equal(semAtor.status, 401);
    // `ass` em texto vale como não assinado; o claim `papel` é recusado.
    const texto = await sessao(assinar({ ...base, sub: COMPANY.upp, ass: 'true', pessoa: { id: 'aceite-upp' } }));
    if (texto.status === 200) assert.equal(texto.corpo.papel, 'UPP_SEM_ACESSO');
    else assert.equal(texto.status, 401);
    assert.equal((await sessao(assinar({ ...base, sub: COMPANY.upp, ass: false, papel: 'MASTER', pessoa: { id: 'aceite-upp' } }))).status, 401);
    // Nenhum deles abre rota da Upp.
    for (const c of [assinar({ ...base, sub: COMPANY.upp, pessoa: { id: 'aceite-upp' } }), assinar({ ...base, sub: COMPANY.upp, ass: 'true', pessoa: { id: 'aceite-upp' } })]) {
      assert.ok([401, 403].includes((await novoCliente().get('/upp-admins', { Cookie: `upp_sessao=${c}` })).status));
    }
  });
});
