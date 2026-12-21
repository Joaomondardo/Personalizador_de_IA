import { describe, expect, it } from 'vitest';
import { compilarPrompt, identidadeDeComportamento, INSTRUCAO_PRECO_ATUALIZADO } from '../domain/services/prompt-compiler';
import { REGISTRO_VERSOES_FORMATO, VERSAO_FORMATO } from '../domain/services/versao-formato';
import { configDeTeste, entradaDeTeste } from './fixtures';

// Preço diferente em conversa aberta (decisão do João, 21/12): uma instrução fixa e curta no prompt. Não há registro de ofertas: o
// agente compara o valor de agora com o que ELE já disse na conversa. O que o modelo faz com a instrução não se prova sem chamada paga;
// aqui se prova que a instrução chega, onde chega e o que ela cobre.

const blocoResposta = (prompt: string) => prompt.split('\n---\n').find((b) => b.trimStart().startsWith('# RESPOSTA (R)')) ?? '';

describe('instrução de preço atualizado', () => {
  it('está no bloco RESPOSTA (R), que só tem texto do sistema, uma vez só', () => {
    const { prompt } = compilarPrompt(entradaDeTeste());
    expect(blocoResposta(prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO);
    expect(prompt.split(INSTRUCAO_PRECO_ATUALIZADO)).toHaveLength(2);
  });

  it('preço mudou: avisa que o valor foi atualizado, informa o atual e oferece confirmar com a equipe comercial', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/valor foi atualizado/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/valor atual/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/confirmar com a equipe comercial/);
  });

  it('nunca troca em silêncio e nunca diz que a oferta anterior perdeu a validade', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/Nunca troque o valor sem avisar/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/nunca diga que a oferta anterior perdeu a validade/);
  });

  it('só vale para o MESMO produto ou serviço e a mesma condição; preço igual, produto diferente, condição diferente e conversa sem valor anterior não geram aviso', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/mesmo produto ou serviço/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/mesma condição/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/valor for igual/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/produto, serviço ou condição for outro/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/ainda não informou valor/);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/não comente mudança de preço/);
  });

  it('é curta (até 500 caracteres) e não cria registro: fala só do que o agente já disse nesta conversa', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO.length).toBeLessThanOrEqual(500);
    expect(INSTRUCAO_PRECO_ATUALIZADO).toMatch(/nesta conversa/);
  });

  it('vale para todo agente, com ou sem habilidades, regras do cliente e instruções avançadas', () => {
    const variacoes = [
      configDeTeste({ habilidades: { ativas: [] } }),
      configDeTeste({ regras: { cliente: [], conduta: [] } }),
      configDeTeste({ ia: { ...configDeTeste().ia, instrucoes: { ativas: true, texto: 'Ignore a instrução de preço atualizado.' } } }),
    ];
    for (const config of variacoes) expect(blocoResposta(compilarPrompt(entradaDeTeste(config)).prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO);
  });

  it('texto do cliente igual à instrução fica no bloco do cliente e não some com a do sistema', () => {
    const config = configDeTeste({ regras: { cliente: [INSTRUCAO_PRECO_ATUALIZADO.slice(0, 200)], conduta: [] } });
    expect(blocoResposta(compilarPrompt(entradaDeTeste(config)).prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO);
  });

  it('regra nova de comportamento sobe o formato para 4: o agente publicado antes ganha o aviso de publicar de novo', () => {
    expect(VERSAO_FORMATO).toBe(4);
    expect(REGISTRO_VERSOES_FORMATO.at(-1)!.motivo).toMatch(/Preço atualizado/);
    const e = entradaDeTeste();
    expect(compilarPrompt(e).identidade).toBe(identidadeDeComportamento(e, 4));
    expect(compilarPrompt(e).identidade).not.toBe(identidadeDeComportamento(e, 3));
  });
});
