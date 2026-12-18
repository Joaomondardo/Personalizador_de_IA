import { describe, expect, it } from 'vitest';
import { dividirEmTrechos, normalizarTexto, TRECHO_ALVO, TRECHO_SOBREPOSICAO } from '../domain/divisor-trechos';
import { embeddingDemo, tokenizar } from '../infrastructure/embeddings/embedding-demo';

const cosseno = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
/** Piso do motor para demo-hash-v1 (contrato/README.md, seção 2). */
const PISO = 0.2;

const MANUAL = `A loja funciona de segunda a sexta, das 9h às 18h, e aos sábados, das 9h às 13h. Não abrimos aos domingos nem em feriados nacionais. Para atendimento fora desse horário, deixe sua mensagem e retornamos no próximo dia útil.

O prazo de entrega depende da região. Para capitais, o prazo médio é de três a cinco dias úteis. Para o interior, o prazo pode chegar a dez dias úteis. O frete grátis vale para compras acima de duzentos reais em todo o território nacional, exceto ilhas e áreas de risco.

As trocas podem ser solicitadas em até trinta dias após o recebimento do produto, desde que a embalagem original esteja preservada e o produto não tenha sinais de uso. A devolução do valor é feita pela mesma forma de pagamento utilizada na compra, em até dez dias úteis após a aprovação da troca pelo nosso time de suporte.

Aceitamos cartão de crédito em até doze vezes, boleto bancário com desconto de cinco por cento e Pix com aprovação imediata. Pagamentos por boleto têm prazo de vencimento de três dias corridos.`;

describe('divisor de trechos', () => {
  it('texto vazio ou só espaços não gera trechos; texto curto vira um trecho', () => {
    expect(dividirEmTrechos('')).toEqual([]);
    expect(dividirEmTrechos('  \n\n \t ')).toEqual([]);
    expect(dividirEmTrechos('Olá, mundo.')).toEqual(['Olá, mundo.']);
  });

  it('respeita o alvo, corta em fim de frase e nada se perde', () => {
    const trechos = dividirEmTrechos(MANUAL);
    expect(trechos.length).toBeGreaterThan(3);
    for (const t of trechos) expect(t.length).toBeLessThanOrEqual(TRECHO_ALVO);
    // Todo trecho, exceto o último, termina em fim de frase (o texto de teste tem frases curtas).
    for (const t of trechos.slice(0, -1)) expect(t).toMatch(/[.!?]$/);
    // Cada frase do original aparece em algum trecho.
    for (const frase of normalizarTexto(MANUAL).split(/(?<=[.!?])\s+/)) {
      expect(trechos.some((t) => t.includes(frase.replace(/\n/g, ' ')))).toBe(true);
    }
  });

  it('trechos vizinhos se sobrepõem em até a sobreposição configurada', () => {
    const trechos = dividirEmTrechos(MANUAL);
    let comSobreposicao = 0;
    for (let i = 1; i < trechos.length; i++) {
      const anterior = trechos[i - 1]!;
      const frases = anterior.split(/(?<=[.!?])\s+/);
      const ultima = frases[frases.length - 1]!;
      if (trechos[i]!.startsWith(ultima) && ultima.length <= TRECHO_SOBREPOSICAO) comSobreposicao++;
    }
    expect(comSobreposicao).toBeGreaterThan(0);
  });

  it('sem pontuação, quebra em palavras e nunca passa do alvo', () => {
    const texto = Array.from({ length: 400 }, (_, i) => `palavra${i}`).join(' ');
    const trechos = dividirEmTrechos(texto);
    expect(trechos.length).toBeGreaterThan(5);
    expect(trechos.every((t) => t.length <= TRECHO_ALVO)).toBe(true);
    expect(dividirEmTrechos('x'.repeat(1000)).every((t) => t.length <= TRECHO_ALVO)).toBe(true);
  });

  it('é determinístico', () => {
    expect(dividirEmTrechos(MANUAL)).toEqual(dividirEmTrechos(MANUAL));
  });
});

describe('trechos curtos e o piso de similaridade 0,2 (demo-hash-v1)', () => {
  const melhor = (pergunta: string, trechos: string[]) => {
    const q = embeddingDemo(pergunta);
    const sims = trechos.map((t) => cosseno(q, embeddingDemo(t)));
    const max = Math.max(...sims);
    return { max, indice: sims.indexOf(max) };
  };

  it.each([
    ['prazo entrega', 'O prazo de entrega depende da região'],
    ['boleto vencimento', 'Pagamentos por boleto têm prazo de vencimento'],
    ['trocas embalagem original', 'As trocas podem ser solicitadas'],
    ['domingos feriados', 'Não abrimos aos domingos'],
  ])('a pergunta de 2 a 3 palavras "%s" recupera o trecho certo acima do piso', (pergunta, trecho) => {
    const trechos = dividirEmTrechos(MANUAL);
    const { max, indice } = melhor(pergunta, trechos);
    expect(trechos[indice]).toContain(trecho);
    expect(max).toBeGreaterThan(PISO);
    expect(tokenizar(pergunta).length).toBeGreaterThanOrEqual(2);
  });

  it('trechos menores deixam mais folga que os de ~450 caracteres, que ficam perto do piso (palavras no mesmo trecho)', () => {
    const curtos = dividirEmTrechos(MANUAL);
    const longos = dividirEmTrechos(MANUAL, { alvo: 450, sobreposicao: 80 });
    const medias = (trechos: string[]) =>
      ['prazo entrega', 'boleto vencimento', 'domingos feriados'].map((p) => melhor(p, trechos).max).reduce((a, b) => a + b, 0) / 3;
    expect(medias(curtos)).toBeGreaterThan(medias(longos));
    // Com o alvo adotado, as três perguntas ficam acima do piso com folga de ao menos 20%.
    for (const p of ['prazo entrega', 'boleto vencimento', 'domingos feriados']) expect(melhor(p, curtos).max).toBeGreaterThan(PISO * 1.2);
  });
});
