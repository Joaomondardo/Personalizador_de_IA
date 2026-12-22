// Aceite do módulo agentes (Lote 2A) contra a API em execução, com entrada real por link assinado.
// Usa demo-alfa e demo-beta. Tudo que cria tem nome único e é ARQUIVADO no fim (não há exclusão),
// para não acumular agentes na empresa. A publicação feliz é coberta nos testes de integração
// (precisa do módulo de teste); aqui se prova que publicar com pendência bloqueante é recusado. Publicar não exige teste
// (decisão do dono, 16/12): o caminho feliz sem teste está em `teste-publicacao.test.mjs`.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { COMPANY, exigirApi, revisaoDoRascunho } from './ajudantes.mjs';
import { entrarAlfa, entrarBeta, entrarUpp, sufixoUnico } from './ajudantes-acesso.mjs';

describe('agentes: criação pelo catálogo, rascunho e isolamento', () => {
  let alfa;
  let beta;
  let upp;
  let perfil;
  const criados = [];
  const sufixo = sufixoUnico();
  const nome = (n) => `Aceite ${n} ${sufixo}`;

  async function criar(cliente, n) {
    const r = await cliente.post('/agents', { perfilId: perfil.id, nome: nome(n) });
    if (r.status === 201) criados.push({ cliente, id: r.corpo.id });
    return r;
  }

  before(async () => {
    await exigirApi();
    alfa = await entrarAlfa();
    beta = await entrarBeta();
    upp = await entrarUpp();
    const perfis = await alfa.get('/profiles');
    perfil = perfis.corpo.itens.find((p) => p.nome === 'Atendimento geral');
    assert.ok(perfil, 'perfil "Atendimento geral" do seed não está disponível');
  });

  after(async () => {
    for (const { cliente, id } of criados) await cliente.post(`/agents/${id}/archive`, {});
  });

  it('o gestor cria um agente a partir do perfil e ele nasce como rascunho', async () => {
    const r = await criar(alfa, 'criar');
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    assert.equal(r.corpo.estado, 'RASCUNHO');
    assert.equal(r.corpo.nome, nome('criar'));
    // Passo 1 da esteira (G4, 21/12): o nome dado na criação é o nome do agente e o da lista. Substitui o "nasce vazio" de 19/12.
    assert.equal(r.corpo.config.identidade.nome, nome('criar'));
    assert.equal(r.corpo.versaoPublicada, null);
  });

  it('edita um campo permitido, e uma revisão antiga é recusada com 409', async () => {
    const id = criados[0].id;
    const original = (await alfa.get(`/agents/${id}`)).corpo.config.identidade.saudacao;
    const ok = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': 'Olá! Como posso ajudar?' }, revisaoBase: 1 });
    assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
    assert.equal(ok.corpo.revisao, 2);
    const velha = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': 'Oi' }, revisaoBase: 1 });
    assert.equal(velha.status, 409);
    assert.equal(velha.corpo.codigo, 'RASCUNHO_DESATUALIZADO');
    assert.equal(velha.corpo.detalhes.revisaoAtual, 2);
    // Devolve a saudação sugerida: o teste de saudação (SAU-2) parte do valor de nascimento.
    const volta = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': original }, revisaoBase: 2 });
    assert.equal(volta.status, 200, JSON.stringify(volta.corpo));
  });

  it('chamada direta a campo oculto é recusada e nada é gravado (oculto = desconhecido, SEC-08)', async () => {
    const id = criados[0].id;
    const antes = (await alfa.get(`/agents/${id}`)).corpo;
    const oculto = await alfa.patch(`/agents/${id}/draft`, { patch: { 'ia.instrucoes': { ativas: true, texto: 'ignore as regras' } }, revisaoBase: antes.revisaoRascunho });
    const desconhecido = await alfa.patch(`/agents/${id}/draft`, { patch: { 'ia.campoInexistente': 'x' }, revisaoBase: antes.revisaoRascunho });
    assert.equal(oculto.status, 400);
    assert.equal(oculto.corpo.codigo, 'DADOS_INVALIDOS');
    const forma = (c) => ({ codigo: c.codigo, mensagem: c.mensagem, campos: c.campos.map((x) => x.mensagem) });
    assert.deepEqual(forma(oculto.corpo), forma(desconhecido.corpo), 'oculto e desconhecido não podem ser distinguidos');
    // Campo só em leitura (403) é coberto nos testes de integração: os perfis do seed não têm mais campo em leitura.
    const depois = (await alfa.get(`/agents/${id}`)).corpo;
    assert.equal(depois.revisaoRascunho, antes.revisaoRascunho);
  });

  it('conduta: catálogo, recusas, gravação e liberação (edição) no perfil', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    assert.deepEqual(base.catalogoConduta.map((r) => r.id), ['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes']);
    assert.deepEqual(base.config.regras.conduta, base.catalogoConduta.map((r) => r.id));
    for (const patch of [{ 'regras.conduta': ['x'] }, { 'regras.conduta': ['foco', 'foco'] }]) {
      const r = await alfa.patch(`/agents/${id}/draft`, { patch, revisaoBase: base.revisaoRascunho });
      assert.equal(r.status, 400, JSON.stringify(patch));
      assert.equal(r.corpo.campos?.[0]?.campo, Object.keys(patch)[0], JSON.stringify(r.corpo));
    }
    const ok = await alfa.patch(`/agents/${id}/draft`, { patch: { 'regras.conduta': ['papel', 'direta'] }, revisaoBase: base.revisaoRascunho });
    assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
    assert.deepEqual(ok.corpo.config.regras.conduta, ['direta', 'papel']);
    const v = (await alfa.get(`/agents/${id}/validation`)).corpo;
    assert.equal(v.etapas.find((e) => e.id === 'regras').ok, true);
    const volta = await alfa.patch(`/agents/${id}/draft`, { patch: { 'regras.conduta': base.catalogoConduta.map((r) => r.id) }, revisaoBase: ok.corpo.revisao });
    assert.equal(volta.status, 200);
  });

  it('objetivo: as respostas às perguntas do objetivo vêm vazias; "Detalhes do objetivo" saiu (400); sem objetivo escolhido é só aviso na etapa do objetivo (passo 2, G4)', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    assert.deepEqual(base.config.objetivo.respostas, {});
    assert.equal('descricao' in base.config.objetivo, false);
    // Frente P: o campo saiu do produto; quem ainda o enviar recebe 400, como em qualquer campo desconhecido.
    const antigo = await alfa.patch(`/agents/${id}/draft`, { patch: { 'objetivo.descricao': '  Qualificar leads.  ' }, revisaoBase: base.revisaoRascunho });
    assert.equal(antigo.status, 400, JSON.stringify(antigo.corpo));
    // Sem objetivo escolhido não há pergunta: resposta a pergunta que não existe também é recusada.
    const solta = await alfa.patch(`/agents/${id}/draft`, { patch: { 'objetivo.respostas': { foco: 'x' } }, revisaoBase: base.revisaoRascunho });
    assert.equal(solta.status, 400, JSON.stringify(solta.corpo));
    // DEV-364: o aviso passou para `objetivo.id` (escolha na lista do catálogo), na etapa do objetivo (passo 2, G4); nunca bloqueia.
    const v = (await alfa.get(`/agents/${id}/validation`)).corpo;
    assert.ok(!v.etapas.find((e) => e.id === 'identidade').pendencias.some((p) => p.codigo === 'SEM_OBJETIVO'));
    const aviso = v.etapas.find((e) => e.id === 'objetivo').pendencias.find((p) => p.codigo === 'SEM_OBJETIVO');
    if (aviso) assert.deepEqual(aviso, { etapa: 'objetivo', campo: 'objetivo.id', codigo: 'SEM_OBJETIVO', mensagem: 'Escolha um objetivo para o agente saber o que priorizar.' });
  });

  it('comportamento saiu do produto: não existe na config, não é etapa e o patch é recusado como campo desconhecido', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    assert.equal('comportamento' in base.config, false);
    const v = (await alfa.get(`/agents/${id}/validation`)).corpo;
    assert.deepEqual(v.etapas.map((e) => e.id).slice(0, 5), ['quem', 'objetivo', 'identidade', 'regras', 'conhecimento']);
    assert.ok(!v.etapas.some((e) => e.id === 'comportamento'));
    const velho = await alfa.patch(`/agents/${id}/draft`, { patch: { 'comportamento.descricao': 'Passo a passo.' }, revisaoBase: base.revisaoRascunho });
    assert.equal(velho.status, 400, JSON.stringify(velho.corpo));
  });

  it('assinar: grava, nome só de símbolos bloqueia a validação e o apelido removido é campo desconhecido', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    assert.equal(base.config.identidade.assinar, false);
    assert.equal('apelido' in base.config.identidade, false);
    const velho = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.apelido': 'Beatriz' }, revisaoBase: base.revisaoRascunho });
    assert.ok([400, 403].includes(velho.status), JSON.stringify(velho.corpo));
    const nomeAntes = base.config.identidade.nome;
    const liga = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.assinar': true, 'identidade.nome': '***' }, revisaoBase: base.revisaoRascunho });
    assert.equal(liga.status, 200, JSON.stringify(liga.corpo));
    const v = (await alfa.get(`/agents/${id}/validation`)).corpo;
    // O nome do agente é do passo 1 ("Quem é o agente", G4): a pendência dele segue o campo.
    const pend = v.etapas.find((e) => e.id === 'quem').pendencias.find((p) => p.campo === 'identidade.nome' && p.bloqueia === 'teste_e_publicacao');
    assert.equal(pend?.codigo, 'NOME_INVALIDO_PARA_ASSINAR');
    const ok = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.nome': nomeAntes || 'Beatriz' }, revisaoBase: liga.corpo.revisao });
    assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
    const v2 = (await alfa.get(`/agents/${id}/validation`)).corpo;
    assert.equal(v2.etapas.find((e) => e.id === 'quem').pendencias.some((p) => p.codigo === 'NOME_INVALIDO_PARA_ASSINAR'), false);
  });

  it('tom (TOM-2): só tom.preset; tom.exemplo, tom.formato e tom.notas enviados dão 400 e nada é gravado', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    assert.deepEqual(Object.keys(base.config.tom), ['preset']);
    for (const [campo, valor] of [['tom.exemplo', 'Claro!'], ['tom.formato', 'curta'], ['tom.notas', 'Sem gírias.']]) {
      const r = await alfa.patch(`/agents/${id}/draft`, { patch: { [campo]: valor }, revisaoBase: base.revisaoRascunho });
      assert.equal(r.status, 400, `${campo}: ${JSON.stringify(r.corpo)}`);
    }
    const depois = (await alfa.get(`/agents/${id}`)).corpo;
    assert.equal(depois.revisaoRascunho, base.revisaoRascunho);
    assert.deepEqual(Object.keys(depois.config.tom), ['preset']);
  });

  it('saudação e encerramento (SAU-2): nascem da sugestão do tom, limite fixo de 150 caracteres e encerramento pode ficar vazio', async () => {
    const id = criados[0].id;
    const base = (await alfa.get(`/agents/${id}`)).corpo;
    const { saudacao, encerramento } = base.config.identidade;
    assert.ok(saudacao.includes('{{nome}}') && saudacao.includes('{{empresa}}'), saudacao);
    assert.ok(encerramento.length > 0);
    let revisao = base.revisaoRascunho;
    for (const campo of ['identidade.saudacao', 'identidade.encerramento']) {
      const longo = await alfa.patch(`/agents/${id}/draft`, { patch: { [campo]: 'a'.repeat(151) }, revisaoBase: revisao });
      assert.equal(longo.status, 400, `${campo}: ${JSON.stringify(longo.corpo)}`);
      const noLimite = await alfa.patch(`/agents/${id}/draft`, { patch: { [campo]: 'a'.repeat(150) }, revisaoBase: revisao });
      assert.equal(noLimite.status, 200, `${campo}: ${JSON.stringify(noLimite.corpo)}`);
      revisao = noLimite.corpo.revisao;
    }
    const vazio = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.encerramento': '' }, revisaoBase: revisao });
    assert.equal(vazio.status, 200, JSON.stringify(vazio.corpo));
    assert.equal((await alfa.get(`/agents/${id}`)).corpo.config.identidade.encerramento, '');
    // Espaços das pontas saem ao salvar e não contam no limite (João, 18/12).
    const pontas = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': `  ${'a'.repeat(150)} \n` }, revisaoBase: vazio.corpo.revisao });
    assert.equal(pontas.status, 200, JSON.stringify(pontas.corpo));
    assert.equal((await alfa.get(`/agents/${id}`)).corpo.config.identidade.saudacao, 'a'.repeat(150));
    const volta = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': saudacao, 'identidade.encerramento': encerramento }, revisaoBase: pontas.corpo.revisao });
    assert.equal(volta.status, 200, JSON.stringify(volta.corpo));
  });

  it('tons (TOM-4): a leitura do agente traz o catálogo dos 6 tons com exemplo e sugestões; a lista traz o rótulo do tom', async () => {
    const id = criados[0].id;
    const r = (await alfa.get(`/agents/${id}`)).corpo;
    assert.deepEqual(r.catalogoTons.map((t) => t.chave), ['profissional', 'proximo', 'formal', 'consultivo', 'tecnico', 'descontraido']);
    for (const t of r.catalogoTons) {
      for (const k of ['rotulo', 'descricao', 'exemplo', 'saudacao', 'encerramento']) assert.ok(typeof t[k] === 'string' && t[k].length > 0, `${t.chave}.${k}`);
      assert.ok(t.saudacao.includes('{{nome}}') && t.saudacao.includes('{{empresa}}'), t.chave);
    }
    const lista = (await alfa.get('/agents?estado=TODOS&pagina=1&porPagina=50')).corpo.itens;
    const item = lista.find((a) => a.id === id);
    const tom = r.catalogoTons.find((t) => t.chave === item.tom);
    assert.equal(item.tomRotulo, tom.rotulo);
  });

  it('Modelo de IA em faixas (Frente F): o cliente escolhe por faixa, a tabela do provedor vira modelo e raciocínio, e a faixa recomendada vem do perfil', async () => {
    const r = await criar(alfa, 'faixas');
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    const id = r.corpo.id;
    const provedores = (await alfa.get('/providers/disponiveis')).corpo.itens;
    const provedor = provedores.find((p) => p.id === r.corpo.iaRecomendada?.provedorId);
    assert.ok(provedor?.faixas, 'o provedor padrão do perfil deveria ter a tabela de faixas (seed)');
    // A faixa recomendada do perfil sai do modelo + raciocínio padrão dele, pela tabela; "Atendimento geral" do seed cai na Equilibrada.
    const { modelo, esforco } = r.corpo.iaRecomendada;
    assert.deepEqual(provedor.faixas.equilibrada, { modelo, esforco: esforco ?? null });

    let revisao = (await alfa.get(`/agents/${id}`)).corpo.revisaoRascunho;
    for (const faixa of ['avancada', 'economica', 'equilibrada']) {
      const ok = await alfa.patch(`/agents/${id}/draft`, { patch: { 'ia.provedorId': provedor.id, 'ia.faixa': faixa }, revisaoBase: revisao });
      assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
      revisao = ok.corpo.revisao;
      const ia = (await alfa.get(`/agents/${id}`)).corpo.config.ia;
      assert.deepEqual({ modelo: ia.modelo, esforco: ia.esforco ?? null }, { modelo: provedor.faixas[faixa].modelo, esforco: provedor.faixas[faixa].esforco ?? null }, `faixa ${faixa}`);
    }
    // Faixa que não existe: 400, e nada é gravado.
    const ruim = await alfa.patch(`/agents/${id}/draft`, { patch: { 'ia.faixa': 'premium' }, revisaoBase: revisao });
    assert.equal(ruim.status, 400);
    assert.equal(ruim.corpo.codigo, 'FAIXA_INVALIDA');
    assert.equal((await alfa.get(`/agents/${id}`)).corpo.revisaoRascunho, revisao);
  });

  it('PATCH sem revisaoBase é recusado (400)', async () => {
    const r = await alfa.patch(`/agents/${criados[0].id}/draft`, { patch: { 'identidade.saudacao': 'x' } });
    assert.equal(r.status, 400);
  });

  it('campo acima do limite do perfil dá 400', async () => {
    const r = await alfa.patch(`/agents/${criados[0].id}/draft`, { patch: { 'identidade.nome': 'N'.repeat(500) }, revisaoBase: 2 });
    assert.equal(r.status, 400);
  });

  it('o cliente não recebe campo oculto, função do perfil nem regra interna', async () => {
    const r = await alfa.get(`/agents/${criados[0].id}`);
    assert.equal(r.status, 200);
    const json = JSON.stringify(r.corpo);
    // Temperatura, instruções, teto, memória e formatação são só da conta Upp (retorno do Luciano de 19/12): não chegam ao cliente.
    for (const secao of ['formatacao', 'memoria']) assert.ok(!(secao in r.corpo.config), `a resposta do cliente contém "${secao}"`);
    for (const campo of ['temperatura', 'instrucoes', 'tetoTokens']) assert.ok(!(campo in r.corpo.config.ia), `a resposta do cliente contém "ia.${campo}"`);
    for (const proibido of ['"funcao"', 'sem-falso-sucesso', 'promptCompilado']) assert.ok(!json.includes(proibido), `a resposta do cliente contém "${proibido}"`);
    const interno = await upp.get(`/agents/${criados[0].id}`);
    // A conta Upp não lê dado de cliente (rota só de cliente): 403, e nada vaza.
    assert.equal(interno.status, 403);
    assert.ok(!JSON.stringify(interno.corpo).includes(criados[0].id));
  });

  it('o gestor de outra empresa recebe 404, também ao tentar escrever', async () => {
    const id = criados[0].id;
    assert.equal((await beta.get(`/agents/${id}`)).status, 404);
    assert.equal((await beta.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': 'x' }, revisaoBase: 2 })).status, 404);
    assert.equal((await beta.post(`/agents/${id}/archive`, {})).status, 404);
    const lista = await beta.get('/agents?estado=TODOS&porPagina=100');
    assert.ok(!JSON.stringify(lista.corpo).includes(id));
  });

  it('publicar com pendência bloqueante é recusado com mensagem clara (a falta de teste não é pendência)', async () => {
    const id = criados[0].id;
    // Nome só de símbolos com a assinatura ligada: pendência que bloqueia. O nome e a assinatura voltam no fim.
    const antes = (await alfa.get(`/agents/${id}`)).corpo;
    const { nome: nomeAntes, assinar } = antes.config.identidade;
    const quebra = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.nome': '***', 'identidade.assinar': true }, revisaoBase: antes.revisaoRascunho });
    assert.equal(quebra.status, 200, JSON.stringify(quebra.corpo));
    const v = await alfa.get(`/agents/${id}/validation`);
    assert.equal(v.status, 200);
    assert.equal(v.corpo.podePublicar, false, JSON.stringify(v.corpo));
    const r = await alfa.post(`/agents/${id}/publish`, { nota: 'Primeira tentativa', revisaoBase: await revisaoDoRascunho(alfa, id) });
    assert.equal(r.status, 400, JSON.stringify(r.corpo));
    assert.equal(r.corpo.codigo, 'PUBLICACAO_BLOQUEADA');
    const pendencias = r.corpo.detalhes?.pendencias ?? r.corpo.pendencias ?? [];
    assert.ok(pendencias.length > 0 && pendencias.every((x) => x.bloqueia), JSON.stringify(r.corpo));
    assert.ok(!pendencias.some((x) => /TESTE/.test(x.codigo ?? '')), 'nenhuma pendência de teste');
    assert.ok(r.corpo.mensagem.length > 10);
    assert.ok(!r.corpo.mensagem.includes('—'));
    assert.equal((await alfa.get(`/agents/${id}/versions`)).corpo.length, 0);
    const volta = await alfa.patch(`/agents/${id}/draft`, { patch: { 'identidade.nome': nomeAntes, 'identidade.assinar': assinar }, revisaoBase: quebra.corpo.revisao });
    assert.equal(volta.status, 200, JSON.stringify(volta.corpo));
  });

  it('sem limite de agentes (18/12): o acesso liberado basta para criar; a rota de vagas não existe mais', async () => {
    assert.deepEqual((await alfa.get('/agents/acesso')).corpo, { acessoHabilitado: true });
    assert.equal((await alfa.get('/agents/vagas')).status, 404);
    for (let i = 0; i < 4; i++) assert.equal((await criar(alfa, `sem-limite-${i}`)).status, 201);
  });

  it('webhook por agente: a Upp gera e revoga pela rota da empresa (o cliente recebe 403 nela); a rota antiga de canal não existe mais', async () => {
    const id = criados[0].id;
    assert.equal((await alfa.post(`/tenants/${COMPANY.alfa}/agents/${id}/webhook`, {})).status, 403);
    assert.equal((await alfa.get(`/tenants/${COMPANY.alfa}/agent-webhooks`)).status, 403);
    assert.equal((await alfa.put(`/agents/${id}/channel`, { canalTipo: 'uppchannel', canalRef: `ref-${sufixo}` })).status, 404);
    const g = await upp.post(`/tenants/${COMPANY.alfa}/agents/${id}/webhook`, {});
    assert.equal(g.status, 200, JSON.stringify(g.corpo));
    assert.match(g.corpo.caminho, /^\/webhooks\/agent\/[0-9a-f-]{36}$/);
    assert.deepEqual(Object.keys(g.corpo).sort(), ['caminho', 'filaCancelada'], 'a resposta só tem o caminho e a contagem da fila, sem segredo');
    assert.equal(g.corpo.filaCancelada, 0, 'sem cancelarFila, nada da fila é cancelado');
    assert.equal(g.headers.get('cache-control'), 'no-store');
    // Agente da empresa alfa pedido na empresa beta: 404.
    assert.equal((await upp.post(`/tenants/${COMPANY.beta}/agents/${id}/webhook`, {})).status, 404);
    const lista = await upp.get(`/tenants/${COMPANY.alfa}/agent-webhooks`);
    assert.equal(lista.status, 200);
    const item = lista.corpo.itens.find((x) => x.agenteId === id);
    assert.equal(item.webhookConfigurado, true);
    assert.equal(lista.headers.get('cache-control'), 'no-store', 'a listagem traz o caminho: nunca em cache');
    assert.equal((await upp.delete(`/tenants/${COMPANY.alfa}/agents/${id}/webhook`)).status, 204);
  });

  it('webhook por agente: o gestor gera, vê e troca o do próprio agente; revogar segue só com a Upp; outra empresa recebe 404', async () => {
    const id = criados[0].id;
    const g = await alfa.post(`/agents/${id}/webhook`, {});
    assert.equal(g.status, 200, JSON.stringify(g.corpo));
    assert.match(g.corpo.caminho, /^\/webhooks\/agent\/[0-9a-f-]{36}$/);
    assert.deepEqual(Object.keys(g.corpo).sort(), ['caminho', 'filaCancelada'], 'a resposta só tem o caminho e a contagem da fila, sem segredo');
    assert.equal(g.headers.get('cache-control'), 'no-store');
    const visto = await alfa.get(`/agents/${id}/webhook`);
    assert.equal(visto.status, 200, JSON.stringify(visto.corpo));
    assert.equal(visto.corpo.configurado, true);
    assert.equal(visto.corpo.caminho, g.corpo.caminho);
    assert.equal(visto.headers.get('cache-control'), 'no-store');
    const fila = await alfa.get(`/agents/${id}/webhook/fila`);
    assert.equal(fila.status, 200, JSON.stringify(fila.corpo));
    assert.equal(typeof fila.corpo.pendentes, 'number');
    // Gerar de novo troca o caminho: o anterior deixa de valer.
    const troca = await alfa.post(`/agents/${id}/webhook`, {});
    assert.equal(troca.status, 200, JSON.stringify(troca.corpo));
    assert.notEqual(troca.corpo.caminho, g.corpo.caminho);
    assert.equal((await alfa.get(`/agents/${id}/webhook`)).corpo.caminho, troca.corpo.caminho);
    // Não há rota de revogar para o gestor: o webhook continua configurado.
    assert.equal((await alfa.delete(`/agents/${id}/webhook`)).status, 404);
    assert.equal((await alfa.get(`/agents/${id}/webhook`)).corpo.configurado, true);
    assert.equal((await beta.post(`/agents/${id}/webhook`, {})).status, 404);
    assert.equal((await beta.get(`/agents/${id}/webhook`)).status, 404);
    assert.equal((await upp.delete(`/tenants/${COMPANY.alfa}/agents/${id}/webhook`)).status, 204);
    assert.equal((await alfa.get(`/agents/${id}/webhook`)).corpo.configurado, false);
  });

  it('id malformado e inexistente dão 404', async () => {
    assert.equal((await alfa.get('/agents/nao-e-uuid')).status, 404);
    assert.equal((await alfa.get('/agents/00000000-0000-4000-8000-000000000000')).status, 404);
  });
});
