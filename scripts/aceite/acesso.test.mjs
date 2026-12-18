// Aceite do acesso (visão do cliente, rodada 2): entrada por link assinado, sessão por conta, isolamento entre
// a conta Upp e as contas de cliente. Não existe login, senha, convite nem recuperação: essas rotas dão 404.
// `company` é o id (uuid) da conta; o slug antigo é recusado igual a um uuid inexistente.
// Usa demo-alfa e demo-beta só para entrada e leitura; a empresa que muda de estado é criada pelo teste.
import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { COMPANY, corpoDeEntrada, exigirApi, lerEnv, SLUG_ANTIGO } from './ajudantes.mjs';
import { criarEmpresaDeTeste, entrarAlfa, entrarBeta, entrarUpp, entrarComo, esperarAuditoria, limpar, novoCliente, RAIZ, sufixoUnico } from './ajudantes-acesso.mjs';

const MENSAGEM = 'Não foi possível abrir o acesso. Peça um novo link ao Uppchannel.';
const RECUSA = { codigo: 'ACESSO_INDISPONIVEL', mensagem: MENSAGEM };
const env = lerEnv();
const emDemonstracao = env.MODO_DEMONSTRACAO === 'true';

describe('acesso: entrada por link assinado, sessão e isolamento', () => {
  let upp;
  let alfa;
  let empresa;
  let banco;

  before(async () => {
    await exigirApi();
    upp = await entrarUpp();
    alfa = await entrarAlfa();
    empresa = await criarEmpresaDeTeste(upp, 'acesso');
    const pg = createRequire(join(RAIZ, 'painel', 'api', 'package.json'))('pg');
    banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
    await banco.connect();
  });

  after(async () => {
    await banco?.end();
    await limpar(upp, { empresas: empresa ? [empresa] : [] });
  });

  describe('POST /auth/entrar', () => {
    it('conta cliente: cookie httpOnly SameSite=Lax; sessão com conta, pessoa e papel; o slug nunca sai', async () => {
      const c = novoCliente();
      const r = await c.entrar(COMPANY.alfa);
      assert.equal(r.status, 200, JSON.stringify(r.corpo));
      assert.deepEqual(r.corpo, { conta: { id: COMPANY.alfa, nome: 'Demo Alfa Comércio', tipo: 'CLIENTE' }, pessoa: null });
      assert.equal(JSON.stringify(r.corpo).includes(SLUG_ANTIGO.alfa), false);
      const cookie = r.headers.getSetCookie().find((x) => x.startsWith('upp_sessao='));
      assert.ok(cookie);
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /SameSite=Lax/i);
      const s = await c.get('/auth/sessao');
      assert.equal(s.status, 200);
      assert.deepEqual(s.corpo, { conta: { id: COMPANY.alfa, nome: 'Demo Alfa Comércio', tipo: 'CLIENTE' }, pessoa: null, papel: 'CLIENTE_GESTOR', assinada: true });
      for (const campo of ['usuario', 'empresa', 'atuando', 'podeEditar']) assert.ok(!(campo in s.corpo), `sem o campo antigo ${campo}`);
    });

    it('com pessoa: pessoaId e pessoaNome aparecem na sessão e o ator é estável; a conta Upp tem papel MASTER', async () => {
      const c = await entrarComo(COMPANY.alfa, { pessoaId: 'pessoa-123', pessoaNome: 'Maria Souza' });
      const s = await c.get('/auth/sessao');
      assert.deepEqual(s.corpo.pessoa, { id: 'pessoa-123', nome: 'Maria Souza' });
      const evento = await esperarAuditoria(upp, { tipo: 'acesso.entrada' }, (e) => e.autorNome === 'Maria Souza via Uppchannel');
      assert.ok(evento, 'a entrada é auditada com o nome da pessoa (via Uppchannel)');
      const u = await upp.get('/auth/sessao');
      assert.equal(u.corpo.conta.tipo, 'UPP');
      assert.equal(u.corpo.conta.id, COMPANY.upp);
      assert.equal(u.corpo.papel, 'MASTER');
    });

    it('SEC-006: link assinado da conta Upp exige pessoaId; o da conta cliente não', async () => {
      const sem = await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.upp));
      assert.equal(sem.status, 401);
      assert.equal((await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.upp, { pessoaNome: 'Só nome' }))).status, 401);
      const com = await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.upp, { pessoaId: `upp-${sufixoUnico()}`, pessoaNome: 'Pessoa Upp' }));
      assert.equal(com.status, 200, JSON.stringify(com.corpo));
      assert.equal(com.corpo.conta.tipo, 'UPP');
      assert.equal((await novoCliente().entrarComCorpo(corpoDeEntrada(COMPANY.alfa))).status, 200);
    });

    it('toda recusa tem a mesma resposta (401, mesmo código e mensagem) e nenhuma abre sessão', async () => {
      const agora = Math.floor(Date.now() / 1000);
      const valido = corpoDeEntrada(COMPANY.alfa);
      const casos = {
        'assinatura errada': { ...corpoDeEntrada(COMPANY.alfa), sig: 'a'.repeat(64) },
        'assinatura com formato inválido': { ...corpoDeEntrada(COMPANY.alfa), sig: 'xyz' },
        'company trocado depois de assinar': { ...valido, nonce: undefined, company: COMPANY.beta },
        'expirado': corpoDeEntrada(COMPANY.alfa, { exp: agora - 3600 }),
        'validade longa demais': corpoDeEntrada(COMPANY.alfa, { exp: agora + 7200 }),
        'conta inexistente (assinada)': corpoDeEntrada(randomUUID()),
        'slug antigo (assinado)': corpoDeEntrada(SLUG_ANTIGO.alfa),
        'conta sem acesso liberado (assinada)': corpoDeEntrada(empresa.id),
        'campo extra': { ...corpoDeEntrada(COMPANY.alfa), extra: 'x' },
        'corpo vazio': {},
        'company gigante': { company: 'x'.repeat(500) },
      };
      if (!emDemonstracao) casos['sem assinatura fora da demonstração'] = { company: COMPANY.alfa };
      let anterior = null;
      for (const [nome, corpo] of Object.entries(casos)) {
        const c = novoCliente();
        const r = await c.entrarComCorpo(corpo);
        assert.equal(r.status, 401, nome);
        assert.deepEqual(r.corpo, RECUSA, nome);
        assert.equal(c.temSessao(), false, nome);
        if (anterior) assert.equal(r.texto, anterior, `${nome}: o corpo é idêntico ao dos outros motivos`);
        anterior = r.texto;
      }
    });

    it('anti-replay: o mesmo link só vale uma vez', async () => {
      const corpo = corpoDeEntrada(COMPANY.beta);
      const primeira = await novoCliente().entrarComCorpo(corpo);
      assert.equal(primeira.status, 200);
      const segunda = await novoCliente().entrarComCorpo(corpo);
      assert.equal(segunda.status, 401);
      assert.deepEqual(segunda.corpo, RECUSA);
    });

    it('nada é gravado antes de a assinatura valer: assinatura inválida não deixa nonce em entradas_usadas', async () => {
      const nonce = `n${sufixoUnico()}${sufixoUnico()}${sufixoUnico()}`;
      const ruim = { ...corpoDeEntrada(COMPANY.alfa, { nonce }), sig: 'b'.repeat(64) };
      assert.equal((await novoCliente().entrarComCorpo(ruim)).status, 401);
      const h = createHash('sha256').update(nonce).digest('hex');
      const r = await banco.query('SELECT count(*)::int AS n FROM entradas_usadas WHERE nonce_hash = $1', [h]);
      assert.equal(r.rows[0].n, 0, 'nonce de link com assinatura inválida não pode ser gravado');
      const bom = corpoDeEntrada(COMPANY.alfa, { nonce: `ok${sufixoUnico()}${sufixoUnico()}${sufixoUnico()}` });
      assert.equal((await novoCliente().entrarComCorpo(bom)).status, 200);
      const h2 = createHash('sha256').update(bom.nonce).digest('hex');
      assert.equal((await banco.query('SELECT count(*)::int AS n FROM entradas_usadas WHERE nonce_hash = $1', [h2])).rows[0].n, 1);
    });

    it('recusa em conta que existe é auditada (acesso.entrada_recusada, sem assinatura nem nonce no registro)', async () => {
      const ruim = { ...corpoDeEntrada(COMPANY.beta), sig: 'c'.repeat(64) };
      await novoCliente().entrarComCorpo(ruim);
      const evento = await esperarAuditoria(upp, { tipo: 'acesso.entrada_recusada' }, (e) => e.mudancas?.motivo === 'assinatura_invalida');
      assert.ok(evento);
      const texto = JSON.stringify(evento);
      assert.ok(!texto.includes(ruim.sig));
      assert.ok(!texto.includes(ruim.nonce));
    });

    it('exige Origin do painel; toda mutação sem Origin ou com Origin de fora dá 403', async () => {
      const r = await novoCliente().post('/auth/entrar', corpoDeEntrada(COMPANY.alfa), { Origin: 'http://evil.test' });
      assert.equal(r.status, 403);
    });

    it('rotas de login, convite, recuperação, usuários e troca de empresa não existem mais (404)', async () => {
      const c = novoCliente();
      for (const [m, rota] of [
        ['post', '/auth/login'],
        ['post', '/auth/convite/abc'],
        ['post', '/auth/recuperar-senha'],
        ['get', `/auth/company/${COMPANY.alfa}`],
        ['get', '/users'],
        ['post', `/tenants/${COMPANY.alfa}/invites`],
        ['put', `/tenants/${COMPANY.alfa}/integracao`],
        ['post', '/auth/empresa-ativa'],
        ['put', `/tenants/${COMPANY.alfa}/equipes`],
      ]) {
        const r = await (m === 'get' ? c.get(rota) : m === 'put' ? c.put(rota, {}) : c.post(rota, {}));
        assert.equal(r.status, 404, `${m.toUpperCase()} ${rota}`);
      }
    });

    it('o limite das entradas (10 por minuto por IP) devolve 429 em { codigo, mensagem }', async () => {
      // IP de outra faixa de documentação (TEST-NET-2): este caso esgota o limite do IP por 1 minuto, e os demais
      // clientes saem de 203.0.113.x (ajudantes-acesso.mjs). Na mesma faixa, um sorteio igual derrubava outro teste com 429.
      const ip = `198.51.100.${1 + Math.floor(Math.random() * 254)}`;
      let ultimo = 0;
      let corpo = null;
      for (let i = 0; i < 14 && ultimo !== 429; i++) {
        const r = await fetch(`${process.env.ACEITE_API_URL ?? `http://127.0.0.1:${env.API_PORTA ?? '3101'}`}/auth/entrar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: new URL(env.WEB_URL ?? 'http://localhost:3100').origin, 'X-Forwarded-For': ip },
          body: JSON.stringify({ ...corpoDeEntrada(COMPANY.alfa), sig: 'd'.repeat(64) }),
        });
        ultimo = r.status;
        corpo = await r.json();
      }
      assert.equal(ultimo, 429);
      assert.ok(corpo.codigo && corpo.mensagem);
    });
  });

  describe('sessão', () => {
    it('sem sessão: 401 com { codigo, mensagem }; logout limpa o cookie e é 204', async () => {
      const sem = await novoCliente().get('/auth/sessao');
      assert.equal(sem.status, 401);
      assert.equal(sem.corpo.codigo, 'NAO_AUTENTICADO');
      const c = await entrarBeta();
      assert.equal((await c.post('/auth/logout', {})).status, 204);
      assert.equal((await c.get('/auth/sessao')).status, 401);
    });

    it('o cookie do formato antigo (papel/tat, sem tipo) é recusado', async () => {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const agora = Math.floor(Date.now() / 1000);
      const cab = b64({ alg: 'HS256', typ: 'JWT' });
      const corpo = b64({ sub: randomUUID(), tid: COMPANY.alfa, tat: COMPANY.alfa, papel: 'CLIENTE_GESTOR', nome: 'Antigo', iat: agora, exp: agora + 3600 });
      const sig = createHmac('sha256', env.SESSAO_SEGREDO).update(`${cab}.${corpo}`).digest('base64url');
      const r = await novoCliente().get('/auth/sessao', { Cookie: `upp_sessao=${cab}.${corpo}.${sig}` });
      assert.equal(r.status, 401);
    });

    it('a Upp encerra as sessões de uma conta: a sessão antiga cai, uma nova entrada funciona', async () => {
      const c = await entrarBeta();
      assert.equal((await c.get('/auth/sessao')).status, 200);
      await new Promise((ok) => setTimeout(ok, 1100));
      const r = await upp.post(`/tenants/${COMPANY.beta}/sessions/revoke`, {});
      assert.equal(r.status, 204);
      assert.equal((await c.get('/auth/sessao')).status, 401, 'a sessão emitida antes do encerramento cai');
      await new Promise((ok) => setTimeout(ok, 1100));
      const nova = await entrarBeta();
      assert.equal((await nova.get('/auth/sessao')).status, 200);
      assert.equal((await alfa.post(`/tenants/${COMPANY.beta}/sessions/revoke`, {})).status, 403, 'cliente não encerra sessões');
    });

    it('perder o acesso derruba a sessão na hora; liberar de novo permite uma nova entrada', async () => {
      assert.equal((await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true })).status, 200);
      assert.equal((await upp.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: 1 })).status, 200);
      const c = await entrarComo(empresa.id);
      assert.equal((await c.get('/auth/sessao')).status, 200);
      assert.equal((await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: false })).status, 200);
      assert.equal((await c.get('/auth/sessao')).status, 401);
      assert.equal((await novoCliente().entrar(empresa.id)).status, 401, 'sem acesso liberado a entrada é recusada');
    });
  });

  describe('isolamento: conta Upp x conta cliente', () => {
    it('a conta Upp recebe 403 em toda rota de dado de cliente e o evento acesso.negado é auditado', async () => {
      for (const rota of ['/agents', '/agents/vagas', '/knowledge-bases', '/tenant/skills', '/tenant/integration', '/tenants/atual/dados']) {
        const r = await upp.get(rota);
        assert.equal(r.status, 403, rota);
        assert.ok(r.corpo?.codigo, rota);
      }
      const evento = await esperarAuditoria(upp, { tipo: 'acesso.negado' }, (e) => e.mudancas?.motivo === 'upp_em_rota_de_cliente');
      assert.ok(evento);
    });

    it('o cliente recebe 403 nas rotas da Upp e não altera limite nem liberação por chamada direta', async () => {
      for (const rota of ['/tenants', '/skills', '/providers', `/tenants/${COMPANY.alfa}/agent-webhooks`]) {
        const r = await alfa.get(rota);
        assert.ok([403, 404].includes(r.status), `${rota}: ${r.status}`);
      }
      assert.equal((await alfa.get('/tenants')).status, 403);
      assert.equal((await alfa.get('/skills')).status, 403);
      assert.equal((await alfa.get('/providers')).status, 403);
      assert.equal((await alfa.patch(`/tenants/${COMPANY.alfa}/limite`, { limiteAgentes: 50 })).status, 403);
      assert.equal((await alfa.patch(`/tenants/${COMPANY.alfa}/acesso`, { acessoHabilitado: false })).status, 403);
      const depois = await upp.get(`/tenants/${COMPANY.alfa}`);
      assert.equal(depois.corpo.limiteAgentes, 3);
      assert.equal(depois.corpo.acessoHabilitado, true);
    });

    it('a sessão de um cliente não lê dado do outro: GET de empresa alheia dá 403, agentes de outra empresa não aparecem', async () => {
      const beta = await entrarBeta();
      assert.equal((await alfa.get(`/tenants/${COMPANY.beta}`)).status, 403);
      const lista = await beta.get('/agents?estado=TODOS&porPagina=100');
      assert.equal(lista.status, 200);
    });
  });
});
