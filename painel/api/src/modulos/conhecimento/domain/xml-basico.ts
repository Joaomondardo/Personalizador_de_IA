import { decodificarEntidades } from './extracao-html';

export type Token = { tipo: 'abre' | 'fecha' | 'vazia'; nome: string; attrs: string } | { tipo: 'texto'; texto: string };

const MAX_ATRIBUTOS = 4096;
const NOME = /^[\w:.-]+/;

/**
 * Leitor de XML mínimo e LINEAR (só `indexOf`, sem regex com retrocesso): não resolve entidades externas nem DTD, e um `<` sem `>`
 * não faz o texto ser relido (o resto do arquivo é descartado). Comentários, `<!...>` e `<?...?>` são ignorados.
 */
export function* tokens(xml: string, decodificar: (t: string) => string = decodificarEntidades): Generator<Token> {
  const n = xml.length;
  let i = 0;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    if (lt === -1) { yield { tipo: 'texto', texto: decodificar(xml.slice(i)) }; return; }
    if (lt > i) yield { tipo: 'texto', texto: decodificar(xml.slice(i, lt)) };
    if (xml.startsWith('<![CDATA[', lt)) {
      const fim = xml.indexOf(']]>', lt + 9);
      yield { tipo: 'texto', texto: xml.slice(lt + 9, fim === -1 ? n : fim) };
      i = fim === -1 ? n : fim + 3;
      continue;
    }
    if (xml.startsWith('<!--', lt)) {
      const fim = xml.indexOf('-->', lt + 4);
      i = fim === -1 ? n : fim + 3;
      continue;
    }
    const gt = xml.indexOf('>', lt + 1);
    if (gt === -1) return;
    i = gt + 1;
    let corpo = xml.slice(lt + 1, gt);
    if (corpo[0] === '!' || corpo[0] === '?') continue;
    const fecha = corpo[0] === '/';
    if (fecha) corpo = corpo.slice(1);
    const auto = !fecha && corpo.endsWith('/');
    if (auto) corpo = corpo.slice(0, -1);
    const nome = NOME.exec(corpo)?.[0];
    if (!nome) continue;
    yield { tipo: fecha ? 'fecha' : auto ? 'vazia' : 'abre', nome, attrs: corpo.slice(nome.length, nome.length + MAX_ATRIBUTOS) };
  }
}

export function atributo(attrs: string, nome: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${nome.replace(/[.:]/g, '\\$&')}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  const v = m?.[1] ?? m?.[2];
  return v === undefined ? undefined : decodificarEntidades(v);
}
