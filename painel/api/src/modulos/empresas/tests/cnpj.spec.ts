import { describe, expect, it } from 'vitest';
import { cnpjValido } from '../domain/services/cnpj';

// CNPJ dos dados da empresa (docs/especificacoes/dev-364-dados-empresa.md, seção 3; 4ª rodada do Luciano, resposta 7):
// 14 dígitos com os dígitos verificadores conferidos. Pode repetir entre empresas: esta função não olha unicidade.
// Aceitar ou não a máscara (pontos, barra e traço) está PENDENTE: por ora a função recebe só dígitos.

describe('cnpjValido', () => {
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

  it('recusa menos ou mais de 14 dígitos', () => {
    expect(cnpjValido('1122233300018')).toBe(false);
    expect(cnpjValido('112223330001810')).toBe(false);
    expect(cnpjValido('')).toBe(false);
  });

  it('recusa letras e qualquer caractere que não seja dígito (máscara: PENDENTE)', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(false);
    expect(cnpjValido(' 11222333000181')).toBe(false);
    expect(cnpjValido('1122233300018a')).toBe(false);
  });

  it('o mesmo CNPJ vale de novo: a função não guarda estado nem confere repetição', () => {
    expect(cnpjValido('11222333000181')).toBe(true);
    expect(cnpjValido('11222333000181')).toBe(true);
  });
});
