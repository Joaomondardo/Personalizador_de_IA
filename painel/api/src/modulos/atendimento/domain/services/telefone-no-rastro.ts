/**
 * Tira telefone do conteúdo do rastro (docs/arquitetura/rastro-conversas-e-retencao.md, "Telefone"). Função pura, sem I/O.
 * Paridade com `motor/motor/domain/telefone.py` (mesmos casos em `motor/tests/test_telefone.py`).
 *
 * Duas camadas, sempre sobre a ESTRUTURA (nunca replace no JSON serializado, que podia quebrar o parse e sumir com o rastro):
 * 1. Texto: em todo valor string, o telefone do PRÓPRIO contato vira `[telefone removido]`, casando por dígitos com separadores
 *    opcionais (espaço, ponto, hífen, parênteses), com ou sem `+`, com ou sem DDI 55, com ou sem DDD (sufixos de 8 a 11 dígitos).
 *    Valor NUMÉRICO só muda quando é exatamente o número do contato (6 a 9 dígitos: o inteiro; 10+: nacional, com DDI 55 ou sem o 9,
 *    ver `formasNumericasDoTelefone`); qualquer outro número (ex.: `id: 91234567`) nunca muda.
 * 2. Chaves (só em argumentos e resultados de ferramenta): chave com nome de telefone some; par `{ key|name|campo|chave|nome|label|field:
 *    <nome de telefone>, value|valor: X }` fica com o valor trocado por `[telefone removido]`; string que é JSON é lida, limpa e
 *    serializada de novo (só se algo mudou). Percurso e serialização ITERATIVOS (pilha explícita): até 10.000 níveis; acima, o trecho
 *    vira `[profundidade excedida]`. JSON dentro de string vale até 40 níveis.
 */

export const MARCA_TELEFONE = '[telefone removido]';

/**
 * Chave de telefone por PALAVRA INTEIRA. A chave é dividida em snake, kebab, camelCase, PascalCase, espaço e ponto; uma palavra (ou a
 * junção de todas) casa quando é `tel|cel|fone|phone|telephone|celular|whatsapp|msisdn` (plural e dígitos finais opcionais: `tel2`,
 * `phones`), com um prefixo fixo opcional (`cellphone`, `homephone`, `workfone`), ou termina em `telefone(s)` (`contatotelefone`).
 * `mobile` ISOLADO não é chave (ambíguo: `isMobile`, `mobile: true`); só `mobile` seguido de `phone|number|tel|fone|celular|num|numero`
 * em palavras vizinhas (`mobile_number`, `mobileNumber`) ou colado (`mobilephone`). Subpalavra não casa: `microfone`, `microphone`,
 * `headphone`, `saxophone`, `hotel`, `telegram`, `celula`, `ddd` ficam de fora.
 */
const PALAVRA_TELEFONE =
  /^(?:[a-z\d]*telefones?|(?:home|work|cell|mobile|office|business|contact|contato|main|personal|comercial|residencial|fax)?(?:tel|cel|fone|phone|telephone|celular|whatsapp|msisdn)s?|celulares)\d*$/;
const APOS_MOBILE = new Set(['phone', 'number', 'tel', 'fone', 'celular', 'num', 'numero']);
/**
 * Formas EMENDADAS (paridade com o motor, 16/12/2026): palavra que TERMINA em `phone|fone|telefone|phonenumber|telefono` (plural e dígitos
 * finais opcionais: `userphone`, `telefones2`) ou `telefone|fone|phone` + `celular|residencial|comercial|fixo`. Exceções fixas (não casam
 * por terminação): microfone, microphone, headphone, saxophone, iphone, smartphone. Falso positivo só remove uma chave (falha fechada).
 */
const EXCECOES_TERMINACAO = new Set(['microfone', 'microphone', 'headphone', 'saxophone', 'iphone', 'smartphone']);
const TERMINA_EM = ['phone', 'fone', 'telefone', 'phonenumber', 'telefono'];
const COMECA_COM_QUALIFICADOR = /^(?:telefone|fone|phone)(?:celular|residencial|comercial|fixo)$/;

function palavrasDaChave(chave: string): string[] {
  return chave
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean);
}

function palavraEmendadaDeTelefone(palavra: string): boolean {
  const base = palavra.replace(/\d+$/, '');
  const candidatas = base.endsWith('s') ? [base, base.slice(0, -1)] : [base];
  if (candidatas.some((c) => EXCECOES_TERMINACAO.has(c))) return false;
  return candidatas.some((c) => TERMINA_EM.some((t) => c.endsWith(t)) || COMECA_COM_QUALIFICADOR.test(c));
}

/** Cada palavra e também a chave inteira sem separadores (`WhatsApp` vira `whats` + `app`, mas `whatsapp` inteira casa). */
export const ehChaveDeTelefone = (chave: string): boolean => {
  const palavras = palavrasDaChave(chave);
  if ([...palavras, palavras.join('')].some((p) => PALAVRA_TELEFONE.test(p) || palavraEmendadaDeTelefone(p))) return true;
  return palavras.some((p, i) => p === 'mobile' && APOS_MOBILE.has(palavras[i + 1] ?? ''));
};

const CAMPOS_NOME = ['key', 'name', 'campo', 'chave', 'nome', 'label', 'field'];
const CAMPOS_VALOR = ['value', 'valor'];

/**
 * Separadores aceitos entre dígitos (até 3 seguidos): espaço, ponto, hífen, parênteses, barra, sublinhado, hífens e travessões
 * Unicode (U+2010 a U+2015) e o sinal de menos (U+2212).
 */
const SEP = '[\\s().\\-/_\\u2010-\\u2015\\u2212\\u200b-\\u200d\\u2060\\ufeff\\u00ad\\uff0d\\ufe58]{0,3}';

/** Teto de caracteres processados por string (igual ao motor); o excedente é descartado (o rastro corta em 8.000 de qualquer forma). */
const MAX_CARACTERES_PROCESSADOS = 2_000_000;

const ND = /^\p{Nd}$/u;

/** Valor (0 a 9) de um dígito Unicode Nd: os blocos Nd são corridas contíguas de 10 que começam no zero. */
function valorDoDigito(cp: number): number {
  let k = 0;
  while (k < 60 && ND.test(String.fromCodePoint(cp - k - 1))) k++;
  return k % 10;
}

/**
 * Casa `padrao` com os dígitos Unicode (`\p{Nd}`) trocados por ASCII, um para um, e troca os trechos casados NO ORIGINAL (mapeando os
 * índices quando algum dígito ocupa dois code units, como os matemáticos U+1D7CE).
 */
function substituirComDigitosAscii(t: string, padrao: RegExp): string {
  if (!/[^\x00-\x7f]/.test(t)) return t.replace(padrao, MARCA_TELEFONE);
  let norm = '';
  let achouDigitoUnicode = false;
  const mapa: number[] = []; // índice em `norm` -> índice em `t`
  for (let i = 0; i < t.length; ) {
    const cp = t.codePointAt(i) as number;
    const c = String.fromCodePoint(cp);
    if (cp > 127 && ND.test(c)) {
      achouDigitoUnicode = true;
      norm += String(valorDoDigito(cp));
      mapa.push(i);
    } else {
      norm += c;
      for (let j = 0; j < c.length; j++) mapa.push(i + j);
    }
    i += c.length;
  }
  if (!achouDigitoUnicode) return t.replace(padrao, MARCA_TELEFONE);
  const partes: string[] = [];
  let fim = 0;
  for (const m of norm.matchAll(padrao)) {
    const ini = m.index as number;
    const ultimoOrig = mapa[ini + m[0].length - 1] as number;
    partes.push(t.slice(fim, mapa[ini] as number), MARCA_TELEFONE);
    fim = ultimoOrig + ((t.codePointAt(ultimoOrig) as number) > 0xffff ? 2 : 1);
  }
  partes.push(t.slice(fim));
  return partes.join('');
}

/**
 * Onde o separador pode aparecer dentro de uma variante curta (8 ou 9 dígitos, sem DDD). Número formatado de verdade separa em
 * `9999-0000` ou `99999-0000`; permitir separador em qualquer posição faria CEP (`99990-000`) e valores (`9.999.0000`) com os mesmos
 * dígitos virarem a marca. Variantes de 10 dígitos ou mais (com DDD) e de menos de 8 aceitam separador em qualquer posição.
 */
function lacunasDaVariante(tamanho: number): Set<number> | null {
  if (tamanho === 8) return new Set([4]);
  if (tamanho === 9) return new Set([1, 5]);
  return null;
}

function juntarComSeparador(variante: string): string {
  const lacunas = lacunasDaVariante(variante.length);
  return variante
    .split('')
    .map((c, i) => (i === 0 ? c : (lacunas === null || lacunas.has(i) ? SEP : '') + c))
    .join('');
}

/** Variantes nacionais: sem o 9 (forma antiga) e, se o contato está sem o 9, com ele. */
function variantesDeNono(digitos: string): string[] {
  if (digitos.length < 10) return [];
  const nacional = digitos.slice(-11);
  if (nacional.length === 11 && nacional[2] === '9') return [nacional.slice(0, 2) + nacional.slice(3)];
  if (nacional.length === 10 && /[6-9]/.test(nacional[2] ?? '')) return [nacional.slice(0, 2) + '9' + nacional.slice(2)];
  return [];
}

/** Variantes de dígitos do telefone (sem DDI, sem DDD, sem o 9...). Menos de 6 dígitos: nenhuma. */
function variantesDoTelefone(digitos: string): string[] {
  if (digitos.length < 6) return [];
  const variantes = new Set([digitos]);
  if (digitos.length >= 10) {
    for (let n = 8; n <= Math.min(11, digitos.length - 1); n++) variantes.add(digitos.slice(-n));
    for (const v of variantesDeNono(digitos)) variantes.add(v);
  }
  return [...variantes].sort((a, b) => b.length - a.length);
}

/**
 * Padrão do telefone do contato a partir dos dígitos. Menos de 6 dígitos: nenhum (genérico demais). Limites por dígito dos dois lados:
 * `123456` não casa dentro de `91234567`. Duas formas:
 * A) com `+`, DDI 55 e parêntese opcionais;
 * B) com prefixo de tronco/operadora (`0`, `0 41`, `048...`), só quando isolada de letras, dígitos, `_` e `-` dos dois lados (assim
 *    o `0` colado ao fim de um uuid ou id hexadecimal não cria falso positivo).
 */
function padraoDoTelefone(digitos: string): RegExp | null {
  const variantes = variantesDoTelefone(digitos);
  if (variantes.length === 0) return null;
  const alternativas = variantes.map(juntarComSeparador).join('|');
  const a = `(?<!\\d)(?:(?:\\+\\s?)?55${SEP})?(?:\\+\\s?)?\\(?(?:${alternativas})(?!\\d)`;
  const b = `(?<![\\w\\-])0\\d{0,2}${SEP}\\(?(?:${alternativas})(?!\\w)`;
  return new RegExp(`${a}|${b}`, 'g');
}

/**
 * Formas exatas (só dígitos) do telefone, para mascarar um valor NUMÉRICO igual ao telefone. Menos de 6 dígitos: nenhuma. De 6 a 9:
 * só o número inteiro como o contato o tem (sem DDI/DDD/9 conhecidos). 10 ou mais: parte do número nacional (sem o DDI 55) e
 * acrescenta as variantes do 9 (`4899990000` para `48999990000` e o inverso), cada uma também com o 55. Nunca sufixos: com 11
 * dígitos nacionais, os 10 finais (`8999990000`) são outro número. A comparação é por string e só para inteiros seguros.
 */
function formasNumericasDoTelefone(digitos: string): Set<string> {
  if (digitos.length < 6) return new Set();
  if (digitos.length < 10) return new Set([digitos]);
  const formas = new Set<string>([digitos]);
  const nacional = digitos.length >= 12 && digitos.startsWith('55') ? digitos.slice(2) : digitos;
  if (nacional !== digitos) formas.add(nacional);
  if (nacional.length !== 10 && nacional.length !== 11) return formas;
  for (const v of variantesDeNono(nacional)) {
    formas.add(v);
    formas.add(`55${v}`);
  }
  return formas;
}

/** Níveis de estrutura percorridos (objeto/array aninhado); acima, o trecho vira `[profundidade excedida]` (igual ao motor). */
const PROFUNDIDADE_MAXIMA = 10_000;
/** JSON dentro de string dentro de string...: acima deste nível só a máscara por texto (igual ao motor). */
const NIVEL_JSON_EM_STRING_MAXIMO = 40;
/** Teto de nós (objetos/arrays) visitados por chamada: estrutura cíclica ou muito compartilhada não explode. */
const NOS_MAXIMOS = 100_000;
const MARCA_PROFUNDO = '[profundidade excedida]';

/** Profundidade de colchetes/chaves de um texto JSON, ignorando o que está dentro de strings. Laço único, sem recursão. */
function profundidadeJson(s: string): number {
  let atual = 0;
  let maior = 0;
  let emTexto = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (emTexto) {
      if (c === 92) i++; // barra invertida: pula o próximo
      else if (c === 34) emTexto = false;
    } else if (c === 34) emTexto = true;
    else if (c === 123 || c === 91) {
      if (++atual > maior) maior = atual;
    } else if (c === 125 || c === 93) atual--;
  }
  return maior;
}

type Quadro = { arr: unknown[]; i: number } | { obj: Record<string, unknown>; chaves: string[]; i: number };

/** JSON.stringify ITERATIVO (pilha explícita) para árvore já limpa: nunca estoura a pilha em milhares de níveis. */
function serializarJson(raiz: unknown): string {
  const saida: string[] = [];
  const pilha: Quadro[] = [];
  const abrir = (v: unknown): void => {
    if (v === null || v === undefined || typeof v === 'function' || typeof v === 'symbol') return void saida.push('null');
    if (typeof v === 'string') return void saida.push(JSON.stringify(v));
    if (typeof v === 'number') return void saida.push(Number.isFinite(v) ? String(v) : 'null');
    if (typeof v === 'boolean') return void saida.push(String(v));
    if (typeof v === 'bigint') return void saida.push(JSON.stringify(String(v)));
    if (Array.isArray(v)) {
      pilha.push({ arr: v, i: 0 });
      return void saida.push('[');
    }
    const obj = v as Record<string, unknown>;
    pilha.push({ obj, chaves: Object.keys(obj), i: 0 });
    saida.push('{');
  };
  abrir(raiz);
  while (pilha.length > 0) {
    const q = pilha[pilha.length - 1] as Quadro;
    if ('arr' in q) {
      if (q.i >= q.arr.length) {
        saida.push(']');
        pilha.pop();
        continue;
      }
      if (q.i > 0) saida.push(',');
      abrir(q.arr[q.i++]);
    } else {
      if (q.i >= q.chaves.length) {
        saida.push('}');
        pilha.pop();
        continue;
      }
      const k = q.chaves[q.i] as string;
      if (q.i++ > 0) saida.push(',');
      saida.push(`${JSON.stringify(k)}:`);
      abrir(q.obj[k]);
    }
  }
  return saida.join('');
}

/** Atribui sem acionar o setter de `__proto__` (chave vinda de dado externo). */
function definir(destino: Record<string, unknown> | unknown[], pos: string | number, v: unknown): void {
  if (pos === '__proto__') Object.defineProperty(destino, pos, { value: v, enumerable: true, writable: true, configurable: true });
  else (destino as Record<string | number, unknown>)[pos] = v;
}

type Tarefa = { destino: Record<string, unknown> | unknown[]; pos: string | number; v: unknown; prof: number } | { sair: object };

export interface LimpezaTelefone {
  /** Texto livre (mensagem, resposta, ação, trecho...): só a máscara do telefone do contato. */
  texto(t: string): string;
  /** Argumentos/resultado de ferramenta: chaves de telefone, pares chave/valor, JSON dentro de string e a máscara em todo texto. */
  valor(v: unknown): unknown;
}

export function limpezaDeTelefone(telefoneContato: string | null | undefined): LimpezaTelefone {
  const bruto = (telefoneContato ?? '').trim();
  const digitosDoContato = bruto.replace(/\D/g, '');
  const padrao = padraoDoTelefone(digitosDoContato);
  const formasNumericas = formasNumericasDoTelefone(digitosDoContato);

  const texto = (t: string): string => {
    if (t.length > MAX_CARACTERES_PROCESSADOS) t = t.slice(0, MAX_CARACTERES_PROCESSADOS);
    if (padrao) return substituirComDigitosAscii(t, padrao);
    // Telefone sem dígitos suficientes (canal simulado): a string exata, como antes.
    return bruto.length >= 6 ? t.split(bruto).join(MARCA_TELEFONE) : t;
  };

  const pareceJson = (s: string): boolean => {
    const c = s.trimStart()[0];
    return c === '{' || c === '[';
  };

  /** String que é JSON: lida, limpa e serializada de novo; `null` = não é JSON (segue como texto). Nada mudou: o original segue como veio. */
  const textoDeJson = (v: string, nivelJson: number): string | null => {
    if (v.length > MAX_CARACTERES_PROCESSADOS || !pareceJson(v) || nivelJson >= NIVEL_JSON_EM_STRING_MAXIMO) return null;
    if (profundidadeJson(v) > PROFUNDIDADE_MAXIMA) return MARCA_PROFUNDO;
    let lido: unknown;
    try {
      lido = JSON.parse(v);
    } catch {
      return null;
    }
    const r = limpar(lido, nivelJson + 1);
    // Nada mudou na estrutura: o original segue como veio, mas COM a máscara de texto (chave repetida some na leitura e o telefone
    // ficaria no texto original).
    return r.mudou ? serializarJson(r.valor) : texto(v);
  };

  /** Percurso ITERATIVO (pilha explícita, sem limite prático de recursão). Devolve a árvore limpa e se algo mudou. */
  const limpar = (raiz: unknown, nivelJson: number): { valor: unknown; mudou: boolean } => {
    let mudou = false;
    let nos = 0;
    const saida: unknown[] = [undefined];
    const pilha: Tarefa[] = [{ destino: saida, pos: 0, v: raiz, prof: 0 }];
    const caminho = new Set<object>();
    while (pilha.length > 0) {
      const t = pilha.pop() as Tarefa;
      if ('sair' in t) {
        caminho.delete(t.sair);
        continue;
      }
      const { destino, pos, v, prof } = t;
      if (typeof v === 'string') {
        const feito = textoDeJson(v, nivelJson);
        const novo = feito ?? texto(v);
        if (novo !== v) mudou = true;
        definir(destino, pos, novo);
        continue;
      }
      if (typeof v === 'number') {
        // Número IGUAL ao telefone do contato (ex.: `{ numero: 5548999990000 }`): mascara. Outros números (ids) nunca mudam.
        const mascara = formasNumericas.size > 0 && Number.isSafeInteger(v) && formasNumericas.has(String(v));
        if (mascara) mudou = true;
        definir(destino, pos, mascara ? MARCA_TELEFONE : v);
        continue;
      }
      if (v === null || typeof v !== 'object') {
        definir(destino, pos, v);
        continue;
      }
      nos++;
      if (prof >= PROFUNDIDADE_MAXIMA || nos > NOS_MAXIMOS || caminho.has(v)) {
        definir(destino, pos, MARCA_PROFUNDO);
        mudou = true;
        continue;
      }
      caminho.add(v);
      pilha.push({ sair: v });
      if (Array.isArray(v)) {
        const filho: unknown[] = new Array<unknown>(v.length).fill(null);
        definir(destino, pos, filho);
        for (let idx = v.length - 1; idx >= 0; idx--) pilha.push({ destino: filho, pos: idx, v: v[idx], prof: prof + 1 });
        continue;
      }
      const obj = v as Record<string, unknown>;
      const parDeTelefone = CAMPOS_NOME.some((c) => {
        const nome = obj[c];
        return typeof nome === 'string' && ehChaveDeTelefone(nome);
      });
      const filhoObj: Record<string, unknown> = {};
      definir(destino, pos, filhoObj);
      const tarefas: Tarefa[] = [];
      for (const [k, x] of Object.entries(obj)) {
        if (ehChaveDeTelefone(k)) {
          mudou = true;
          continue;
        }
        const chave = texto(k);
        if (chave !== k) mudou = true;
        if (parDeTelefone && CAMPOS_VALOR.includes(k)) {
          definir(filhoObj, chave, MARCA_TELEFONE);
          mudou = true;
        } else {
          definir(filhoObj, chave, null); // reserva a posição (ordem das chaves)
          tarefas.push({ destino: filhoObj, pos: chave, v: x, prof: prof + 1 });
        }
      }
      for (let idx = tarefas.length - 1; idx >= 0; idx--) pilha.push(tarefas[idx] as Tarefa);
    }
    return { valor: saida[0], mudou };
  };

  const valor = (v: unknown): unknown => {
    if (typeof v === 'string') return textoDeJson(v, 0) ?? texto(v);
    return limpar(v, 0).valor;
  };

  return { texto, valor };
}
