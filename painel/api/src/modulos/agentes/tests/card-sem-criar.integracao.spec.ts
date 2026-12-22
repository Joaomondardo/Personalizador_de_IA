// "Mover", "Anotar" e "Marcar resultado" só podem ser LIGADAS com "Criar card" ligada (E4.8; João, 22/12): essas ações só alcançam o card que o
// próprio agente criou. O agente que já as tinha ligadas sem "Criar card" continua como está, e o resto do rascunho segue editável.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CenarioProdutos } from './cenario-produtos';

const DE_CARD = ['alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];
let c: CenarioProdutos;
let id: string;

beforeAll(async () => {
  c = await CenarioProdutos.subir(1);
  await c.a.dono.query(`UPDATE agent_profiles SET habilidades = habilidades || '{"criar_card_crm":"edicao","alterar_card_crm":"edicao","anotar_card":"edicao","marcar_resultado_card":"edicao"}' WHERE id = $1`, [c.perfis.semCard]);
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

const ativas = async (): Promise<string[]> => (await c.agente(id)).config.habilidades.ativas;
const alterar = async (patch: Record<string, unknown>) => c.http(c.gestor(), 'PATCH', `/agents/${id}/draft`, { patch, revisaoBase: await c.revisao(id) });
const gravarDireto = (lista: string[]) => c.a.dono.query(`UPDATE agents SET rascunho = jsonb_set(rascunho, '{habilidades,ativas}', $2::jsonb) WHERE id = $1`, [id, JSON.stringify(lista)]);

describe('habilidades do card dependem de "Criar card no CRM"', () => {
  it.each(DE_CARD)('ligar %s sem "Criar card" é recusado e nada muda; com ela, passa', async (chave) => {
    id = await c.criarAgente(`C ${chave}`.slice(0, 20), c.perfis.semCard);
    const r = await alterar({ 'habilidades.ativas': [chave] });
    expect(r.status, JSON.stringify(r.corpo)).toBe(400);
    expect(JSON.stringify(r.corpo)).toContain('Criar card no CRM');
    expect(await ativas()).toEqual([]);
    expect((await alterar({ 'habilidades.ativas': ['criar_card_crm', chave] })).status).toBe(200);
    expect((await ativas()).sort()).toEqual(['criar_card_crm', chave].sort());
  });

  it('agente que já a tinha ligada: outro campo e outra habilidade são gravados sem desligar nada; ligar mais uma é recusado; desligar pode', async () => {
    id = await c.criarAgente('Card antigo', c.perfis.semCard);
    await gravarDireto(['anotar_card']);
    expect((await alterar({ 'identidade.saudacao': 'Olá' })).status).toBe(200);
    expect(await ativas()).toEqual(['anotar_card']);
    expect((await alterar({ 'habilidades.ativas': ['anotar_card', 'consultar_base'] })).status).toBe(200);
    expect((await ativas()).sort()).toEqual(['anotar_card', 'consultar_base']);
    expect((await alterar({ 'habilidades.ativas': ['anotar_card', 'alterar_card_crm'] })).status).toBe(400);
    expect((await alterar({ 'habilidades.ativas': [] })).status).toBe(200);
    expect(await ativas()).toEqual([]);
  });
});
