import { describe, expect, it } from 'vitest';
import { ehFuncional, type Habilidade } from '../domain/habilidade';
import { classificarChaves } from '../domain/services/classificar-chaves';

const h = (chave: string, extra: Partial<Habilidade> = {}): Habilidade => ({
  chave, nome: chave, descricao: '', tipo: 'leitura', fase: 1, implementada: true, habilitada: true, ordem: 0, ...extra,
});

const catalogo = [
  h('ok'),
  h('desligada', { habilitada: false }),
  h('futura', { fase: 2, implementada: false }),
  h('futura_ligada', { fase: 2, implementada: false, habilitada: true }),
];

describe('ehFuncional', () => {
  it('exige implementada e habilitada', () => {
    expect(ehFuncional({ implementada: true, habilitada: true })).toBe(true);
    expect(ehFuncional({ implementada: true, habilitada: false })).toBe(false);
    expect(ehFuncional({ implementada: false, habilitada: true })).toBe(false);
    expect(ehFuncional({ implementada: false, habilitada: false })).toBe(false);
  });
});

describe('classificarChaves', () => {
  it('separa válidas e inválidas com o motivo de cada uma', () => {
    const r = classificarChaves(catalogo, ['ok', 'desligada', 'futura', 'nao_existe']);
    expect(r.validas.map((x) => x.chave)).toEqual(['ok']);
    expect(r.invalidas).toEqual([
      { chave: 'desligada', motivo: 'DESABILITADA' },
      { chave: 'futura', motivo: 'NAO_IMPLEMENTADA' },
      { chave: 'nao_existe', motivo: 'INEXISTENTE' },
    ]);
  });

  it('não repete chave e aceita lista vazia', () => {
    expect(classificarChaves(catalogo, ['ok', 'ok']).validas).toHaveLength(1);
    expect(classificarChaves(catalogo, [])).toEqual({ validas: [], invalidas: [] });
  });

  it('habilitada sem implementada continua não funcional', () => {
    expect(classificarChaves(catalogo, ['futura_ligada']).invalidas[0]?.motivo).toBe('NAO_IMPLEMENTADA');
  });
});
