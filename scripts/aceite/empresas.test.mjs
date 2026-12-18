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

  it('rota de transição /dados: a Upp edita o nome interno e produtos; o cliente só produtos; horário, setor, diferenciais e público saíram (EMP-4)', async () => {
    const upp1 = await upp.patch(`/tenants/${empresa.id}/dados`, { nome: `${empresa.nome} (editada)`, produtos: 'Produtos da Upp' });
    assert.equal(upp1.status, 200);
    assert.equal(upp1.corpo.produtos, 'Produtos da Upp');

    const lido = await cliente.get('/tenants/atual/dados');
    assert.equal(lido.status, 200);
    assert.equal(lido.corpo.id, empresa.id);
    assert.equal(lido.corpo.podeEditar, undefined, 'o campo podeEditar não existe mais');
    assert.equal(lido.corpo.acessoHabilitado, undefined, 'o cliente não vê a liberação');
    assert.equal(lido.corpo.integracao, undefined, 'o cliente não vê a integração');

    const editou = await cliente.patch('/tenants/atual/dados', { produtos: 'Camisetas' });
    assert.equal(editou.status, 200);
    assert.equal(editou.corpo.produtos, 'Camisetas');

    // Horário (DEV-364), setor, diferenciais e público-alvo (EMP-4) saíram desta rota: enviados, são recusados; a leitura não os traz.
    for (const corpo of [{ horarioAtendimento: 'Segunda a sexta, das 9h às 18h.' }, { setor: 'Varejo' }, { diferenciais: 'Entrega rápida' }, { publicoAlvo: 'Jovens' }]) {
      const r = await cliente.patch('/tenants/atual/dados', corpo);
      assert.equal(r.status, 400, JSON.stringify(r.corpo));
    }
    assert.equal((await upp.patch(`/tenants/${empresa.id}/dados`, { setor: 'Setor da Upp' })).status, 400);
    const lidoCliente = (await cliente.get('/tenants/atual/dados')).corpo;
    const lidoUpp = (await upp.get(`/tenants/${empresa.id}`)).corpo;
    for (const campo of ['horarioAtendimento', 'setor', 'diferenciais', 'publicoAlvo']) {
      assert.equal(lidoCliente[campo], undefined, campo);
      assert.equal(lidoUpp[campo], undefined, campo);
    }

    const nomeBloqueado = await cliente.patch('/tenants/atual/dados', { nome: 'Nome novo' });
    assert.equal(nomeBloqueado.status, 403);
    assert.equal(nomeBloqueado.corpo.codigo, 'CAMPO_BLOQUEADO');
    assert.equal((await cliente.patch('/tenants/atual/dados', {})).status, 400);

    // Por esta rota o cliente nunca alcança outra empresa nem a liberação.
    assert.equal((await cliente.patch(`/tenants/${empresa.id}/dados`, { produtos: 'x' })).status, 403);
    assert.equal((await cliente.patch('/tenants/atual/dados', { acessoHabilitado: false, limiteAgentes: 50 })).status, 400);
    const depois = await upp.get(`/tenants/${empresa.id}`);
    assert.equal(depois.corpo.acessoHabilitado, true);
    assert.equal(depois.corpo.limiteAgentes, 2);

    // A conta Upp não lê nem grava pela rota do cliente.
    assert.equal((await upp.get('/tenants/atual/dados')).status, 403);
    const auditoria = await esperarAuditoria(upp, { tipo: 'tenant.dados_alterados', tenantId: empresa.id }, (e) => e.autorId === empresa.id);
    assert.ok(auditoria, 'a edição do cliente precisa constar na auditoria com o ator da conta');
  });

  it('dados da empresa com rascunho e versões (DEV-364): salvar, publicar, listar, restaurar e descartar; nome da conta no login', async () => {
    const outra = await criarEmpresaDeTeste(upp, 'versoes');
    await upp.patch(`/tenants/${outra.id}/acesso`, { acessoHabilitado: true });
    const gestor = await entrarComo(outra.id);
    const CNPJ = '11.222.333/0001-81';
    try {
      // Antes da 1ª publicação: nada publicado e o login mostra o nome interno dado pela Upp na criação.
      const inicio = await gestor.get('/tenants/atual/empresa');
      assert.equal(inicio.status, 200, JSON.stringify(inicio.corpo));
      assert.equal(inicio.corpo.publicada, null);
      assert.equal(inicio.corpo.rascunho.revisao, 0);
      assert.equal(inicio.corpo.rascunho.dados.setor, 'Teste', 'o rascunho nasce com o setor enviado na criação');
      assert.equal((await gestor.get('/auth/sessao')).corpo.conta.nome, outra.nome);

      // Salvar: CNPJ com máscara é guardado normalizado; inválido é recusado por campo; campo desconhecido, 400.
      const salvo = await gestor.patch('/tenants/atual/empresa', { revisaoBase: 0, razaoSocial: 'Versões Comércio Ltda', nomeFantasia: `Fantasia ${outra.sufixo}`, cnpj: CNPJ });
      assert.equal(salvo.status, 200, JSON.stringify(salvo.corpo));
      assert.equal(salvo.corpo.rascunho.dados.cnpj, '11222333000181');
      assert.equal(salvo.corpo.rascunho.revisao, 1);
      assert.equal((await gestor.patch('/tenants/atual/empresa', { revisaoBase: 1, cnpj: '11.222.333/0001-82' })).status, 400);
      assert.equal((await gestor.patch('/tenants/atual/empresa', { revisaoBase: 1, horarioAtendimento: 'x' })).status, 400);
      assert.equal((await gestor.patch('/tenants/atual/empresa', { setor: 'sem revisão' })).status, 400);

      // Quem salva com a revisão velha (outra pessoa gravou antes) é recusado com o aviso e a revisão atual.
      const velho = await gestor.patch('/tenants/atual/empresa', { revisaoBase: 0, setor: 'Chegou depois' });
      assert.equal(velho.status, 409, JSON.stringify(velho.corpo));
      assert.equal(velho.corpo.codigo, 'RASCUNHO_DESATUALIZADO');
      assert.equal((await gestor.get('/tenants/atual/empresa')).corpo.rascunho.dados.setor, 'Teste');

      // Publicar: nota obrigatória; depois o login e a lista da Upp mostram o nome fantasia publicado.
      assert.equal((await gestor.post('/tenants/atual/empresa/publish', { nota: ' ' })).status, 400);
      const publicado = await gestor.post('/tenants/atual/empresa/publish', { nota: 'Primeira publicação' });
      assert.ok([200, 201].includes(publicado.status), JSON.stringify(publicado.corpo));
      assert.equal(publicado.corpo.publicada.numero, 1);
      assert.equal(publicado.corpo.temAlteracoes, false);
      assert.equal((await gestor.post('/tenants/atual/empresa/publish', { nota: 'De novo' })).corpo.codigo, 'SEM_ALTERACOES');
      assert.equal((await gestor.get('/auth/sessao')).corpo.conta.nome, `Fantasia ${outra.sufixo}`);
      const naLista = await upp.get(`/tenants?busca=${encodeURIComponent(`Fantasia ${outra.sufixo}`)}`);
      assert.deepEqual(naLista.corpo.itens.map((e) => e.id), [outra.id]);

      // A Upp edita e publica a versão 2 pela rota dela; a rota do cliente é fechada para a Upp.
      assert.equal((await upp.get('/tenants/atual/empresa')).status, 403);
      const daUpp = await upp.patch(`/tenants/${outra.id}/empresa`, { revisaoBase: 1, setor: 'Varejo' });
      assert.equal(daUpp.status, 200, JSON.stringify(daUpp.corpo));
      const v2 = await upp.post(`/tenants/${outra.id}/empresa/publish`, { nota: 'Setor ajustado' });
      assert.equal(v2.corpo.publicada.numero, 2);
      const versoes = await gestor.get('/tenants/atual/empresa/versions');
      assert.deepEqual(versoes.corpo.itens.map((v) => [v.numero, v.nota, v.vigente]), [[2, 'Setor ajustado', true], [1, 'Primeira publicação', false]]);
      assert.deepEqual((await upp.get(`/tenants/${outra.id}/empresa/versions`)).corpo.itens.map((v) => v.numero), [2, 1]);

      // Ver o conteúdo de uma versão (HIS-3): cliente e Upp, cada um pela rota dele; a lista continua sem o conteúdo.
      assert.equal(versoes.corpo.itens[0].dados, undefined);
      const umaVersao = await gestor.get('/tenants/atual/empresa/versions/1');
      assert.equal(umaVersao.status, 200, JSON.stringify(umaVersao.corpo));
      assert.equal(umaVersao.corpo.numero, 1);
      assert.equal(umaVersao.corpo.vigente, false);
      assert.equal(umaVersao.corpo.dados.setor, 'Teste');
      assert.equal(umaVersao.corpo.dados.cnpj, '11222333000181');
      assert.equal((await upp.get(`/tenants/${outra.id}/empresa/versions/2`)).corpo.dados.setor, 'Varejo');
      assert.equal((await gestor.get('/tenants/atual/empresa/versions/99')).status, 404);
      assert.equal((await gestor.get('/tenants/atual/empresa/versions/abc')).status, 400);
      assert.equal((await alfa.get(`/tenants/${outra.id}/empresa/versions/1`)).status, 403);
      assert.equal((await upp.get('/tenants/atual/empresa/versions/1')).status, 403);

      // Comparar versões (HIS-3), no formato do agente: por etapa, antes e depois, quem e quando.
      const cmp = await gestor.get('/tenants/atual/empresa/versions/compare?a=1&b=2');
      assert.equal(cmp.status, 200, JSON.stringify(cmp.corpo));
      assert.deepEqual(cmp.corpo.etapas, [{ etapa: 'empresa', mudancas: [{ campo: 'empresa.setor', de: 'Teste', para: 'Varejo' }] }]);
      assert.equal(cmp.corpo.versaoB.numero, 2);
      assert.equal(typeof cmp.corpo.versaoB.autorNome, 'string');
      assert.ok(cmp.corpo.versaoB.criadoEm);
      assert.deepEqual((await upp.get(`/tenants/${outra.id}/empresa/versions/compare?a=1&b=2`)).corpo.etapas, cmp.corpo.etapas);
      assert.equal((await gestor.get('/tenants/atual/empresa/versions/compare?a=1&b=99')).status, 404);
      assert.equal((await gestor.get('/tenants/atual/empresa/versions/compare?a=1')).status, 400);
      assert.equal((await alfa.get(`/tenants/${outra.id}/empresa/versions/compare?a=1&b=2`)).status, 403);

      // Restaurar muda só o rascunho; por cima de alterações não publicadas pede confirmação.
      const restaurado = await gestor.post('/tenants/atual/empresa/versions/1/restore', {});
      assert.ok([200, 201].includes(restaurado.status), JSON.stringify(restaurado.corpo));
      assert.equal(restaurado.corpo.rascunho.dados.setor, 'Teste');
      assert.equal(restaurado.corpo.publicada.numero, 2);
      assert.equal(restaurado.corpo.publicada.dados.setor, 'Varejo');
      const semConfirmar = await gestor.post('/tenants/atual/empresa/versions/2/restore', {});
      assert.equal(semConfirmar.status, 409);
      assert.equal(semConfirmar.corpo.codigo, 'CONFIRMACAO_NECESSARIA');
      assert.equal((await gestor.post('/tenants/atual/empresa/versions/99/restore', { confirmar: true })).status, 404);
      assert.equal((await gestor.post('/tenants/atual/empresa/versions/abc/restore', {})).status, 400);

      // Descartar volta o rascunho ao publicado.
      const descartado = await gestor.post('/tenants/atual/empresa/discard', {});
      assert.ok([200, 201].includes(descartado.status), JSON.stringify(descartado.corpo));
      assert.equal(descartado.corpo.rascunho.dados.setor, 'Varejo');
      assert.equal(descartado.corpo.temAlteracoes, false);

      // Outra empresa não alcança estes dados; a rota de transição (/dados) não traz mais o setor (EMP-4).
      assert.equal((await alfa.get(`/tenants/${outra.id}/empresa`)).status, 403);
      assert.equal((await alfa.post(`/tenants/${outra.id}/empresa/publish`, { nota: 'x' })).status, 403);
      assert.equal((await gestor.get('/tenants/atual/dados')).corpo.setor, undefined);

      // Auditoria: só os nomes dos campos, nunca o CNPJ.
      const evento = await esperarAuditoria(upp, { tipo: 'empresa.publicada', tenantId: outra.id }, () => true);
      assert.ok(evento, 'a publicação precisa constar na auditoria');
      const alterados = await esperarAuditoria(upp, { tipo: 'tenant.dados_alterados', tenantId: outra.id }, (e) => JSON.stringify(e).includes('cnpj'));
      assert.ok(alterados, 'a gravação do rascunho precisa constar na auditoria');
      assert.ok(!JSON.stringify(alterados).includes('11222333000181'), 'o CNPJ não vai para a auditoria');
    } finally {
      await limpar(upp, { empresas: [outra] });
    }
  });

  it('a conta de uma empresa não enxerga nem altera outra; dados do seed ficam intactos', async () => {
    const alfaDados = await alfa.get('/tenants/atual/dados');
    assert.equal(alfaDados.corpo.id, COMPANY.alfa);
    assert.equal(alfaDados.corpo.company, undefined, 'o cliente não recebe company nem slug');
    assert.equal(alfaDados.corpo.slug, undefined);
    assert.notEqual(alfaDados.corpo.id, empresa.id);
    assert.equal((await alfa.get(`/tenants/${empresa.id}`)).status, 403);
    assert.equal((await alfa.patch(`/tenants/${empresa.id}/dados`, { produtos: 'invasao' })).status, 403);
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
