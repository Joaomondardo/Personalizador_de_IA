import { describe, expect, it } from 'vitest';
import { extrairTextoRtf } from '../domain/extracao-rtf';
import { extrairTextoSvg } from '../domain/extracao-svg';

describe('extrairTextoRtf', () => {
  it('tira fontes, cores e formatação e mantém parágrafos e acentos', () => {
    const rtf = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}{\colortbl;\red255\green0\blue0;}\pard\b Pol\'edtica\b0  de troca\par Prazo: 7 dias \u233?\par}`;
    expect(extrairTextoRtf(rtf)).toBe('Política de troca\nPrazo: 7 dias é');
  });
  it('ignora destinos \\* e imagens e trata chaves escapadas', () => {
    const rtf = String.raw`{\rtf1{\*\generator Word;}{\pict\wmetafile8 0102abcd}texto \{ok\}}`;
    expect(extrairTextoRtf(rtf)).toBe('texto {ok}');
  });
  it('recusa aninhamento absurdo em vez de estourar a pilha ou a memória', () => {
    expect(() => extrairTextoRtf(`{\\rtf1${'{'.repeat(50000)}oi${'}'.repeat(50000)}}`)).toThrow(/aninhados demais/);
  });
  it('aninhamento normal passa', () => {
    expect(extrairTextoRtf(`{\\rtf1${'{'.repeat(50)}oi${'}'.repeat(50)}}`)).toBe('oi');
  });
});

describe('extrairTextoSvg', () => {
  it('pega título, descrição e textos, decodifica entidades e ignora script', () => {
    const svg = `<svg><title>Mapa &amp; rotas</title><script>alert('x')</script><text x="1">Loja <tspan>Centro</tspan></text><!-- <text>oculto</text> --></svg>`;
    expect(extrairTextoSvg(svg)).toBe('Mapa & rotas\nLoja Centro');
  });
  it('não resolve entidades externas', () => {
    const svg = `<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg><text>&x;</text></svg>`;
    expect(extrairTextoSvg(svg)).toBe('');
  });
});
