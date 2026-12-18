import { describe, expect, it } from 'vitest';
import { cnpjValido, conferirCnpj, normalizarCnpj } from '../domain/services/cnpj';

// CNPJ dos dados da empresa (docs/especificacoes/dev-364-dados-empresa.md, seção 3; 4ª rodada do Luciano, resposta 7;
// decisões do João, 18/12): 14 caracteres com os verificadores conferidos. Pode repetir entre empresas: estas funções
// não olham unicidade.
// Formato alfanumérico da Receita (IN RFB 2.229/2024, em vigor desde julho de 2026): os 12 primeiros caracteres podem
// ser letras (A–Z) ou dígitos; os 2 últimos (verificadores) são sempre dígitos. Na conta, cada caractere vale o código
// ASCII menos 48 (dígitos ficam iguais; A=17, B=18, C=19, D=20, E=21...), com os mesmos pesos do CNPJ numérico.
// A máscara (pontos, barra e traço) é aceita na entrada; o valor guardado é sempre o normalizado.

describe('cnpjValido (recebe o valor já normalizado)', () => {
  it('aceita CNPJ com os dois dígitos verificadores certos', () => {
    expect(cnpjValido('11222333000181')).toBe(true);
    expect(cnpjValido('11444777000161')).toBe(true);
    expect(cnpjValido('12345678000195')).toBe(true);
  });

  it('recusa o primeiro dígito verificador errado', () => {
    expect(cnpjValido('11222333000191')).toBe(false);
  });

  it('recusa o segundo dígito verificador errado', () => {
    expect(cnpjValido('11222333000182')).toBe(false);
  });

  it('recusa um dígito trocado no corpo', () => {
    expect(cnpjValido('11222333000281')).toBe(false);
  });

  it('recusa menos ou mais de 14 caracteres', () => {
    expect(cnpjValido('1122233300018')).toBe(false);
    expect(cnpjValido('112223330001810')).toBe(false);
    expect(cnpjValido('')).toBe(false);
  });

  it('recusa valor não normalizado (máscara, espaço, minúscula): a normalização é de normalizarCnpj', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(false);
    expect(cnpjValido(' 11222333000181')).toBe(false);
    expect(cnpjValido('1122233300018a')).toBe(false);
    expect(cnpjValido('12abc34501de35')).toBe(false);
  });

  it('o mesmo CNPJ vale de novo: a função não guarda estado nem confere repetição', () => {
    expect(cnpjValido('11222333000181')).toBe(true);
    expect(cnpjValido('11222333000181')).toBe(true);
  });

  // Como o exemplo alfanumérico foi calculado (base 12ABC34501DE):
  //   valores (ASCII − 48): 1, 2, A=17, B=18, C=19, 3, 4, 5, 0, 1, D=20, E=21
  //   1º verificador, pesos 5 4 3 2 9 8 7 6 5 4 3 2:
  //     5·1 + 4·2 + 3·17 + 2·18 + 9·19 + 8·3 + 7·4 + 6·5 + 5·0 + 4·1 + 3·20 + 2·21 = 459
  //     459 % 11 = 8 → 11 − 8 = 3
  //   2º verificador, pesos 6 5 4 3 2 9 8 7 6 5 4 3 2 (inclui o 3):
  //     6·1 + 5·2 + 4·17 + 3·18 + 2·19 + 9·3 + 8·4 + 7·5 + 6·0 + 5·1 + 4·20 + 3·21 + 2·3 = 424
  //     424 % 11 = 6 → 11 − 6 = 5
  //   CNPJ completo: 12ABC34501DE35 (com máscara: 12.ABC.345/01DE-35)
  it('aceita CNPJ alfanumérico com os verificadores certos', () => {
    expect(cnpjValido('12ABC34501DE35')).toBe(true);
  });

  it('recusa o mesmo CNPJ alfanumérico com um verificador errado', () => {
    expect(cnpjValido('12ABC34501DE36')).toBe(false); // segundo deveria ser 5
    expect(cnpjValido('12ABC34501DE45')).toBe(false); // primeiro deveria ser 3
  });

  it('recusa letra num verificador', () => {
    expect(cnpjValido('12ABC34501DE3A')).toBe(false);
    expect(cnpjValido('12ABC34501DEA5')).toBe(false);
  });

  it('recusa CNPJ com os 14 caracteres iguais', () => {
    expect(cnpjValido('00000000000000')).toBe(false); // a conta daria verificadores 0 e 0: recusado pela regra
    expect(cnpjValido('11111111111111')).toBe(false);
    expect(cnpjValido('99999999999999')).toBe(false);
  });
});

describe('normalizarCnpj', () => {
  it('tira pontos, barra, traço e espaços nas pontas, e passa letras para maiúsculas', () => {
    expect(normalizarCnpj('12.345.678/0001-95')).toBe('12345678000195');
    expect(normalizarCnpj('  12.abc.345/01de-35 ')).toBe('12ABC34501DE35');
  });

  it('não tira outros caracteres (nem espaço no meio)', () => {
    expect(normalizarCnpj('12 ABC34501DE35')).toBe('12 ABC34501DE35');
    expect(normalizarCnpj('12_ABC34501DE35')).toBe('12_ABC34501DE35');
  });
});

describe('conferirCnpj (normaliza e confere; devolve o valor a guardar ou null)', () => {
  it('com máscara é válido e volta normalizado', () => {
    expect(conferirCnpj('12.345.678/0001-95')).toBe('12345678000195');
    expect(conferirCnpj('12.ABC.345/01DE-35')).toBe('12ABC34501DE35');
  });

  it('sem máscara continua válido', () => {
    expect(conferirCnpj('11222333000181')).toBe('11222333000181');
    expect(conferirCnpj('12ABC34501DE35')).toBe('12ABC34501DE35');
  });

  it('minúscula é normalizada para maiúscula', () => {
    expect(conferirCnpj('12abc34501de35')).toBe('12ABC34501DE35');
    expect(conferirCnpj('12.abc.345/01de-35')).toBe('12ABC34501DE35');
  });

  it('espaços nas pontas são tirados', () => {
    expect(conferirCnpj(' 11222333000181 ')).toBe('11222333000181');
  });

  it('caractere estranho é inválido', () => {
    expect(conferirCnpj('12_ABC34501DE35')).toBeNull();
    expect(conferirCnpj('12 ABC34501DE35')).toBeNull();
    expect(conferirCnpj('12,345,678/0001-95')).toBeNull();
    expect(conferirCnpj('12ABC34501DÉ35')).toBeNull();
    expect(conferirCnpj('12ABC34501DE3#')).toBeNull();
  });

  it('verificador errado ou letra no verificador é inválido', () => {
    expect(conferirCnpj('12.ABC.345/01DE-36')).toBeNull();
    expect(conferirCnpj('12.ABC.345/01DE-3a')).toBeNull();
  });

  it('todos iguais é inválido, com ou sem máscara', () => {
    expect(conferirCnpj('00.000.000/0000-00')).toBeNull();
    expect(conferirCnpj('11111111111111')).toBeNull();
  });

  it('vazio ou só máscara é inválido', () => {
    expect(conferirCnpj('')).toBeNull();
    expect(conferirCnpj('../-')).toBeNull();
  });
});
