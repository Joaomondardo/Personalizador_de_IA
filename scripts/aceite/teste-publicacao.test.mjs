// Aceite do chat de teste e da publicação (Lote 3A) contra a API em execução, com entrada real por link assinado, o motor Python
// em modo demonstração e o banco do seed. Usa demo-alfa. Tudo que cria é ARQUIVADO no fim.
// Suba antes: API (WORKER_ATIVO=true), motor com GATEWAY_URL apontando para essa API, e exporte ACEITE_API_URL.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { COMPANY, definirHorarioEquipe, exigirApi, garantirEmpresaPublicada, revisaoDoRascunho } from './ajudantes.mjs';
import { entrarAlfa, entrarBeta, entrarUpp, esperarAuditoria, sufixoUnico } from './ajudantes-acesso.mjs';

const FATO = 'O plano Aurora é entregue em 3 dias úteis.';
const PERGUNTA = 'Qual o prazo de entrega do plano Aurora?';
// Segundo item da base: resposta de vários parágrafos, para o motor dividir em várias mensagens.
const P1 = 'Aqui vai a resposta sobre a assinatura Borealis.';
const P2 = 'Ele custa 49 reais por mês.';
const P3 = 'Detalhes em https://exemplo.com/borealis para consulta.';
const perguntaLonga = 'Borealis assinatura cobertura funcionamento detalhes?';

describe('chat de teste e publicação (F8/F9)', () => {
  let gestor;
  let upp;
  let agenteId;
  let baseId;
  const sufixo = sufixoUnico();
  let conversa1;
  let conversa2;

  const aguardarItemPronto = async () => {
    for (let i = 0; i < 100; i++) {
      const r = await gestor.get(`/knowledge-bases/${baseId}`);
      const itens = r.corpo.itens ?? [];
      if (itens.length >= 2 && itens.every((x) => x.status === 'PRONTO')) return;
      assert.ok(!itens.some((x) => x.status === 'ERRO'), JSON.stringify(itens));
      await new Promise((ok) => setTimeout(ok, 300));
    }
    assert.fail('O item da base não ficou pronto.');
  };
  const enviar = (mensagem, conversaId) => gestor.post(`/agents/${agenteId}/test/messages`, conversaId ? { mensagem, conversaId } : { mensagem });
  const rascunho = async () => (await gestor.get(`/agents/${agenteId}`)).corpo;
  // Publicar não exige teste (decisão do dono, 16/12): o teste vira indicador e a auditoria de cada publicação grava `testada`.
  const testadaNaAuditoria = async (numero) => {
    const e = await esperarAuditoria(upp, { tipo: 'agente.publicado', tenantId: COMPANY.alfa }, (x) => x.entidadeId === agenteId && x.mudancas?.versao === numero);
    assert.ok(e, `auditoria da versão ${numero} não encontrada`);
    return e.mudancas.testada;
  };

  before(async () => {
    await exigirApi();
    gestor = await entrarAlfa();
    await garantirEmpresaPublicada(gestor);
    upp = await entrarUpp();
    const perfis = await gestor.get('/profiles');
    const perfil = perfis.corpo.itens.find((p) => p.nome === 'Atendimento geral');
    assert.ok(perfil, 'perfil do seed ausente');
    const a = await gestor.post('/agents', { perfilId: perfil.id, nome: `Aceite teste ${sufixo}` });
    assert.equal(a.status, 201, JSON.stringify(a.corpo));
    agenteId = a.corpo.id;
    await definirHorarioEquipe(gestor, agenteId);
    const b = await gestor.post('/knowledge-bases', { nome: `Base aceite teste ${sufixo}`, tipo: 'FAQ', descricao: '' });
    assert.ok([200, 201].includes(b.status), JSON.stringify(b.corpo));
    baseId = b.corpo.id ?? b.corpo.base?.id;
    const f = await gestor.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: PERGUNTA, resposta: FATO });
    assert.ok([200, 201, 202].includes(f.status), JSON.stringify(f.corpo));
    const f2 = await gestor.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: perguntaLonga, resposta: `${P1}\n\n${P2}\n\n${P3}` });
    assert.ok([200, 201, 202].includes(f2.status), JSON.stringify(f2.corpo));
    await aguardarItemPronto();
    const v = await gestor.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: (await rascunho()).revisaoRascunho });
    assert.equal(v.status, 200, JSON.stringify(v.corpo));
  });

  after(async () => {
    if (agenteId) await gestor.post(`/agents/${agenteId}/archive`, {});
    if (baseId) await gestor.post(`/knowledge-bases/${baseId}/archive`, {});
  });

  it('formatação e temperatura são só da Upp: o cliente não vê nem edita, e o agente novo já nasce liberado, com o modelo de formatação resolvido pelo sistema', async () => {
    const det = (await gestor.get(`/agents/${agenteId}`)).corpo;
    for (const secao of ['formatacao', 'memoria']) assert.ok(!(secao in det.config), secao);
    assert.ok(!('temperatura' in det.config.ia));
    const r = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'formatacao.modelo': 'qualquer' }, revisaoBase: det.revisaoRascunho });
    assert.equal(r.status, 400, JSON.stringify(r.corpo));
    assert.equal(r.corpo.codigo, 'DADOS_INVALIDOS');
    const v = (await gestor.get(`/agents/${agenteId}/validation`)).corpo;
    assert.equal(v.etapas.find((e) => e.id === 'respostas').pendencias.length, 0);
    assert.equal(v.podeTestar, true, JSON.stringify(v));
  });

  it('antes de conversar: sem sessão e teste não válido, mas a validação não exige teste para publicar', async () => {
    const r = await gestor.get(`/agents/${agenteId}/test`);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.conversaId, null);
    assert.equal(r.corpo.testeValido, false);
    assert.deepEqual(r.corpo.mensagens, []);
    assert.equal(typeof r.corpo.hashRascunho, 'string');
    const v = (await gestor.get(`/agents/${agenteId}/validation`)).corpo;
    assert.equal(v.podePublicar, true, JSON.stringify(v));
    assert.ok(!v.etapas.flatMap((e) => e.pendencias).some((x) => /TESTE/.test(x.codigo ?? '')), 'nenhuma pendência de teste');
  });

  it('pergunta coberta pela base: resposta usa o conteúdo, traz fontes e valida o teste', async () => {
    const r = await enviar(PERGUNTA);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.status, 'ok', JSON.stringify(r.corpo));
    assert.equal(r.corpo.demonstracao, true);
    assert.equal(r.corpo.testeValido, true);
    assert.ok(r.corpo.mensagemAgente.texto.includes('3 dias úteis'), r.corpo.mensagemAgente.texto);
    assert.ok(r.corpo.mensagemAgente.fontes.length >= 1);
    assert.equal(r.corpo.mensagemAgente.fontes[0].titulo, PERGUNTA);
    assert.equal(r.corpo.mensagemAgente.fontes[0].trecho, '', 'o cliente não recebe o trecho');
    assert.equal(r.corpo.mensagemAgente.detalhes, undefined, 'o cliente não vê detalhes');
    assert.equal(r.corpo.mensagemUsuario.texto, PERGUNTA);
    // Resposta curta de um parágrafo só: o formatador (determinístico, no modo demonstração) a aplica em uma bolha.
    assert.equal(r.corpo.mensagensAgente.length, 1);
    assert.equal(r.corpo.mensagensAgente[0].texto, r.corpo.mensagemAgente.texto);
    assert.deepEqual(r.corpo.formatacao, { status: 'aplicada', motivo: null });
    conversa1 = r.corpo.conversaId;
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.equal(e.corpo.conversaId, conversa1);
    assert.equal(e.corpo.testeValido, true);
    assert.equal(e.corpo.desatualizada, false);
    assert.deepEqual(e.corpo.mensagens.map((m) => m.papel), ['usuario', 'agente']);
  });

  it('pergunta fora da base: o modelo de demonstração não inventa dado (afirma o que ele de fato faz)', async () => {
    const r = await enviar('Qual a capital da França?', conversa1);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.conversaId, conversa1, 'a conversa continua');
    const texto = r.corpo.mensagemAgente.texto;
    console.log(`    [observado] resposta fora da base (demonstração): "${texto}" | fontes: ${r.corpo.mensagemAgente.fontes.length}`);
    assert.ok(!/paris/i.test(texto), 'não pode responder com conhecimento externo');
    assert.ok(!texto.includes('3 dias úteis'), 'não pode misturar o fato de outra pergunta');
    assert.equal(r.corpo.mensagemAgente.fontes.length, 0, 'sem fonte quando a base não cobre');
  });

  it('publica a versão 1 testada; sem mudança não publica de novo; editar invalida o teste e publicar sem novo teste é permitido', async () => {
    const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Primeira versão', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(p.status), JSON.stringify(p.corpo));
    assert.equal(p.corpo.versao.numero, 1);
    assert.equal(await testadaNaAuditoria(1), true);
    const repetida = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Nada novo', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.equal(repetida.status, 409, JSON.stringify(repetida.corpo));
    assert.equal(repetida.corpo.codigo, 'SEM_ALTERACOES');
    const antes = await rascunho();
    const ed = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': `Olá, aqui é o atendimento ${sufixo}!` }, revisaoBase: antes.revisaoRascunho });
    assert.equal(ed.status, 200, JSON.stringify(ed.corpo));
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.equal(e.corpo.desatualizada, true);
    assert.equal(e.corpo.testeValido, false);
    const semTeste = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Sem novo teste', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(semTeste.status), JSON.stringify(semTeste.corpo));
    assert.equal(semTeste.corpo.versao.numero, 2);
    assert.equal(await testadaNaAuditoria(2), false);
    // HIS-1: a comparação vem por etapa do editor, com antes e depois e quem publicou.
    const cmp = await gestor.get(`/agents/${agenteId}/versions/compare?a=1&b=2`);
    assert.equal(cmp.status, 200, JSON.stringify(cmp.corpo));
    assert.deepEqual(cmp.corpo.etapas.map((x) => x.etapa), ['identidade']);
    assert.deepEqual(cmp.corpo.etapas[0].mudancas.map((m) => [m.campo, m.para]), [['identidade.saudacao', `Olá, aqui é o atendimento ${sufixo}!`]]);
    assert.equal(cmp.corpo.versaoB.numero, 2);
    assert.equal(typeof cmp.corpo.versaoB.autorNome, 'string');
    assert.equal('diferencas' in cmp.corpo, false, 'a lista plana saiu (DEV-366): só as etapas');
  });

  it('o rascunho mudou: a próxima mensagem recomeça a conversa com aviso e valida o novo hash', async () => {
    const r = await enviar(PERGUNTA, conversa1);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.notEqual(r.corpo.conversaId, conversa1);
    assert.equal(r.corpo.testeValido, true);
    conversa2 = r.corpo.conversaId;
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.equal(e.corpo.mensagens[0].papel, 'sistema');
    assert.equal(e.corpo.mensagens[0].texto, 'O rascunho mudou. O teste recomeçou com a versão atual.');
    // A versão 2 já tem estas configurações: testar depois não cria nada novo para publicar.
    const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Segunda versão de novo', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.equal(p.status, 409, JSON.stringify(p.corpo));
    assert.equal(p.corpo.codigo, 'SEM_ALTERACOES');
  });

  it('restaurar a versão 1 gera rascunho e não publica; o teste fica inválido e publicar sem teste é permitido', async () => {
    const r = await gestor.post(`/agents/${agenteId}/versions/1/restore`, { confirmar: true, revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const a = await rascunho();
    assert.equal(a.versaoPublicada.numero, 2, 'a versão 2 continua atendendo');
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.equal(e.corpo.testeValido, false);
    assert.equal(e.corpo.desatualizada, true);
    const semTeste = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Restaurada sem teste', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(semTeste.status), JSON.stringify(semTeste.corpo));
    assert.equal(semTeste.corpo.versao.numero, 3);
    assert.equal(await testadaNaAuditoria(3), false);
    assert.equal((await rascunho()).versaoPublicada.numero, 3);
    const testa = await enviar(PERGUNTA, conversa2);
    assert.equal(testa.status, 200, JSON.stringify(testa.corpo));
    assert.equal(testa.corpo.testeValido, true);
  });

  it('revisão obrigatória: sem ela, publicar e restaurar dão 400; com a de uma aba antiga, 409; nada muda', async () => {
    const antes = await rascunho();
    const abaAntiga = antes.revisaoRascunho;
    const ed = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': `Olá, a outra aba salvou ${sufixo}!` }, revisaoBase: abaAntiga });
    assert.equal(ed.status, 200, JSON.stringify(ed.corpo));
    const versoesAntes = (await gestor.get(`/agents/${agenteId}/versions`)).corpo;
    const vigente = await rascunho();
    const casos = [
      [{}, 400, 'REVISAO_OBRIGATORIA'],
      [{ revisaoBase: abaAntiga }, 409, 'RASCUNHO_DESATUALIZADO'],
    ];
    for (const [extra, status, codigo] of casos) {
      const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Tela desatualizada', ...extra });
      assert.deepEqual([p.status, p.corpo.codigo], [status, codigo], JSON.stringify(p.corpo));
      const r = await gestor.post(`/agents/${agenteId}/versions/1/restore`, { confirmar: true, ...extra });
      assert.deepEqual([r.status, r.corpo.codigo], [status, codigo], JSON.stringify(r.corpo));
    }
    assert.deepEqual((await gestor.get(`/agents/${agenteId}/versions`)).corpo, versoesAntes);
    assert.deepEqual(await rascunho(), vigente, 'o rascunho e a versão que atende ficam iguais');
  });

  it('reiniciar zera a conversa; validação de entrada e isolamento de papel e empresa', async () => {
    const r = await gestor.post(`/agents/${agenteId}/test/restart`, {});
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, { conversaId: null });
    assert.equal((await gestor.get(`/agents/${agenteId}/test`)).corpo.conversaId, null);
    assert.equal((await enviar('')).status, 400);
    assert.equal((await enviar('x'.repeat(4001))).status, 400);
    assert.equal((await gestor.get('/agents/nao-e-uuid/test')).status, 404);
    const beta = await entrarBeta();
    assert.equal((await beta.get(`/agents/${agenteId}/test`)).status, 404);
    assert.equal((await beta.post(`/agents/${agenteId}/test/messages`, { mensagem: 'oi' })).status, 404);
  });

  it('resposta com vários parágrafos: o motor divide em várias mensagens (uma bolha cada), em ordem, e o histórico guarda uma linha por bolha', async () => {
    await gestor.post(`/agents/${agenteId}/test/restart`, {});
    const r = await enviar(perguntaLonga);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.status, 'ok', JSON.stringify(r.corpo));
    assert.deepEqual(r.corpo.formatacao, { status: 'aplicada', motivo: null });
    const textos = r.corpo.mensagensAgente.map((m) => m.texto);
    assert.equal(textos.length, 3, JSON.stringify(textos));
    // O trecho da base traz a pergunta antes da resposta; só importa que cada parágrafo da resposta seja uma bolha.
    assert.ok(textos[0].includes(P1) && textos[1].includes(P2) && textos[2].includes(P3), JSON.stringify(textos));
    assert.deepEqual(r.corpo.mensagemAgente, r.corpo.mensagensAgente[0]);
    const datas = r.corpo.mensagensAgente.map((m) => m.criadoEm);
    assert.deepEqual([...datas].sort(), datas, 'ordem estável');
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.deepEqual(e.corpo.mensagens.map((m) => m.papel), ['usuario', 'agente', 'agente', 'agente']);
    assert.deepEqual(e.corpo.mensagens.filter((m) => m.papel === 'agente').map((m) => m.texto), textos);
  });
});
