import { describe, expect, it } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../domain/canal-gravado';
import { comNomeAtualDoCanal, mudancasParaExibicao } from '../domain/nome-do-canal';

// Linhas antigas e imutáveis (auditoria, histórico de ações) foram gravadas com o nome anterior do canal: só a exibição muda.
describe('nome do canal em linhas antigas', () => {
  it('troca o nome anterior pelo atual, com o artigo certo', () => {
    expect(comNomeAtualDoCanal('Ação transferir executada na Helena.')).toBe('Ação transferir executada no Uppchannel.');
    expect(comNomeAtualDoCanal('A Helena recusou o pedido para consultar o contato (HTTP 404).')).toBe('O Uppchannel recusou o pedido para consultar o contato (HTTP 404).');
    expect(comNomeAtualDoCanal('Verifique pela Helena e volte à Helena depois da Helena.')).toBe('Verifique pelo Uppchannel e volte ao Uppchannel depois do Uppchannel.');
    expect(comNomeAtualDoCanal('Nada a trocar aqui, nem em "Clínica Helena Modas".')).toContain('Clínica Helena Modas');
  });

  it('auditoria: a chave antiga e o valor gravado do canal viram uppchannel; dado do cliente fica como está', () => {
    const antes = { canalTipo: CANAL_UPPCHANNEL_GRAVADO, agenteId: 'a1', helena: 'atualizada', aninhado: [{ canal: CANAL_UPPCHANNEL_GRAVADO, nome: CANAL_UPPCHANNEL_GRAVADO }], n: 3, nulo: null };
    expect(mudancasParaExibicao(antes)).toEqual({ canalTipo: 'uppchannel', agenteId: 'a1', uppchannel: 'atualizada', aninhado: [{ canal: 'uppchannel', nome: CANAL_UPPCHANNEL_GRAVADO }], n: 3, nulo: null });
    expect(antes.canalTipo).toBe(CANAL_UPPCHANNEL_GRAVADO); // não altera o original
    expect(mudancasParaExibicao(null)).toBeNull();
    expect(mudancasParaExibicao('texto')).toBe('texto');
  });
});
