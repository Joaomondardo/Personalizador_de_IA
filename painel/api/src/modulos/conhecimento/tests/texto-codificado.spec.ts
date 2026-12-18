import { describe, expect, it } from 'vitest';
import { decodificarTexto, ehTextoUtf8 } from '../domain/texto-codificado';

const utf8 = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'));
const cp1252 = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'));

function utf16(s: string, bom: 'le' | 'be'): Uint8Array {
  const le = Buffer.from(s, 'utf16le');
  if (bom === 'le') return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), le]));
  const be = Buffer.from(le);
  be.swap16();
  return new Uint8Array(Buffer.concat([Buffer.from([0xfe, 0xff]), be]));
}

describe('ehTextoUtf8', () => {
  it('aceita UTF-8 válido e recusa vazio, byte nulo, UTF-8 inválido e excesso de controles', () => {
    expect(ehTextoUtf8(utf8('ação, coração'))).toBe(true);
    expect(ehTextoUtf8(new Uint8Array(0))).toBe(false);
    expect(ehTextoUtf8(new Uint8Array([0x61, 0x00, 0x62]))).toBe(false);
    expect(ehTextoUtf8(cp1252('ação'))).toBe(false);
    expect(ehTextoUtf8(new Uint8Array([0x61, 0x01, 0x02, 0x03, 0x04]))).toBe(false);
  });
});

describe('decodificarTexto', () => {
  it('UTF-8 com acentos', () => {
    expect(decodificarTexto(utf8('Olá, ação!'))).toBe('Olá, ação!');
  });

  it('UTF-8 com BOM: remove o BOM', () => {
    const c = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('nome;ação\n')]);
    expect(decodificarTexto(c)).toBe('nome;ação\n');
  });

  it('CSV em Windows-1252 com ç e ã (exportação do Excel)', () => {
    expect(decodificarTexto(cp1252('descrição;preço\nconfirmação;10\n'))).toBe('descrição;preço\nconfirmação;10\n');
  });

  it('Windows-1252 usa a tabela 0x80-0x9F (euro e aspas curvas), não latin1', () => {
    expect(decodificarTexto(new Uint8Array([0x80, 0x20, 0x93, 0x61, 0x94]))).toBe('€ “a”');
  });

  it('UTF-8 válido ganha de Windows-1252 (ã em UTF-8 não vira "Ã£")', () => {
    expect(decodificarTexto(utf8('ã'))).toBe('ã');
  });

  it('UTF-16 LE com BOM', () => {
    expect(decodificarTexto(utf16('coluna;ação\r\n1;2', 'le'))).toBe('coluna;ação\r\n1;2');
  });

  it('UTF-16 BE com BOM', () => {
    expect(decodificarTexto(utf16('coluna;ação', 'be'))).toBe('coluna;ação');
  });

  it('vazio devolve null', () => {
    expect(decodificarTexto(new Uint8Array(0))).toBeNull();
  });

  it('binário disfarçado devolve null: PNG, executável, byte nulo, bytes indefinidos do cp1252', () => {
    expect(decodificarTexto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]))).toBeNull();
    expect(decodificarTexto(cp1252('MZ\u0090\u0000\u0003\u0000'))).toBeNull();
    expect(decodificarTexto(new Uint8Array([0x61, 0x00, 0x62]))).toBeNull();
    for (const b of [0x81, 0x8d, 0x8f, 0x90, 0x9d]) expect(decodificarTexto(new Uint8Array([0x61, b, 0x62]))).toBeNull();
  });

  it('excesso de caracteres de controle em dado não-UTF-8 devolve null', () => {
    expect(decodificarTexto(new Uint8Array([0xe7, 0x01, 0x02, 0x03, 0x04, 0x05]))).toBeNull();
  });
});
