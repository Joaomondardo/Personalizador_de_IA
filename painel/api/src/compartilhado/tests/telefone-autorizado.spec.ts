import { describe, expect, it } from 'vitest';
import { chaveDoTelefone, telefoneAutorizado, telefonesDaResposta } from '../domain/telefone-autorizado';

// GA-1, decisão do João de 21/12/2026: compara sem o DDI 55 e sem o nono dígito, por igualdade exata; o DDD sempre conta.
describe('telefoneAutorizado', () => {
  it.each([
    ['lista com o 9, contato sem', '(48) 99999-1234', '554899991234'],
    ['lista sem o 9, contato com', '48 9999-1234', '5548999991234'],
    ['lista com DDI 55, contato sem', '+55 48 99999-1234', '48999991234'],
    ['lista sem DDI 55, contato com', '48999991234', '+5548999991234'],
    ['fixo com e sem DDI', '(48) 3333-4444', '554833334444'],
    ['DDD 55 (Santa Maria), sem DDI', '(55) 99999-1234', '5555999991234'],
    ['DDD 55 dos dois lados sem DDI', '55999991234', '55 99999-1234'],
    ['com zero de longa distância na lista', '048 99999-1234', '5548999991234'],
    ['estrangeiro igual', '+351 912 345 678', '351912345678'],
    ['Estados Unidos', '+1 415 555 2671', '+14155552671'],
  ])('dá acesso: %s', (_nome, lista, contato) => {
    expect(telefoneAutorizado(contato, lista)).toBe(true);
  });

  it.each([
    ['mesmo número com outro DDD', '(48) 99999-1234', '5547999991234'],
    ['número sem DDD na lista', '99999-1234', '5548999991234'],
    ['número sem DDD na lista, contato também sem DDD', '99999-1234', '999991234'],
    ['fixo sem DDD na lista', '3333-4444', '554833334444'],
    ['lista vazia', '', '5548999991234'],
    ['+55 sem DDD (55 aqui é o DDI, não o DDD de Santa Maria)', '+55 99999-1234', '5555999991234'],
    ['só texto, sem telefone', 'Eu e o gerente da loja', '5548999991234'],
    ['contato sem telefone', '(48) 99999-1234', ''],
    ['número que só termina igual', '(48) 99999-1234', '5511548999991234'],
    ['parte do número', '48 99999-12', '5548999991234'],
    // O fixo não perde dígito: 9333-4444 e 3333-4444 não se confundem.
    ['fixo que difere em um dígito', '(48) 3333-4444', '554823334444'],
    ['estrangeiro que perderia um dígito se fosse tratado como brasileiro', '+351 912 345 678', '35112345678'],
    ['estrangeiro com os mesmos dígitos de um celular brasileiro', '+1 415 555 2671', '5514155552671'],
  ])('não dá acesso: %s', (_nome, lista, contato) => {
    expect(telefoneAutorizado(contato, lista)).toBe(false);
  });

  it.each([null, undefined, 42, true, {}, [], [''], [null]])('resposta que não é texto nem lista de textos não autoriza ninguém (%j)', (lista) => {
    expect(telefoneAutorizado('5548999991234', lista)).toBe(false);
  });

  it('aceita a lista de dígitos (Frente T)', () => {
    expect(telefoneAutorizado('+5548999991234', ['11988887777', '48999991234'])).toBe(true);
    expect(telefoneAutorizado('+5548999990000', ['11988887777', '48999991234'])).toBe(false);
  });
});

describe('telefonesDaResposta (texto livre)', () => {
  const contato = '5548999991234';
  it.each([
    'João (48) 99999-1234 e Maria (11) 98888-7777',
    'João: 48 99999-1234\nMaria: 11 98888-7777',
    '11988887777, 48999991234',
    '11 98888-7777; 48 99999-1234',
    '11 98888-7777 / 48 99999-1234',
    '+55 11 98888-7777 +55 48 99999-1234',
    '(11) 98888-7777 (48) 99999-1234',
    '+55 (48) 9 9999-1234',
    '48.99999.1234',
    '1. 11 98888-7777\n2. 48 99999-1234',
  ])('acha o telefone em %j', (texto) => {
    expect(telefoneAutorizado(contato, texto)).toBe(true);
  });

  it('dois números colados por espaço, sem separador, não autorizam ninguém', () => {
    expect(telefonesDaResposta('11 98888 7777 48 99999 1234')).toEqual([]);
  });

  it('CPF, horário e quantidade de pessoas no texto não viram telefone', () => {
    expect(telefonesDaResposta('Os 2 donos, das 8h às 18h')).toEqual([]);
  });
});

describe('chaveDoTelefone', () => {
  it.each([
    ['+55 48 99999-1234', 'br:4899991234'],
    ['(48) 3333-4444', 'br:4833334444'],
    ['+351 912 345 678', 'int:351912345678'],
    ['99999-1234', null],
    ['', null],
    ['1234567890123456', null],
  ])('%j vira %j', (entrada, esperado) => {
    expect(chaveDoTelefone(entrada)).toBe(esperado);
  });

  it('celular que, sem o nono dígito, começa por 0 ou 1 (48 91234-5678) vale nas duas formas', () => {
    expect(telefoneAutorizado('+55 48 91234-5678', '48 1234-5678')).toBe(true);
    expect(telefoneAutorizado('554812345678', '(48) 91234-5678')).toBe(true);
    expect(telefoneAutorizado('+55 11 90000-0000', '11 0000-0000')).toBe(true);
    expect(telefoneAutorizado('+55 48 91234-5678', '47 1234-5678')).toBe(false);
  });
});
