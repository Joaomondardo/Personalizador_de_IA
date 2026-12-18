// O `tsconfig` usa `moduleResolution: node`, que ignora o campo `exports` do pacote: declaramos aqui só o que usamos das duas codificações.
interface OpcoesDeCodificacao {
  allowedSpecial?: Set<string> | 'all';
  disallowedSpecial?: Set<string> | 'all';
}
declare module 'gpt-tokenizer/encoding/o200k_base' {
  export function countTokens(texto: string, opcoes?: OpcoesDeCodificacao): number;
}
declare module 'gpt-tokenizer/encoding/cl100k_base' {
  export function countTokens(texto: string, opcoes?: OpcoesDeCodificacao): number;
}
