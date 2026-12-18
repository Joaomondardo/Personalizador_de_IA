import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from './ambiente';

const VERSAO = 'v1';

/**
 * AES-256-GCM no formato do contrato (contrato/README.md, seção 2):
 * `v1:<iv base64 12 bytes>:<tag base64 16 bytes>:<texto cifrado base64>`, sem AAD.
 */
export function cifrar(texto: string, chaveBase64: string): string {
  const chave = lerChave(chaveBase64);
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave, iv);
  const cifrado = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return [VERSAO, iv.toString('base64'), cifra.getAuthTag().toString('base64'), cifrado.toString('base64')].join(':');
}

export function decifrar(valor: string, chaveBase64: string): string {
  const partes = valor.split(':');
  if (partes.length !== 4 || partes[0] !== VERSAO) throw new Error('Formato de credencial cifrada inválido.');
  const [, iv, tag, cifrado] = partes as [string, string, string, string];
  const decifra = createDecipheriv('aes-256-gcm', lerChave(chaveBase64), Buffer.from(iv, 'base64'));
  decifra.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decifra.update(Buffer.from(cifrado, 'base64')), decifra.final()]).toString('utf8');
}

/** Só os quatro últimos caracteres podem ser exibidos (docs/architecture.md, seção 7). */
export function ultimosQuatro(texto: string): string {
  return texto.slice(-4);
}

function lerChave(chaveBase64: string): Buffer {
  const chave = Buffer.from(chaveBase64, 'base64');
  if (chave.length !== 32) throw new Error('CHAVE_CREDENCIAIS precisa ter 32 bytes em base64.');
  return chave;
}

@Injectable()
export class CifraCredenciais {
  constructor(@Inject(AMBIENTE) private readonly ambiente: Ambiente) {}

  cifrar(texto: string): string {
    return cifrar(texto, this.ambiente.CHAVE_CREDENCIAIS);
  }

  decifrar(valor: string): string {
    return decifrar(valor, this.ambiente.CHAVE_CREDENCIAIS);
  }
}
