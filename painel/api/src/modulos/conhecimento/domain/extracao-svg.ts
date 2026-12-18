import { tokens } from './xml-basico';

/** Texto visível de um SVG (`title`, `desc`, `text`, `tspan`). Leitor linear sem DTD: não há entidade externa nem script executado. */
const ENTIDADES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodificar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (_, e: string) => {
    if (e[0] === '#') {
      const n = e[1]?.toLowerCase() === 'x' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return ENTIDADES[e.toLowerCase()] ?? '';
  });
}

export function ehSvg(texto: string): boolean {
  return /<svg[\s>]/i.test(texto.slice(0, 4096));
}

const ALVOS = new Set(['title', 'desc', 'text']);

export function extrairTextoSvg(svg: string): string {
  const partes: string[] = [];
  let dentro = 0;
  let atual = '';
  for (const t of tokens(svg, decodificar)) {
    if (t.tipo === 'texto') { if (dentro) atual += t.texto; continue; }
    if (ALVOS.has(t.nome)) {
      if (t.tipo === 'abre') { if (dentro++ === 0) atual = ''; }
      else if (t.tipo === 'fecha' && dentro > 0 && --dentro === 0) {
        const texto = atual.replace(/\s+/g, ' ').trim();
        if (texto) partes.push(texto);
      }
    } else if (dentro) atual += ' ';
  }
  return partes.join('\n');
}
