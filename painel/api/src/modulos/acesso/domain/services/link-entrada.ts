import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Versão do formato assinado. Entra na string canônica: mudar o formato exige mudar a versão. */
export const VERSAO_LINK = 'v1';
export const VALIDADE_MAXIMA_S = 300;
export const TOLERANCIA_RELOGIO_S = 30;

const PADRAO_NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const PADRAO_SIG = /^[0-9a-f]{64}$/;
// Qualquer caractere de controle (inclui tabulação e quebra de linha) ou o separador da string canônica.
// eslint-disable-next-line no-control-regex
const PROIBIDOS = /[|\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export interface CamposEntrada {
  company: string;
  exp: string;
  nonce: string;
  pessoaId?: string;
  pessoaNome?: string;
}

export function nonceValido(nonce: string): boolean {
  return PADRAO_NONCE.test(nonce);
}

export function sigComFormatoValido(sig: string): boolean {
  return PADRAO_SIG.test(sig);
}

/** `true` se algum campo tem `|` ou caractere de controle (ambiguidade da string canônica). */
export function temCaractereProibido(campos: CamposEntrada): boolean {
  return [campos.company, campos.exp, campos.nonce, campos.pessoaId ?? '', campos.pessoaNome ?? ''].some((c) => PROIBIDOS.test(c));
}

/** `v1|<company em minúsculas>|<exp>|<nonce>|<pessoaId ou vazio>|<pessoaNome ou vazio>`. */
export function stringCanonica(c: CamposEntrada): string {
  return [VERSAO_LINK, c.company.toLowerCase(), c.exp, c.nonce, c.pessoaId ?? '', c.pessoaNome ?? ''].join('|');
}

export function assinar(segredo: string, campos: CamposEntrada): string {
  return createHmac('sha256', segredo).update(stringCanonica(campos), 'utf8').digest('hex');
}

/**
 * Confere a assinatura em tempo constante contra cada segredo aceito (atual e, na rotação, o anterior).
 * Assinatura fora do formato (64 hex minúsculos) é recusada antes do `timingSafeEqual`, que lança se
 * os tamanhos diferem.
 */
export function assinaturaConfere(segredos: readonly string[], campos: CamposEntrada, sig: string): boolean {
  if (!PADRAO_SIG.test(sig)) return false;
  const recebida = Buffer.from(sig, 'hex');
  let confere = false;
  for (const segredo of segredos) {
    const esperada = Buffer.from(assinar(segredo, campos), 'hex');
    if (timingSafeEqual(recebida, esperada)) confere = true;
  }
  return confere;
}

/** `exp` (epoch em segundos) precisa estar no futuro (com tolerância de relógio) e a no máximo 300 s dele. */
export function expiracaoValida(exp: number, agoraMs: number): boolean {
  const agoraS = agoraMs / 1000;
  if (!Number.isSafeInteger(exp)) return false;
  return exp >= agoraS - TOLERANCIA_RELOGIO_S && exp <= agoraS + VALIDADE_MAXIMA_S + TOLERANCIA_RELOGIO_S;
}

export function hashDoNonce(nonce: string): string {
  return createHash('sha256').update(nonce, 'utf8').digest('hex');
}

/** Namespace fixo do produto para derivar o ator (uuid v5) de uma pessoa do UppChannel. */
export const NAMESPACE_ATOR = '8f2c6a0e-3b1d-5e47-9a62-c1d4f7b05a93';

export function uuidV5(namespace: string, nome: string): string {
  const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  const h = createHash('sha1').update(ns).update(nome, 'utf8').digest();
  const b = Buffer.from(h.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = b.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Ator das gravações: uuid v5 de `<tenantId>:<pessoaId>` com pessoa; senão o próprio tenant (ator "conta"). */
export function atorDaEntrada(tenantId: string, pessoaId?: string): string {
  return pessoaId ? uuidV5(NAMESPACE_ATOR, `${tenantId}:${pessoaId}`) : tenantId;
}

/** Texto não confiável para exibição: sem controles, espaços colapsados, no máximo 80 caracteres. */
export function higienizarNome(texto: string | undefined): string {
  if (!texto) return '';
  // eslint-disable-next-line no-control-regex
  return texto.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function rotuloDoAtor(nomeDaConta: string, pessoaNome: string): string {
  return pessoaNome ? `${pessoaNome} via UppChannel` : `Conta ${nomeDaConta}`;
}
