import { describe, expect, it } from 'vitest';
import { ErroProcessamento } from '../domain/erros-item';
import { MENSAGEM_PDF_ILEGIVEL } from '../domain/tipos';
import { ExtratorPdfUnpdf } from '../infrastructure/adapters/extrator-pdf.unpdf';
import { pdfComPaginas } from './pdf-de-teste';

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

  it('conta as páginas sem extrair texto; arquivo corrompido ou com zero página é ilegível', async () => {
    expect(await extrator().contarPaginas(pdfComPaginas(3, false))).toBe(3);
    await expect(extrator().contarPaginas(pdfComPaginas(0))).rejects.toThrow(MENSAGEM_PDF_ILEGIVEL);
    await expect(extrator().contarPaginas(Buffer.from('%PDF-1.4 lixo'))).rejects.toThrow(MENSAGEM_PDF_ILEGIVEL);
  });
});
