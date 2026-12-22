// Fonte única dos produtos nas instruções e no "preenchido" do card, e a edição do texto na base (especificação dev-363-produtos-na-base, 4.4 e 5.5; casos 11, 19, 19a, 20 e 23).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { AgentesApi } from '../../agentes/application/api/agentes.api';
import { CenarioProdutos } from '../../agentes/tests/cenario-produtos';

const TEXTO = 'Colchão Exemplo: R$ 300';
let c: CenarioProdutos;
let proxima = 0;

beforeAll(async () => {
  c = await CenarioProdutos.subir(6);
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

const rota = (t: string, acao: string) => `/tenants/${t}/produtos-na-base/${acao}`;
const feito = (t: string, acao: string, corpo: unknown = {}) => c.ok(c.upp(), 'POST', rota(t, acao), corpo);
const cortar = async (t: string) => feito(t, 'cortar', { assinatura: (await c.ok(c.upp(), 'GET', rota(t, 'previa-corte'))).assinatura });

/** Tudo o que o modelo lê numa mensagem: o prompt da versão publicada (ou do rascunho) mais "Dados da empresa" daquela hora. */
async function instrucoes(t: string, agente: string, fonte: 'publicado' | 'rascunho'): Promise<string> {
  const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora Fictícia', tenantId: t, papel: 'CLIENTE_GESTOR', requestId: 'teste-fonte' });
  const api = c.a.app.get<AgentesApi>(AgentesApi, { strict: false });
  const prompt = fonte === 'publicado' ? (await api.obterVersaoPublicada(ctx, agente))?.promptCompilado : (await api.compilarRascunho(ctx, agente)).promptCompilado;
  expect(prompt).toBeTruthy();
  const e = await api.dadosEmpresaParaExecucao(ctx, fonte);
  return [prompt, e.dados, e.publicoAlvo].join('\n');
}
const vezes = (texto: string, trecho: string) => texto.split(trecho).length - 1;

/** Empresa com um agente já publicado antes da cópia, como as de hoje. */
async function empresa(texto = TEXTO) {
  const t = c.a.clientes[proxima++] as string;
  expect(t, 'faltam empresas no cenário').toBeDefined();
  await c.definirProdutos(texto, t);
  const agente = await c.criarAgente('Agente A', c.perfis.comCard, c.gestor(t));
  await c.publicar(agente, 'Primeira', c.gestor(t));
  return { t, agente, g: c.gestor(t) };
}
async function copiar(e: { t: string; agente: string; g: string }) {
  const copia = await feito(e.t, 'copiar');
  await c.processar();
  await c.vincular(e.agente, [{ baseId: copia.baseId, revisaoId: copia.revisaoId }], e.g);
  await c.publicar(e.agente, 'Com a base', e.g);
  return copia as { baseId: string; revisaoId: string };
}
const itemDaBase = async (g: string, baseId: string) => (await c.ok(g, 'GET', `/knowledge-bases/${baseId}`)).itens[0];
const esperarVezes = async (t: string, agente: string, trecho: string, n: number) => {
  for (const fonte of ['publicado', 'rascunho'] as const) expect(vezes(await instrucoes(t, agente, fonte), trecho), fonte).toBe(n);
};
const versoes = async (t: string) => (await c.a.dono.query('SELECT a.nome, v.numero, v.hash, v.prompt_compilado FROM agents a JOIN agent_versions v ON v.agent_id = a.id WHERE a.tenant_id = $1 ORDER BY v.numero', [t])).rows;

describe('fonte única', () => {
  it('casos 11, 19 e 20: uma vez em ORIGEM e COPIADO, nenhuma em CORTADO, e volta ao reverter; a outra empresa não muda', async () => {
    const e = await empresa();
    const outra = await empresa();
    const daOutra = await instrucoes(outra.t, outra.agente, 'publicado');
    const deAntes = await instrucoes(e.t, e.agente, 'publicado');
    await esperarVezes(e.t, e.agente, TEXTO, 1);

    await copiar(e);
    await esperarVezes(e.t, e.agente, TEXTO, 1);
    const publicadas = await versoes(e.t);

    await cortar(e.t);
    await esperarVezes(e.t, e.agente, TEXTO, 0);
    expect(await instrucoes(e.t, e.agente, 'publicado')).not.toContain('Produtos e serviços:');
    expect(await c.agente(e.agente, e.g)).toMatchObject({ promptDesatualizado: false, alteracoesPendentes: false });
    expect(await c.textoDasRevisoes(await c.revisoesPublicadas(e.agente))).toBe(TEXTO);
    expect(await instrucoes(outra.t, outra.agente, 'publicado')).toBe(daOutra);
    expect(await c.ok(outra.g, 'GET', '/tenants/atual/produtos-na-base')).toEqual({ estado: 'ORIGEM', origemPreservada: true });

    await feito(e.t, 'reverter');
    await esperarVezes(e.t, e.agente, TEXTO, 1);
    // "Dados da empresa" volta igual ao de antes; cortar e reverter não criam nem mudam versão (nenhum "Publique de novo").
    expect((await instrucoes(e.t, e.agente, 'publicado')).split('\n')).toEqual(expect.arrayContaining(deAntes.split('\n').filter((l) => l.startsWith('Produtos e serviços:'))));
    expect(await versoes(e.t)).toEqual(publicadas);
  });
});

describe('caso 23: o card depende só da base em CORTADO', () => {
  it('agente novo com o card obrigatório: antes do corte conta o cadastro; depois, CARD_BASE_OBRIGATORIO', async () => {
    const e = await empresa();
    const card = async (id: string) => (await c.agente(id, e.g)).conhecimento.cards.find((x: any) => x.id === 'produtos-servicos');
    const pendencias = async (id: string) => JSON.stringify(await c.ok(e.g, 'GET', `/agents/${id}/validation`));
    const antes = await c.criarAgente('Antes', c.perfis.cardObrigatorio, e.g);
    expect(await card(antes)).toMatchObject({ preenchido: true, preenchidoPelaEmpresa: true });
    expect(await pendencias(antes)).not.toContain('CARD_BASE_OBRIGATORIO');

    const copia = await copiar(e);
    expect(await card(antes)).toMatchObject({ preenchido: true, preenchidoPelaEmpresa: true });
    await cortar(e.t);
    const depois = await c.criarAgente('Depois', c.perfis.cardObrigatorio, e.g);
    for (const id of [antes, depois]) {
      const agora = await card(id);
      expect(agora.preenchido).toBe(false);
      expect(agora.preenchidoPelaEmpresa ?? false).toBe(false);
      expect(await pendencias(id)).toContain('CARD_BASE_OBRIGATORIO');
    }
    await c.vincular(depois, [{ baseId: copia.baseId }], e.g);
    expect((await card(depois)).preenchido).toBe(true);
    expect(await pendencias(depois)).not.toContain('CARD_BASE_OBRIGATORIO');
  });
});

describe('editar o texto na base', () => {
  it('caso 19a: depois do corte o gestor edita o texto, nasce R2, e reverter leva o texto atual ao cadastro e às instruções', async () => {
    const e = await empresa();
    const copia = await copiar(e);
    const item = await itemDaBase(e.g, copia.baseId);
    const url = `/knowledge-bases/${copia.baseId}/items/${item.id}`;
    // Em COPIADO dá para ler, mas não editar (caso 22).
    expect(await c.ok(c.leitor(e.t), 'GET', `${url}/texto`)).toEqual({ texto: TEXTO });
    expect(await c.http(e.g, 'PUT', url, { texto: 'x' })).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_EM_MIGRACAO' } });
    await cortar(e.t);

    const NOVO = 'Colchão Exemplo: R$ 330';
    expect((await c.http(c.leitor(e.t), 'PUT', url, { texto: NOVO })).status).toBe(403);
    const editado = await c.http(e.g, 'PUT', url, { texto: `  ${NOVO} ` });
    expect(editado).toMatchObject({ status: 202, corpo: { revisao: { numero: 2 }, item: { cardId: 'produtos-servicos', titulo: 'Produtos e serviços' } } });
    await c.processar();
    const r2 = editado.corpo.revisao.id as string;
    expect(await c.textoDasRevisoes([r2])).toBe(NOVO);
    expect(await c.textoDasRevisoes([copia.revisaoId])).toBe(TEXTO);
    expect(await c.revisoesPublicadas(e.agente)).toEqual([copia.revisaoId]);
    expect(await c.produtos(e.t)).toBe(TEXTO);
    expect(await c.ok(e.g, 'GET', `/knowledge-bases/${copia.baseId}/items/${editado.corpo.item.id}/texto`)).toEqual({ texto: NOVO });

    expect(await feito(e.t, 'reverter')).toMatchObject({ estado: 'COPIADO', numeroRevisaoDaCopia: 2 });
    expect(await c.produtos(e.t)).toBe(NOVO);
    await esperarVezes(e.t, e.agente, 'R$ 330', 1);
    await esperarVezes(e.t, e.agente, 'R$ 300', 0);
    const auditoria = (await c.a.dono.query('SELECT resumo, mudancas FROM audit_logs WHERE tenant_id = $1', [e.t])).rows;
    expect(JSON.stringify(auditoria)).not.toContain('Colchão Exemplo');
    const [reversao] = (await c.auditoriaDe('empresa.produtos_revertidos')).filter((x) => x.tenant_id === e.t);
    expect(reversao.mudancas).toEqual({ baseId: copia.baseId, revisaoId: r2, cadastroMudou: true });
  });

  it('só o item copiado aceita texto; limite de 5.000; base de outra empresa é 404', async () => {
    const e = await empresa();
    const copia = await copiar(e);
    await cortar(e.t);
    const item = await itemDaBase(e.g, copia.baseId);
    const url = `/knowledge-bases/${copia.baseId}/items/${item.id}`;
    for (const texto of ['', '   ', 'x'.repeat(5001)]) expect((await c.http(e.g, 'PUT', url, { texto })).status).toBe(400);
    expect(await c.http(e.g, 'PUT', url, { pergunta: 'P', resposta: 'R' })).toMatchObject({ status: 400, corpo: { codigo: 'ITEM_NAO_EDITAVEL' } });
    const faq = await c.baseComFaq('Outra', 'Entrega?', 'Sim.', e.g);
    const urlFaq = `/knowledge-bases/${faq.baseId}/items/${faq.itemId}`;
    expect(await c.http(e.g, 'PUT', urlFaq, { texto: 'x' })).toMatchObject({ status: 400, corpo: { codigo: 'ITEM_NAO_EDITAVEL' } });
    expect(await c.http(e.g, 'GET', `${urlFaq}/texto`)).toMatchObject({ status: 400, corpo: { codigo: 'ITEM_NAO_EDITAVEL' } });
    const alheio = c.gestor(c.a.clientes[0] as string);
    expect((await c.http(alheio, 'GET', `${url}/texto`)).status).toBe(404);
    expect((await c.http(alheio, 'PUT', url, { texto: 'x' })).status).toBe(404);
    expect((await c.http(e.g, 'PUT', url, { texto: 'y'.repeat(5000) })).status).toBe(202);
  });
});
