// Restaurar uma versão cuja base foi arquivada (especificação dev-363-produtos-na-base, seção 6, regra 9; casos 9 e 10).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CenarioProdutos } from './cenario-produtos';

let c: CenarioProdutos;
beforeAll(async () => {
  c = await CenarioProdutos.subir(1);
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

const restaurar = async (id: string, versao: number, extra: Record<string, unknown> = {}) =>
  c.http(c.gestor(), 'POST', `/agents/${id}/versions/${versao}/restore`, { confirmar: true, revisaoBase: (await c.agente(id)).revisaoRascunho, ...extra });

/** Versão 1 com a base "Preços" e a base "Entrega"; versão 2 sem nenhuma. */
async function agenteComDuasVersoes(nome: string) {
  const precos = await c.baseComFaq(`Preços ${nome}`, 'Quanto custa o Colchão Exemplo?', 'Colchão Exemplo: R$ 300');
  const entrega = await c.baseComFaq(`Entrega ${nome}`, 'Entrega?', 'Em 3 dias.');
  const id = await c.criarAgente(nome);
  const vinculos = [precos, entrega].map(({ baseId, revisaoId }) => ({ baseId, revisaoId }));
  await c.vincular(id, vinculos);
  await c.publicar(id);
  await c.vincular(id, []);
  await c.publicar(id);
  return { id, precos, entrega, vinculos };
}

describe('restaurar uma versão com bases', () => {
  it('caso 9: a base arquivada volta como estava, é listada e impede publicar', async () => {
    const { id, precos, vinculos } = await agenteComDuasVersoes('A');
    await c.ok(c.gestor(), 'POST', `/knowledge-bases/${precos.baseId}/archive`);
    const r = await restaurar(id, 1);
    expect(r.status).toBe(200);
    expect(r.corpo.vinculosIndisponiveis).toEqual([{ baseId: precos.baseId, baseNome: 'Preços A', motivo: 'BASE_ARQUIVADA' }]);
    expect(await c.revisoesDoRascunho(id)).toEqual(expect.arrayContaining(vinculos.map((v) => v.revisaoId)));
    expect(JSON.stringify(r.corpo.pendencias)).toContain('BASE_INDISPONIVEL');
    expect((await c.ok(c.gestor(), 'GET', `/agents/${id}/validation`)).podePublicar).toBe(false);
  });

  it('com todas as bases disponíveis, a lista vem vazia', async () => {
    const { id, vinculos } = await agenteComDuasVersoes('B');
    const r = await restaurar(id, 1);
    expect(r).toMatchObject({ status: 200, corpo: { vinculosIndisponiveis: [] } });
    expect((await c.revisoesDoRascunho(id)).sort()).toEqual(vinculos.map((v) => v.revisaoId).sort());
  });

  it('caso 10: sem revisaoBase é 400 e nada muda', async () => {
    const { id } = await agenteComDuasVersoes('C');
    expect((await restaurar(id, 1, { revisaoBase: undefined })).status).toBe(400);
    expect(await c.revisoesDoRascunho(id)).toEqual([]);
  });
});
