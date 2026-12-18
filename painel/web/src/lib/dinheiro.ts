// Dinheiro em texto decimal (a API manda STRING com 6 casas; a taxa, com 4). Aqui so se formata para exibir
// e se valida a digitacao. Nunca some valores convertendo para numero: a soma e feita pela API.

export type Moeda = 'USD' | 'BRL';

const SIMBOLO: Record<Moeda, string> = { USD: 'US$', BRL: 'R$' };

interface Decimal {
  negativo: boolean;
  inteiro: string;
  fracao: string;
}

/** Texto decimal da API ("1.005000", "-0.5") -> partes. Qualquer outra forma (expoente, letras, vazio): null. */
function lerDecimal(texto: string): Decimal | null {
  const m = /^(-?)(\d+)(?:\.(\d*))?$/.exec(texto.trim());
  if (!m) return null;
  return { negativo: m[1] === '-', inteiro: (m[2] as string).replace(/^0+(?=\d)/, ''), fracao: m[3] ?? '' };
}

/** Arredonda para `casas` casas, meio para cima (afastando do zero), SOBRE O TEXTO: sem passar por float ("1.005" -> "1.01"). */
function arredondar(d: Decimal, casas: number): Decimal {
  const fracao = d.fracao.padEnd(casas, '0');
  const mantido = fracao.slice(0, casas);
  const sobe = (fracao[casas] ?? '0') >= '5';
  let digitos = `${d.inteiro}${mantido}`;
  if (sobe) {
    const arr = digitos.split('');
    let i = arr.length - 1;
    while (i >= 0) {
      if (arr[i] === '9') {
        arr[i] = '0';
        i--;
      } else {
        arr[i] = String(Number(arr[i]) + 1);
        break;
      }
    }
    digitos = i < 0 ? `1${arr.join('')}` : arr.join('');
  }
  const corte = digitos.length - casas;
  return { negativo: d.negativo, inteiro: digitos.slice(0, corte) || '0', fracao: digitos.slice(corte) };
}

const ehZero = (d: Decimal): boolean => /^0*$/.test(d.inteiro) && /^0*$/.test(d.fracao);

/** pt-BR a partir do texto: arredonda a `max` casas, tira zeros a direita ate `min`, agrupa milhares com ponto e usa virgula nos decimais. */
function numero(d: Decimal, min: number, max: number): string {
  const r = arredondar(d, max);
  let frac = r.fracao;
  while (frac.length > min && frac.endsWith('0')) frac = frac.slice(0, -1);
  const inteiro = r.inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sinal = r.negativo && !(ehZero(r)) ? '-' : '';
  return `${sinal}${inteiro}${frac ? `,${frac}` : ''}`;
}

/** Ate 4 casas quando o valor e menor que 1 centavo; senao 2. Valor nulo/invalido: null (quem chama decide o texto). */
export function formatarDinheiro(valor: string | null | undefined, moeda: Moeda): string | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const d = lerDecimal(valor);
  if (!d) return null;
  const s = SIMBOLO[moeda];
  const menorQueUmCentavo = !ehZero(d) && /^0*$/.test(d.inteiro) && d.fracao.slice(0, 2).padEnd(2, '0') === '00';
  if (menorQueUmCentavo) {
    if (ehZero(arredondar(d, 4))) return `menos de ${s} ${numero({ negativo: false, inteiro: '0', fracao: '0001' }, 4, 4)}`;
    return `${s} ${numero(d, 4, 4)}`;
  }
  return `${s} ${numero(d, 2, 2)}`;
}

/** O texto decimal e maior que zero? (Sem float: "0.000000" e falso, "0.000001" e verdadeiro.) */
export function ehPositivo(valor: string | null | undefined): boolean {
  if (!valor) return false;
  const d = lerDecimal(valor);
  return d !== null && !d.negativo && !ehZero(d);
}

/** Taxa de cambio (4 casas), ex.: "5,4000". */
export function formatarTaxa(valor: string): string {
  const d = lerDecimal(valor);
  return d ? numero(d, 2, 4) : valor;
}

/** Preco por milhao de tokens: ate 6 casas, sem zeros sobrando alem de 2. */
export function formatarPrecoMilhao(valor: string): string {
  const d = lerDecimal(valor);
  return d ? numero(d, 2, 6) : valor;
}

/** AAAA-MM-DD -> DD/MM/AAAA, sem passar por Date (evita deslocar o dia pelo fuso). */
export function dataDoDia(dia: string): string {
  const [a, m, d] = dia.split('-');
  return a && m && d ? `${d}/${m}/${a}` : dia;
}

/** "1.000" ou "1.000.000": ponto sem virgula e com grupo de exatamente 3 digitos. Pode ser mil (pt-BR) ou um (ponto decimal): nao adivinhamos. */
export function ehAmbiguoComPonto(texto: string): boolean {
  const t = texto.trim().replace(/\s/g, '');
  return !t.includes(',') && /^[1-9]\d{0,2}(\.\d{3})+$/.test(t);
}

/** Digitacao -> decimal com ponto. Aceita virgula. Rejeita vazio, negativo, letras, ponto de milhar ("1.000") e mais de `casas` casas. */
export function paraDecimal(texto: string, casas = 6): string | null {
  const t = texto.trim().replace(/\s/g, '');
  if (!t || (t.includes(',') && t.includes('.')) || ehAmbiguoComPonto(t)) return null;
  const ponto = t.replace(',', '.');
  if (!new RegExp(`^\\d+(\\.\\d{1,${casas}})?$`).test(ponto)) return null;
  return ponto;
}

/** Decimal da API -> texto para editar (virgula, sem zeros a direita). */
export function decimalParaEdicao(valor: string): string {
  const [i, f = ''] = valor.split('.');
  const frac = f.replace(/0+$/, '');
  return frac ? `${i},${frac}` : i;
}
