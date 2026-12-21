export interface ExtratorPdf {
  /** Texto de todas as páginas. Lança `ErroProcessamento` se o PDF estiver corrompido ou protegido. */
  extrairTexto(conteudo: Buffer): Promise<string>;
  /** Total de páginas (1 ou mais). Lança `ErroProcessamento` se o PDF não puder ser aberto. */
  contarPaginas(conteudo: Buffer): Promise<number>;
}

export const EXTRATOR_PDF = Symbol('EXTRATOR_PDF');
