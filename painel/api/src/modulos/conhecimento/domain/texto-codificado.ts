/** Texto UTF-8 válido, sem bytes nulos e sem excesso de caracteres de controle. */
export function ehTextoUtf8(conteudo: Uint8Array): boolean {
  if (conteudo.length === 0) return false;
  let controles = 0;
  for (const byte of conteudo) {
    if (byte === 0) return false;
    if (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13 && byte !== 12) controles++;
  }
  if (controles / conteudo.length > 0.02) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(conteudo);
    return true;
  } catch {
    return false;
  }
}

/** Bytes que o Windows-1252 não define: se aparecerem, o arquivo é binário, não texto. */
const INDEFINIDOS_CP1252 = new Set([0x81, 0x8d, 0x8f, 0x90, 0x9d]);

function pareceTextoCp1252(c: Uint8Array): boolean {
  let controles = 0;
  for (const b of c) {
    if (b === 0 || INDEFINIDOS_CP1252.has(b)) return false;
    if (b < 32 && b !== 9 && b !== 10 && b !== 13 && b !== 12) controles++;
  }
  return controles / c.length <= 0.02;
}

/**
 * Texto de um arquivo de texto em UTF-8 (com ou sem BOM), UTF-16 com BOM ou Windows-1252 (o que o Excel exporta em português).
 * `null` se não parecer texto. UTF-8 válido sempre ganha: só cai para Windows-1252 quando os bytes não formam UTF-8.
 */
export function decodificarTexto(c: Uint8Array): string | null {
  if (c.length === 0) return null;
  if (c.length >= 2 && c[0] === 0xff && c[1] === 0xfe) return new TextDecoder('utf-16le').decode(c.subarray(2));
  if (c.length >= 2 && c[0] === 0xfe && c[1] === 0xff) return new TextDecoder('utf-16be').decode(c.subarray(2));
  if (ehTextoUtf8(c)) return new TextDecoder('utf-8').decode(c);
  return pareceTextoCp1252(c) ? new TextDecoder('windows-1252').decode(c) : null;
}
