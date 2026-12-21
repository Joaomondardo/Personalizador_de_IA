import { describe, expect, it } from 'vitest';
import type { ModeloProvedor } from '../domain/provedor';
import {
  type TabelaFaixas,
  configDaFaixa,
  ehMaisBarata,
  faixaDe,
  faixaRecomendada,
  lerTabelaFaixas,
  modelosDaTabela,
  validarTabelaFaixas,
} from '../domain/services/faixas';

// Valores da decisão de 20/12: Econômica = luna/baixo, Equilibrada = luna/médio, Avançada = sol/médio.
const TABELA: TabelaFaixas = {
  economica: { modelo: 'gpt-6-luna', esforco: 'low' },
  equilibrada: { modelo: 'gpt-6-luna', esforco: 'medium' },
  avancada: { modelo: 'gpt-6.2-sol', esforco: 'medium' },
};

const modelo = (id: string, esforcos: string[]): ModeloProvedor => ({ id, nome: id, raciocinio: esforcos.length > 0, esforcos, formatacao: false });
const MODELOS = [modelo('gpt-6-luna', ['low', 'medium', 'high']), modelo('gpt-6.2-sol', ['low', 'medium', 'high']), modelo('gpt-6.1-terra', ['low', 'medium', 'high']), modelo('gpt-4.1', [])];

describe('faixa a partir de modelo + raciocínio, e o inverso', () => {
  it.each([
    ['gpt-6-luna', 'low', 'economica'],
    ['gpt-6-luna', 'medium', 'equilibrada'],
    ['gpt-6.2-sol', 'medium', 'avancada'],
  ] as const)('%s com raciocínio %s é %s, e a faixa devolve o mesmo modelo e raciocínio', (m, e, faixa) => {
    expect(faixaDe(TABELA, m, e)).toBe(faixa);
    expect(configDaFaixa(TABELA, faixa)).toEqual({ modelo: m, esforco: e });
  });

  it('agente com gpt-6.1-terra não bate com nenhuma faixa (a tela mostra "Configuração definida pela Upp")', () => {
    expect(faixaDe(TABELA, 'gpt-6.1-terra', 'medium')).toBeNull();
    expect(faixaDe(TABELA, 'gpt-6.1-terra', null)).toBeNull();
  });

  it('o mesmo modelo com outro raciocínio também não bate (luna/alto não é faixa)', () => {
    expect(faixaDe(TABELA, 'gpt-6-luna', 'high')).toBeNull();
    expect(faixaDe(TABELA, 'gpt-6-luna', null)).toBeNull();
  });

  it('sem tabela ou sem modelo não há faixa', () => {
    expect(faixaDe(null, 'gpt-6-luna', 'low')).toBeNull();
    expect(faixaDe(undefined, 'gpt-6-luna', 'low')).toBeNull();
    expect(faixaDe(TABELA, '', 'low')).toBeNull();
    expect(configDaFaixa(null, 'economica')).toBeNull();
  });

  it('duas faixas na mesma combinação: vale a mais barata', () => {
    const colapsada: TabelaFaixas = { economica: { modelo: 'm', esforco: null }, equilibrada: { modelo: 'm', esforco: null }, avancada: { modelo: 'n', esforco: null } };
    expect(faixaDe(colapsada, 'm', null)).toBe('economica');
  });

  it('a configuração devolvida é uma cópia (alterá-la não mexe na tabela)', () => {
    const c = configDaFaixa(TABELA, 'economica')!;
    c.modelo = 'outro';
    expect(TABELA.economica.modelo).toBe('gpt-6-luna');
  });
});

describe('faixa recomendada do perfil', () => {
  it('sai do modelo + raciocínio dos valores padrão do perfil', () => {
    expect(faixaRecomendada(TABELA, { modelo: 'gpt-6-luna', esforco: 'low' })).toBe('economica');
    expect(faixaRecomendada(TABELA, { modelo: 'gpt-6.2-sol', esforco: 'medium' })).toBe('avancada');
  });

  it('sem padrão que bata com a tabela (ou sem tabela), Equilibrada', () => {
    expect(faixaRecomendada(TABELA, { modelo: 'gpt-6.1-terra', esforco: 'medium' })).toBe('equilibrada');
    expect(faixaRecomendada(TABELA, {})).toBe('equilibrada');
    expect(faixaRecomendada(TABELA, null)).toBe('equilibrada');
    expect(faixaRecomendada(null, { modelo: 'gpt-6-luna', esforco: 'low' })).toBe('equilibrada');
  });
});

describe('ordem das faixas e modelos da tabela', () => {
  it('Econômica < Equilibrada < Avançada', () => {
    expect(ehMaisBarata('economica', 'equilibrada')).toBe(true);
    expect(ehMaisBarata('equilibrada', 'avancada')).toBe(true);
    expect(ehMaisBarata('avancada', 'economica')).toBe(false);
    expect(ehMaisBarata('equilibrada', 'equilibrada')).toBe(false);
  });

  it('lista cada modelo da tabela uma vez só', () => {
    expect(modelosDaTabela(TABELA)).toEqual(['gpt-6-luna', 'gpt-6.2-sol']);
    expect(modelosDaTabela(null)).toEqual([]);
  });
});

describe('lerTabelaFaixas (JSON do banco)', () => {
  it('lê a tabela completa', () => {
    expect(lerTabelaFaixas(JSON.parse(JSON.stringify(TABELA)))).toEqual(TABELA);
  });

  it('qualquer formato quebrado vira "sem tabela"', () => {
    expect(lerTabelaFaixas(null)).toBeNull();
    expect(lerTabelaFaixas([])).toBeNull();
    expect(lerTabelaFaixas({ economica: { modelo: 'a', esforco: null } })).toBeNull();
    expect(lerTabelaFaixas({ ...TABELA, avancada: { modelo: '', esforco: null } })).toBeNull();
  });
});

describe('validarTabelaFaixas', () => {
  it('aceita modelos do provedor com raciocínio que eles aceitam', () => {
    expect(validarTabelaFaixas(TABELA, MODELOS)).toEqual([]);
  });

  it('recusa modelo que o provedor não tem', () => {
    expect(validarTabelaFaixas({ ...TABELA, avancada: { modelo: 'gpt-9', esforco: 'medium' } }, MODELOS)).toEqual([{ faixa: 'avancada', mensagem: 'Escolha um modelo cadastrado neste provedor.' }]);
  });

  it('modelo com raciocínio exige um nível que ele aceite; modelo sem raciocínio exige nenhum', () => {
    const modelosCurtos = [modelo('gpt-6-luna', ['low']), modelo('gpt-4.1', [])];
    const t: TabelaFaixas = { economica: { modelo: 'gpt-6-luna', esforco: 'low' }, equilibrada: { modelo: 'gpt-6-luna', esforco: 'high' }, avancada: { modelo: 'gpt-4.1', esforco: 'low' } };
    expect(validarTabelaFaixas(t, modelosCurtos).map((p) => p.faixa)).toEqual(['equilibrada', 'avancada']);
    expect(validarTabelaFaixas({ ...t, equilibrada: { modelo: 'gpt-6-luna', esforco: null } }, modelosCurtos).map((p) => p.faixa)).toEqual(['equilibrada', 'avancada']);
    expect(validarTabelaFaixas({ economica: t.economica, equilibrada: t.economica, avancada: { modelo: 'gpt-4.1', esforco: null } }, modelosCurtos)).toEqual([]);
  });
});
