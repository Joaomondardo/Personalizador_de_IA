import { expect, test } from '@playwright/test';
import { formatarCnpj } from '../src/app/_componentes/dados-empresa/cnpj';

// EMP-6 (DEV-364): so a exibicao do CNPJ. Quem confere e normaliza e a API (EMP-1); a tela envia o que a pessoa digitou.
// Sem tela e sem servidor: o web nao tem outro executor de testes, entao estes testes de unidade rodam com a suite de navegador.

test.describe('formatarCnpj', () => {
  test('CNPJ numerico guardado sem mascara aparece com pontos, barra e traco', () => {
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });

  test('CNPJ alfanumerico (IN RFB 2.229/2024) segue a mesma mascara', () => {
    expect(formatarCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
  });

  test('vazio continua vazio', () => {
    expect(formatarCnpj('')).toBe('');
  });

  test('o que nao e um CNPJ normalizado de 14 caracteres fica como esta', () => {
    expect(formatarCnpj('1122233300018')).toBe('1122233300018');
    expect(formatarCnpj('11.222.333/0001-81')).toBe('11.222.333/0001-81');
    expect(formatarCnpj('12abc34501de35')).toBe('12abc34501de35');
    expect(formatarCnpj('112223330001AB')).toBe('112223330001AB');
  });
});
