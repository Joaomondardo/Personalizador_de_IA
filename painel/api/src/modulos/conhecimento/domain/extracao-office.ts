import { ErroProcessamento } from './erros-item';
import { extrairTextoHtml } from './extracao-html';
import { atributo, tokens } from './xml-basico';

export { atributo };

/** Conteúdo dos XML do pacote, por caminho (já decodificado). Só o que o extrator pediu. */
export type Pacote = ReadonlyMap<string, string>;

export const MAX_CARACTERES_OFFICE = 5_000_000;
const MENSAGEM_GRANDE = 'O texto deste arquivo é grande demais para ser processado. Divida o arquivo em partes menores.';

class Saida {
  private partes: string[] = [];
  private total = 0;
  push(s: string): void {
    this.total += s.length;
    if (this.total > MAX_CARACTERES_OFFICE) throw new ErroProcessamento(MENSAGEM_GRANDE);
    this.partes.push(s);
  }
  texto(): string {
    return this.partes.join('').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
}

const numeroDoNome = (nome: string): number => Number(/(\d+)\.xml$/.exec(nome)?.[1] ?? 0);

export function extrairDocx(p: Pacote): string {
  if (!p.has('word/document.xml')) throw new ErroProcessamento('Este arquivo não é um DOCX válido.');
  const s = new Saida();
  for (const nome of ['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']) {
    const xml = p.get(nome);
    if (xml === undefined) continue;
    let emT = false;
    let oculto = false;
    for (const t of tokens(xml)) {
      if (t.tipo === 'texto') { if (emT && !oculto) s.push(t.texto); continue; }
      if (t.nome === 'w:r' && t.tipo === 'abre') oculto = false;
      else if (t.nome === 'w:vanish') oculto = !/w:val\s*=\s*"(0|false)"/.test(t.attrs);
      else if (t.nome === 'w:t') emT = t.tipo === 'abre';
      else if (t.nome === 'w:tab' || (t.nome === 'w:tc' && t.tipo === 'fecha')) s.push('\t');
      else if ((t.nome === 'w:p' && t.tipo === 'fecha') || t.nome === 'w:br' || t.nome === 'w:cr') s.push('\n');
    }
    s.push('\n');
  }
  return s.texto();
}

export function extrairPptx(p: Pacote): string {
  const slides = [...p.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => numeroDoNome(a) - numeroDoNome(b));
  if (!slides.length) throw new ErroProcessamento('Este arquivo não é um PPTX válido.');
  const s = new Saida();
  const texto = (xml: string) => {
    let emT = false;
    for (const t of tokens(xml)) {
      if (t.tipo === 'texto') { if (emT) s.push(t.texto); continue; }
      if (t.nome === 'a:t') emT = t.tipo === 'abre';
      else if ((t.nome === 'a:p' && t.tipo === 'fecha') || t.nome === 'a:br') s.push('\n');
    }
  };
  for (const nome of slides) {
    const n = numeroDoNome(nome);
    s.push(`\n## Slide ${n}\n`);
    texto(p.get(nome)!);
    const nota = p.get(`ppt/notesSlides/notesSlide${n}.xml`);
    if (nota) { s.push('\nNotas do slide:\n'); texto(nota); }
  }
  return s.texto();
}

function linhaDeCelulas(celulas: string[]): string | null {
  while (celulas.length && !celulas[celulas.length - 1]) celulas.pop();
  return celulas.length ? `${celulas.join(' | ')}\n` : null;
}

function textosCompartilhados(xml: string | undefined): string[] {
  const lista: string[] = [];
  if (!xml) return lista;
  let atual = '';
  let campo = false;
  let fonetico = false;
  for (const t of tokens(xml)) {
    if (t.tipo === 'texto') { if (campo && !fonetico) atual += t.texto; continue; }
    if (t.nome === 'si' && t.tipo === 'abre') atual = '';
    else if (t.nome === 'si' && t.tipo === 'fecha') lista.push(atual);
    else if (t.nome === 't') campo = t.tipo === 'abre';
    else if (t.nome === 'rPh') fonetico = t.tipo === 'abre';
  }
  return lista;
}

export function extrairXlsx(p: Pacote): string {
  const pastaTrabalho = p.get('xl/workbook.xml');
  if (pastaTrabalho === undefined) throw new ErroProcessamento('Este arquivo não é um XLSX válido.');
  const compartilhados = textosCompartilhados(p.get('xl/sharedStrings.xml'));
  const alvos = new Map<string, string>();
  for (const t of tokens(p.get('xl/_rels/workbook.xml.rels') ?? '')) {
    if (t.tipo !== 'texto' && t.nome === 'Relationship') {
      const id = atributo(t.attrs, 'Id');
      const alvo = atributo(t.attrs, 'Target');
      if (id && alvo) alvos.set(id, alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`);
    }
  }
  const planilhas: Array<{ nome: string; arquivo: string }> = [];
  for (const t of tokens(pastaTrabalho)) {
    if (t.tipo !== 'texto' && t.nome === 'sheet') {
      const arquivo = alvos.get(atributo(t.attrs, 'r:id') ?? '');
      const estado = atributo(t.attrs, 'state');
      if (arquivo && estado !== 'hidden' && estado !== 'veryHidden') planilhas.push({ nome: atributo(t.attrs, 'name') ?? 'Planilha', arquivo });
    }
  }
  if (!planilhas.length) {
    for (const arquivo of [...p.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()) planilhas.push({ nome: arquivo, arquivo });
  }
  const s = new Saida();
  for (const { nome, arquivo } of planilhas) {
    const xml = p.get(arquivo);
    if (xml === undefined) continue;
    s.push(`\n## Planilha: ${nome}\n`);
    let celulas: string[] = [];
    let tipo = '';
    let valor = '';
    let campo: 'v' | 't' | null = null;
    for (const t of tokens(xml)) {
      if (t.tipo === 'texto') { if (campo) valor += t.texto; continue; }
      const { nome: tag } = t;
      if (tag === 'row') {
        if (t.tipo === 'abre') celulas = [];
        else if (t.tipo === 'fecha') { const l = linhaDeCelulas(celulas); if (l) s.push(l); }
      } else if (tag === 'c') {
        if (t.tipo === 'fecha' || t.tipo === 'vazia') {
          celulas.push(tipo === 's' ? (compartilhados[Number(valor)] ?? '') : tipo === 'b' ? (valor === '1' ? 'verdadeiro' : 'falso') : valor.trim());
          if (t.tipo === 'vazia') celulas[celulas.length - 1] = '';
        } else { tipo = atributo(t.attrs, 't') ?? ''; valor = ''; campo = null; }
      } else if (tag === 'v') campo = t.tipo === 'abre' ? 'v' : null;
      else if (tag === 't') campo = t.tipo === 'abre' ? 't' : null;
      else if (tag === 'f') campo = null;
    }
  }
  return s.texto();
}

export function extrairOds(p: Pacote): string {
  const xml = p.get('content.xml');
  if (xml === undefined) throw new ErroProcessamento('Este arquivo não é um ODS válido.');
  const s = new Saida();
  let celulas: string[] = [];
  let emCelula = false;
  let numero = '';
  let paragrafos: string[] = [];
  let emParagrafo = false;
  let atual = '';
  const fecharCelula = () => {
    celulas.push(paragrafos.length ? paragrafos.join(' ').trim() : numero);
    emCelula = false;
  };
  for (const t of tokens(xml)) {
    if (t.tipo === 'texto') { if (emParagrafo) atual += t.texto; continue; }
    const { nome } = t;
    if (nome === 'table:table' && t.tipo === 'abre') s.push(`\n## Planilha: ${atributo(t.attrs, 'table:name') ?? ''}\n`);
    else if (nome === 'table:table-row') {
      if (t.tipo === 'abre') celulas = [];
      else if (t.tipo === 'fecha') { const l = linhaDeCelulas(celulas); if (l) s.push(l); }
    } else if (nome === 'table:table-cell') {
      if (t.tipo === 'abre') { emCelula = true; paragrafos = []; numero = atributo(t.attrs, 'office:value') ?? ''; }
      else if (t.tipo === 'vazia') { numero = atributo(t.attrs, 'office:value') ?? ''; paragrafos = []; fecharCelula(); }
      else if (emCelula) fecharCelula();
    } else if (nome === 'text:p' || nome === 'text:h') {
      if (t.tipo === 'abre') { emParagrafo = true; atual = ''; }
      else if (t.tipo === 'fecha') { emParagrafo = false; if (emCelula) paragrafos.push(atual); }
    } else if (nome === 'text:s' || nome === 'text:tab') { if (emParagrafo) atual += ' '; }
  }
  return s.texto();
}

function resolver(base: string, href: string): string {
  let alvo = href.split('#')[0] ?? '';
  try {
    alvo = decodeURIComponent(alvo);
  } catch {
    /* href com % malformado: usa o texto cru */
  }
  const partes = (base ? base.split('/') : []).concat(alvo.split('/'));
  const saida: string[] = [];
  for (const p of partes) {
    if (p === '..') saida.pop();
    else if (p && p !== '.') saida.push(p);
  }
  return saida.join('/');
}

export function extrairEpub(p: Pacote): string {
  let raiz: string | undefined;
  for (const t of tokens(p.get('META-INF/container.xml') ?? '')) {
    if (t.tipo !== 'texto' && t.nome === 'rootfile') { raiz = atributo(t.attrs, 'full-path'); break; }
  }
  const opf = raiz ? p.get(raiz) : undefined;
  let ordem: string[] = [];
  let titulo = '';
  if (raiz && opf !== undefined) {
    const base = raiz.includes('/') ? raiz.slice(0, raiz.lastIndexOf('/')) : '';
    const itens = new Map<string, string>();
    const espinha: string[] = [];
    let emTitulo = false;
    for (const t of tokens(opf)) {
      if (t.tipo === 'texto') { if (emTitulo && !titulo) titulo = t.texto.trim(); continue; }
      if (t.nome === 'dc:title') emTitulo = t.tipo === 'abre';
      else if (t.nome === 'item') { const id = atributo(t.attrs, 'id'); const href = atributo(t.attrs, 'href'); if (id && href) itens.set(id, resolver(base, href)); }
      else if (t.nome === 'itemref') { const alvo = itens.get(atributo(t.attrs, 'idref') ?? ''); if (alvo) espinha.push(alvo); }
    }
    ordem = espinha;
  }
  if (!ordem.length) ordem = [...p.keys()].filter((n) => /\.(xhtml|html|htm)$/i.test(n)).sort();
  const s = new Saida();
  if (titulo) s.push(`${titulo}\n\n`);
  let achou = false;
  for (const nome of ordem) {
    const html = p.get(nome);
    if (html === undefined) continue;
    achou = true;
    s.push(`${extrairTextoHtml(html).texto}\n\n`);
  }
  if (!achou) throw new ErroProcessamento('Este arquivo não é um EPUB válido.');
  return s.texto();
}

export const EXTRATORES_OFFICE: Readonly<Record<string, (p: Pacote) => string>> = {
  '.docx': extrairDocx, '.pptx': extrairPptx, '.xlsx': extrairXlsx, '.ods': extrairOds, '.epub': extrairEpub,
};

/** Quais arquivos do ZIP cada formato precisa ler (o resto nem é descompactado). */
export const ARQUIVOS_NECESSARIOS: Readonly<Record<string, RegExp>> = {
  '.docx': /^word\/(document|footnotes|endnotes)\.xml$/,
  '.pptx': /^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/,
  '.xlsx': /^xl\/(sharedStrings|workbook)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/,
  '.ods': /^content\.xml$/,
  '.epub': /^META-INF\/container\.xml$|\.(opf|xhtml|html|htm)$/i,
};
