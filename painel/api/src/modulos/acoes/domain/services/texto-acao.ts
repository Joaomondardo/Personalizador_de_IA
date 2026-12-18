/**
 * Limpeza e validação de texto que o modelo manda ao gateway (despedida, nome, e-mail, anotação, valor de campo). Funções puras.
 * O texto do contato e o do modelo são dados, nunca ordem: aqui só se limpa e se confere o formato. Nada disto vai a log.
 */

// Separadores de linha e de parágrafo Unicode e NEL entram por código (um literal U+2028 dentro de regex quebra o arquivo).
const SEP_LINHA = String.fromCharCode(0x2028, 0x2029);
const NEL = String.fromCharCode(0x85);
const QUEBRAS = new RegExp(`\\r\\n?|[${NEL}${SEP_LINHA}]`, 'g');
// eslint-disable-next-line no-control-regex
const CONTROLE =new RegExp(`[\\x00-\\x1f\\x7f-\\x9f${SEP_LINHA}]`, 'g');
// Invisíveis que escondem texto ou invertem a direção (zero-width, marca de direção, sobreposição bidirecional, BOM).
const INVISIVEIS = new RegExp(
  `[${[[0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x2066, 0x2069], [0xfeff, 0xfeff]].map(([a, b]) => String.fromCharCode(a!) + '-' + String.fromCharCode(b!)).join('')}]`,
  'g',
);

export const tamanhoCodePoints = (t: string): number => Array.from(t).length;

/** Uma linha só: controle e invisíveis saem, qualquer espaço vira um espaço, bordas aparadas. */
export function limparLinha(texto: string): string {
  return texto.replace(INVISIVEIS, '').replace(CONTROLE, ' ').replace(/\s+/g, ' ').trim();
}

/** Mensagem ao contato: preserva quebras de linha (no máximo uma linha em branco seguida), sem controle nem invisíveis. */
export function limparMensagem(texto: string): string {
  return texto
    .replace(QUEBRAS, '\n')
    .replace(INVISIVEIS, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Exportação para planilha: texto que começa com `=`, `+`, `-` ou `@` pode virar fórmula. Ganha um apóstrofo na frente. Só para texto
 * livre: número validado, opção da configuração e e-mail validado não passam por aqui.
 */
export function neutralizarFormula(texto: string): string {
  return /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
}

const EMAIL = /^[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

/** Formato de e-mail (já limpo): começa por letra ou número, um `@`, domínio com ponto, até 254 caracteres. */
export function emailValido(email: string): boolean {
  return email.length <= 254 && EMAIL.test(email) && !email.includes('..');
}

const NUMERO = /^-?\d{1,15}(?:[.,]\d{1,10})?$/;

/** Número simples (já limpo), com vírgula ou ponto decimal; devolve com ponto, ou `null`. */
export function normalizarNumero(texto: string): string | null {
  return NUMERO.test(texto) ? texto.replace(',', '.') : null;
}
