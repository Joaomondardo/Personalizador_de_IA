// Aceite F1: módulo empresas (tenants, limite, dados da empresa, integração da conta, equipes) na visão do cliente.
// A conta Upp administra as empresas; a conta de cliente edita só os dados da própria empresa e a integração dela.
// Não altera as empresas do seed: cria empresas únicas e as fecha no fim.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { COMPANY, exigirApi, SLUG_ANTIGO } from './ajudantes.mjs';
import { criarEmpresaDeTeste, entrarAlfa, entrarComo, entrarUpp, esperarAuditoria, limpar } from './ajudantes-acesso.mjs';

describe('empresas: tenants, limite, dados da empresa e integração da conta', () => {
  let upp;
  let alfa;
  let empresa;
  let cliente;

  before(async () => {
    await exigirApi();
    upp = await entrarUpp();
    alfa = await entrarAlfa();
    empresa = await criarEmpresaDeTeste(upp, 'emp');
    await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    cliente = await entrarComo(empresa.id);
  });

  after(async () => {
    await limpar(upp, { empresas: empresa ? [empresa] : [] });
  });

  it('empresa nasce com acesso desabilitado e limite 0; company (uuid) é obrigatório e único; o servidor gera o slug', async () => {
    const nova = await criarEmpresaDeTeste(upp, 'nasce');
    const r = await upp.get(`/tenants/${nova.id}`);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.acessoHabilitado, false);
    assert.equal(r.corpo.limiteAgentes, 0);
    assert.equal(r.corpo.master, false);
    assert.equal(r.corpo.totalUsuarios, undefined, 'não existe mais contagem de usuários');
    assert.match(r.corpo.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    assert.match(r.corpo.slug, /^[a-z0-9-]+$/);
    assert.notEqual(r.corpo.slug, r.corpo.id);
    assert.equal(r.corpo.company, undefined, 'a resposta da Upp não tem mais o campo company');
    assert.equal(r.corpo.integracao.uppchannelConfigurada, false);
    assert.equal(r.corpo.integracao.webhookConfigurado, undefined, 'o webhook agora é por agente');

    // Duas empresas com o mesmo nome são aceitas: o slug ganha sufixo e o id é outro.
    const gemea = await upp.post('/tenants', { company: randomUUID(), nome: nova.nome });
    assert.equal(gemea.status, 201);
    assert.notEqual(gemea.corpo.id, nova.id);
    assert.notEqual(gemea.corpo.slug, r.corpo.slug);

    // company é o uuid informado pela Upp: repetido é conflito de negócio; ausente, slug ou texto livre viram 400.
    const repetido = await upp.post('/tenants', { company: nova.id, nome: 'Outra' });
    assert.equal(repetido.status, 409);
    assert.equal(repetido.corpo.codigo, 'COMPANY_EM_USO');
    assert.equal((await upp.post('/tenants', { company: nova.id.toUpperCase(), nome: 'Outra' })).status, 409, 'forma canônica');
    for (const company of [undefined, '', 'demo-alfa', 'valor-livre', nova.slug, 'x'.repeat(100)]) {
      const ruim = await upp.post('/tenants', { ...(company === undefined ? {} : { company }), nome: 'Qualquer' });
      assert.equal(ruim.status, 400, `company=${company}`);
    }
    assert.equal((await upp.post('/tenants', { company: randomUUID(), slug: 'meu-slug', nome: 'Qualquer' })).status, 400, 'slug no corpo');
    await limpar(upp, { empresas: [{ id: gemea.corpo.id }, nova] });
  });

  it('só a conta Upp cria empresa; a conta de cliente recebe 403', async () => {
    assert.equal((await alfa.post('/tenants', { company: randomUUID(), nome: 'Nao Deve Criar' })).status, 403);
  });

  it('lista com busca por nome; o cliente não lista; as contas do seed aparecem com o rótulo interno', async () => {
    const r = await upp.get(`/tenants?busca=${encodeURIComponent(empresa.nome.slice(0, 12))}`);
    assert.equal(r.status, 200);
    assert.ok(r.corpo.itens.find((e) => e.id === empresa.id));
    const todas = await upp.get('/tenants');
    const ids = todas.corpo.itens.map((e) => e.id);
    for (const [nome, id] of Object.entries(COMPANY)) assert.ok(ids.includes(id), `falta ${nome}`);
    const slugs = todas.corpo.itens.map((e) => e.slug);
    for (const s of Object.values(SLUG_ANTIGO)) assert.ok(slugs.includes(s), `falta o rótulo interno ${s}`);
    assert.equal((await alfa.get('/tenants')).status, 403);
    assert.equal((await cliente.get(`/tenants/${empresa.id}`)).status, 403);
  });

  it('o cliente não altera liberação nem limite (403, também por chamada direta)', async () => {
    for (const quem of [cliente, alfa]) {
      assert.equal((await quem.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: 99 })).status, 403);
      assert.equal((await quem.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: false })).status, 403);
    }
    const r = await upp.get(`/tenants/${empresa.id}`);
    assert.equal(r.corpo.limiteAgentes, 0);
    assert.equal(r.corpo.acessoHabilitado, true);
  });

  it('a Upp altera o limite; valores inválidos são recusados; a mudança é auditada com antes e depois', async () => {
    for (const ruim of [-1, 1.5, '3', null, 10_001]) {
      assert.equal((await upp.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: ruim })).status, 400, `limite ${ruim}`);
    }
    const r = await upp.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: 5 });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.limiteAgentes, 5);
    const reduzido = await upp.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: 2 });
    assert.equal(reduzido.corpo.limiteAgentes, 2);
    const evento = await esperarAuditoria(
      upp,
      { tipo: 'tenant.limite_alterado', tenantId: empresa.id },
      (e) => e.mudancas?.antes?.limiteAgentes === 5 && e.mudancas?.depois?.limiteAgentes === 2,
    );
    assert.ok(evento, 'auditoria do limite (5 para 2) não encontrada');
    assert.equal(evento.entidadeId, empresa.id);
    assert.equal(evento.papel, 'MASTER');
  });

  it('habilitar e desabilitar o acesso é auditado; a conta Upp nunca é desabilitada', async () => {
    const off = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: false });
    assert.equal(off.status, 200);
    assert.equal(off.corpo.acessoHabilitado, false);
    const on = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    assert.equal(on.corpo.acessoHabilitado, true);
    const evento = await esperarAuditoria(
      upp,
      { tipo: 'tenant.acesso_alterado', tenantId: empresa.id },
      (e) => e.mudancas?.antes?.acessoHabilitado === true && e.mudancas?.depois?.acessoHabilitado === false,
    );
    assert.ok(evento);
    const recusa = await upp.patch(`/tenants/${COMPANY.upp}/acesso`, { acessoHabilitado: false });
    assert.equal(recusa.status, 409);
    assert.equal(recusa.corpo.codigo, 'MASTER_NAO_DESABILITAVEL');
    assert.equal((await upp.get(`/tenants/${COMPANY.upp}`)).corpo.acessoHabilitado, true);
  });

  it('desabilitar a empresa derruba a sessão do cliente na hora', async () => {
    const outra = await criarEmpresaDeTeste(upp, 'derruba');
    await upp.patch(`/tenants/${outra.id}/acesso`, { acessoHabilitado: true });
    const c = await entrarComo(outra.id);
    assert.equal((await c.get('/auth/sessao')).status, 200);
    await upp.patch(`/tenants/${outra.id}/acesso`, { acessoHabilitado: false });
    assert.equal((await c.get('/auth/sessao')).status, 401);
    await limpar(upp, { empresas: [outra] });
  });

  it('dados da empresa: a Upp edita tudo; a conta de cliente edita só setor, produtos, diferenciais, público e horário de atendimento', async () => {
    const upp1 = await upp.patch(`/tenants/${empresa.id}/dados`, { nome: `${empresa.nome} (editada)`, setor: 'Setor da Upp' });
    assert.equal(upp1.status, 200);
    assert.equal(upp1.corpo.setor, 'Setor da Upp');

    const lido = await cliente.get('/tenants/atual/dados');
    assert.equal(lido.status, 200);
    assert.equal(lido.corpo.id, empresa.id);
    assert.equal(lido.corpo.podeEditar, undefined, 'o campo podeEditar não existe mais');
    assert.equal(lido.corpo.acessoHabilitado, undefined, 'o cliente não vê a liberação');
    assert.equal(lido.corpo.integracao, undefined, 'o cliente não vê a integração');

    const editou = await cliente.patch('/tenants/atual/dados', { setor: 'Varejo', produtos: 'Camisetas', diferenciais: 'Entrega rápida', publicoAlvo: 'Jovens' });
    assert.equal(editou.status, 200);
    assert.equal(editou.corpo.setor, 'Varejo');
    assert.equal(editou.corpo.publicoAlvo, 'Jovens');

    // Horário de atendimento da equipe: texto livre, até 1.000 caracteres, editado pelo cliente (vale para todos os agentes da empresa).
    const horario = 'Segunda a sexta, das 9h às 18h. Sábado, das 9h às 13h.';
    const comHorario = await cliente.patch('/tenants/atual/dados', { horarioAtendimento: `  ${horario}  ` });
    assert.equal(comHorario.status, 200, JSON.stringify(comHorario.corpo));
    assert.equal(comHorario.corpo.horarioAtendimento, horario, 'o servidor apara os espaços');
    assert.equal((await cliente.get('/tenants/atual/dados')).corpo.horarioAtendimento, horario);
    assert.equal((await upp.get(`/tenants/${empresa.id}`)).corpo.horarioAtendimento, horario, 'a Upp vê o horário da empresa');
    const longo = await cliente.patch('/tenants/atual/dados', { horarioAtendimento: 'x'.repeat(1001) });
    assert.equal(longo.status, 400, JSON.stringify(longo.corpo));
    assert.equal((await cliente.get('/tenants/atual/dados')).corpo.horarioAtendimento, horario, 'a recusa não altera o valor');
    const limpo = await cliente.patch('/tenants/atual/dados', { horarioAtendimento: '' });
    assert.equal(limpo.status, 200, JSON.stringify(limpo.corpo));
    assert.equal(limpo.corpo.horarioAtendimento, '');

    const nomeBloqueado = await cliente.patch('/tenants/atual/dados', { nome: 'Nome novo' });
    assert.equal(nomeBloqueado.status, 403);
    assert.equal(nomeBloqueado.corpo.codigo, 'CAMPO_BLOQUEADO');
    assert.equal((await cliente.patch('/tenants/atual/dados', {})).status, 400);

    // Por esta rota o cliente nunca alcança outra empresa nem a liberação.
    assert.equal((await cliente.patch(`/tenants/${empresa.id}/dados`, { setor: 'x' })).status, 403);
    assert.equal((await cliente.patch('/tenants/atual/dados', { acessoHabilitado: false, limiteAgentes: 50 })).status, 400);
    const depois = await upp.get(`/tenants/${empresa.id}`);
    assert.equal(depois.corpo.acessoHabilitado, true);
    assert.equal(depois.corpo.limiteAgentes, 2);

    // A conta Upp não lê nem grava pela rota do cliente.
    assert.equal((await upp.get('/tenants/atual/dados')).status, 403);
    const auditoria = await esperarAuditoria(upp, { tipo: 'tenant.dados_alterados', tenantId: empresa.id }, (e) => e.autorId === empresa.id);
    assert.ok(auditoria, 'a edição do cliente precisa constar na auditoria com o ator da conta');
  });

  it('a conta de uma empresa não enxerga nem altera outra; dados do seed ficam intactos', async () => {
    const alfaDados = await alfa.get('/tenants/atual/dados');
    assert.equal(alfaDados.corpo.id, COMPANY.alfa);
    assert.equal(alfaDados.corpo.company, undefined, 'o cliente não recebe company nem slug');
    assert.equal(alfaDados.corpo.slug, undefined);
    assert.notEqual(alfaDados.corpo.id, empresa.id);
    assert.equal((await alfa.get(`/tenants/${empresa.id}`)).status, 403);
    assert.equal((await alfa.patch(`/tenants/${empresa.id}/dados`, { setor: 'invasao' })).status, 403);
  });

  it('integração da conta: token Uppchannel cifrado (só 4 finais) pela rota do cliente; a Upp não usa essa rota; o token nunca volta', async () => {
    const token = `tok-uppchannel-${Math.random().toString(36).slice(2)}-ABCD`;
    const r = await cliente.put('/tenant/integration', { uppchannelToken: token });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.uppchannel.configurada, true);
    assert.equal(r.corpo.uppchannel.tokenFinal, 'ABCD');
    assert.ok(!r.texto.includes(token), 'o token não pode voltar na resposta');

    const lido = await cliente.get('/tenant/integration');
    assert.equal(lido.status, 200);
    assert.equal(lido.corpo.uppchannel.tokenFinal, 'ABCD');
    assert.ok(!lido.texto.includes(token));
    const naUpp = await upp.get(`/tenants/${empresa.id}`);
    assert.equal(naUpp.corpo.integracao.uppchannelConfigurada, true);
    assert.ok(!naUpp.texto.includes(token));

    const novo = await cliente.put('/tenant/integration', { uppchannelToken: `${token}-novo-WXYZ` });
    assert.equal(novo.corpo.uppchannel.tokenFinal, 'WXYZ');
    assert.equal((await upp.put('/tenant/integration', { uppchannelToken: 'x'.repeat(20) })).status, 403, 'a conta Upp não grava integração de cliente');
    assert.equal((await upp.put(`/tenants/${empresa.id}/integracao`, { uppchannelToken: 'x'.repeat(20) })).status, 404, 'a rota antiga não existe mais');
    assert.equal((await cliente.put('/tenant/integration', { uppchannelToken: 'curto' })).status, 400);

    const evento = await esperarAuditoria(upp, { tipo: 'tenant.integracao_alterada', tenantId: empresa.id }, () => true);
    assert.ok(evento);
    assert.ok(!JSON.stringify(evento).includes(token), 'auditoria sem o token');

    const removeu = await cliente.put('/tenant/integration', { uppchannelToken: null });
    assert.equal(removeu.corpo.uppchannel.configurada, false);
    assert.equal(removeu.corpo.uppchannel.tokenFinal, null);
  });

  it('equipes: a rota de leitura saiu (o editor não a usa); a escrita da Upp também não existe', async () => {
    assert.equal((await alfa.get('/equipes')).status, 404);
    assert.equal((await upp.post(`/tenants/${empresa.id}/equipes`, { nome: 'X', uppchannelId: 'x' })).status, 404);
    assert.equal((await upp.get(`/tenants/${empresa.id}/equipes`)).status, 404);
  });

  it('rotas com :id exigem uuid e empresa existente', async () => {
    assert.equal((await upp.get('/tenants/nao-e-uuid')).status, 400);
    assert.equal((await upp.get('/tenants/00000000-0000-4000-8000-000000000000')).status, 404);
  });
});
