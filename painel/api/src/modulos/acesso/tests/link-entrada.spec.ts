import { describe, expect, it } from 'vitest';
import {
  assinar,
  assinaturaConfere,
  atorDaEntrada,
  expiracaoValida,
  hashDoNonce,
  higienizarNome,
  nonceValido,
  rotuloDoAtor,
  sigComFormatoValido,
  stringCanonica,
  temCaractereProibido,
  type CamposEntrada,
} from '../domain/services/link-entrada';

const SEGREDO = 's'.repeat(40);
const ANTERIOR = 'a'.repeat(40);
const campos: CamposEntrada = {
  company: '1B9D6BCD-BBFD-4B2D-9B5D-AB8DFBBD4BED',
  exp: '1800000000',
  nonce: 'abcdefghijklmnop_-0123',
  pessoaId: 'p-1',
  pessoaNome: 'Maria Souza',
};

describe('link de entrada assinado', () => {
  it('string canônica: versão, company em minúsculas, campos ausentes vazios', () => {
    expect(stringCanonica(campos)).toBe('v1|1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed|1800000000|abcdefghijklmnop_-0123|p-1|Maria Souza');
    expect(stringCanonica({ ...campos, pessoaId: undefined, pessoaNome: undefined })).toBe('v1|1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed|1800000000|abcdefghijklmnop_-0123||');
  });

  it('assina e confere; qualquer campo alterado invalida', () => {
    const sig = assinar(SEGREDO, campos);
    expect(sigComFormatoValido(sig)).toBe(true);
    expect(assinaturaConfere([SEGREDO], campos, sig)).toBe(true);
    // company em maiúsculas ou minúsculas dá a mesma assinatura (a string canônica normaliza).
    expect(assinaturaConfere([SEGREDO], { ...campos, company: campos.company.toLowerCase() }, sig)).toBe(true);
    for (const alterado of [{ exp: '1800000001' }, { nonce: 'zzzzzzzzzzzzzzzz' }, { pessoaId: 'p-2' }, { pessoaNome: 'Outra' }, { company: '2d068857-e0f6-5832-8745-14d61846552d' }]) {
      expect(assinaturaConfere([SEGREDO], { ...campos, ...alterado }, sig)).toBe(false);
    }
    expect(assinaturaConfere(['x'.repeat(40)], campos, sig)).toBe(false);
  });

  it('rotação: aceita o segredo anterior enquanto configurado; assinatura mal formada nunca lança', () => {
    const antiga = assinar(ANTERIOR, campos);
    expect(assinaturaConfere([SEGREDO, ANTERIOR], campos, antiga)).toBe(true);
    expect(assinaturaConfere([SEGREDO], campos, antiga)).toBe(false);
    for (const ruim of ['', 'abc', 'G'.repeat(64), assinar(SEGREDO, campos).toUpperCase(), `${assinar(SEGREDO, campos)}00`]) {
      expect(assinaturaConfere([SEGREDO], campos, ruim)).toBe(false);
    }
  });

  it('validade: até 300 s à frente, tolerância de 30 s para trás; inteiro seguro', () => {
    const agora = 1_800_000_000_000;
    expect(expiracaoValida(1_800_000_000 + 60, agora)).toBe(true);
    expect(expiracaoValida(1_800_000_000 + 300, agora)).toBe(true);
    expect(expiracaoValida(1_800_000_000 + 400, agora)).toBe(false);
    expect(expiracaoValida(1_800_000_000 - 10, agora)).toBe(true);
    expect(expiracaoValida(1_800_000_000 - 60, agora)).toBe(false);
    expect(expiracaoValida(1.5, agora)).toBe(false);
    expect(expiracaoValida(Number.NaN, agora)).toBe(false);
  });

  it('nonce: 16 a 64 caracteres [A-Za-z0-9_-]; o hash é estável e não revela o nonce', () => {
    expect(nonceValido('a'.repeat(16))).toBe(true);
    expect(nonceValido('a'.repeat(15))).toBe(false);
    expect(nonceValido('a'.repeat(65))).toBe(false);
    expect(nonceValido('a'.repeat(15) + '|')).toBe(false);
    const h = hashDoNonce(campos.nonce);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(hashDoNonce(campos.nonce));
    expect(h).not.toContain(campos.nonce);
  });

  it('separador e caracteres de controle nos campos são recusados (sem ambiguidade na string canônica)', () => {
    expect(temCaractereProibido(campos)).toBe(false);
    for (const c of ['a|b', 'a\nb', 'a\tb', 'a\u0000b', 'a b', 'a\u007fb']) {
      expect(temCaractereProibido({ ...campos, pessoaNome: c })).toBe(true);
      expect(temCaractereProibido({ ...campos, pessoaId: c })).toBe(true);
    }
  });

  it('nome da pessoa: higienizado para exibição; ator estável por conta e pessoa, diferente entre contas', () => {
    expect(higienizarNome('  Maria \n\t Souza\u0000  ')).toBe('Maria Souza');
    expect(higienizarNome('x'.repeat(200))).toHaveLength(80);
    expect(higienizarNome(undefined)).toBe('');
    const t1 = '2d068857-e0f6-5832-8745-14d61846552d';
    const t2 = 'b8118529-fc21-5913-95f4-71d01728d279';
    expect(atorDaEntrada(t1, 'p-1')).toBe(atorDaEntrada(t1, 'p-1'));
    expect(atorDaEntrada(t1, 'p-1')).not.toBe(atorDaEntrada(t2, 'p-1'));
    expect(atorDaEntrada(t1, 'p-1')).not.toBe(atorDaEntrada(t1, 'p-2'));
    expect(atorDaEntrada(t1, 'p-1')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(atorDaEntrada(t1)).toBe(t1);
    expect(rotuloDoAtor('Alfa', 'Maria')).toBe('Maria via UppChannel');
    expect(rotuloDoAtor('Alfa', '')).toBe('Conta Alfa');
  });
});
