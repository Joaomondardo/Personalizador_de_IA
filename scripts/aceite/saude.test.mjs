import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { criarCliente, exigirApi } from './ajudantes.mjs';
import { entrarAlfa, entrarUpp } from './ajudantes-acesso.mjs';

describe('GET /saude', () => {
  before(exigirApi);

  it('responde ok sem sessão, com banco e SEM o modo (SEC-001)', async () => {
    const r = await criarCliente().get('/saude');
    assert.equal(r.status, 200);
    assert.equal(r.corpo.status, 'ok');
    assert.equal(r.corpo.banco, 'ok');
    assert.deepEqual(Object.keys(r.corpo).sort(), ['banco', 'status']);
    assert.match(r.headers.get('x-request-id') ?? '', /^[\w.-]{8,64}$/);
  });

  it('o modo (demonstração ou produção) só aparece em /ambiente, para a conta Upp', async () => {
    assert.equal((await criarCliente().get('/ambiente')).status, 401);
    assert.equal((await (await entrarAlfa()).get('/ambiente')).status, 403);
    const r = await (await entrarUpp()).get('/ambiente');
    assert.equal(r.status, 200);
    assert.ok(['demonstracao', 'producao'].includes(r.corpo.modo));
  });

  it('rota protegida sem sessão devolve { codigo, mensagem }', async () => {
    const r = await criarCliente().get('/tenants');
    assert.equal(r.status, 401);
    assert.equal(r.corpo.codigo, 'NAO_AUTENTICADO');
    assert.equal(typeof r.corpo.mensagem, 'string');
  });

  it('o gateway interno não aceita chamada sem token de serviço', async () => {
    const r = await criarCliente().post('/internal/acoes', {});
    assert.equal(r.status, 401);
    assert.equal(r.corpo.codigo, 'TOKEN_SERVICO_INVALIDO');
  });
});
