/**
 * Ids que entram em caminhos de URL do canal (conversa, card, painel, etapa) ou que o modelo devolve vindos de uma lista do canal.
 * `encodeURIComponent` não neutraliza `.` e `..` (o fetch os normaliza), então recusa-se o que mudaria o caminho: `.`, `..`, `/`, `\`,
 * espaço e caractere de controle. O charset não é restringido além disso (o formato real do id do UppChannel não está confirmado).
 * Função pura, sem I/O. Fica no kernel porque o módulo `canais` (catálogo) e o módulo `acoes` (gateway) precisam da MESMA regra.
 */
// eslint-disable-next-line no-control-regex
export const idDeCaminhoSeguro = (v: string): boolean => v !== '.' && v !== '..' && !/[/\\\s\u0000-\u001f\u007f]/.test(v);

/** Id seguro e de tamanho razoável (1 a 200 caracteres). */
export const idDoCanalSeguro = (v: string): boolean => v.length >= 1 && v.length <= 200 && idDeCaminhoSeguro(v);
