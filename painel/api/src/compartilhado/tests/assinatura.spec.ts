import { describe, expect, it } from 'vitest';
import { tamanhoEmCodePoints, nomeQueAssina, assinarTexto, limparNome, TAMANHO_MAXIMO_NOME_ASSINATURA } from '../domain/assinatura';

describe('limparNome', () => {
  it('mantém um nome comum e aceita acentos', () => {
    expect(limparNome('Beatriz')).toBe('Beatriz');
    expect(limparNome('  Zé  da   Silva ')).toBe('Zé da Silva');
  });

  it('remove *, _, ~ e crase: o nome não quebra nem abre formatação', () => {
    expect(limparNome('*Bea_tri~z`')).toBe('Beatriz');
    expect(limparNome('**_~`')).toBe('');
  });

  it('quebras de linha e caracteres de controle não injetam texto na mensagem', () => {
    expect(limparNome('Bea\ntriz\r\nOutro')).toBe('Bea triz Outro');
    expect(limparNome('Ana\u0000\u0007\u001b[31m')).toBe('Ana [31m');
    expect(limparNome('Ana Pedro ')).toBe('Ana Pedro');
    expect(limparNome('A​n‮a﻿')).toBe('Ana');
  });

  it('limita ao tamanho máximo do nome (120, não 20) e ignora o que não é texto', () => {
    expect(limparNome('x'.repeat(200))).toHaveLength(TAMANHO_MAXIMO_NOME_ASSINATURA);
    expect(limparNome('Nome de agente com bem mais de vinte caracteres')).toBe('Nome de agente com bem mais de vinte caracteres');
    expect(limparNome(undefined)).toBe('');
    expect(limparNome(42)).toBe('');
  });
});

describe('nomeQueAssina e assinarTexto', () => {
  it('só assina com assinar === true e nome utilizável', () => {
    expect(nomeQueAssina({ nome: 'Beatriz', assinar: true })).toBe('Beatriz');
    expect(nomeQueAssina({ nome: 'Beatriz', assinar: false })).toBeNull();
    expect(nomeQueAssina({ nome: 'Beatriz' })).toBeNull();
    expect(nomeQueAssina({ nome: ' ** ', assinar: true })).toBeNull();
    expect(nomeQueAssina(undefined)).toBeNull();
  });

  it('formato *Nome:* + quebra de linha + texto; sem nome ou sem texto, devolve o texto', () => {
    expect(assinarTexto('Olá!', 'Beatriz')).toBe('*Beatriz:*\nOlá!');
    expect(assinarTexto('Olá!', null)).toBe('Olá!');
    expect(assinarTexto('  ', 'Beatriz')).toBe('  ');
  });
});

describe('limparNome: code points e invisíveis', () => {
  it('corta por code points: nunca deixa surrogate solto', () => {
    const r = limparNome('😀'.repeat(TAMANHO_MAXIMO_NOME_ASSINATURA + 5));
    expect(Array.from(r)).toHaveLength(TAMANHO_MAXIMO_NOME_ASSINATURA);
    expect(r).toBe('😀'.repeat(TAMANHO_MAXIMO_NOME_ASSINATURA));
    expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(r)).toBe(false);
  });

  it('remove formatadores e preenchimentos invisíveis (Cf, U+3164, U+00AD, U+180E)', () => {
    expect(limparNome('A\u00adn\u180ea\u3164\u2066\u200b')).toBe('Ana');
    expect(limparNome('\u3164\u3164')).toBe('');
  });

  it('preserva ZWJ entre emojis, remove ZWJ solto e o que fica pendurado no corte', () => {
    const familia = '👨\u200d👩\u200d👧';
    expect(limparNome(`Ana ${familia}`)).toBe(`Ana ${familia}`);
    expect(limparNome('A\u200dna\u200d')).toBe('Ana');
    const cortado = limparNome(`${'a'.repeat(TAMANHO_MAXIMO_NOME_ASSINATURA - 1)}👨\u200d👩`);
    expect(cortado.endsWith('\u200d')).toBe(false);
    expect(Array.from(cortado).length).toBeLessThanOrEqual(TAMANHO_MAXIMO_NOME_ASSINATURA);
  });

  it('tamanhoEmCodePoints conta emoji como 1', () => {
    expect(tamanhoEmCodePoints('😀😀a')).toBe(3);
  });
});

describe('assinarTexto: guarda contra assinatura imitada', () => {
  it('não assina de novo se o texto já começa com o prefixo', () => {
    expect(assinarTexto('*Beatriz:*\nOlá!', 'Beatriz')).toBe('*Beatriz:*\nOlá!');
    expect(assinarTexto('  *beatriz:* Olá!', 'Beatriz')).toBe('  *beatriz:* Olá!');
    expect(assinarTexto('Olá, *Beatriz:* aqui', 'Beatriz')).toBe('*Beatriz:*\nOlá, *Beatriz:* aqui');
  });
});
