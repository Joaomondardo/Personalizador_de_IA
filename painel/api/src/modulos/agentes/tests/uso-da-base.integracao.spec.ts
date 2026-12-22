// Prévia de impacto (GET /knowledge-bases/:id/uso) e escolha explícita da revisão (especificação dev-363-produtos-na-base, 4.5 e 5.4; casos 1 a 7 e 24).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AgentesApi } from '../application/api/agentes.api';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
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

const uso = (baseId: string) => c.ok(c.gestor(), 'GET', `/knowledge-bases/${baseId}/uso`);
/** Revisões que o chat de teste usa: o rascunho compilado. */
const revisoesDoTeste = async (agenteId: string): Promise<string[]> => {
  const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora Fictícia', tenantId: empresa, papel: 'CLIENTE_GESTOR', requestId: 'teste-uso' });
  return [...(await c.a.app.get<AgentesApi>(AgentesApi, { strict: false }).compilarRascunho(ctx, agenteId)).execucao.revisoes_base];
};

describe('dois agentes na mesma base: a revisão nova só chega a quem escolher', () => {
  let a: string;
  let b: string;
  let baseId: string;
  let itemId: string;
  let r1: string;
  let r2: string;

  beforeAll(async () => {
    ({ baseId, itemId, revisaoId: r1 } = await c.baseComFaq('Preços', 'Quanto custa o Colchão Exemplo?', 'Colchão Exemplo: R$ 300'));
    a = await c.criarAgente('Agente A');
    b = await c.criarAgente('Agente B');
  });

  it('base sem agente: lista vazia, com a revisão atual', async () => {
    expect(await uso(baseId)).toEqual({ baseId, revisaoAtual: { id: r1, numero: 1 }, agentes: [] });
  });

  it('caso 1: A e B vinculam R1 e publicam; a prévia mostra os dois', async () => {
    for (const id of [a, b]) {
      await c.vincular(id, [{ baseId, revisaoId: r1 }]);
      await c.publicar(id);
      expect(await c.revisoesPublicadas(id)).toEqual([r1]);
      expect(await c.textoDasRevisoes(await c.revisoesPublicadas(id))).toContain('R$ 300');
    }
    const linha = (agenteId: string, nome: string) => ({ agenteId, nome, revisaoFixada: { id: r1, numero: 1 }, publicada: true, publicadaNaRevisao: 1, desatualizado: false });
    expect(await uso(baseId)).toEqual({ baseId, revisaoAtual: { id: r1, numero: 1 }, agentes: [linha(a, 'Agente A'), linha(b, 'Agente B')] });
  });

  it('caso 2: editar cria R2 e nenhum agente muda; os dois ficam desatualizados', async () => {
    const r = await c.ok(c.gestor(), 'PUT', `/knowledge-bases/${baseId}/items/${itemId}`, { pergunta: 'Quanto custa o Colchão Exemplo?', resposta: 'Colchão Exemplo: R$ 330' });
    r2 = r.revisao.id;
    await c.processar();
    const u = await uso(baseId);
    expect(u.revisaoAtual).toEqual({ id: r2, numero: 2 });
    expect(u.agentes.map((x: any) => [x.nome, x.revisaoFixada.numero, x.publicadaNaRevisao, x.desatualizado])).toEqual([['Agente A', 1, 1, true], ['Agente B', 1, 1, true]]);
    for (const id of [a, b]) {
      expect(await c.revisoesPublicadas(id)).toEqual([r1]);
      expect(await c.revisoesDoRascunho(id)).toEqual([r1]);
      expect(await c.textoDasRevisoes([r1])).not.toContain('R$ 330');
    }
  });

  it('caso 4: omitir revisaoId com vínculo em outra revisão é 400 REVISAO_DA_BASE_OBRIGATORIA e nada muda', async () => {
    const antes = await c.revisao(a);
    const r = await c.tentarVincular(a, [{ baseId }]);
    expect(r).toMatchObject({ status: 400, corpo: { codigo: 'REVISAO_DA_BASE_OBRIGATORIA', mensagem: 'Escolha a revisão que o agente vai usar.' } });
    expect(await c.revisoesDoRascunho(a)).toEqual([r1]);
    expect(await c.revisao(a)).toBe(antes);
  });

  it('caso 3: A escolhe R2: o teste de A usa R2, o de B segue em R1 e a conversa real de A segue em R1', async () => {
    await c.vincular(a, [{ baseId, revisaoId: r2 }]);
    expect(await revisoesDoTeste(a)).toEqual([r2]);
    expect(await c.textoDasRevisoes([r2])).toContain('R$ 330');
    expect(await revisoesDoTeste(b)).toEqual([r1]);
    expect(await c.revisoesPublicadas(a)).toEqual([r1]);
    const u = await uso(baseId);
    expect(u.agentes.map((x: any) => [x.nome, x.revisaoFixada.numero, x.publicadaNaRevisao, x.desatualizado])).toEqual([['Agente A', 2, 1, false], ['Agente B', 1, 1, true]]);
  });

  it('casos 5, 6 e 7: publicar A leva R2 só para A; B continua em R1 e sem versão nova', async () => {
    expect(await c.publicar(a)).toBe(2);
    expect(await c.revisoesPublicadas(a)).toEqual([r2]);
    expect(await c.textoDasRevisoes(await c.revisoesPublicadas(a))).toContain('R$ 330');
    expect(await c.revisoesPublicadas(b)).toEqual([r1]);
    expect(await c.textoDasRevisoes(await c.revisoesPublicadas(b))).toContain('R$ 300');
    expect(await c.ok(c.gestor(), 'GET', `/agents/${b}/versions`)).toHaveLength(1);
  });

  it('omitir revisaoId continua valendo para vínculo novo e para quem já está na revisão atual', async () => {
    await c.vincular(a, [{ baseId }]);
    expect(await c.revisoesDoRascunho(a)).toEqual([r2]);
    const novo = await c.criarAgente('Agente C');
    await c.vincular(novo, [{ baseId }]);
    expect(await c.revisoesDoRascunho(novo)).toEqual([r2]);
    expect((await uso(baseId)).agentes.find((x: any) => x.agenteId === novo)).toMatchObject({ publicada: false, publicadaNaRevisao: null, desatualizado: false });
  });

  it('agente que tirou a base só do rascunho continua na prévia: a conversa real ainda usa a base', async () => {
    await c.vincular(b, []);
    expect((await uso(baseId)).agentes.find((x: any) => x.agenteId === b)).toEqual({ agenteId: b, nome: 'Agente B', revisaoFixada: null, publicada: true, publicadaNaRevisao: 1, desatualizado: true });
  });

  it('agente arquivado aparece marcado', async () => {
    await c.ok(c.gestor(), 'POST', `/agents/${a}/archive`);
    expect((await uso(baseId)).agentes.find((x: any) => x.agenteId === a)).toMatchObject({ arquivado: true, publicada: false });
    await c.ok(c.gestor(), 'POST', `/agents/${a}/restore`);
  });

  it('caso 24: o leitor lê a prévia; a outra empresa recebe 404 e a conta Upp 403', async () => {
    expect((await c.http(c.leitor(), 'GET', `/knowledge-bases/${baseId}/uso`)).status).toBe(200);
    const alheia = await c.http(c.gestor(outra), 'GET', `/knowledge-bases/${baseId}/uso`);
    expect(alheia).toMatchObject({ status: 404, corpo: { codigo: 'BASE_NAO_ENCONTRADA' } });
    expect((await c.http(c.upp(), 'GET', `/knowledge-bases/${baseId}/uso`)).status).toBe(403);
    expect((await c.http(c.gestor(), 'GET', '/knowledge-bases/nao-e-uuid/uso')).status).toBe(404);
  });

  it('base sem revisão: revisaoAtual nula', async () => {
    const vazia = await c.ok(c.gestor(), 'POST', '/knowledge-bases', { nome: 'Vazia', tipo: 'FAQ', descricao: '' });
    expect(await uso(vazia.id)).toEqual({ baseId: vazia.id, revisaoAtual: null, agentes: [] });
  });
});
