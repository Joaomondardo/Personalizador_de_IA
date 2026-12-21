import { describe, expect, it } from 'vitest';
import { escolherMensagemDeProblema, MENSAGEM_PROBLEMA_FIXA, problemaPadraoDosPadroes } from '../domain/mensagem-problema';

describe('escolherMensagemDeProblema: a regra única do atendimento real e do chat de teste', () => {
  it('mensagem do agente preenchida: vale exatamente como está, mesmo com o padrão do modelo', () => {
    expect(escolherMensagemDeProblema('  Tivemos um problema.  Já voltamos.', 'Padrão do modelo.')).toEqual({ texto: '  Tivemos um problema.  Já voltamos.', origem: 'agente' });
  });

  it('vazia: usa o texto padrão do modelo', () => {
    expect(escolherMensagemDeProblema('', 'Padrão do modelo.')).toEqual({ texto: 'Padrão do modelo.', origem: 'padrao_do_modelo' });
  });

  it('só com espaços, quebras de linha ou tabs conta como vazia', () => {
    for (const vazia of ['   ', ' \n\t ', '\u00a0\u2003']) {
      expect(escolherMensagemDeProblema(vazia, 'Padrão do modelo.')).toEqual({ texto: 'Padrão do modelo.', origem: 'padrao_do_modelo' });
    }
  });

  it('o padrão do modelo vem sem espaços nas pontas', () => {
    expect(escolherMensagemDeProblema('', '  Padrão do modelo.  \n').texto).toBe('Padrão do modelo.');
  });

  it('modelo sem texto padrão (ausente, nulo, vazio ou só espaços): texto fixo, nunca vazio', () => {
    for (const padrao of [undefined, null, '', '   ']) {
      expect(escolherMensagemDeProblema('', padrao)).toEqual({ texto: MENSAGEM_PROBLEMA_FIXA, origem: 'texto_fixo' });
      expect(escolherMensagemDeProblema('  ', padrao).texto).toBe(MENSAGEM_PROBLEMA_FIXA);
    }
    expect(MENSAGEM_PROBLEMA_FIXA.trim()).not.toBe('');
  });
});

describe('problemaPadraoDosPadroes: lê o texto do perfil do modelo', () => {
  it('devolve o texto sem espaços nas pontas', () => {
    expect(problemaPadraoDosPadroes({ problemas: { mensagem: '  Texto do modelo.  ' } })).toBe('Texto do modelo.');
  });

  it('nulo quando não há texto utilizável, sem lançar', () => {
    for (const padroes of [null, undefined, 'x', 7, [], {}, { problemas: null }, { problemas: 'x' }, { problemas: {} }, { problemas: { mensagem: '   ' } }, { problemas: { mensagem: 5 } }]) {
      expect(problemaPadraoDosPadroes(padroes)).toBeNull();
    }
  });
});
