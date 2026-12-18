import { ErroProcessamento } from './erros-item';

const MAX_PROFUNDIDADE = 1000;
const MAX_CARACTERES = 5_000_000;

/** Texto de um RTF sem biblioteca: ignora fontes, cores, estilos, imagens e destinos `\*`; trata `\par`, `\tab`, `\'hh` e `\uN`. */
const DESTINOS_IGNORADOS = new Set([
  'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf',
  'footnote', 'object', 'themedata', 'colorschememapping', 'datastore', 'latentstyles', 'listtable', 'listoverridetable', 'rsidtbl', 'generator',
]);
const QUEBRAS = new Set(['par', 'line', 'sect', 'page', 'row']);
const SIMBOLOS: Record<string, string> = { bullet: '•', endash: '–', emdash: '—', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', tab: '\t', cell: '\t' };
const CP1252 = new TextDecoder('windows-1252');

export function ehRtf(conteudo: Uint8Array): boolean {
  return conteudo.length >= 5 && Buffer.from(conteudo.subarray(0, 5)).toString('latin1') === '{\\rtf';
}

export function extrairTextoRtf(rtf: string): string {
  const saida: string[] = [];
  const pilha: Array<{ ignorar: boolean; uc: number }> = [];
  let ignorar = false;
  let uc = 1;
  let pular = 0;
  let inicioGrupo = false;
  let total = 0;
  let i = 0;
  const emitir = (s: string) => {
    if (ignorar) return;
    if (pular > 0) { pular--; return; }
    if (++total > MAX_CARACTERES) throw new ErroProcessamento('O texto deste arquivo é grande demais para ser processado. Divida o arquivo em partes menores.');
    saida.push(s);
  };
  while (i < rtf.length) {
    const c = rtf[i]!;
    if (c === '{') {
      if (pilha.length >= MAX_PROFUNDIDADE) throw new ErroProcessamento('Este RTF está malformado (grupos aninhados demais).');
      pilha.push({ ignorar, uc });
      inicioGrupo = true;
      i++;
      if (rtf[i] === '\\' && rtf[i + 1] === '*') ignorar = true;
      continue;
    }
    if (c === '}') {
      const topo = pilha.pop();
      ignorar = topo?.ignorar ?? false;
      uc = topo?.uc ?? 1;
      inicioGrupo = false;
      i++;
      continue;
    }
    if (c === '\r' || c === '\n') { i++; continue; }
    if (c !== '\\') { emitir(c); inicioGrupo = false; i++; continue; }
    const n = rtf[i + 1];
    if (n === undefined) break;
    if (n === '\\' || n === '{' || n === '}') { emitir(n); inicioGrupo = false; i += 2; continue; }
    if (n === "'") {
      const byte = Number.parseInt(rtf.slice(i + 2, i + 4), 16);
      if (!Number.isNaN(byte)) emitir(CP1252.decode(Uint8Array.of(byte)));
      inicioGrupo = false;
      i += 4;
      continue;
    }
    if (n === '~') { emitir(' '); i += 2; continue; }
    if (!/[a-zA-Z]/.test(n)) { inicioGrupo = false; i += 2; continue; }
    const m = /^\\([a-zA-Z]{1,32})(-?\d{1,10})? ?/.exec(rtf.slice(i, i + 48));
    if (!m) { i += 2; continue; }
    const palavra = m[1]!;
    const param = m[2] === undefined ? undefined : Number(m[2]);
    if (inicioGrupo && DESTINOS_IGNORADOS.has(palavra)) ignorar = true;
    inicioGrupo = false;
    i += m[0].length;
    if (ignorar) continue;
    if (QUEBRAS.has(palavra)) saida.push('\n');
    else if (palavra === 'u' && param !== undefined) {
      saida.push(String.fromCharCode(param < 0 ? param + 65536 : param));
      pular = uc;
    } else if (palavra === 'uc' && param !== undefined) uc = param;
    else if (SIMBOLOS[palavra]) saida.push(SIMBOLOS[palavra]!);
  }
  return saida.join('').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
