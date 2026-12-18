import { describe, expect, it } from 'vitest';
import { decodificarNomeMultipart, detectarTipoArquivo, ehTextoUtf8, midiaDaImagem, sanitizarNomeArquivo } from '../domain/validacao-upload';

const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n', 'latin1');
const txt = Buffer.from('Olá, mundo! Texto com acentuação: ção.', 'utf8');

describe('validação de upload pelo conteúdo', () => {
  it('aceita PDF pela assinatura e TXT por UTF-8 válido, com extensão coerente', () => {
    expect(detectarTipoArquivo(pdf, 'manual.pdf')).toBe('PDF');
    expect(detectarTipoArquivo(txt, 'faq.txt')).toBe('TXT');
    expect(detectarTipoArquivo(pdf, 'MANUAL.PDF')).toBe('PDF');
  });

  it('recusa PDF com nome .txt e texto com nome .pdf (extensão não manda, mas precisa combinar)', () => {
    expect(detectarTipoArquivo(pdf, 'manual.txt')).toBeNull();
    expect(detectarTipoArquivo(txt, 'faq.pdf')).toBeNull();
  });

  it('recusa binários disfarçados, mesmo com extensão aceita', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const exe = Buffer.from('MZ\u0090\u0000\u0003\u0000\u0000\u0000', 'latin1');
    expect(detectarTipoArquivo(png, 'imagem.txt')).toBeNull();
    expect(detectarTipoArquivo(png, 'imagem.pdf')).toBeNull();
    expect(detectarTipoArquivo(exe, 'programa.txt')).toBeNull();
  });

  it('ehTextoUtf8 continua estrito (latin1 com acento não é UTF-8) e arquivo vazio é recusado', () => {
    expect(ehTextoUtf8(Buffer.from('ação', 'latin1'))).toBe(false);
    expect(detectarTipoArquivo(Buffer.alloc(0), 'vazio.txt')).toBeNull();
  });

  it('aceita Windows-1252 (Excel em português) em .csv e .txt, e UTF-16 com BOM', () => {
    expect(detectarTipoArquivo(Buffer.from('descrição;preço\nconfirmação;10', 'latin1'), 'a.csv')).toBe('TXT');
    expect(detectarTipoArquivo(Buffer.from('ação', 'latin1'), 'a.txt')).toBe('TXT');
    expect(detectarTipoArquivo(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('a;b', 'utf16le')]), 'a.csv')).toBe('TXT');
  });

  it('recusa binário com bytes indefinidos no Windows-1252 mesmo em .csv/.txt', () => {
    expect(detectarTipoArquivo(Buffer.from([0x61, 0x81, 0x62, 0x90]), 'a.csv')).toBeNull();
    expect(detectarTipoArquivo(Buffer.from([0x61, 0x00, 0x62]), 'a.txt')).toBeNull();
  });

  it('recusa outras extensões, mesmo com conteúdo de texto', () => {
    expect(detectarTipoArquivo(txt, 'script.sh')).toBeNull();
    expect(detectarTipoArquivo(txt, 'semextensao')).toBeNull();
    expect(detectarTipoArquivo(txt, 'planilha.xlsx')).toBeNull();
  });

  it('aceita DOCX, PPTX, XLSX, ODS e EPUB pela assinatura PK e recusa sem ela', () => {
    const pk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    for (const nome of ['a.docx', 'a.pptx', 'a.xlsx', 'a.ods', 'a.epub', 'A.DOCX']) {
      expect(detectarTipoArquivo(pk, nome)).toBe('ZIP');
      expect(detectarTipoArquivo(txt, nome)).toBeNull();
      expect(detectarTipoArquivo(pdf, nome)).toBeNull();
    }
    expect(detectarTipoArquivo(Buffer.from([0x50, 0x4b, 0x05, 0x06]), 'a.docx')).toBeNull(); // ZIP vazio
    expect(detectarTipoArquivo(Buffer.from([0x50, 0x4b, 0x03]), 'a.docx')).toBeNull();
    expect(detectarTipoArquivo(pk, 'a.txt')).toBeNull();
    expect(detectarTipoArquivo(pk, 'a.pdf')).toBeNull();
  });
});

describe('nome do arquivo', () => {
  it('remove caminho, caracteres de controle e pontos iniciais', () => {
    expect(sanitizarNomeArquivo('../../etc/passwd')).toBe('passwd');
    expect(sanitizarNomeArquivo('C:\\Users\\x\\manual.pdf')).toBe('manual.pdf');
    expect(sanitizarNomeArquivo('a\u0000b\u001f.txt')).toBe('ab.txt');
    expect(sanitizarNomeArquivo('...oculto.txt')).toBe('oculto.txt');
    expect(sanitizarNomeArquivo('<script>.txt')).toBe('script.txt');
    expect(sanitizarNomeArquivo('')).toBe('documento');
  });

  it('limita o tamanho preservando a extensão', () => {
    const nome = sanitizarNomeArquivo(`${'a'.repeat(300)}.pdf`);
    expect(nome.length).toBeLessThanOrEqual(120);
    expect(nome.endsWith('.pdf')).toBe(true);
  });

  it('recupera acentos que o multer entrega como latin1 e não estraga nome já correto', () => {
    const entregue = Buffer.from('Política de trocas.pdf', 'utf8').toString('latin1');
    expect(decodificarNomeMultipart(entregue)).toBe('Política de trocas.pdf');
    expect(decodificarNomeMultipart('Política de trocas.pdf')).toBe('Política de trocas.pdf');
    expect(decodificarNomeMultipart('manual.pdf')).toBe('manual.pdf');
    expect(decodificarNomeMultipart('Aviso – 2026.pdf')).toBe('Aviso – 2026.pdf');
  });
});

describe('imagens PNG e JPEG pela assinatura', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
  const nomes = ['a.png', 'a.jpg', 'a.jpeg', 'A.JPG', 'A.PNG', 'foto.JPEG'];

  it('aceita PNG e JPEG reais com .png/.jpg/.jpeg em qualquer caixa', () => {
    for (const nome of nomes) {
      expect(detectarTipoArquivo(png, nome)).toBe('IMAGEM');
      expect(detectarTipoArquivo(jpeg, nome)).toBe('IMAGEM');
    }
  });

  it('PNG com nome .jpg (e JPEG com nome .png) é aceito: mesma classe IMAGEM', () => {
    expect(detectarTipoArquivo(png, 'a.jpg')).toBe('IMAGEM');
    expect(detectarTipoArquivo(jpeg, 'a.png')).toBe('IMAGEM');
  });

  it('midiaDaImagem pelo conteúdo, não pela extensão', () => {
    expect(midiaDaImagem(png)).toBe('image/png');
    expect(midiaDaImagem(jpeg)).toBe('image/jpeg');
    expect(midiaDaImagem(txt)).toBeNull();
  });

  it('recusa texto, PDF e ZIP com essas extensões', () => {
    for (const nome of nomes) {
      expect(detectarTipoArquivo(txt, nome)).toBeNull();
      expect(detectarTipoArquivo(pdf, nome)).toBeNull();
      expect(detectarTipoArquivo(zip, nome)).toBeNull();
    }
  });

  it('recusa assinatura truncada e arquivo vazio', () => {
    for (const nome of nomes) {
      expect(detectarTipoArquivo(png.subarray(0, 7), nome)).toBeNull();
      expect(detectarTipoArquivo(jpeg.subarray(0, 2), nome)).toBeNull();
      expect(detectarTipoArquivo(Buffer.alloc(0), nome)).toBeNull();
    }
  });

  it('imagem com extensão de outro tipo continua recusada', () => {
    expect(detectarTipoArquivo(png, 'a.txt')).toBeNull();
    expect(detectarTipoArquivo(jpeg, 'a.pdf')).toBeNull();
    expect(detectarTipoArquivo(jpeg, 'a.docx')).toBeNull();
  });
});

describe('novos formatos de texto', () => {
  const texto = Buffer.from('a,b\n1,2\n');
  it('aceita MD, CSV, JSON, XML, YAML, YML e LOG como texto UTF-8', () => {
    for (const nome of ['a.md', 'a.csv', 'a.json', 'a.xml', 'a.yaml', 'a.yml', 'a.log', 'A.CSV']) expect(detectarTipoArquivo(texto, nome)).toBe('TXT');
  });
  it('recusa binário e PDF com essas extensões', () => {
    expect(detectarTipoArquivo(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]), 'a.csv')).toBeNull();
    expect(detectarTipoArquivo(Buffer.from('%PDF-1.4 x'), 'a.json')).toBeNull();
  });
  it('RTF exige a assinatura e SVG exige a tag <svg', () => {
    expect(detectarTipoArquivo(Buffer.from('{\\rtf1 oi}'), 'a.rtf')).toBe('RTF');
    expect(detectarTipoArquivo(texto, 'a.rtf')).toBeNull();
    expect(detectarTipoArquivo(Buffer.from('<?xml version="1.0"?><svg xmlns="x"><text>oi</text></svg>'), 'a.svg')).toBe('SVG');
    expect(detectarTipoArquivo(texto, 'a.svg')).toBeNull();
    expect(detectarTipoArquivo(Buffer.from('{\\rtf1 oi}'), 'a.txt')).toBe('TXT');
  });
});

