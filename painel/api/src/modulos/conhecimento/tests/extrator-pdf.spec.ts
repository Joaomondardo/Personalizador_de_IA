import { describe, expect, it, vi } from 'vitest';
import { ErroProcessamento } from '../domain/erros-item';
import { MENSAGEM_PDF_ILEGIVEL } from '../domain/tipos';
import { ExtratorPdfUnpdf } from '../infrastructure/adapters/extrator-pdf.unpdf';
import { pdfComPaginas } from './pdf-de-teste';

const nomeModulo = 'unpdf'; // variável: o TypeScript (CommonJS) não resolve os tipos do pacote só ESM
const carregarModulo = () => import(nomeModulo);
const extrator = (opcoes: ConstructorParameters<typeof ExtratorPdfUnpdf>[0] = {}) => new ExtratorPdfUnpdf({ carregarModulo, ...opcoes });

describe('ExtratorPdfUnpdf (PDF real)', () => {
  it('extrai o texto de todas as páginas', async () => {
    const { texto, paginas } = await extrator().extrairTexto(pdfComPaginas(3));
    expect(paginas).toBe(3);
    expect(texto).toContain('Pagina 1 do teste');
    expect(texto).toContain('Pagina 3 do teste');
  });

  it('recusa PDF com mais páginas que o limite, em linguagem simples e como erro definitivo', async () => {
    const erro = await extrator({ maxPaginas: 3 }).extrairTexto(pdfComPaginas(4)).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroProcessamento);
    expect((erro as ErroProcessamento).message).toMatch(/páginas demais.*máximo é 3/);
    expect((erro as ErroProcessamento).transitorio).toBe(false);
    await expect(extrator({ maxPaginas: 3 }).extrairTexto(pdfComPaginas(3))).resolves.toMatchObject({ texto: expect.stringContaining('Pagina 3') });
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

  it('PDF sem texto devolve o total de páginas, abrindo o arquivo uma vez só; corrompido ou com zero página é ilegível', async () => {
    const abertos = vi.fn();
    const contando = async () => {
      const unpdf = (await carregarModulo()) as { getDocumentProxy(f: Uint8Array): Promise<unknown> };
      return { getDocumentProxy: (f: Uint8Array) => (abertos(), unpdf.getDocumentProxy(f)) };
    };
    const lido = await extrator({ carregarModulo: contando }).extrairTexto(pdfComPaginas(3, false));
    expect(lido.paginas).toBe(3);
    expect(lido.texto.trim()).toBe('');
    expect(abertos).toHaveBeenCalledTimes(1);
    await expect(extrator().extrairTexto(pdfComPaginas(0))).rejects.toThrow(MENSAGEM_PDF_ILEGIVEL);
    await expect(extrator().extrairTexto(Buffer.from('%PDF-1.4 lixo'))).rejects.toThrow(MENSAGEM_PDF_ILEGIVEL);
  });

  it('arquivo grande é entregue sem cópia; um pedaço de memória compartilhada é copiado e fica intacto', async () => {
    const original = pdfComPaginas(2);
    const dono = Buffer.from(new ArrayBuffer(original.length));
    original.copy(dono);
    expect((await extrator().extrairTexto(dono)).paginas).toBe(2);
    expect(dono.buffer.byteLength).toBe(0); // a memória passou para o leitor de PDF

    const compartilhada = Buffer.from(new ArrayBuffer(original.length + 10));
    const pedaco = compartilhada.subarray(5, 5 + original.length);
    original.copy(pedaco);
    expect((await extrator().extrairTexto(pedaco)).paginas).toBe(2);
    expect(pedaco.equals(original)).toBe(true);
  });
});
