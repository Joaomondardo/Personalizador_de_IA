export interface PaginaBuscada {
  tipoConteudo: 'text/html' | 'text/plain';
  corpo: string;
  urlFinal: string;
}

/**
 * Busca o conteúdo de um link público com a guarda SSRF. Lança `UrlBloqueada` (definitivo) ou
 * `ErroProcessamento` (com `transitorio` conforme o caso).
 */
export interface BuscadorLink {
  buscar(url: string): Promise<PaginaBuscada>;
}

export const BUSCADOR_LINK = Symbol('BUSCADOR_LINK');
