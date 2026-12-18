// Formato do conteudo estatico dos guias. So texto simples: serializavel do servidor para o cliente.
export type BlocoGuia =
  | { t: 'p'; texto: string }
  | { t: 'titulo'; texto: string }
  | { t: 'passos'; itens: string[] }
  | { t: 'lista'; itens: string[] }
  | { t: 'aviso'; tom: 'info' | 'warning'; texto: string };

export interface Guia {
  id: string;
  titulo: string;
  resumo: string;
  blocos: BlocoGuia[];
}
