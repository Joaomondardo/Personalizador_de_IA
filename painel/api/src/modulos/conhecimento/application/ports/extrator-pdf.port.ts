export interface ExtratorPdf {
  /**
   * Texto e total de páginas (1 ou mais), abrindo o PDF uma vez só. CONSOME `conteudo`: depois da chamada ele pode estar vazio.
   * Lança `ErroProcessamento` se o PDF estiver corrompido ou protegido.
   */
  extrairTexto(conteudo: Buffer): Promise<{ texto: string; paginas: number }>;
}

export const EXTRATOR_PDF = Symbol('EXTRATOR_PDF');
