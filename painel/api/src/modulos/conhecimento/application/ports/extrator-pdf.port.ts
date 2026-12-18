export interface ExtratorPdf {
  /** Texto de todas as páginas. Lança `ErroProcessamento` se o PDF estiver corrompido ou protegido. */
  extrairTexto(conteudo: Buffer): Promise<string>;
}

export const EXTRATOR_PDF = Symbol('EXTRATOR_PDF');
