// Aceite da restrição "só ganho" ou "só perdido" em `marcar_resultado_card` (restaurada em 18/12/2026, João), contra a API em execução
// em modo demonstração: a configuração recusa os dois desligados, o manifesto leva o resultado liberado e o gateway recusa o outro.
// O canal é o simulado da demonstração: nada chega ao Uppchannel. O agente criado é ARQUIVADO no fim.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { COMPANY, definirHorarioEquipe, exigirApi, garantirEmpresaPublicada, lerEnv, revisaoDoRascunho, URL_API } from './ajudantes.mjs';
import { entrarAlfa, sufixoUnico } from './ajudantes-acesso.mjs';

describe('CRM: resultado liberado em marcar_resultado_card', () => {
  let gestor;
  let agenteId;
  const sufixo = sufixoUnico();
  const rascunho = async () => (await gestor.get(`/agents/${agenteId}`)).corpo;
  const alterar = async (patch) => gestor.patch(`/agents/${agenteId}/draft`, { patch, revisaoBase: (await rascunho()).revisaoRascunho });

  const gateway = async (snapshotId, conversaId, acao, parametros) => {
    const r = await fetch(`${URL_API}/internal/acoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lerEnv().GATEWAY_TOKEN_SERVICO}` },
      body: JSON.stringify({ tenant_id: COMPANY.alfa, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', conversa_id: conversaId, acao, parametros }),
    });
    assert.equal(r.status, 200);
    return r.json();
  };

  before(async () => {
    await exigirApi();
    gestor = await entrarAlfa();
    await garantirEmpresaPublicada(gestor);
    const perfil = (await gestor.get('/profiles')).corpo.itens.find((p) => p.nome === 'Atendimento geral');
    assert.ok(perfil, 'perfil do seed ausente');
    const a = await gestor.post('/agents', { perfilId: perfil.id, nome: `Aceite resultado ${sufixo}` });
    assert.equal(a.status, 201, JSON.stringify(a.corpo));
    agenteId = a.corpo.id;
    const ativas = [...new Set([...(await rascunho()).config.habilidades.ativas, 'criar_card_crm', 'marcar_resultado_card'])];
    const r = await alterar({ 'habilidades.ativas': ativas });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
  });

  after(async () => {
    if (agenteId) await gestor.post(`/agents/${agenteId}/archive`, {});
  });

  it('a configuração recusa os dois resultados desligados e aceita só ganho', async () => {
    const recusa = await alterar({ 'habilidades.acoes': { marcar_resultado_card: { permitirGanho: false, permitirPerdido: false } } });
    assert.equal(recusa.status, 400, JSON.stringify(recusa.corpo));
    const ok = await alterar({ 'habilidades.acoes': { marcar_resultado_card: { permitirPerdido: false } } });
    assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
    assert.deepEqual((await rascunho()).config.habilidades.acoes.marcar_resultado_card, { permitirPerdido: false });
  });

  it('publicado com só ganho: o gateway recusa perdido (sem gastar a tentativa) e aceita ganho', async () => {
    await definirHorarioEquipe(gestor, agenteId);
    const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Só ganho', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(p.status), JSON.stringify(p.corpo));
    const versoes = (await gestor.get(`/agents/${agenteId}/versions`)).corpo;
    const vigente = (versoes.itens ?? versoes).find((v) => v.vigente);
    assert.ok(vigente, JSON.stringify(versoes));

    const paineis = (await gestor.get('/channel/crm/panels')).corpo.itens;
    assert.ok(paineis.length > 0, 'catálogo de demonstração sem painel');
    const painel = (await gestor.get(`/channel/crm/panels/${paineis[0].id}`)).corpo;
    const conversa = `aceite-resultado-${sufixo}`;
    const criado = await gateway(vigente.id, conversa, 'criar_card_crm', { painel_id: painel.id, etapa_id: painel.etapas[0].id, titulo: 'Aceite resultado' });
    assert.equal(criado.sucesso, true, JSON.stringify(criado));

    const perdido = await gateway(vigente.id, conversa, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: painel.motivosPerda[0].id });
    assert.equal(perdido.sucesso, false, JSON.stringify(perdido));
    assert.equal(perdido.repetivel, true);
    assert.match(perdido.detalhe, /Resultado não liberado\. Resultados válidos: ganho\./);

    const ganho = await gateway(vigente.id, conversa, 'marcar_resultado_card', { resultado: 'ganho' });
    assert.equal(ganho.sucesso, true, JSON.stringify(ganho));
  });
});
