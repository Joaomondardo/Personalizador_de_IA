import { ErroProcessamento } from './erros-item';

export const MAX_CARACTERES_DOCUMENTO = 5_000_000;

// NUL e controles (o Postgres recusa NUL), zero-width e marcas bidirecionais (escondem instrução e enganam a leitura).
const INVISIVEIS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** Texto final de um documento: sem caracteres invisíveis e com teto de tamanho, igual para todos os formatos. */
export function limparTexto(texto: string): string {
  if (texto.length > MAX_CARACTERES_DOCUMENTO) {
    throw new ErroProcessamento('O texto deste arquivo é grande demais para ser processado. Divida o arquivo em partes menores.');
  }
  return texto.replace(INVISIVEIS, '');
}
