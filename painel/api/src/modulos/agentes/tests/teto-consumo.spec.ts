import { describe, expect, it } from 'vitest';
import type { ConfigAgente } from '../domain/config-agente';
import { normalizarConfig } from '../domain/config-padrao';
import { configParaHash, hashRascunho } from '../domain/hash';
import { descongelarConfig, congelarConfig, type ConsumoCongelado } from '../domain/services/config-versao';
import { type Codificador } from '../domain/services/contagem-tokens';
import { estimarConsumoPorMensagem, prepararPromptParaContagem, VERSAO_ESTIMADOR } from '../domain/services/estimativa-consumo';
import { compilarPrompt, MARCADOR_DADOS_EMPRESA, MARCADOR_DATA_HORA, MARCADOR_NOME_EMPRESA, MARCADOR_PUBLICO_ALVO } from '../domain/services/prompt-compiler';
import { CodificadorTokensGpt } from '../infrastructure/adapters/codificador-tokens';
import { configDeTeste, entradaDeTeste } from './fixtures';

const tokenizador = new CodificadorTokensGpt();
const codificadores = tokenizador.para('o200k_base');
const modelo = { provedorTipo: 'openai', id: 'gpt-5-mini' };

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
    const config = configDeTeste({ objetivo: { id: 'qualificar', respostas: { foco: texto(2000) } } });
    const e = estimar(config, texto(6000));
    expect(e.porCampo['objetivo.respostas']).toBeGreaterThan(300);
    expect(e.porCampo).not.toHaveProperty('comportamento.descricao');
    expect(e.porCampo['ia.instrucoes']).toBe(0);
    for (const v of Object.values(e.porCampo)) expect(typeof v).toBe('number');
    const d = e.comAcoes.detalhamento;
    expect(d.instrucoesDoAgente).toBeGreaterThanOrEqual(e.comAcoes.voltas * e.porCampo['objetivo.respostas']!);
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
    const pronto = prepararPromptParaContagem(prompt, { dataHora: MARCADOR_DATA_HORA, dadosEmpresa: MARCADOR_DADOS_EMPRESA, publicoAlvo: MARCADOR_PUBLICO_ALVO, nomeEmpresa: MARCADOR_NOME_EMPRESA }, { dados: 'Dados da empresa: ACME', publicoAlvo: 'Público: todos' });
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
      const config = configDeTeste({ objetivo: { id: 'qualificar', respostas: { foco: texto(5000) } } });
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

describe('consumo congelado na versão fica fora do hash (D5)', () => {
  const consumo: ConsumoCongelado = { versaoEstimador: 1, estimativaIndisponivel: false, estimativaComAcoes: 6200 };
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

  it('versão publicada quando havia limite (campos antigos em `consumo`) continua abrindo', () => {
    const antigo = { ...consumo, limitePorMensagem: 5000, maximoAbsoluto: 10_000, excecaoConfirmada: false, modo: 'sombra' } as ConsumoCongelado;
    const config = normalizarConfig(configDeTeste());
    expect(descongelarConfig(congelarConfig(config, [], meta, antigo)).config).toEqual(config);
  });

  it('versão antiga, sem `consumo`, continua abrindo', () => {
    const antiga = congelarConfig(normalizarConfig(configDeTeste()), [], meta);
    expect('consumo' in antiga).toBe(false);
    expect(descongelarConfig(antiga).meta?.rascunhoHash).toBe('h');
  });
});
