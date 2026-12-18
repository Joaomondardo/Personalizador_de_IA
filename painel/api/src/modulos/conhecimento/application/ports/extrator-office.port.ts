export interface ExtratorOffice {
  /** Texto de um DOCX, PPTX, XLSX, ODS ou EPUB (`extensao` com ponto, em minúsculas). Lança `ErroProcessamento` se o arquivo for inválido ou grande demais. */
  extrairTexto(conteudo: Buffer, extensao: string): Promise<string>;
}

export const EXTRATOR_OFFICE = Symbol('EXTRATOR_OFFICE');
