import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { lerEnv, URL_API, exigirApi } from './ajudantes.mjs';

// O gateway de ações é chamado pelo motor com o token de serviço (contrato, seção 3).
// Que o proxy do Next não expõe `/internal` já é coberto em `saude.test.mjs`.
describe('POST /internal/acoes: token de serviço', () => {
  before(exigirApi);

  const corpo = {
    tenant_id: '00000000-0000-4000-8000-000000000001',
    agente_id: '00000000-0000-4000-8000-000000000002',
    snapshot_id: '00000000-0000-4000-8000-000000000003',
    modo: 'teste',
    conversa_id: 'conversa-aceite',
    acao: 'consultar_contato',
    parametros: {},
  };

  const chamar = (cabecalhos) =>
    fetch(`${URL_API}/internal/acoes`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabecalhos }, body: JSON.stringify(corpo) });

  it('sem token: 401 TOKEN_SERVICO_INVALIDO', async () => {
    const r = await chamar({});
    assert.equal(r.status, 401);
    assert.equal((await r.json()).codigo, 'TOKEN_SERVICO_INVALIDO');
  });

  it('com token errado: 401 TOKEN_SERVICO_INVALIDO', async () => {
    const r = await chamar({ Authorization: 'Bearer token-que-nao-e-o-do-servico-0000000000000000' });
    assert.equal(r.status, 401);
    assert.equal((await r.json()).codigo, 'TOKEN_SERVICO_INVALIDO');
  });

  it('o token do MOTOR não vale no gateway (são tokens de serviço distintos)', async () => {
    const env = lerEnv();
    if (!env.MOTOR_TOKEN_SERVICO || env.MOTOR_TOKEN_SERVICO === env.GATEWAY_TOKEN_SERVICO) return;
    const r = await chamar({ Authorization: `Bearer ${env.MOTOR_TOKEN_SERVICO}` });
    assert.equal(r.status, 401);
  });

  it('um cookie de sessão não substitui o token de serviço', async () => {
    const r = await chamar({ Cookie: 'upp_sessao=qualquer' });
    assert.equal(r.status, 401);
  });

  it('com o token certo e um corpo inválido: 200 com sucesso=false (erro de validação não é erro HTTP)', async () => {
    const env = lerEnv();
    assert.ok(env.GATEWAY_TOKEN_SERVICO, 'GATEWAY_TOKEN_SERVICO ausente no .env');
    const r = await fetch(`${URL_API}/internal/acoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GATEWAY_TOKEN_SERVICO}` },
      body: JSON.stringify({ modo: 'teste' }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.sucesso, false);
    assert.equal(typeof j.detalhe, 'string');
  });
});
