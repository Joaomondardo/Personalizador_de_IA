/**
 * Divisão de texto em trechos com sobreposição.
 *
 * Por que trechos curtos: o embedding de demonstração (`demo-hash-v1`) é um saco de palavras normalizado
 * e o motor descarta trechos com similaridade abaixo de 0,2 (contrato/README.md, seção 2). Uma pergunta
 * com `k` palavras úteis, contra um trecho com `m` palavras úteis distintas, chega a no máximo
 * k / (raiz(k) * raiz(m)). Para duas palavras passarem de 0,2 o trecho precisa ter até cerca de 50
 * palavras úteis; trechos de ~450 caracteres ficam no limite. Por isso o alvo é menor que 450
 * (veja tests/divisor-trechos.spec.ts, que mede isso com o embedding real).
 */
export const TRECHO_ALVO = 300;
export const TRECHO_SOBREPOSICAO = 60;

export interface OpcoesDivisor {
  alvo: number;
  sobreposicao: number;
}

const PADRAO: OpcoesDivisor = { alvo: TRECHO_ALVO, sobreposicao: TRECHO_SOBREPOSICAO };

/** Texto sem quebras de linha soltas e sem espaços repetidos; parágrafos separados por linha em branco. */
export function normalizarTexto(texto: string): string {
  return texto
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[\t\f\v  ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n\n')
    .trim();
}

/** Corta em fim de frase; uma frase maior que `maximo` é partida em palavras. */
function unidades(texto: string, maximo: number): string[] {
  const resultado: string[] = [];
  for (const paragrafo of texto.split('\n\n')) {
    const linear = paragrafo.replace(/\n/g, ' ').trim();
    if (!linear) continue;
    for (const frase of linear.split(/(?<=[.!?…;:])\s+/)) {
      const f = frase.trim();
      if (!f) continue;
      if (f.length <= maximo) {
        resultado.push(f);
        continue;
      }
      let atual = '';
      for (const palavra of f.split(' ')) {
        if (palavra.length > maximo) {
          if (atual) resultado.push(atual);
          for (let i = 0; i < palavra.length; i += maximo) resultado.push(palavra.slice(i, i + maximo));
          atual = '';
        } else if (atual && atual.length + 1 + palavra.length > maximo) {
          resultado.push(atual);
          atual = palavra;
        } else {
          atual = atual ? `${atual} ${palavra}` : palavra;
        }
      }
      if (atual) resultado.push(atual);
    }
  }
  return resultado;
}

/** Cauda do trecho (unidades inteiras) com até `sobreposicao` caracteres, para abrir o trecho seguinte. */
function cauda(buffer: string[], sobreposicao: number): string[] {
  const saida: string[] = [];
  let total = 0;
  for (let i = buffer.length - 1; i >= 0; i--) {
    const u = buffer[i]!;
    const novo = total + u.length + (saida.length ? 1 : 0);
    if (novo > sobreposicao) break;
    saida.unshift(u);
    total = novo;
  }
  return saida;
}

export function dividirEmTrechos(texto: string, opcoes: OpcoesDivisor = PADRAO): string[] {
  const { alvo, sobreposicao } = opcoes;
  const unids = unidades(normalizarTexto(texto), alvo);
  const trechos: string[] = [];
  let buffer: string[] = [];
  let tamanho = 0;
  let novas = 0; // unidades do buffer que ainda não saíram em nenhum trecho

  const juntar = (u: string[]) => u.join(' ');

  for (const u of unids) {
    const acrescimo = u.length + (buffer.length ? 1 : 0);
    if (buffer.length && tamanho + acrescimo > alvo) {
      trechos.push(juntar(buffer));
      buffer = cauda(buffer, sobreposicao);
      tamanho = juntar(buffer).length;
      novas = 0;
      // Sobreposição não pode empurrar o trecho para além do alvo.
      if (tamanho + 1 + u.length > alvo) {
        buffer = [];
        tamanho = 0;
      }
    }
    tamanho += u.length + (buffer.length ? 1 : 0);
    buffer.push(u);
    novas++;
  }
  if (buffer.length && novas > 0) trechos.push(juntar(buffer));
  return trechos;
}
