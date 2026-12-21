// PR T2 (João, 21/12/2026; G13, opção (a) do Ruda): "obrigatório se". Condição simples guardada no catálogo, sem E/OU:
// a pergunta tem certa resposta, ou um dos objetivos foi escolhido.
import { describe, expect, it } from 'vitest';
import {
  cardObrigatorioAgora,
  condicaoVale,
  exigenciasNaoAtendidas,
  lerCards,
  motivoDaCondicao,
  perguntaObrigatoriaAgora,
  validarCards,
  validarCatalogo,
  validarCondicao,
  type CardBase,
  type CondicaoObrigatorio,
  type ObjetivoCatalogo,
  type PerguntaObjetivo,
} from '../domain/catalogo';

const JUROS: PerguntaObjetivo = { id: 'juros', texto: 'Pode informar as regras de juros?', tipo: 'sim_nao', obrigatoria: true };
const FORA: PerguntaObjetivo = {
  id: 'fora-da-area',
  texto: 'E quem é de fora da área?',
  tipo: 'escolha',
  opcoes: [{ id: 'op-1', texto: 'Dizer que não atende' }, { id: 'op-2', texto: 'Indicar o site ou a loja online' }],
  obrigatoria: true,
};
const MULTI: PerguntaObjetivo = {
  id: 'pedidos',
  texto: 'Quais pedidos?',
  tipo: 'multipla',
  opcoes: [{ id: 'op-1', texto: 'Boleto' }, { id: 'op-2', texto: 'Nota' }],
};
const OBJETIVOS: ObjetivoCatalogo[] = [
  { id: 'segunda-via', titulo: 'Segunda via', descricao: '', perguntas: [JUROS, FORA, MULTI], exemplos: [] },
  { id: 'outro', titulo: 'Outro objetivo', descricao: '', perguntas: [], exemplos: [] },
];
const escolhido = (respostas: Record<string, string | boolean | string[]>, id = 'segunda-via') => ({ id, respostas });

const CARD: CardBase = { id: 'juros-multa', titulo: 'Juros', paraQueServe: '', exemplo: '', orientacoes: [], obrigatorio: false, obrigatorioSe: { pergunta: 'juros', resposta: true } };

describe('condicaoVale', () => {
  it('sim ou não: vale só com a resposta igual; sem resposta não vale', () => {
    const c: CondicaoObrigatorio = { pergunta: 'juros', resposta: true };
    expect(condicaoVale(c, OBJETIVOS, escolhido({ juros: true }))).toBe(true);
    expect(condicaoVale(c, OBJETIVOS, escolhido({ juros: false }))).toBe(false);
    expect(condicaoVale(c, OBJETIVOS, escolhido({}))).toBe(false);
  });

  it('escolha: compara o id da opção, também com a resposta antiga guardada pelo texto', () => {
    const c: CondicaoObrigatorio = { pergunta: 'fora-da-area', resposta: 'op-2' };
    expect(condicaoVale(c, OBJETIVOS, escolhido({ 'fora-da-area': 'op-2' }))).toBe(true);
    expect(condicaoVale(c, OBJETIVOS, escolhido({ 'fora-da-area': 'Indicar o site ou a loja online' }))).toBe(true);
    expect(condicaoVale(c, OBJETIVOS, escolhido({ 'fora-da-area': 'op-1' }))).toBe(false);
  });

  it('várias opções: vale se a opção está entre as marcadas', () => {
    const c: CondicaoObrigatorio = { pergunta: 'pedidos', resposta: 'op-2' };
    expect(condicaoVale(c, OBJETIVOS, escolhido({ pedidos: ['op-1', 'op-2'] }))).toBe(true);
    expect(condicaoVale(c, OBJETIVOS, escolhido({ pedidos: ['op-1'] }))).toBe(false);
  });

  it('objetivo: vale se o objetivo escolhido está na lista; sem objetivo escolhido, não', () => {
    const c: CondicaoObrigatorio = { objetivos: ['segunda-via'] };
    expect(condicaoVale(c, OBJETIVOS, escolhido({}))).toBe(true);
    expect(condicaoVale(c, OBJETIVOS, escolhido({}, 'outro'))).toBe(false);
    expect(condicaoVale(c, OBJETIVOS, { id: null, respostas: {} })).toBe(false);
  });

  it('pergunta que o objetivo escolhido não tem: não vale (e não quebra)', () => {
    expect(condicaoVale({ pergunta: 'juros', resposta: true }, OBJETIVOS, escolhido({ juros: true }, 'outro'))).toBe(false);
    expect(condicaoVale({ pergunta: 'nao-existe', resposta: true }, OBJETIVOS, escolhido({}))).toBe(false);
  });
});

describe('card obrigatório se', () => {
  it('condição verdadeira: o card passa a ser obrigatório; falsa: volta ao nível que tinha', () => {
    expect(cardObrigatorioAgora(CARD, OBJETIVOS, escolhido({ juros: true }))).toBe(true);
    expect(cardObrigatorioAgora(CARD, OBJETIVOS, escolhido({ juros: false }))).toBe(false);
    expect(cardObrigatorioAgora(CARD, OBJETIVOS, escolhido({}))).toBe(false);
    // O nível de base (`obrigatorio`) nunca cai por causa da condição.
    expect(cardObrigatorioAgora({ ...CARD, obrigatorio: true }, OBJETIVOS, escolhido({ juros: false }))).toBe(true);
  });

  it('card sem condição vale o que sempre valeu', () => {
    const { obrigatorioSe: _c, ...fixo } = CARD;
    expect(cardObrigatorioAgora({ ...fixo, obrigatorio: true }, OBJETIVOS, escolhido({}))).toBe(true);
    expect(cardObrigatorioAgora(fixo, OBJETIVOS, escolhido({}))).toBe(false);
  });

  it('o catálogo lê e guarda a condição do card; condição malformada é descartada', () => {
    expect(lerCards([{ ...CARD }])[0]!.obrigatorioSe).toEqual({ pergunta: 'juros', resposta: true });
    expect(lerCards([{ ...CARD, obrigatorioSe: { pergunta: 'juros' } }])[0]!.obrigatorioSe).toBeUndefined();
    expect(lerCards([{ ...CARD, obrigatorioSe: { objetivos: ['segunda-via'] } }])[0]!.obrigatorioSe).toEqual({ objetivos: ['segunda-via'] });
  });

  it('o card condicional não entra no limite de 3 obrigatórios; para publicar basta um obrigatório fixo ou um condicional (Gestor de Relatórios)', () => {
    const fixo = (id: string): CardBase => ({ ...CARD, id, obrigatorio: true, obrigatorioSe: undefined });
    const comum = (id: string): CardBase => ({ ...CARD, id, obrigatorio: false, obrigatorioSe: undefined });
    expect(validarCards([fixo('a'), fixo('b'), fixo('c'), CARD], 'PUBLICADO')).toEqual([]);
    expect(validarCards([CARD, comum('b'), comum('c')], 'PUBLICADO')).toEqual([]);
    expect(validarCards([comum('a'), comum('b'), comum('c')], 'PUBLICADO').map((p) => p.campo)).toEqual(['cardsBase']);
  });
});

describe('pergunta obrigatória se', () => {
  it('vira obrigatória com a condição verdadeira e volta a opcional com a falsa', () => {
    const p: PerguntaObjetivo = { id: 'nota', texto: 'Qual a regra da nota?', tipo: 'texto', obrigatoriaSe: { pergunta: 'juros', resposta: true } };
    expect(perguntaObrigatoriaAgora(p, OBJETIVOS, escolhido({ juros: true }))).toBe(true);
    expect(perguntaObrigatoriaAgora(p, OBJETIVOS, escolhido({ juros: false }))).toBe(false);
    expect(perguntaObrigatoriaAgora({ ...p, obrigatoria: true }, OBJETIVOS, escolhido({ juros: false }))).toBe(true);
  });
});

describe('motivoDaCondicao (texto da pendência)', () => {
  it('diz qual resposta ou qual objetivo tornou o item obrigatório', () => {
    expect(motivoDaCondicao({ pergunta: 'juros', resposta: true }, OBJETIVOS, escolhido({ juros: true }))).toBe('a resposta de "Pode informar as regras de juros?" é "Sim"');
    expect(motivoDaCondicao({ pergunta: 'fora-da-area', resposta: 'op-2' }, OBJETIVOS, escolhido({ 'fora-da-area': 'op-2' }))).toBe(
      'a resposta de "E quem é de fora da área?" é "Indicar o site ou a loja online"',
    );
    expect(motivoDaCondicao({ pergunta: 'pedidos', resposta: 'op-2' }, OBJETIVOS, escolhido({ pedidos: ['op-1', 'op-2'] }))).toBe('a resposta de "Quais pedidos?" inclui "Nota"');
    expect(motivoDaCondicao({ objetivos: ['segunda-via'] }, OBJETIVOS, escolhido({}))).toBe('o objetivo escolhido é "Segunda via"');
  });

  it('condição que não vale: sem motivo', () => {
    expect(motivoDaCondicao({ pergunta: 'juros', resposta: true }, OBJETIVOS, escolhido({ juros: false }))).toBeUndefined();
    expect(motivoDaCondicao({ objetivos: ['outro'] }, OBJETIVOS, escolhido({}))).toBeUndefined();
  });
});

describe('validarCondicao (catálogo)', () => {
  it('aceita pergunta existente com resposta do tipo dela', () => {
    expect(validarCondicao({ pergunta: 'juros', resposta: true }, 'c', OBJETIVOS)).toEqual([]);
    expect(validarCondicao({ pergunta: 'fora-da-area', resposta: 'op-2' }, 'c', OBJETIVOS)).toEqual([]);
    expect(validarCondicao({ pergunta: 'pedidos', resposta: 'op-1' }, 'c', OBJETIVOS)).toEqual([]);
    expect(validarCondicao({ objetivos: ['segunda-via', 'outro'] }, 'c', OBJETIVOS)).toEqual([]);
  });

  it('recusa pergunta que não existe, resposta de outro tipo, opção que não existe e objetivo que não existe', () => {
    expect(validarCondicao({ pergunta: 'x', resposta: true }, 'c', OBJETIVOS)).toHaveLength(1);
    expect(validarCondicao({ pergunta: 'juros', resposta: 'sim' }, 'c', OBJETIVOS)).toHaveLength(1);
    expect(validarCondicao({ pergunta: 'fora-da-area', resposta: 'op-9' }, 'c', OBJETIVOS)).toHaveLength(1);
    expect(validarCondicao({ objetivos: ['nada'] }, 'c', OBJETIVOS)).toHaveLength(1);
    expect(validarCondicao({ objetivos: [] }, 'c', OBJETIVOS)).toHaveLength(1);
  });

  it('o catálogo inteiro confere as condições de card, de pergunta e de exigência', () => {
    const base = { objetivos: OBJETIVOS, cardsBase: [CARD] };
    expect(validarCatalogo(base)).toEqual([]);
    const ruim = validarCatalogo({ ...base, cardsBase: [{ ...CARD, obrigatorioSe: { pergunta: 'x', resposta: true } }] });
    expect(ruim.map((p) => p.campo)).toEqual(['cardsBase.0.obrigatorioSe']);
    const pergunta = { ...JUROS, id: 'p2', obrigatoria: undefined, obrigatoriaSe: { pergunta: 'p2', resposta: true } };
    const aSiMesma = validarCatalogo({ objetivos: [{ ...OBJETIVOS[0]!, perguntas: [JUROS, pergunta] }] });
    expect(aSiMesma.map((p) => p.campo)).toEqual(['objetivos.0.perguntas.1.obrigatoriaSe']);
    const exige = validarCatalogo({ objetivos: [{ ...OBJETIVOS[0]!, exige: [{ campo: 'coisa.estranha' }] }] });
    expect(exige.map((p) => p.campo)).toEqual(['objetivos.0.exige.0.campo']);
    const exigeOk = validarCatalogo({
      objetivos: [{ ...OBJETIVOS[0]!, exige: [{ campo: 'empresa.site', se: { pergunta: 'fora-da-area', resposta: 'op-2' } }, { campo: 'habilidade:criar_card_crm' }, { campo: 'conhecimento.bases' }] }],
    });
    expect(exigeOk).toEqual([]);
  });
});

describe('exigências do objetivo (site da empresa, habilidade, base)', () => {
  const exige = [
    { campo: 'empresa.site', se: { pergunta: 'fora-da-area', resposta: 'op-2' } },
    { campo: 'habilidade:criar_card_crm' },
    { campo: 'conhecimento.bases' },
  ];
  const objetivos: ObjetivoCatalogo[] = [{ ...OBJETIVOS[0]!, exige }, OBJETIVOS[1]!];
  const vazio = { site: '', habilidades: [] as string[], totalVinculos: 0 };

  it('devolve só as exigências cuja condição vale e que o agente ainda não atende', () => {
    expect(exigenciasNaoAtendidas(objetivos, escolhido({ 'fora-da-area': 'op-2' }), vazio).map((e) => e.campo)).toEqual(['empresa.site', 'habilidade:criar_card_crm', 'conhecimento.bases']);
    expect(exigenciasNaoAtendidas(objetivos, escolhido({ 'fora-da-area': 'op-1' }), vazio).map((e) => e.campo)).toEqual(['habilidade:criar_card_crm', 'conhecimento.bases']);
  });

  it('atendidas, somem', () => {
    const fatos = { site: 'https://loja.exemplo.com.br', habilidades: ['criar_card_crm'], totalVinculos: 1 };
    expect(exigenciasNaoAtendidas(objetivos, escolhido({ 'fora-da-area': 'op-2' }), fatos)).toEqual([]);
  });

  it('objetivo sem exigência, ou sem objetivo escolhido: nenhuma', () => {
    expect(exigenciasNaoAtendidas(objetivos, escolhido({}, 'outro'), vazio)).toEqual([]);
    expect(exigenciasNaoAtendidas(objetivos, { id: null, respostas: {} }, vazio)).toEqual([]);
  });
});
