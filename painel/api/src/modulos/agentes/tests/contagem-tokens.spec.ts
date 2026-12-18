import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { raizRepositorio } from '../../../compartilhado/infrastructure/ambiente';
import { aproximarTokens, CODIFICACAO_DEMONSTRACAO, codificacaoDoModelo, contarTokens, PREFIXOS_CODIFICACAO, type Codificacao } from '../domain/services/contagem-tokens';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';

const contrato = <T>(arquivo: string): T => JSON.parse(readFileSync(join(raizRepositorio(), 'contrato', 'tokens', arquivo), 'utf-8')) as T;
const openai = (id: string) => ({ provedorTipo: 'openai', id });

describe('mapa modelo -> codificação (ADR teto-de-tokens, 3.2)', () => {
  it('o prefixo mais longo vence', () => {
    expect(codificacaoDoModelo('openai', 'gpt-4o')).toBe('o200k_base');
    expect(codificacaoDoModelo('openai', 'gpt-4o-mini')).toBe('o200k_base');
    expect(codificacaoDoModelo('openai', 'gpt-4.1-mini')).toBe('o200k_base');
    expect(codificacaoDoModelo('openai', 'gpt-4')).toBe('cl100k_base');
    expect(codificacaoDoModelo('openai', 'gpt-4-turbo')).toBe('cl100k_base');
    expect(codificacaoDoModelo('openai', 'gpt-3.5-turbo')).toBe('cl100k_base');
    expect(codificacaoDoModelo('openai', 'gpt-5.5')).toBe('o200k_base');
    expect(codificacaoDoModelo('openai', 'o3-mini')).toBe('o200k_base');
    expect(codificacaoDoModelo('openai', 'gpt-oss-20b')).toBe('o200k_base');
  });
  it('ignora maiúsculas e espaços do id', () => {
    expect(codificacaoDoModelo('openai', '  GPT-4O ')).toBe('o200k_base');
  });
  it('modelo ou provedor desconhecido não tem codificação; demonstração usa a padrão', () => {
    expect(codificacaoDoModelo('openai', 'modelo-novo-x')).toBeNull();
    expect(codificacaoDoModelo('outro', 'gpt-4o')).toBeNull();
    expect(codificacaoDoModelo('demonstracao', 'qualquer')).toBe(CODIFICACAO_DEMONSTRACAO);
  });
  it('a constante é igual a contrato/tokens/codificacoes.json', () => {
    const arquivo = contrato<{ prefixos: Array<{ prefixo: string; codificacao: string }>; provedor_demonstracao: string; aproximacao: { caracteres_por_token: number; margem: number } }>('codificacoes.json');
    expect(PREFIXOS_CODIFICACAO.map((p) => ({ prefixo: p.prefixo, codificacao: p.codificacao }))).toEqual(arquivo.prefixos);
    expect(CODIFICACAO_DEMONSTRACAO).toBe(arquivo.provedor_demonstracao);
    expect(aproximarTokens('a'.repeat(400))).toBe(Math.ceil((400 / arquivo.aproximacao.caracteres_por_token) * arquivo.aproximacao.margem));
  });
});

describe('aproximação (modelo desconhecido): ceil(caracteres / 4 × 1,2)', () => {
  it('aplica a margem de 20% e conta pontos de código', () => {
    expect(aproximarTokens('')).toBe(0);
    expect(aproximarTokens('a'.repeat(100))).toBe(30);
    expect(aproximarTokens('abc')).toBe(1);
    expect(aproximarTokens('😀'.repeat(10))).toBe(3); // 10 pontos de código, não 20 unidades UTF-16
  });
  it('modelo desconhecido marca o método como aproximação', () => {
    expect(contarTokens('a'.repeat(100), openai('modelo-novo-x'), {})).toEqual({ tokens: 30, metodo: 'aproximacao' });
  });
  it('codificador ausente ou que lança cai na aproximação, sem exceção', () => {
    expect(contarTokens('a'.repeat(100), openai('gpt-4o'), {})).toEqual({ tokens: 30, metodo: 'aproximacao' });
    const quebrado = { contar: () => { throw new Error('falha'); } };
    expect(contarTokens('a'.repeat(100), openai('gpt-4o'), { o200k_base: quebrado })).toEqual({ tokens: 30, metodo: 'aproximacao' });
  });
  it('com codificador, o método é tokenizador; texto vazio é zero e nem chama o codificador', () => {
    let chamadas = 0;
    const c = { contar: () => ++chamadas };
    expect(contarTokens('oi', openai('gpt-4o'), { o200k_base: c })).toEqual({ tokens: 1, metodo: 'tokenizador' });
    expect(contarTokens('', openai('gpt-4o'), { o200k_base: c })).toEqual({ tokens: 0, metodo: 'tokenizador' });
    expect(chamadas).toBe(1);
  });
});

describe('paridade com o tiktoken (contrato/tokens/vetores.json)', () => {
  const vetores = contrato<{ vetores: Array<{ nome: string; codificacao: Codificacao; texto: string; tokens: number }> }>('vetores.json').vetores;
  const tokenizador = new CodificadorTokensGpt();

  it('o arquivo cobre as duas codificações e os casos exigidos pelo ADR', () => {
    expect(new Set(vetores.map((v) => v.codificacao))).toEqual(new Set(['o200k_base', 'cl100k_base']));
    const nomes = vetores.map((v) => v.nome);
    for (const esperado of ['vazio', 'ascii', 'portugues com acentos', 'emoji e ZWJ', 'CJK', 'quebras CRLF', 'separador U+2028 e NEL', 'espacos Unicode', 'marcadores do prompt', 'JSON de esquema de ferramenta', 'prompt compilado de 12.000 caracteres']) {
      expect(nomes, esperado).toContain(esperado);
    }
  });

  it.each(vetores.map((v) => [`${v.codificacao}: ${v.nome}`, v] as const))('%s: contagem idêntica à do tiktoken', (_nome, v) => {
    const codificador = tokenizador.para(v.codificacao)[v.codificacao];
    expect(codificador).toBeDefined();
    expect(codificador!.contar(v.texto)).toBe(v.tokens);
  });

  it('determinismo: a mesma entrada dá a mesma contagem duas vezes', () => {
    const c = tokenizador.para('o200k_base').o200k_base!;
    const texto = vetores.find((v) => v.nome === 'prompt compilado de 12.000 caracteres')!.texto;
    expect(c.contar(texto)).toBe(c.contar(texto));
  });

  it('codificação nula não carrega nada', () => {
    expect(tokenizador.para(null)).toEqual({});
  });
});

describe('desempenho do codificador (B1 do ADR)', () => {
  it('encode de 20.000 caracteres bem abaixo de 20 ms depois de aquecido', () => {
    const c = new CodificadorTokensGpt().para('o200k_base').o200k_base!;
    const texto = 'Olá, você é um atendente simpático da empresa. Responda com cordialidade! '.repeat(300).slice(0, 20000);
    c.contar(texto);
    const inicio = performance.now();
    for (let i = 0; i < 5; i++) c.contar(texto);
    expect((performance.now() - inicio) / 5).toBeLessThan(20);
  });
});
