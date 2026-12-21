// Quem pode receber os números da empresa pelo WhatsApp (GA-1). Funções puras.
// Decisão do João de 21/12/2026: os dois lados são normalizados (só dígitos, sem o DDI 55 e, em celular brasileiro, sem o nono dígito) e
// comparados por igualdade exata, nunca por "termina com". O DDD sempre conta: número sem DDD na lista não autoriza ninguém.
// Na dúvida o número não vale: o erro seguro é negar.

const DDDS = new Set(
  [
    11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62,
    63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
  ].map(String),
);
const DDI_BRASIL = '55';
/** Tamanho máximo de um número com o código do país (E.164). */
const MAXIMO_DIGITOS = 15;
const MINIMO_ESTRANGEIRO = 8;
/** Com DDD, um número brasileiro tem 10 dígitos (fixo, ou celular sem o nono) ou 11 (celular). */
const MINIMO_COM_DDD = 10;

/** DDD + número, sem DDI: devolve sem o nono dígito, ou `null` se não tem a forma de um número brasileiro. */
function nacional(digitos: string): string | null {
  if (!DDDS.has(digitos.slice(0, 2))) return null;
  if (/^\d{10}$/.test(digitos)) return digitos;
  if (/^\d{2}9\d{8}$/.test(digitos)) return digitos.slice(0, 2) + digitos.slice(3);
  return null;
}

/**
 * Forma de comparação de UM telefone, ou `null` se não dá para saber de quem é (sem DDD, vazio, longo demais). `br:` = DDD e número, sem o
 * nono dígito; `int:` = todos os dígitos de um número estrangeiro. O prefixo impede que um estrangeiro seja confundido com um brasileiro.
 */
export function chaveDoTelefone(valor: string): string | null {
  const bruto = valor.replace(/\D/g, '');
  const comCodigoDoPais = /^\s*\(?\s*\+/.test(valor) || bruto.startsWith('00');
  const digitos = bruto.replace(/^0+/, '');
  if (digitos.length > MAXIMO_DIGITOS) return null;

  if (comCodigoDoPais) {
    if (!digitos.startsWith(DDI_BRASIL)) return digitos.length >= MINIMO_ESTRANGEIRO ? `int:${digitos}` : null;
    const br = nacional(digitos.slice(2).replace(/^0/, ''));
    return br && `br:${br}`;
  }

  // Sem o "+", "55" no começo de 10 ou 11 dígitos é o DDD 55; com 12 ou 13, é o DDI.
  const br = nacional(digitos) ?? (digitos.startsWith(DDI_BRASIL) ? nacional(digitos.slice(2)) : null);
  if (br) return `br:${br}`;
  return digitos.length >= MINIMO_COM_DDD ? `int:${digitos}` : null;
}

/** Numeração de lista no começo da linha ("1. 48 99999-1234"): sai só se o que sobra ainda tem DDD. */
function semNumeracao(trecho: string): string {
  const m = /^\s*\d{1,2}[.)]\s+(.*)$/.exec(trecho);
  return m && m[1]!.replace(/\D/g, '').length >= MINIMO_COM_DDD ? m[1]! : trecho;
}

/** Separa os números de um texto livre. Dois números só com espaço entre eles viram um número longo demais, que não vale. */
function trechosDoTexto(texto: string): string[] {
  const trechos: string[] = [];
  for (const parte of texto.split(/[^\d ().+\-\u00a0\t]+/).map(semNumeracao)) {
    let atual = '';
    for (const c of parte) {
      // "+" sempre começa outro número; "(" começa outro quando o atual já está completo.
      const digitos = atual.replace(/\D/g, '').length;
      if ((c === '+' && digitos > 0) || (c === '(' && digitos >= MINIMO_COM_DDD)) {
        trechos.push(atual);
        atual = '';
      }
      atual += c;
    }
    trechos.push(atual);
  }
  return trechos;
}

/** Telefones (já na forma de comparação) da resposta de "Quem pode conversar com o Gestor?": texto livre ou lista de textos. */
export function telefonesDaResposta(resposta: unknown): string[] {
  const textos = Array.isArray(resposta) ? resposta : [resposta];
  const chaves = textos
    .filter((t): t is string => typeof t === 'string')
    .flatMap(trechosDoTexto)
    .map(chaveDoTelefone)
    .filter((c): c is string => c !== null);
  return [...new Set(chaves)];
}

/** O telefone do contato está na lista? Sem telefone, sem lista ou sem número legível na lista: não. */
export function telefoneAutorizado(telefoneDoContato: string | null | undefined, resposta: unknown): boolean {
  const contato = telefoneDoContato ? chaveDoTelefone(telefoneDoContato) : null;
  return contato !== null && telefonesDaResposta(resposta).includes(contato);
}
