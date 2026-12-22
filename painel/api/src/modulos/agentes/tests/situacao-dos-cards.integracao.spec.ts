// Card da base com item processando ou com erro (DEV-363, E3.1), e o que a revisão adotada pela resposta do card muda e não muda.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CenarioProdutos } from './cenario-produtos';

const CARD = 'produtos-servicos';
let c: CenarioProdutos;

beforeAll(async () => {
  c = await CenarioProdutos.subir(2);
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

const cardDe = async (agente: string) => (await c.agente(agente)).conhecimento.cards.find((x: { id: string }) => x.id === CARD);
const pendente = async (agente: string) => JSON.stringify(await c.ok(c.gestor(), 'GET', `/agents/${agente}/validation`)).includes('CARD_BASE_OBRIGATORIO');
const novaBase = async (nome: string): Promise<string> => (await c.ok(c.gestor(), 'POST', '/knowledge-bases', { nome, tipo: 'MISTA', descricao: '' })).id;
const responder = async (baseId: string, pergunta: string, cardId: string | null = CARD) =>
  (await c.ok(c.gestor(), 'POST', `/knowledge-bases/${baseId}/items/faq`, { pergunta, resposta: 'Resposta fictícia.', cardId })) as { item: { id: string }; revisao: { id: string; numero: number } };
const falhar = (itemId: string) => c.a.dono.query(`UPDATE knowledge_items SET status = 'ERRO', erro = 'arquivo ilegível' WHERE id = $1`, [itemId]);

describe('situação do card sem item pronto', () => {
  it('processando e erro aparecem no card, não contam para publicar, e o erro continua à vista ao lado de um item pronto', async () => {
    const agente = await c.criarAgente('Situação', c.perfis.cardObrigatorio);
    expect(await cardDe(agente)).toMatchObject({ preenchido: false, itensProcessando: 0, itensComErro: [] });

    const base = await novaBase('Situação');
    const primeira = await responder(base, 'Primeira?');
    await c.vincular(agente, [{ baseId: base }]);
    expect(await cardDe(agente)).toMatchObject({ preenchido: false, itensProcessando: 1, itensComErro: [] });
    expect(await pendente(agente)).toBe(true);

    await falhar(primeira.item.id);
    expect(await cardDe(agente)).toMatchObject({ preenchido: false, itensProcessando: 0, itensComErro: [{ baseId: base, quantidade: 1 }] });
    expect(await pendente(agente)).toBe(true);

    const segunda = await responder(base, 'Segunda?');
    await c.processar();
    await falhar(primeira.item.id);
    await c.vincular(agente, [{ baseId: base, revisaoId: segunda.revisao.id }]);
    expect(await cardDe(agente)).toMatchObject({ preenchido: true, itensProcessando: 0, itensComErro: [{ baseId: base, quantidade: 1 }] });
    expect(await pendente(agente)).toBe(false);
  });

  it('só contam os itens do card, na revisão vinculada, das bases vinculadas que valem', async () => {
    const agente = await c.criarAgente('Recorte', c.perfis.cardObrigatorio);
    const vinculada = await novaBase('Vinculada');
    const livre = await responder(vinculada, 'Sem card?', null);
    await falhar(livre.item.id);
    await c.vincular(agente, [{ baseId: vinculada }]);
    await responder(vinculada, 'Fora da revisão vinculada?');
    const solta = await novaBase('Solta');
    await responder(solta, 'Base que o agente não usa?');
    expect(await cardDe(agente)).toMatchObject({ itensProcessando: 0, itensComErro: [] });

    const arquivada = await novaBase('Arquivada');
    await falhar((await responder(arquivada, 'De base arquivada?')).item.id);
    await c.vincular(agente, [{ baseId: arquivada }]);
    expect((await cardDe(agente)).itensComErro).toHaveLength(1);
    await c.ok(c.gestor(), 'POST', `/knowledge-bases/${arquivada}/archive`);
    expect(await cardDe(agente)).toMatchObject({ itensProcessando: 0, itensComErro: [] });
  });
});

describe('revisão adotada pela resposta do card', () => {
  it('base sem nenhum item não pode ser vinculada: é a regra que faz o editor abrir a base antes', async () => {
    const agente = await c.criarAgente('Base vazia', c.perfis.cardObrigatorio);
    expect((await c.tentarVincular(agente, [{ baseId: await novaBase('Vazia') }])).status).toBe(400);
  });

  it('muda só o rascunho do agente aberto: a versão publicada e o outro agente ficam na revisão deles; revisaoBase velha é recusada', async () => {
    const base = await novaBase('Compartilhada');
    const r1 = (await responder(base, 'Primeira?')).revisao;
    await c.processar();
    const [aberto, outro] = [await c.criarAgente('Aberto', c.perfis.cardObrigatorio), await c.criarAgente('Outro', c.perfis.cardObrigatorio)];
    for (const a of [aberto, outro]) await c.vincular(a, [{ baseId: base }]);
    await c.publicar(aberto);

    const antes = await c.revisao(aberto);
    const r2 = (await responder(base, 'Segunda?')).revisao;
    // É o que a tela usa para saber que ninguém mudou a base no meio: a revisão da resposta é a seguinte à do vínculo.
    expect(r2.numero).toBe(r1.numero + 1);
    await c.ok(c.gestor(), 'PATCH', `/agents/${aberto}/draft`, { patch: { 'identidade.nome': 'Outra pessoa' }, revisaoBase: antes });
    const velha = await c.http(c.gestor(), 'PUT', `/agents/${aberto}/knowledge`, { vinculos: [{ baseId: base, revisaoId: r2.id }], revisaoBase: antes });
    expect(velha).toMatchObject({ status: 409, corpo: { codigo: 'RASCUNHO_DESATUALIZADO' } });
    expect(await c.revisoesDoRascunho(aberto)).toEqual([r1.id]);

    await c.vincular(aberto, [{ baseId: base, revisaoId: r2.id }]);
    expect(await c.revisoesDoRascunho(aberto)).toEqual([r2.id]);
    expect(await c.revisoesPublicadas(aberto)).toEqual([r1.id]);
    expect(await c.revisoesDoRascunho(outro)).toEqual([r1.id]);
  });
});
