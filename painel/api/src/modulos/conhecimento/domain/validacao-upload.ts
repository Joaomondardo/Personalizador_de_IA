import { ehRtf } from './extracao-rtf';
import { ehSvg } from './extracao-svg';
import { decodificarTexto, ehTextoUtf8 } from './texto-codificado';

export { ehTextoUtf8 };

export type TipoArquivo = 'PDF' | 'TXT' | 'RTF' | 'SVG' | 'ZIP' | 'IMAGEM';

const ASSINATURA_PDF = Buffer.from('%PDF-', 'latin1');
/** Extensão aceita e o tipo de conteúdo que ela exige. */
export const TIPO_POR_EXTENSAO: Readonly<Record<string, TipoArquivo>> = {
  '.pdf': 'PDF', '.txt': 'TXT', '.md': 'TXT', '.csv': 'TXT', '.json': 'TXT', '.xml': 'TXT', '.yaml': 'TXT', '.yml': 'TXT', '.log': 'TXT',
  '.rtf': 'RTF', '.svg': 'SVG',
  '.png': 'IMAGEM', '.jpg': 'IMAGEM', '.jpeg': 'IMAGEM',
  '.docx': 'ZIP', '.pptx': 'ZIP', '.xlsx': 'ZIP', '.ods': 'ZIP', '.epub': 'ZIP',
};
export const EXTENSOES_ACEITAS = Object.keys(TIPO_POR_EXTENSAO);

export function extensaoDe(nome: string): string {
  return /\.[^./\\]+$/.exec(nome.toLowerCase())?.[0] ?? '';
}

/** Nome seguro para exibir e para "Fonte:": sem caminho, sem caracteres de controle, tamanho limitado. */
export function sanitizarNomeArquivo(nome: string): string {
  const base = nome.replace(/\\/g, '/').split('/').pop() ?? '';
  const limpo = base
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim();
  if (!limpo) return 'documento';
  if (limpo.length <= 120) return limpo;
  const ponto = limpo.lastIndexOf('.');
  const ext = ponto > 0 && limpo.length - ponto <= 8 ? limpo.slice(ponto) : '';
  return `${limpo.slice(0, 120 - ext.length)}${ext}`;
}

/** Multer entrega o nome como latin1; se os bytes formarem UTF-8 válido, recupera os acentos. */
export function decodificarNomeMultipart(nome: string): string {
  if (/[^\u0000-ÿ]/.test(nome)) return nome; // já tem caracteres fora do latin1: está em Unicode
  const bytes = Buffer.from(nome, 'latin1');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return nome;
  }
}

/** PNG (`\x89PNG\r\n\x1a\n`) ou JPEG (`FF D8 FF`), pela assinatura. */
export function midiaDaImagem(c: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if (c.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => c[i] === b)) return 'image/png';
  if (c.length >= 3 && c[0] === 0xff && c[1] === 0xd8 && c[2] === 0xff) return 'image/jpeg';
  return null;
}

/** Pacote ZIP (DOCX, PPTX, XLSX, ODS e EPUB): assinatura `PK\x03\x04`. */
export function ehZip(conteudo: Uint8Array): boolean {
  return conteudo.length >= 4 && conteudo[0] === 0x50 && conteudo[1] === 0x4b && conteudo[2] === 3 && conteudo[3] === 4;
}

export function ehPdf(conteudo: Uint8Array): boolean {
  return conteudo.length >= ASSINATURA_PDF.length && ASSINATURA_PDF.every((b, i) => conteudo[i] === b);
}

/**
 * Tipo pelo CONTEÚDO e coerente com a extensão do nome (PDF pela assinatura `%PDF-`, RTF por `{\\rtf`, SVG por `<svg`, o resto
 * texto UTF-8). Devolve `null` para qualquer outra coisa, inclusive PDF com nome .txt e o contrário.
 */
export function detectarTipoArquivo(conteudo: Uint8Array, nome: string): TipoArquivo | null {
  const esperado = TIPO_POR_EXTENSAO[extensaoDe(nome)];
  if (!esperado) return null;
  if (esperado === 'PDF') return ehPdf(conteudo) ? 'PDF' : null;
  if (esperado === 'RTF') return ehRtf(conteudo) ? 'RTF' : null;
  if (esperado === 'ZIP') return ehZip(conteudo) ? 'ZIP' : null;
  if (esperado === 'IMAGEM') return midiaDaImagem(conteudo) ? 'IMAGEM' : null;
  if (ehPdf(conteudo)) return null;
  const texto = decodificarTexto(conteudo);
  if (texto === null) return null;
  if (esperado === 'SVG') return ehSvg(texto) ? 'SVG' : null;
  return esperado;
}
