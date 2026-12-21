import { createHash } from 'node:crypto';
import { CATALOGO_CONDUTA } from '../../../../compartilhado/domain/regras-conduta';

// Checagem de conflito entre as regras na publicação (DEV-364, docs/especificacoes/dev-364-checagem-conflito.md). Parte pura: monta a entrada
// com códigos curtos por item, calcula a assinatura e valida a resposta da IA. Nada aqui chama rede, banco ou relógio.

export type ListaChecagem = 'regras.conduta' | 'regras.cliente' | 'regras.temasEvitar' | 'regras.informacoesMencionar' | 'regras.protegidas';

/** Motivos de a checagem não rodar (seção 4.6). `DESLIGADA`: interruptor `CHECAGEM_CONFLITO_ATIVA` desligado. */
export type MotivoNaoRodou = 'DESLIGADA' | 'SEM_CHAVE' | 'CHAVE_RECUSADA' | 'TEMPO_ESGOTADO' | 'ERRO_PROVEDOR' | 'RESPOSTA_INVALIDA';

export class ErroChecagem extends Error {
  constructor(readonly motivo: MotivoNaoRodou) {
    super(motivo);
    this.name = 'ErroChecagem';
  }
}

export interface ItemEntrada {
  codigo: string;
  lista: ListaChecagem;
  /** Posição original na lista do cliente (item em branco não tem código, mas conta na posição). */
  indice?: number;
  /** Id da regra de conduta ou da regra da Upp. */
  id?: string;
  texto: string;
}

export interface EntradaChecagem {
  itens: ItemEntrada[];
}

export interface ItemDoConflito {
  lista: ListaChecagem;
  indice?: number;
  id?: string;
}

export interface ConflitoChecado {
  frase: string;
  itens: ItemDoConflito[];
}

export interface RespostaChecada {
  conflitos: ConflitoChecado[];
}

interface RegrasDoCliente {
  conduta?: readonly string[];
  cliente?: readonly string[];
  temasEvitar?: readonly string[];
  informacoesMencionar?: readonly string[];
}

const LISTAS_DO_CLIENTE: ReadonlyArray<{ prefixo: string; lista: ListaChecagem; chave: 'cliente' | 'temasEvitar' | 'informacoesMencionar' }> = [
  { prefixo: 'o', lista: 'regras.cliente', chave: 'cliente' },
  { prefixo: 't', lista: 'regras.temasEvitar', chave: 'temasEvitar' },
  { prefixo: 'm', lista: 'regras.informacoesMencionar', chave: 'informacoesMencionar' },
];

/** Nome de cada lista na tela e no 409 (os mesmos do editor). `regras.protegidas` é PROPOSTA: texto novo. */
export const ROTULO_LISTA: Record<ListaChecagem, string> = {
  'regras.conduta': 'Regras de conduta',
  'regras.cliente': 'Outras regras ou restrições',
  'regras.temasEvitar': 'Temas a evitar',
  'regras.informacoesMencionar': 'Sempre mencionar',
  'regras.protegidas': 'Regra já implementada',
};

const MAX_CONFLITOS = 10;
const MAX_FRASE = 300;
/** Acima disso a frase crua é tratada como resposta fora do esquema (o corte em 300 vale para o que cabe). */
const MAX_FRASE_CRUA = 2000;

/**
 * Entrada da checagem: conduta ligada (texto do catálogo), as três listas do cliente (sem item em branco) e as regras da Upp que o cliente
 * vê. `null` = dispensada: sem item do cliente não há o que conflitar, e a IA não é chamada.
 */
export function montarEntrada(regras: RegrasDoCliente, regrasUpp: ReadonlyArray<{ id: string; texto: string }>): EntradaChecagem | null {
  const itens: ItemEntrada[] = [];
  let doCliente = 0;
  (regras.conduta ?? []).forEach((id, n) => {
    const regra = CATALOGO_CONDUTA.find((r) => r.id === id);
    if (regra) itens.push({ codigo: `c${n + 1}`, lista: 'regras.conduta', id, texto: regra.texto });
  });
  for (const { prefixo, lista, chave } of LISTAS_DO_CLIENTE) {
    let n = 0;
    (regras[chave] ?? []).forEach((bruto, indice) => {
      const texto = typeof bruto === 'string' ? bruto.trim() : '';
      if (!texto) return;
      n += 1;
      doCliente += 1;
      itens.push({ codigo: `${prefixo}${n}`, lista, indice, texto });
    });
  }
  if (doCliente === 0) return null;
  regrasUpp.forEach((r, n) => itens.push({ codigo: `u${n + 1}`, lista: 'regras.protegidas', id: r.id, texto: r.texto.trim() }));
  return { itens };
}

/** sha256 da entrada, da versão da instrução e do modelo: a mesma entrada com o mesmo texto de instrução e modelo dá a mesma assinatura. */
export function assinaturaDaEntrada(entrada: EntradaChecagem, versaoInstrucao: number, modelo: string): string {
  const corpo = JSON.stringify({ v: versaoInstrucao, m: modelo, i: entrada.itens.map((i) => [i.codigo, i.lista, i.indice ?? null, i.id ?? null, i.texto]) });
  return createHash('sha256').update(corpo).digest('hex');
}

/** Sem acento, caixa, pontuação e espaço repetido. Usado pelo adaptador de demonstração para achar o mesmo texto em dois lugares. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Frase da IA vira texto puro de até 300 caracteres: sem delimitador, etiqueta, marcação ou aspas de código. A tela a mostra como texto. */
export function limparFrase(bruta: string): string {
  return bruta
    .replace(/<<<|>>>/g, '')
    .replace(/<\/?[a-zA-Z][^<>]*>/g, '')
    .replace(/[<>*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_FRASE)
    .trim();
}

const invalida = (): never => {
  throw new ErroChecagem('RESPOSTA_INVALIDA');
};

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Valida a resposta da IA (seção 5.3): só `{ conflitos: [{ frase, itens: [codigo] }] }`, até 10 conflitos, sem chave extra. Traduz os códigos em
 * lista e posição. Código desconhecido sai; conflito que fica sem item do cliente (só conduta e regra da Upp) sai. Fora do esquema: RESPOSTA_INVALIDA.
 */
export function validarResposta(resposta: unknown, entrada: EntradaChecagem): RespostaChecada {
  if (!ehObjeto(resposta)) return invalida();
  if (Object.keys(resposta).some((k) => k !== 'conflitos')) return invalida();
  const brutos = resposta.conflitos;
  if (!Array.isArray(brutos) || brutos.length > MAX_CONFLITOS) return invalida();
  const porCodigo = new Map(entrada.itens.map((i) => [i.codigo, i]));
  const conflitos: ConflitoChecado[] = [];
  for (const bruto of brutos) {
    if (!ehObjeto(bruto)) return invalida();
    if (Object.keys(bruto).some((k) => k !== 'frase' && k !== 'itens')) return invalida();
    const { frase: fraseBruta, itens: codigos } = bruto;
    if (typeof fraseBruta !== 'string' || fraseBruta.length > MAX_FRASE_CRUA) return invalida();
    if (!Array.isArray(codigos) || codigos.length === 0 || codigos.some((c) => typeof c !== 'string')) return invalida();
    const frase = limparFrase(fraseBruta);
    if (!frase) return invalida();
    const vistos = new Set<string>();
    const itens: ItemEntrada[] = [];
    for (const codigo of codigos as string[]) {
      const item = porCodigo.get(codigo);
      if (!item || vistos.has(codigo)) continue;
      vistos.add(codigo);
      itens.push(item);
    }
    if (!itens.some((i) => i.lista !== 'regras.conduta' && i.lista !== 'regras.protegidas')) continue;
    conflitos.push({ frase, itens: itens.map((i) => (i.indice !== undefined ? { lista: i.lista, indice: i.indice } : { lista: i.lista, id: i.id })) });
  }
  return { conflitos };
}
