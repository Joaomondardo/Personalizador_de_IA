import { createDecipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cifrar, decifrar, ultimosQuatro } from '../infrastructure/cifra';

const CHAVE = randomBytes(32).toString('base64');

describe('cifra AES-256-GCM (formato v1 do contrato)', () => {
  it('ida e volta', () => {
    const cifrado = cifrar('sk-minha-chave-secreta-1234', CHAVE);
    expect(decifrar(cifrado, CHAVE)).toBe('sk-minha-chave-secreta-1234');
  });

  it('segue v1:<iv 12 bytes>:<tag 16 bytes>:<cifrado>, tudo em base64', () => {
    const [versao, iv, tag, dados, resto] = cifrar('abc', CHAVE).split(':');
    expect(versao).toBe('v1');
    expect(resto).toBeUndefined();
    expect(Buffer.from(iv!, 'base64')).toHaveLength(12);
    expect(Buffer.from(tag!, 'base64')).toHaveLength(16);
    expect(Buffer.from(dados!, 'base64').length).toBeGreaterThan(0);
  });

  it('é decifrável por quem só conhece o contrato (como o motor Python)', () => {
    const [, iv, tag, dados] = cifrar('texto do motor', CHAVE).split(':');
    const d = createDecipheriv('aes-256-gcm', Buffer.from(CHAVE, 'base64'), Buffer.from(iv!, 'base64'));
    d.setAuthTag(Buffer.from(tag!, 'base64'));
    expect(Buffer.concat([d.update(Buffer.from(dados!, 'base64')), d.final()]).toString('utf8')).toBe('texto do motor');
  });

  it('usa IV novo a cada chamada', () => {
    expect(cifrar('igual', CHAVE)).not.toBe(cifrar('igual', CHAVE));
  });

  it('recusa adulteração, chave errada e formato inválido', () => {
    const cifrado = cifrar('x', CHAVE);
    const partes = cifrado.split(':');
    partes[3] = Buffer.from('adulterado').toString('base64');
    expect(() => decifrar(partes.join(':'), CHAVE)).toThrow();
    expect(() => decifrar(cifrado, randomBytes(32).toString('base64'))).toThrow();
    expect(() => decifrar('v2:a:b:c', CHAVE)).toThrow(/Formato/);
    expect(() => cifrar('x', Buffer.from('curta').toString('base64'))).toThrow(/32 bytes/);
  });

  it('mostra só os 4 finais', () => {
    expect(ultimosQuatro('sk-abcdef123456')).toBe('3456');
  });
});
