import { describe, expect, it } from 'vitest';
import { ErroProcessamento } from '../domain/erros-item';
import { MENSAGEM_PDF_ILEGIVEL } from '../domain/tipos';
import { ExtratorPdfUnpdf } from '../infrastructure/adapters/extrator-pdf.unpdf';

/** PDF mínimo e válido com `n` páginas, cada uma com um texto. */
function pdfComPaginas(n: number): Buffer {
  const objetos: string[] = [];
  const idsPaginas: number[] = [];
  objetos.push('<< /Type /Catalog /Pages 2 0 R >>'); // 1
  objetos.push(''); // 2 (preenchido depois)
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 3
  for (let i = 1; i <= n; i++) {
    const idPagina = objetos.length + 1;
    const idConteudo = idPagina + 1;
    idsPaginas.push(idPagina);
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idConteudo} 0 R >>`);
    const fluxo = `BT /F1 12 Tf 20 100 Td (Pagina ${i} do teste) Tj ET`;
    objetos.push(`<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`);
  }
  objetos[1] = `<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>`;
  let saida = '%PDF-1.4\n';
  const offsets: number[] = [];
  objetos.forEach((o, i) => {
    offsets.push(saida.length);
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}

const nomeModulo = 'unpdf'; // variável: o TypeScript (CommonJS) não resolve os tipos do pacote só ESM
const carregarModulo = () => import(nomeModulo);
const extrator = (opcoes: ConstructorParameters<typeof ExtratorPdfUnpdf>[0] = {}) => new ExtratorPdfUnpdf({ carregarModulo, ...opcoes });

describe('ExtratorPdfUnpdf (PDF real)', () => {
  it('extrai o texto de todas as páginas', async () => {
    const texto = await extrator().extrairTexto(pdfComPaginas(3));
    expect(texto).toContain('Pagina 1 do teste');
    expect(texto).toContain('Pagina 3 do teste');
  });

  it('recusa PDF com mais páginas que o limite, em linguagem simples e como erro definitivo', async () => {
    const erro = await extrator({ maxPaginas: 3 }).extrairTexto(pdfComPaginas(4)).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento);
    expect((erro as ErroProcessamento).message).toMatch(/páginas demais.*máximo é 3/);
    expect((erro as ErroProcessamento).transitorio).toBe(false);
    await expect(extrator({ maxPaginas: 3 }).extrairTexto(pdfComPaginas(3))).resolves.toContain('Pagina 3');
  });

  it('interrompe pelo tempo máximo e pelo teto de caracteres', async () => {
    const erroTempo = await extrator({ tempoMaximoMs: 1 }).extrairTexto(pdfComPaginas(200)).catch((e: unknown) => e);
    expect(erroTempo).toBeInstanceOf(ErroProcessamento);
    expect((erroTempo as ErroProcessamento).message).toMatch(/demorou demais/);
    const erroTexto = await extrator({ maxCaracteres: 40 }).extrairTexto(pdfComPaginas(5)).catch((e: unknown) => e);
    expect((erroTexto as ErroProcessamento).message).toMatch(/grande demais/);
  });

  it('arquivo corrompido vira a mensagem de "sem texto"', async () => {
    const erro = await extrator().extrairTexto(Buffer.from('%PDF-1.4 lixo sem estrutura')).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento);
    expect((erro as ErroProcessamento).message).toBe(MENSAGEM_PDF_ILEGIVEL);
  });
});
