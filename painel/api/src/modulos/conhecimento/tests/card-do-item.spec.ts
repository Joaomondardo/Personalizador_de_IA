import { describe, expect, it } from 'vitest';
import { ConsultarVinculosUseCase } from '../application/use-cases/consultar-vinculos.use-case';
import { normalizarCardId } from '../domain/card-do-item';
import { faqSchema, linkSchema } from '../presentation/schemas/conhecimento.schema';
import type { ConhecimentoRepositorio } from '../application/ports/conhecimento-repositorio.port';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';

// E3: o item da base guarda o id do card a que pertence; `null` é item livre.

describe('cardId do item', () => {
  it('normaliza: vazio e ausente viram null; id fora do formato é recusado', () => {
    expect(normalizarCardId(undefined)).toBeNull();
    expect(normalizarCardId('')).toBeNull();
    expect(normalizarCardId('   ')).toBeNull();
    expect(normalizarCardId(' produtos-servicos ')).toBe('produtos-servicos');
    expect(normalizarCardId('Produtos e Serviços')).toBe(false);
    expect(normalizarCardId(42)).toBe(false);
  });

  it('schemas de FAQ e link: cardId opcional (ausente fica ausente, para a edição manter o card) e conferido', () => {
    expect(faqSchema.parse({ pergunta: 'Entregam?', resposta: 'Sim.' }).cardId).toBeUndefined();
    expect(faqSchema.parse({ pergunta: 'Entregam?', resposta: 'Sim.', cardId: null }).cardId).toBeNull();
    expect(faqSchema.parse({ pergunta: 'Entregam?', resposta: 'Sim.', cardId: 'perguntas-frequentes' }).cardId).toBe('perguntas-frequentes');
    expect(faqSchema.safeParse({ pergunta: 'Entregam?', resposta: 'Sim.', cardId: 'Sem Formato!' }).success).toBe(false);
    expect(linkSchema.parse({ url: 'https://exemplo.com', cardId: 'regioes-atendidas' }).cardId).toBe('regioes-atendidas');
  });
});

describe('ConsultarVinculosUseCase.cardsProntos', () => {
  const ctx = { exigirTenant: () => 'tenant-1' } as unknown as ContextoAcesso;

  it('pergunta ao repositório pelas revisões vinculadas, sem repetir; sem vínculo não consulta', async () => {
    const chamadas: string[][] = [];
    const repositorio = {
      cardsProntosDasRevisoes: async (_c: ContextoAcesso, ids: string[]) => {
        chamadas.push(ids);
        return ['produtos-servicos'];
      },
    } as unknown as ConhecimentoRepositorio;
    const uc = new ConsultarVinculosUseCase(repositorio);
    expect(await uc.cardsProntos(ctx, [])).toEqual([]);
    expect(chamadas).toEqual([]);
    const r = await uc.cardsProntos(ctx, [{ baseId: 'b1', revisaoId: 'r1' }, { baseId: 'b2', revisaoId: 'r2' }, { baseId: 'b1', revisaoId: 'r1' }]);
    expect(r).toEqual(['produtos-servicos']);
    expect(chamadas).toEqual([['r1', 'r2']]);
  });
});
