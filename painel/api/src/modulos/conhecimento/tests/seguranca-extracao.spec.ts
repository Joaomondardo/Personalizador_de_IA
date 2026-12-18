import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { extrairEpub } from '../domain/extracao-office';
import { extrairTextoHtml } from '../domain/extracao-html';
import { extrairTextoSvg } from '../domain/extracao-svg';
import { inspecionarZip } from '../domain/inspecao-zip';
import { limparTexto } from '../domain/limpar-texto';
import { tokens } from '../domain/xml-basico';
import { sanitizarNomeArquivo } from '../domain/validacao-upload';
import { ExtratorOfficeFflate } from '../infrastructure/adapters/extrator-office.fflate';

const LIMITES = { maxEntradas: 5000, maxBytesEntrada: 20 * 1024 * 1024, maxBytesTotal: 60 * 1024 * 1024 };
const ms = (f: () => void) => { const t = Date.now(); f(); return Date.now() - t; };

/** Troca no diretório central o deslocamento local da entrada `k` pelo da entrada 0 (entradas sobrepostas). */
function sobrepor(zip: Uint8Array): Uint8Array {
  const z = Uint8Array.from(zip);
  const v = new DataView(z.buffer);
  let eocd = z.length - 22;
  while (v.getUint32(eocd, true) !== 0x06054b50) eocd--;
  let p = v.getUint32(eocd + 16, true);
  const primeiro = v.getUint32(p + 42, true);
  p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  v.setUint32(p + 42, primeiro, true);
  return z;
}

describe('ZIP: estrutura inspecionada antes de descompactar', () => {
  const dois = zipSync({ 'word/document.xml': strToU8('<w:t>a</w:t>'.repeat(50)), 'outro.xml': strToU8('<x>'.repeat(50)) });
  it('ZIP normal passa', () => expect(() => inspecionarZip(dois, LIMITES)).not.toThrow());
  it('duas entradas apontando para os mesmos bytes são recusadas', () => {
    expect(() => inspecionarZip(sobrepor(dois), LIMITES)).toThrow(/corrompido/);
  });
  it('o extrator recusa o ZIP sobreposto sem inflar', async () => {
    await expect(new ExtratorOfficeFflate().extrairTexto(Buffer.from(sobrepor(dois)), '.docx')).rejects.toMatchObject({ name: 'ErroProcessamento' });
  });
  it('sem diretório central é inválido', () => {
    expect(() => inspecionarZip(new Uint8Array([0x50, 0x4b, 3, 4, ...new Array(40).fill(0)]), LIMITES)).toThrow(/corrompido/);
  });
  it('nome com .. ou caminho absoluto é recusado', () => {
    expect(() => inspecionarZip(zipSync({ '../x.xml': strToU8('a') }), LIMITES)).toThrow(/corrompido/);
    expect(() => inspecionarZip(zipSync({ '/x.xml': strToU8('a') }), LIMITES)).toThrow(/corrompido/);
  });
});

describe('leitor XML linear', () => {
  it('um milhão de "<" sem ">" termina rápido', () => {
    expect(ms(() => [...tokens('<'.repeat(1_000_000))])).toBeLessThan(500);
    expect(ms(() => [...tokens('<![CDATA['.repeat(100_000))])).toBeLessThan(500);
    expect(ms(() => [...tokens('<aaaa'.repeat(200_000))])).toBeLessThan(500);
  });
  it('SVG com <text> repetido sem fechar termina rápido', () => {
    expect(ms(() => extrairTextoSvg('<svg>' + '<text>'.repeat(200_000)))).toBeLessThan(1000);
  });
  it('HTML com <p e <title repetidos sem ">" termina rápido', () => {
    expect(ms(() => extrairTextoHtml('<title>'.repeat(100_000)))).toBeLessThan(1000);
    expect(ms(() => extrairTextoHtml('<p'.repeat(200_000)))).toBeLessThan(1000);
  });
});

describe('erros e limpeza', () => {
  it('EPUB com href malformado (%zz) não lança URIError', () => {
    const p = new Map([
      ['META-INF/container.xml', '<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>'],
      ['c.opf', '<package><manifest><item id="a" href="%E0%A4%A.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>'],
      ['%E0%A4%A.xhtml', '<p>texto</p>'],
    ]);
    expect(extrairEpub(p)).toContain('texto');
  });
  it('limparTexto tira NUL, bidi e zero-width, e recusa texto gigante', () => {
    expect(limparTexto('a\u0000b\u202ec\u200bd\ufeffe')).toBe('abcde');
    expect(() => limparTexto('x'.repeat(5_000_001))).toThrow(/grande demais/);
  });
  it('nome de arquivo sem marcas bidi', () => {
    expect(sanitizarNomeArquivo('fatura\u202efdp.exe')).toBe('faturafdp.exe');
  });
});
