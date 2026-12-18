import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ErroProcessamento } from '../domain/erros-item';
import { MENSAGEM_SEM_TEXTO } from '../domain/tipos';
import { ExtratorOfficeFflate, MAX_BYTES_ENTRADA, MAX_ENTRADAS_ZIP } from '../infrastructure/adapters/extrator-office.fflate';

const extrator = new ExtratorOfficeFflate();

/** Monta um ZIP em memória a partir de texto por caminho. */
function zip(arquivos: Record<string, string>): Buffer {
  const entradas: Record<string, Uint8Array> = {};
  for (const [nome, conteudo] of Object.entries(arquivos)) entradas[nome] = strToU8(conteudo);
  return Buffer.from(zipSync(entradas, { level: 0 }));
}

/** Troca o tamanho declarado (descompactado) de todas as entradas no diretório central, sem tocar nos dados. */
function declararTamanho(zipBuf: Buffer, tamanho: number): Buffer {
  const copia = Buffer.from(zipBuf);
  for (let i = 0; i + 46 <= copia.length; i++) {
    if (copia.readUInt32LE(i) === 0x02014b50) copia.writeUInt32LE(tamanho, i + 24);
  }
  return copia;
}

const rejeita = async (c: Buffer, ext: string) => {
  const erro = await extrator.extrairTexto(c, ext).then(
    () => null,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroProcessamento);
  return (erro as ErroProcessamento).message;
};

describe('DOCX', () => {
  const doc = (corpo: string) => `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="x"><w:body>${corpo}</w:body></w:document>`;

  it('extrai parágrafos com acentos, runs divididos, tabulação, quebra, tabela e notas de rodapé', async () => {
    const c = zip({
      'word/document.xml': doc(
        '<w:p><w:r><w:t>Política de </w:t></w:r><w:r><w:t xml:space="preserve">trocas</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Atenção</w:t><w:br/><w:t>linha dois &amp; ção</w:t></w:r></w:p>' +
          '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Plano</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Preço</w:t></w:r></w:p></w:tc></w:tr></w:tbl>',
      ),
      'word/footnotes.xml': doc('<w:p><w:r><w:t>Nota: não reembolsável</w:t></w:r></w:p>'),
      'word/media/x.png': 'ignorado',
    });
    const t = await extrator.extrairTexto(c, '.docx');
    expect(t).toContain('Política de trocas');
    expect(t).toContain('Atenção\nlinha dois & ção');
    expect(t).toContain('Plano');
    expect(t).toContain('Preço');
    expect(t).toContain('Nota: não reembolsável');
    expect(t).not.toContain('ignorado');
  });

  it('não vaza texto fora de w:t (atributos e outras tags)', async () => {
    const c = zip({ 'word/document.xml': doc('<w:p><w:pPr><w:pStyle w:val="Titulo"/></w:pPr><w:r><w:t>visivel</w:t></w:r></w:p>') });
    expect(await extrator.extrairTexto(c, '.docx')).toBe('visivel');
  });

  it('sem word/document.xml: não é um DOCX válido', async () => {
    expect(await rejeita(zip({ 'outro.xml': '<a/>' }), '.docx')).toBe('Este arquivo não é um DOCX válido.');
  });

  it('documento sem texto: mensagem de arquivo sem texto', async () => {
    expect(await rejeita(zip({ 'word/document.xml': doc('<w:p/>') }), '.docx')).toBe(MENSAGEM_SEM_TEXTO);
  });
});

describe('PPTX', () => {
  const slide = (t: string) => `<p:sld xmlns:p="x" xmlns:a="y"><p:cSld><p:spTree>${t}</p:spTree></p:cSld></p:sld>`;
  const par = (t: string) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`;

  it('extrai slides em ordem numérica (slide10 depois de slide2), com acentos e notas', async () => {
    const c = zip({
      'ppt/slides/slide10.xml': slide(par('Décimo slide')),
      'ppt/slides/slide2.xml': slide(par('Segundo: avaliação') + par('Atenção')),
      'ppt/slides/slide1.xml': slide(par('Primeiro')),
      'ppt/notesSlides/notesSlide2.xml': slide(par('Falar do preço')),
    });
    const t = await extrator.extrairTexto(c, '.pptx');
    expect(t.indexOf('## Slide 1')).toBeLessThan(t.indexOf('## Slide 2'));
    expect(t.indexOf('## Slide 2')).toBeLessThan(t.indexOf('## Slide 10'));
    expect(t).toContain('Segundo: avaliação\nAtenção');
    expect(t).toContain('Notas do slide:\nFalar do preço');
    expect(t.indexOf('Falar do preço')).toBeLessThan(t.indexOf('## Slide 10'));
    expect(t).toContain('Décimo slide');
  });

  it('sem slides: não é um PPTX válido', async () => {
    expect(await rejeita(zip({ 'ppt/presentation.xml': '<a/>' }), '.pptx')).toBe('Este arquivo não é um PPTX válido.');
  });
});

describe('XLSX', () => {
  const planilha = (linhas: string) => `<worksheet><sheetData>${linhas}</sheetData></worksheet>`;
  const base = {
    'xl/workbook.xml': '<workbook><sheets><sheet name="Preços" sheetId="1" r:id="rId1"/><sheet name="Outra" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="t" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml':
      '<sst><si><t>Descrição</t></si><si><r><t>Pre</t></r><r><t>ço</t></r></si><si><t>Ação &amp; reação</t><rPh><t>fonetico</t></rPh></si></sst>',
  };

  it('resolve shared strings (inclusive runs e fonético), números, booleanos, inlineStr e células vazias', async () => {
    const c = zip({
      ...base,
      'xl/worksheets/sheet1.xml': planilha(
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
          '<row r="2"><c r="A2" t="inlineStr"><is><t>Camiseta</t></is></c><c r="B2"><v>29.9</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" t="b"><v>0</v></c></row>' +
          '<row r="3"><c r="A3"/><c r="B3"><v>7</v></c></row>' +
          '<row r="4"><c r="A4"/><c r="B4"/></row>',
      ),
      'xl/worksheets/sheet2.xml': planilha('<row><c t="inlineStr"><is><t>Só aqui</t></is></c></row>'),
    });
    const t = await extrator.extrairTexto(c, '.xlsx');
    expect(t).toContain('## Planilha: Preços');
    expect(t).toContain('Descrição | Preço | Ação & reação');
    expect(t).not.toContain('fonetico');
    expect(t).toContain('Camiseta | 29.9 | verdadeiro | falso');
    expect(t).toContain('| 7');
    expect(t).toContain('## Planilha: Outra');
    expect(t).toContain('Só aqui');
    // linha 4 só com células vazias não gera linha
    expect(t.split('\n').filter((l) => l.trim() === '|')).toHaveLength(0);
  });

  it('índice de shared string inexistente vira célula vazia, sem quebrar', async () => {
    const c = zip({
      ...base,
      'xl/worksheets/sheet1.xml': planilha('<row><c t="s"><v>99</v></c><c t="s"><v>0</v></c></row>'),
    });
    expect(await extrator.extrairTexto(c, '.xlsx')).toContain('| Descrição');
  });

  it('sem relações do workbook, lê os worksheets em ordem de nome', async () => {
    const c = zip({
      'xl/workbook.xml': '<workbook/>',
      'xl/worksheets/sheet2.xml': planilha('<row><c t="inlineStr"><is><t>dois</t></is></c></row>'),
      'xl/worksheets/sheet1.xml': planilha('<row><c t="inlineStr"><is><t>um</t></is></c></row>'),
    });
    const t = await extrator.extrairTexto(c, '.xlsx');
    expect(t.indexOf('um')).toBeLessThan(t.indexOf('dois'));
  });

  it('sem xl/workbook.xml: não é um XLSX válido', async () => {
    expect(await rejeita(zip({ 'x.xml': '<a/>' }), '.xlsx')).toBe('Este arquivo não é um XLSX válido.');
  });
});

describe('ODS', () => {
  const ods = (corpo: string) => `<office:document-content><office:body><office:spreadsheet>${corpo}</office:spreadsheet></office:body></office:document-content>`;

  it('extrai planilhas, texto com acentos, números, espaços e células vazias', async () => {
    const c = zip({
      'content.xml': ods(
        '<table:table table:name="Clientes">' +
          '<table:table-row><table:table-cell office:value-type="string"><text:p>Nome</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Endereço</text:p></table:table-cell></table:table-row>' +
          '<table:table-row><table:table-cell office:value-type="string"><text:p>João</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="42"><text:p>42,00</text:p></table:table-cell></table:table-row>' +
          '<table:table-row><table:table-cell/><table:table-cell office:value-type="float" office:value="7"/></table:table-row>' +
          '<table:table-row><table:table-cell office:value-type="string"><text:p>a<text:s/>b</text:p></table:table-cell></table:table-row>' +
          '</table:table>',
      ),
    });
    const t = await extrator.extrairTexto(c, '.ods');
    expect(t).toContain('## Planilha: Clientes');
    expect(t).toContain('Nome | Endereço');
    expect(t).toContain('João | 42,00');
    expect(t).toContain('\n| 7');
    expect(t).toContain('a b');
  });

  it('sem content.xml: não é um ODS válido', async () => {
    expect(await rejeita(zip({ 'mimetype': 'x' }), '.ods')).toBe('Este arquivo não é um ODS válido.');
  });
});

describe('EPUB', () => {
  const container = '<container><rootfiles><rootfile full-path="OEBPS/livro.opf" media-type="x"/></rootfiles></container>';
  const html = (t: string) => `<html><head><title>x</title></head><body><p>${t}</p></body></html>`;

  it('segue a espinha (spine), não a ordem alfabética, e inclui o título', async () => {
    const c = zip({
      'META-INF/container.xml': container,
      'OEBPS/livro.opf':
        '<package><metadata><dc:title>Guia da Loja</dc:title></metadata><manifest>' +
        '<item id="nav" href="nav.xhtml"/><item id="b" href="texto/zeta.xhtml"/><item id="a" href="texto/alfa.xhtml"/></manifest>' +
        '<spine><itemref idref="b"/><itemref idref="a"/></spine></package>',
      'OEBPS/nav.xhtml': html('FORA DA ESPINHA'),
      'OEBPS/texto/alfa.xhtml': html('Capítulo dois: devolução'),
      'OEBPS/texto/zeta.xhtml': html('Capítulo um: introdução'),
    });
    const t = await extrator.extrairTexto(c, '.epub');
    expect(t.startsWith('Guia da Loja')).toBe(true);
    expect(t.indexOf('Capítulo um')).toBeLessThan(t.indexOf('Capítulo dois'));
    expect(t).not.toContain('FORA DA ESPINHA');
  });

  it('resolve href com ../ e %20 relativo ao OPF', async () => {
    const c = zip({
      'META-INF/container.xml': container,
      'OEBPS/livro.opf': '<package><manifest><item id="a" href="../extra/cap%201.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>',
      'extra/cap 1.xhtml': html('Achei'),
    });
    expect(await extrator.extrairTexto(c, '.epub')).toContain('Achei');
  });

  it('sem container/OPF cai para os HTML do pacote em ordem de nome', async () => {
    const c = zip({ 'b.xhtml': html('segundo'), 'a.xhtml': html('primeiro') });
    const t = await extrator.extrairTexto(c, '.epub');
    expect(t.indexOf('primeiro')).toBeLessThan(t.indexOf('segundo'));
  });

  it('sem nenhum HTML: não é um EPUB válido', async () => {
    expect(await rejeita(zip({ 'mimetype': 'application/epub+zip' }), '.epub')).toBe('Este arquivo não é um EPUB válido.');
  });
});

describe('entradas inválidas e limites', () => {
  it('extensão que não é Office: mensagem de arquivo sem texto', async () => {
    expect(await rejeita(zip({ 'a.txt': 'oi' }), '.pdf')).toBe(MENSAGEM_SEM_TEXTO);
  });

  it('ZIP corrompido (assinatura PK sem estrutura) vira erro amigável, não exceção crua', async () => {
    const msg = await rejeita(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('lixo qualquer sem estrutura zip')]), '.docx');
    expect(msg).toContain('corrompido');
  });

  it('ZIP truncado vira erro amigável', async () => {
    const inteiro = zip({ 'word/document.xml': '<w:document><w:t>oi</w:t></w:document>' });
    const msg = await rejeita(inteiro.subarray(0, Math.floor(inteiro.length / 2)), '.xlsx');
    expect(msg).toContain('corrompido');
  });

  it('entrada com tamanho declarado acima de MAX_BYTES_ENTRADA é recusada sem descompactar', async () => {
    const c = declararTamanho(zip({ 'word/document.xml': '<w:document/>' }), MAX_BYTES_ENTRADA + 1);
    expect(await rejeita(c, '.docx')).toContain('grande demais depois de aberto');
  });

  it('entrada exatamente no limite não é recusada pelo limite por entrada', async () => {
    const c = declararTamanho(zip({ 'word/document.xml': '<w:document/>' }), MAX_BYTES_ENTRADA);
    expect(await rejeita(c, '.docx')).not.toContain('grande demais depois de aberto');
  });

  it('soma dos tamanhos declarados acima do total é recusada (4 x 30 MB > 100 MB)', async () => {
    const c = declararTamanho(
      zip({ 'word/document.xml': '<a/>', 'word/footnotes.xml': '<a/>', 'word/endnotes.xml': '<a/>', 'word/extra.xml': '<a/>' }),
      MAX_BYTES_ENTRADA,
    );
    expect(await rejeita(c, '.docx')).toContain('grande demais depois de aberto');
  });

  it('mais de MAX_ENTRADAS_ZIP entradas é recusado', async () => {
    const arquivos: Record<string, string> = { 'word/document.xml': '<w:t>x</w:t>' };
    for (let i = 0; i < MAX_ENTRADAS_ZIP; i++) arquivos[`lixo/${i}.bin`] = '';
    expect(await rejeita(zip(arquivos), '.docx')).toContain('grande demais depois de aberto');
  });

  it('texto extraído acima de MAX_CARACTERES_OFFICE é recusado', async () => {
    const par = '<w:p><w:r><w:t>' + 'a'.repeat(1_000_000) + '</w:t></w:r></w:p>';
    const c = zip({ 'word/document.xml': `<w:document><w:body>${par.repeat(6)}</w:body></w:document>` });
    expect(await rejeita(c, '.docx')).toContain('grande demais para ser processado');
  });
});
