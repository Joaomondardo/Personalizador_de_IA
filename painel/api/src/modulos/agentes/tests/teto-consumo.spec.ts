import { describe, expect, it } from 'vitest';
import { limitesConsumoDoPerfil, LIMITES_CONSUMO_PADRAO, type LimitesConsumo } from '../../../compartilhado/domain/limites-consumo';
import type { ConfigAgente } from '../domain/config-agente';
import { normalizarConfig } from '../domain/config-padrao';
import { configParaHash, hashRascunho } from '../domain/hash';
import { descongelarConfig, congelarConfig, type ConsumoCongelado } from '../domain/services/config-versao';
import { type Codificador } from '../domain/services/contagem-tokens';
import { estimarConsumoPorMensagem, prepararPromptParaContagem, VERSAO_ESTIMADOR } from '../domain/services/estimativa-consumo';
import { compilarPrompt, MARCADOR_DADOS_EMPRESA, MARCADOR_DATA_HORA, MARCADOR_PUBLICO_ALVO } from '../domain/services/prompt-compiler';
import {
  avisoConsumoAcimaDoLimite,
  avisoConsumoAcimaDoMaximo,
  decidirPublicacaoPorConsumo,
  type PoliticaConsumo,
  situacaoDoConsumo,
  tetoDaVersao,
} from '../domain/services/teto-tokens';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';
import { configDeTeste, entradaDeTeste } from './fixtures';

const tokenizador = new CodificadorTokensGpt();
const codificadores = tokenizador.para('o200k_base');
const modelo = { provedorTipo: 'openai', id: 'gpt-5-mini' };
const L: LimitesConsumo = { limitePorMensagem: 5000, maximoAbsoluto: 10_000 };
const ATIVO: PoliticaConsumo = { modo: 'ativo', bloqueioMaximo: false };
const ATIVO_BLOQUEANDO: PoliticaConsumo = { modo: 'ativo', bloqueioMaximo: true };
const SOMBRA: PoliticaConsumo = { modo: 'sombra', bloqueioMaximo: false };

const TODAS = ['consultar_base', 'consultar_contato', 'interpretar_datas', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];
/** Texto fixo e determinístico: os goldens dependem só das constantes e do tokenizador, não do texto do compilador de prompt. */
const texto = (caracteres: number) => 'Atenda com cordialidade, explique os planos e confirme os dados do contato. '.repeat(Math.ceil(caracteres / 70)).slice(0, caracteres);

function estimar(config: ConfigAgente, prompt: string, extra: { temBase?: boolean } = {}) {
  const { execucao } = compilarPrompt(entradaDeTeste(config));
  return estimarConsumoPorMensagem({ config, execucao, prompt, modelo, codificadores, temBaseVinculada: extra.temBase ?? false });
}

const basico = () => configDeTeste({ habilidades: { ativas: [] }, ia: { ...configDeTeste().ia, esforco: null } });
const comAcoes = () => configDeTeste({ habilidades: { ativas: TODAS } });

describe('estimativa por mensagem (ADR teto-de-tokens, seção 4)', () => {
  it('é determinística: duas execuções com a mesma entrada dão o mesmo resultado', () => {
    const prompt = texto(6000);
    expect(estimar(comAcoes(), prompt, { temBase: true })).toEqual(estimar(comAcoes(), prompt, { temBase: true }));
  });

  it('"com ações" é maior que "simples" quando há habilidades de ação, e igual quando não há (critério 4)', () => {
    const prompt = texto(6000);
    const a = estimar(comAcoes(), prompt);
    expect(a.comAcoes.estimativa).toBeGreaterThan(a.simples.estimativa);
    expect(a.comAcoes.voltas).toBeGreaterThan(a.simples.voltas);
    const b = estimar(basico(), prompt);
    expect(b.comAcoes.estimativa).toBe(b.simples.estimativa);
    // Mesmo prompt: o agente com ações custa mais que o sem habilidades.
    expect(a.comAcoes.estimativa).toBeGreaterThan(b.comAcoes.estimativa);
  });

  it('o número de voltas respeita o teto de 10 chamadas do motor', () => {
    expect(estimar(comAcoes(), texto(1000)).comAcoes.voltas).toBe(10);
    expect(estimar(basico(), texto(1000)).simples.voltas).toBe(2);
  });

  it('o detalhamento soma exatamente a estimativa, nas duas leituras', () => {
    for (const config of [basico(), comAcoes()]) {
      const e = estimar(config, texto(8000), { temBase: true });
      for (const leitura of [e.simples, e.comAcoes]) {
        const d = leitura.detalhamento;
        const soma = d.instrucoesDoAgente + d.regrasEInstrucoesDoSistema + d.ferramentas + d.baseDeConhecimento + d.historico + d.mensagemDoContato + d.resposta + d.raciocinio;
        expect(soma).toBe(leitura.estimativa);
        expect(leitura.entrada + leitura.saida).toBe(leitura.estimativa);
        expect(d.voltas).toBe(leitura.voltas);
      }
    }
  });

  it('a formatação fica fora da soma e só existe com modelo de formatação', () => {
    const prompt = texto(4000);
    const sem = estimar(configDeTeste({ formatacao: { modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } } }), prompt);
    expect(sem.formatacao).toBe(0);
    const com = estimar(configDeTeste(), prompt);
    expect(com.formatacao).toBeGreaterThan(0);
    expect(com.comAcoes.detalhamento.formatacao).toBe(com.formatacao);
    // Mesma estimativa com e sem formatador: ele não entra na soma.
    expect(com.comAcoes.estimativa).toBe(estimar(configDeTeste({ formatacao: { modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: 800 } } }), prompt).comAcoes.estimativa);
  });

  it('a resposta prevista é a típica (300), limitada pelo limite de tokens da resposta quando ativo (v2: o limite é teto, não consumo)', () => {
    const base = configDeTeste({ habilidades: { ativas: [] } });
    const com = (valor: number) => configDeTeste({ habilidades: { ativas: [] }, formatacao: { ...base.formatacao, limiteTokens: { ativo: true, valor } } });
    expect(estimar(base, 'x').simples.detalhamento.resposta).toBe(300 + 80);
    expect(estimar(com(200), 'x').simples.detalhamento.resposta).toBe(200 + 80);
    expect(estimar(com(800), 'x').simples.detalhamento.resposta).toBe(300 + 80);
  });

  it('base de conhecimento só pesa com a consulta ligada e base vinculada', () => {
    const prompt = texto(1000);
    expect(estimar(comAcoes(), prompt, { temBase: false }).comAcoes.detalhamento.baseDeConhecimento).toBe(0);
    expect(estimar(basico(), prompt, { temBase: true }).comAcoes.detalhamento.baseDeConhecimento).toBe(0);
    expect(estimar(configDeTeste({ habilidades: { ativas: ['consultar_base'] } }), prompt, { temBase: true }).comAcoes.detalhamento.baseDeConhecimento).toBe(4 * 120);
  });

  it('raciocínio: sem esforço não reserva nada; mais esforço reserva mais', () => {
    const prompt = texto(1000);
    const com = (esforco: 'low' | 'medium' | 'high' | null) => estimar(configDeTeste({ habilidades: { ativas: [] }, ia: { ...configDeTeste().ia, esforco } }), prompt).simples.detalhamento.raciocinio;
    expect(com(null)).toBe(0);
    expect(com('low')).toBeLessThan(com('medium'));
    expect(com('medium')).toBeLessThan(com('high'));
  });

  it('porCampo traz só números dos campos longos e as instruções do cliente entram na soma por categoria', () => {
    const config = configDeTeste({ objetivo: { descricao: texto(2000) }, comportamento: { descricao: texto(1500) } });
    const e = estimar(config, texto(6000));
    expect(e.porCampo['objetivo.descricao']).toBeGreaterThan(300);
    expect(e.porCampo['comportamento.descricao']).toBeGreaterThan(200);
    expect(e.porCampo['ia.instrucoes']).toBe(0);
    for (const v of Object.values(e.porCampo)) expect(typeof v).toBe('number');
    const d = e.comAcoes.detalhamento;
    expect(d.instrucoesDoAgente).toBeGreaterThanOrEqual(e.comAcoes.voltas * (e.porCampo['objetivo.descricao']! + e.porCampo['comportamento.descricao']!));
  });

  it('modelo desconhecido usa a aproximação e marca o método; sem codificador também (nunca lança)', () => {
    const config = comAcoes();
    const { execucao } = compilarPrompt(entradaDeTeste(config));
    const entrada = { config, execucao, prompt: texto(3000), temBaseVinculada: false };
    const real = estimarConsumoPorMensagem({ ...entrada, modelo, codificadores });
    expect(real.metodo).toBe('tokenizador');
    expect(real.codificacao).toBe('o200k_base');
    const aprox = estimarConsumoPorMensagem({ ...entrada, modelo: { provedorTipo: 'openai', id: 'modelo-novo-x' }, codificadores: {} });
    expect(aprox.metodo).toBe('aproximacao');
    expect(aprox.codificacao).toBeNull();
    const semCodificador = estimarConsumoPorMensagem({ ...entrada, modelo, codificadores: {} });
    expect(semCodificador.metodo).toBe('aproximacao');
    expect(semCodificador.comAcoes.estimativa).toBeGreaterThan(0);
    expect(real.versaoEstimador).toBe(VERSAO_ESTIMADOR);
  });

  it('codificador injetado é o que conta (a função não conhece a biblioteca)', () => {
    const fixo: Codificador = { contar: () => 100 };
    const config = basico();
    const { execucao } = compilarPrompt(entradaDeTeste(config));
    const e = estimarConsumoPorMensagem({ config, execucao, prompt: 'qualquer', modelo, codificadores: { o200k_base: fixo }, temBaseVinculada: false });
    expect(e.promptTokens).toBe(100);
  });

  it('troca os marcadores do sistema pelos dados atuais e pela data de referência, sem deixar marcador', () => {
    const { prompt } = compilarPrompt(entradaDeTeste());
    const pronto = prepararPromptParaContagem(prompt, { dataHora: MARCADOR_DATA_HORA, dadosEmpresa: MARCADOR_DADOS_EMPRESA, publicoAlvo: MARCADOR_PUBLICO_ALVO }, { dados: 'Dados da empresa: ACME', publicoAlvo: 'Público: todos' });
    expect(pronto).not.toContain('{{');
    expect(pronto).toContain('Dados da empresa: ACME');
    expect(pronto).toContain('16/12/2026');
  });

  // Goldens: mudar uma constante da estimativa, o mapa de codificação ou o tokenizador exige revisar estes números e subir VERSAO_ESTIMADOR.
  describe('golden dos três perfis de referência (S2 do ADR)', () => {
    it('básico (prompt curto, sem habilidades)', () => {
      const e = estimar(basico(), texto(4000));
      expect({ p: e.promptTokens, simples: e.simples.estimativa, acoes: e.comAcoes.estimativa }).toMatchInlineSnapshot(`
        {
          "acoes": 3512,
          "p": 843,
          "simples": 3512,
        }
      `);
    });
    it('onze habilidades com base vinculada', () => {
      const e = estimar(comAcoes(), texto(9000), { temBase: true });
      expect({ p: e.promptTokens, simples: e.simples.estimativa, acoes: e.comAcoes.estimativa, voltas: e.comAcoes.voltas }).toMatchInlineSnapshot(`
        {
          "acoes": 51897,
          "p": 1895,
          "simples": 6669,
          "voltas": 10,
        }
      `);
    });
    it('textos livres longos', () => {
      const config = configDeTeste({ objetivo: { descricao: texto(5000) }, comportamento: { descricao: texto(4000) } });
      const e = estimar(config, texto(14000), { temBase: true });
      expect({ p: e.promptTokens, simples: e.simples.estimativa, acoes: e.comAcoes.estimativa }).toMatchInlineSnapshot(`
        {
          "acoes": 8997,
          "p": 2949,
          "simples": 8777,
        }
      `);
    });
  });
});

describe('decidirPublicacaoPorConsumo (ADR 6.2) nas fronteiras', () => {
  const conf = (e: number) => ({ confirmarExcesso: true, estimativaConfirmada: e });

  it('até o limite é livre (confirmação, se vier, é ignorada)', () => {
    expect(decidirPublicacaoPorConsumo(4999, L, undefined, ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: false, excesso: 0 });
    expect(decidirPublicacaoPorConsumo(5000, L, undefined, ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: false, excesso: 0 });
    expect(decidirPublicacaoPorConsumo(5000, L, conf(5000), ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: false });
  });

  it('limite + 1 exige confirmação; com confirmação em dia publica com exceção', () => {
    expect(decidirPublicacaoPorConsumo(5001, L, undefined, ATIVO)).toMatchObject({ decisao: 'exige_confirmacao', excecaoConfirmada: false, excesso: 1 });
    expect(decidirPublicacaoPorConsumo(5001, L, { confirmarExcesso: false, estimativaConfirmada: 5001 }, ATIVO).decisao).toBe('exige_confirmacao');
    expect(decidirPublicacaoPorConsumo(5001, L, { confirmarExcesso: true }, ATIVO).decisao).toBe('exige_confirmacao');
    expect(decidirPublicacaoPorConsumo(5001, L, conf(5001), ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: true, excesso: 1 });
  });

  it('confirmação velha (a estimativa subiu depois de confirmar) pede de novo', () => {
    expect(decidirPublicacaoPorConsumo(6200, L, conf(6000), ATIVO).decisao).toBe('exige_confirmacao');
    expect(decidirPublicacaoPorConsumo(6200, L, conf(6300), ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: true });
  });

  it('no máximo ainda se confirma; acima dele, com o bloqueio ligado, recusa e não há como confirmar', () => {
    expect(decidirPublicacaoPorConsumo(10_000, L, conf(10_000), ATIVO_BLOQUEANDO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: true });
    expect(decidirPublicacaoPorConsumo(10_001, L, undefined, ATIVO_BLOQUEANDO).decisao).toBe('acima_do_maximo');
    expect(decidirPublicacaoPorConsumo(10_001, L, conf(10_001), ATIVO_BLOQUEANDO).decisao).toBe('acima_do_maximo');
  });

  it('bloqueio do máximo desligado (decisão do CTO): acima do máximo só pede confirmação, nunca recusa', () => {
    expect(decidirPublicacaoPorConsumo(12_400, L, undefined, ATIVO).decisao).toBe('exige_confirmacao');
    expect(decidirPublicacaoPorConsumo(12_400, L, conf(12_400), ATIVO)).toMatchObject({ decisao: 'livre', excecaoConfirmada: true, excesso: 7400 });
  });

  it('modo sombra nunca exige nem recusa, mas informa o que a regra decidiria', () => {
    expect(decidirPublicacaoPorConsumo(6200, L, undefined, SOMBRA)).toEqual({ decisao: 'livre', excecaoConfirmada: false, excesso: 1200, decisaoDaRegra: 'exige_confirmacao' });
    expect(decidirPublicacaoPorConsumo(6200, L, conf(6200), SOMBRA)).toMatchObject({ decisao: 'livre', excecaoConfirmada: false, decisaoDaRegra: 'livre' });
    expect(decidirPublicacaoPorConsumo(12_000, L, undefined, { modo: 'sombra', bloqueioMaximo: true })).toMatchObject({ decisao: 'livre', decisaoDaRegra: 'acima_do_maximo' });
    expect(decidirPublicacaoPorConsumo(3000, L, undefined, SOMBRA)).toMatchObject({ decisao: 'livre', decisaoDaRegra: 'livre', excesso: 0 });
  });

  it('limite 5.000, estimativa 5.100 e confirmação de 5.100: na sombra publica sem exceção e o teto fica em 5.000; no ativo a confirmação vale e o teto vai a 5.500', () => {
    const confirmacao = conf(5100);
    const sombra = decidirPublicacaoPorConsumo(5100, L, confirmacao, SOMBRA);
    expect(sombra).toEqual({ decisao: 'livre', excecaoConfirmada: false, excesso: 100, decisaoDaRegra: 'livre' });
    expect(tetoDaVersao(5000, sombra.excecaoConfirmada, 5100)).toBe(5000);

    expect(decidirPublicacaoPorConsumo(5100, L, undefined, ATIVO)).toEqual({ decisao: 'exige_confirmacao', excecaoConfirmada: false, excesso: 100, decisaoDaRegra: 'exige_confirmacao' });
    const ativo = decidirPublicacaoPorConsumo(5100, L, confirmacao, ATIVO);
    expect(ativo).toEqual({ decisao: 'livre', excecaoConfirmada: true, excesso: 100, decisaoDaRegra: 'livre' });
    expect(tetoDaVersao(5000, ativo.excecaoConfirmada, 5100)).toBe(5500);
    // Confirmação de um valor menor que a estimativa atual não vale, e acima do máximo com o bloqueio ligado não há confirmação que valha.
    expect(decidirPublicacaoPorConsumo(5100, L, conf(5099), ATIVO)).toMatchObject({ decisao: 'exige_confirmacao', excecaoConfirmada: false });
    expect(decidirPublicacaoPorConsumo(10_100, L, conf(10_100), ATIVO_BLOQUEANDO)).toMatchObject({ decisao: 'acima_do_maximo', excecaoConfirmada: false });
  });
});

describe('tetoDaVersao (decisão D3: só eleva, nunca liga nem reduz)', () => {
  it('teto desligado continua desligado, mesmo com exceção confirmada', () => {
    expect(tetoDaVersao(null, true, 6200)).toBeNull();
    expect(tetoDaVersao(null, false, 6200)).toBeNull();
  });
  it('sem exceção, o teto do perfil fica exatamente como está', () => {
    expect(tetoDaVersao(20_000, false, 6200)).toBe(20_000);
    expect(tetoDaVersao(3000, false, 9000)).toBe(3000);
  });
  it('com exceção, um teto ligado menor que o confirmado sobe (arredondado para cima em 500)', () => {
    expect(tetoDaVersao(3000, true, 6200)).toBe(6500);
    expect(tetoDaVersao(3000, true, 6500)).toBe(6500);
  });
  it('nunca desce: teto ligado maior que o confirmado fica', () => {
    expect(tetoDaVersao(20_000, true, 6200)).toBe(20_000);
  });
});

describe('situação e avisos (copy: custo na chave de IA da empresa, sem falar de cobrança da Upp)', () => {
  it('dentro, perto (90%), acima e acima do máximo', () => {
    expect(situacaoDoConsumo(4499, L)).toBe('dentro');
    expect(situacaoDoConsumo(4500, L)).toBe('perto');
    expect(situacaoDoConsumo(5000, L)).toBe('perto');
    expect(situacaoDoConsumo(5001, L)).toBe('acima');
    expect(situacaoDoConsumo(10_000, L)).toBe('acima');
    expect(situacaoDoConsumo(10_001, L)).toBe('acima_do_maximo');
  });
  it('avisos trazem os números, dizem que é estimativa e não falam em cobrança da Upp', () => {
    const a = avisoConsumoAcimaDoLimite(6200, L);
    expect(a).toContain('6.200');
    expect(a).toContain('5.000');
    expect(a).toContain('chave de IA da sua empresa');
    expect(a).toContain('estimativa');
    const m = avisoConsumoAcimaDoMaximo(12_400, L, true);
    expect(m).toContain('12.400');
    expect(m).toContain('10.000');
    expect(m).toContain('para publicar');
    expect(avisoConsumoAcimaDoMaximo(12_400, L, false)).not.toContain('para publicar');
    for (const t of [a, m, avisoConsumoAcimaDoMaximo(12_400, L, false)]) expect(t.toLowerCase()).not.toMatch(/cobran|fatur|upp cobra/);
  });
});

describe('limites por perfil (padrão do código)', () => {
  it('ausente ou inválido vale o padrão 5.000 / 10.000', () => {
    expect(limitesConsumoDoPerfil({})).toEqual(LIMITES_CONSUMO_PADRAO);
    expect(limitesConsumoDoPerfil(undefined)).toEqual({ limitePorMensagem: 5000, maximoAbsoluto: 10_000 });
    expect(limitesConsumoDoPerfil({ 'consumo.limitePorMensagem': 3.5 })).toEqual(LIMITES_CONSUMO_PADRAO);
    expect(limitesConsumoDoPerfil({ 'consumo.limitePorMensagem': 20_000, 'consumo.maximoAbsoluto': 8000 })).toEqual(LIMITES_CONSUMO_PADRAO);
  });
  it('valores válidos do perfil valem', () => {
    expect(limitesConsumoDoPerfil({ 'consumo.limitePorMensagem': 3000, 'consumo.maximoAbsoluto': 7000 })).toEqual({ limitePorMensagem: 3000, maximoAbsoluto: 7000 });
  });
});

describe('consumo congelado na versão fica fora do hash (D5)', () => {
  const consumo: ConsumoCongelado = { versaoEstimador: 1, excecaoConfirmada: true, estimativaIndisponivel: false, estimativaComAcoes: 6200 };
  const meta = { perfilId: 'p', perfilNome: 'P', rascunhoHash: 'h' };

  it('o hash do rascunho não muda com o estimador e a descongelagem não devolve `consumo` ao rascunho', () => {
    const config = normalizarConfig(configDeTeste());
    const congelada = congelarConfig(config, [], meta, consumo);
    expect(congelada.consumo).toEqual(consumo);
    const volta = descongelarConfig(congelada);
    expect(volta.config).toEqual(config);
    expect('consumo' in volta.config).toBe(false);
    expect(hashRascunho(volta.config, volta.vinculos)).toBe(hashRascunho(config, []));
    expect(JSON.stringify(configParaHash(volta.config))).not.toContain('estimativa');
  });

  it('versão antiga, sem `consumo`, continua abrindo', () => {
    const antiga = congelarConfig(normalizarConfig(configDeTeste()), [], meta);
    expect('consumo' in antiga).toBe(false);
    expect(descongelarConfig(antiga).meta?.rascunhoHash).toBe('h');
  });
});
