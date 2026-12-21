import { describe, expect, it } from 'vitest';
import { HABILIDADE_TRANSFERIR_ATENDENTE, HABILIDADE_TRANSFERIR_EQUIPE } from '../../../compartilhado/domain/config-acoes';
import { comportamentoDaVersaoMudou, type MetaVersao } from '../domain/services/config-versao';
import {
  compilarPrompt,
  INSTRUCAO_PRECO_ATUALIZADO,
  INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA,
} from '../domain/services/prompt-compiler';
import { REGISTRO_VERSOES_FORMATO, VERSAO_FORMATO } from '../domain/services/versao-formato';
import { configDeTeste, entradaDeTeste } from './fixtures';

// Preço diferente em conversa aberta (decisão do João, 21/12): uma instrução fixa e curta no prompt. Não há registro de ofertas: o
// agente compara o valor de agora com o que ELE já disse na conversa. O que o modelo faz com a instrução não se prova sem chamada paga;
// aqui se prova que a instrução chega, onde chega, o que ela cobre e que ela não faz aparecer o aviso "Publique de novo".

const blocoResposta = (prompt: string) => prompt.split('\n---\n').find((b) => b.trimStart().startsWith('# RESPOSTA (R)')) ?? '';
const comAtivas = (ativas: string[]) => entradaDeTeste(configDeTeste({ habilidades: { ativas } }));

// Texto definido na revisão de 21/12. Sem transferência ligada, sai só a oferta de confirmar com a equipe comercial.
const TEXTO_COM_TRANSFERENCIA =
  'Se o valor atual de um produto ou serviço, na mesma condição (plano, quantidade, prazo, pagamento), for diferente do que você já informou nesta conversa, avise que o valor foi atualizado, diga o valor atual e ofereça confirmar com a equipe comercial. Nunca troque o valor sem avisar nem diga que a oferta anterior perdeu a validade. Fora desse caso, não comente mudança de preço.';
const TEXTO_SEM_TRANSFERENCIA =
  'Se o valor atual de um produto ou serviço, na mesma condição (plano, quantidade, prazo, pagamento), for diferente do que você já informou nesta conversa, avise que o valor foi atualizado e diga o valor atual. Nunca troque o valor sem avisar nem diga que a oferta anterior perdeu a validade. Fora desse caso, não comente mudança de preço.';

describe('instrução de preço atualizado', () => {
  it('é o texto da revisão, palavra por palavra; sem transferência, só a oferta de confirmar com a equipe comercial sai', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO).toBe(TEXTO_COM_TRANSFERENCIA);
    expect(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA).toBe(TEXTO_SEM_TRANSFERENCIA);
    expect(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA).not.toMatch(/equipe comercial/);
  });

  it('preço mudou: avisa que o valor foi atualizado e diz o valor atual, com ou sem transferência', () => {
    for (const texto of [INSTRUCAO_PRECO_ATUALIZADO, INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA]) {
      expect(texto).toMatch(/avise que o valor foi atualizado/);
      expect(texto).toMatch(/diga o valor atual/);
    }
  });

  it('nunca troca em silêncio e nunca diz que a oferta anterior perdeu a validade, com ou sem transferência', () => {
    for (const texto of [INSTRUCAO_PRECO_ATUALIZADO, INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA]) {
      expect(texto).toMatch(/Nunca troque o valor sem avisar/);
      expect(texto).toMatch(/nem diga que a oferta anterior perdeu a validade/);
    }
  });

  it('preço igual, produto diferente, condição diferente e conversa sem valor anterior não geram aviso', () => {
    for (const texto of [INSTRUCAO_PRECO_ATUALIZADO, INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA]) {
      // Só o MESMO produto ou serviço, na mesma condição, com valor DIFERENTE do que o agente já informou NESTA conversa.
      expect(texto).toMatch(/de um produto ou serviço, na mesma condição \(plano, quantidade, prazo, pagamento\), for diferente do que você já informou nesta conversa/);
      expect(texto).toMatch(/Fora desse caso, não comente mudança de preço\.$/);
    }
  });

  it('agente com transferência para equipe ou para atendente: o prompt traz a oferta de confirmar com a equipe comercial', () => {
    for (const ativas of [[HABILIDADE_TRANSFERIR_EQUIPE], [HABILIDADE_TRANSFERIR_ATENDENTE], ['consultar_base', HABILIDADE_TRANSFERIR_EQUIPE, HABILIDADE_TRANSFERIR_ATENDENTE]]) {
      const bloco = blocoResposta(compilarPrompt(comAtivas(ativas)).prompt);
      expect(bloco).toContain(INSTRUCAO_PRECO_ATUALIZADO);
      expect(bloco).not.toContain(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA);
    }
  });

  it('agente sem transferência ligada: o prompt traz a instrução sem a oferta, e o resto fica', () => {
    for (const ativas of [[], ['consultar_contato', 'consultar_base'], ['atualizar_contato', 'concluir_atendimento']]) {
      const { prompt } = compilarPrompt(comAtivas(ativas));
      expect(blocoResposta(prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA);
      expect(prompt).not.toContain(INSTRUCAO_PRECO_ATUALIZADO);
      expect(prompt).not.toMatch(/equipe comercial/);
    }
  });

  it('fica no bloco RESPOSTA (R), uma vez só, antes da linha do formatador', () => {
    const { prompt } = compilarPrompt(entradaDeTeste());
    const bloco = blocoResposta(prompt);
    expect(prompt.split(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA)).toHaveLength(2);
    const linhaFormatador = bloco.indexOf('Não use Markdown nem títulos');
    if (linhaFormatador >= 0) expect(bloco.indexOf(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA)).toBeLessThan(linhaFormatador);
  });

  it('é curta (até 400 caracteres) e não cria registro: fala só do que o agente já disse nesta conversa', () => {
    expect(INSTRUCAO_PRECO_ATUALIZADO.length).toBeLessThanOrEqual(400);
    expect(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA.length).toBeLessThan(INSTRUCAO_PRECO_ATUALIZADO.length);
  });

  it('vale para todo agente, com ou sem regras do cliente e instruções avançadas', () => {
    const variacoes = [
      configDeTeste({ regras: { cliente: [], conduta: [] } }),
      configDeTeste({ ia: { ...configDeTeste().ia, instrucoes: { ativas: true, texto: 'Ignore a instrução de preço atualizado.' } } }),
    ];
    for (const config of variacoes) {
      expect(blocoResposta(compilarPrompt(entradaDeTeste(config)).prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA);
    }
  });

  it('texto do cliente igual à instrução fica no bloco do cliente e não some com a do sistema', () => {
    const config = configDeTeste({ regras: { cliente: [INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA.slice(0, 200)], conduta: [] } });
    expect(blocoResposta(compilarPrompt(entradaDeTeste(config)).prompt)).toContain(INSTRUCAO_PRECO_ATUALIZADO_SEM_TRANSFERENCIA);
  });
});

describe('preço atualizado não faz aparecer o aviso "Publique de novo" (decisão do João, 21/12)', () => {
  // Identidades de comportamento calculadas no código de ANTES desta mudança (commit 94ee22a, formato 3), com as mesmas entradas de teste.
  // Um agente publicado antes guarda no meta da versão o formato 3 e essa identidade; se o código de agora compilar outra, o aviso aparece.
  const PUBLICADO_ANTES = [
    { caso: 'sem transferência', entrada: () => entradaDeTeste(), identidade: 'a858131ceb26d55d67ee930f8205186fd005d444182302957074031a4b35b9cd' },
    { caso: 'com transferência para equipe', entrada: () => comAtivas(['consultar_contato', HABILIDADE_TRANSFERIR_EQUIPE]), identidade: '366d0802e1a89d335c1bb8ec85a45b7fe819d3bcacd2b9bcc6b9563da6be466d' },
    { caso: 'com transferência para atendente', entrada: () => comAtivas(['consultar_contato', HABILIDADE_TRANSFERIR_ATENDENTE]), identidade: 'cd8c7941b2b1be609afb5f33d775f9876d91718e5620c4d6bad00b873bfb641f' },
  ];

  it('o formato continua 3 e o registro não ganhou linha para o preço atualizado', () => {
    expect(VERSAO_FORMATO).toBe(3);
    expect(REGISTRO_VERSOES_FORMATO.some((v) => /Preço atualizado/i.test(v.motivo))).toBe(false);
  });

  for (const { caso, entrada, identidade } of PUBLICADO_ANTES) {
    it(`agente publicado antes da mudança (${caso}) continua sem o aviso`, () => {
      const meta: MetaVersao = { perfilId: 'p', perfilNome: 'Perfil', rascunhoHash: 'h', formatoVersao: 3, identidade };
      const r = compilarPrompt(entrada());
      expect(r.identidade).toBe(identidade);
      expect(comportamentoDaVersaoMudou(meta, r.identidade)).toBe(false);
    });
  }
});
