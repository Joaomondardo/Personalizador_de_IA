// Em quais agentes cada base é usada (DEV-363, E3.2): a contagem da lista de bases numa leitura só, as mesmas leituras para a equipe Upp na empresa
// aberta, e o que acontece com um agente publicado quando a base dele é arquivada (é o que a janela "Arquivar esta base?" diz).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CenarioProdutos } from './cenario-produtos';

let c: CenarioProdutos;
let empresa: string;
let outra: string;

beforeAll(async () => {
  c = await CenarioProdutos.subir(2);
  [empresa, outra] = c.a.clientes as [string, string];
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

const daUpp = (id = empresa) => `/tenants/${id}/knowledge-bases`;
const contagem = async (cookie = c.gestor(), raiz = '/knowledge-bases'): Promise<Record<string, number>> => {
  const { bases } = await c.ok(cookie, 'GET', `${raiz}/uso/agentes`);
  return Object.fromEntries(bases.map((b: { baseId: string; agentes: number }) => [b.baseId, b.agentes]));
};
/** Quantos agentes a seção da tela da base mostra: os não arquivados. */
const naSecao = async (baseId: string) => (await c.ok(c.gestor(), 'GET', `/knowledge-bases/${baseId}/uso`)).agentes.filter((a: { arquivado?: boolean }) => !a.arquivado).length;

const vinculo = ({ baseId, revisaoId }: { baseId: string; revisaoId: string }) => ({ baseId, revisaoId });

describe('contagem de agentes por base', () => {
  let precos: { baseId: string; revisaoId: string };
  let trocas: { baseId: string; revisaoId: string };
  let livre: { baseId: string };
  let a: string;
  let b: string;

  beforeAll(async () => {
    precos = await c.baseComFaq('Preços', 'Quanto custa?', 'R$ 300');
    trocas = await c.baseComFaq('Trocas', 'Posso trocar?', 'Em até 7 dias');
    livre = await c.baseComFaq('Sem agente', 'Oi?', 'Olá');
    a = await c.criarAgente('Agente A');
    b = await c.criarAgente('Agente B');
  });

  it('sem nenhum vínculo a lista vem vazia, e a rota não é confundida com uma base', async () => {
    expect(await c.ok(c.gestor(), 'GET', '/knowledge-bases/uso/agentes')).toEqual({ bases: [] });
  });

  it('conta uma vez o agente que usa a base no rascunho e na publicada; base sem agente fica de fora', async () => {
    await c.vincular(a, [vinculo(precos), vinculo(trocas)]);
    await c.publicar(a);
    await c.vincular(b, [vinculo(precos)]);
    expect(await contagem()).toEqual({ [precos.baseId]: 2, [trocas.baseId]: 1 });
  });

  it('base só na versão publicada continua contando', async () => {
    await c.vincular(a, [vinculo(precos)]);
    expect(await contagem()).toEqual({ [precos.baseId]: 2, [trocas.baseId]: 1 });
  });

  it('agente arquivado não conta, e o número bate com o da seção da base', async () => {
    await c.ok(c.gestor(), 'POST', `/agents/${b}/archive`);
    const n = await contagem();
    expect(n).toEqual({ [precos.baseId]: 1, [trocas.baseId]: 1 });
    for (const { baseId } of [precos, trocas, livre]) expect(await naSecao(baseId)).toBe(n[baseId] ?? 0);
    await c.ok(c.gestor(), 'POST', `/agents/${b}/restore`);
  });

  it('o leitor lê; a outra empresa não vê nada desta; a conta Upp continua recusada na rota do cliente', async () => {
    expect(await contagem(c.leitor())).toEqual(await contagem());
    expect(await contagem(c.gestor(outra))).toEqual({});
    expect((await c.http(c.upp(), 'GET', '/knowledge-bases/uso/agentes')).status).toBe(403);
  });

  it('a equipe Upp lê a contagem e o uso da empresa aberta, iguais aos do cliente', async () => {
    expect(await contagem(c.upp(), daUpp())).toEqual(await contagem());
    expect(await c.ok(c.upp(), 'GET', `${daUpp()}/${precos.baseId}/uso`)).toEqual(await c.ok(c.gestor(), 'GET', `/knowledge-bases/${precos.baseId}/uso`));
  });

  it('a Upp em outra empresa não alcança a base desta, e o cliente não entra na rota da Upp', async () => {
    expect(await contagem(c.upp(), daUpp(outra))).toEqual({});
    expect(await c.http(c.upp(), 'GET', `${daUpp(outra)}/${precos.baseId}/uso`)).toMatchObject({ status: 404, corpo: { codigo: 'BASE_NAO_ENCONTRADA' } });
    expect((await c.http(c.upp(), 'GET', `${daUpp()}/nao-e-uuid/uso`)).status).toBe(404);
    for (const cookie of [c.gestor(), c.leitor()]) {
      expect((await c.http(cookie, 'GET', `${daUpp()}/${precos.baseId}/uso`)).status).toBe(403);
      expect((await c.http(cookie, 'GET', `${daUpp()}/uso/agentes`)).status).toBe(403);
    }
  });

  it('arquivar a base: o agente publicado continua respondendo com ela e só não publica de novo; o uso continua visível', async () => {
    const publicadas = await c.revisoesPublicadas(a);
    expect(publicadas).toContain(precos.revisaoId);
    await c.ok(c.gestor(), 'POST', `/knowledge-bases/${precos.baseId}/archive`);
    expect(await c.revisoesPublicadas(a)).toEqual(publicadas);
    expect(await c.textoDasRevisoes(publicadas)).toContain('R$ 300');
    const validacao = await c.ok(c.gestor(), 'GET', `/agents/${a}/validation`);
    expect(JSON.stringify(validacao)).toContain('Uma base de conhecimento vinculada foi arquivada');
    expect((await contagem())[precos.baseId]).toBe(2);
    expect(await naSecao(precos.baseId)).toBe(2);
    await c.ok(c.gestor(), 'POST', `/knowledge-bases/${precos.baseId}/restore`);
  });
});
