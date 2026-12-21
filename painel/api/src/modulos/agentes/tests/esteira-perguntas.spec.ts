import { describe, expect, it } from 'vitest';
import { normalizarPergunta, normalizarRespostas, respondida, validarPerguntas, validarRespostas, type PerguntaObjetivo } from '../../perfis/domain/catalogo';
import { validarValorCampo } from '../../perfis/domain/services/valor-campo';
import { definicaoPerfilSchema } from '../../perfis/presentation/schemas/perfil.schema';
import { textoDaViolacao } from '../application/use-cases/alterar-rascunho.use-case';
import { hashRascunho } from '../domain/hash';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { validarPublicacao, type FatosValidacao } from '../domain/services/validacao-publicacao';
import { perfilBase } from '../../perfis/tests/fixtures';
import { configDeTeste, entradaDeTeste } from './fixtures';

// Esteira por agente (Ruda, 21/12): pergunta de várias opções (`multipla`), pergunta obrigatória e o aviso da opcional.

const DESCOBRE: PerguntaObjetivo = {
  id: 'o-que-descobre',
  texto: 'O que o SDR descobre antes de passar para o vendedor?',
  tipo: 'multipla',
  // Opções com id (21/12). As respostas destes testes ainda vêm pelo texto (formato antigo), que continua sendo lido.
  opcoes: [{ id: 'op-1', texto: 'Cidade ou região' }, { id: 'op-2', texto: 'Produto de interesse' }, { id: 'op-3', texto: 'Para quando precisa' }, { id: 'op-4', texto: 'Pessoa ou empresa' }],
  maximo: 2,
  obrigatoria: true,
};
const PRECO: PerguntaObjetivo = { id: 'passa-preco', texto: 'O SDR pode passar preço?', tipo: 'sim_nao', obrigatoria: true, instrucaoSim: 'Pode.', instrucaoNao: 'Não pode.' };
const PRONTO: PerguntaObjetivo = { id: 'interessado-pronto', texto: 'Quem vale a pena passar para o vendedor?', tipo: 'texto', aviso: 'Sem isso, ele passa todo interessado.' };
const PERGUNTAS = [PRECO, DESCOBRE, PRONTO];

describe('pergunta de várias opções (multipla)', () => {
  it('o catálogo aceita de 2 a 10 opções e um máximo entre 1 e o número de opções', () => {
    expect(validarPerguntas([DESCOBRE], 'o')).toEqual([]);
    expect(validarPerguntas([{ ...DESCOBRE, maximo: undefined }], 'o')).toEqual([]);
    expect(validarPerguntas([{ ...DESCOBRE, maximo: 5 }], 'o').map((p) => p.campo)).toEqual(['o.0.maximo']);
    expect(validarPerguntas([{ ...DESCOBRE, maximo: 0 }], 'o').map((p) => p.campo)).toEqual(['o.0.maximo']);
    expect(validarPerguntas([{ ...DESCOBRE, opcoes: [{ id: 'op-1', texto: 'Só uma' }], maximo: 1 }], 'o').map((p) => p.campo)).toEqual(['o.0.opcoes']);
    expect(validarPerguntas([{ ...PRONTO, aviso: 'x'.repeat(301) }], 'o').map((p) => p.campo)).toEqual(['o.0.aviso']);
  });

  it('normalizar guarda opções e máximo; obrigatória sem aviso; aviso vazio some', () => {
    expect(normalizarPergunta({ ...DESCOBRE, limite: 50, instrucaoSim: 'x' } as PerguntaObjetivo)).toEqual(DESCOBRE);
    expect(normalizarPergunta({ ...PRECO, aviso: 'não vale na obrigatória' })).toEqual(PRECO);
    expect(normalizarPergunta({ ...PRONTO, aviso: '  ' })).toEqual({ id: PRONTO.id, texto: PRONTO.texto, tipo: 'texto' });
    expect(normalizarPergunta({ ...PRONTO, obrigatoria: false })).toEqual(PRONTO);
  });

  it('a admin da Upp envia os campos novos pelo mesmo esquema do POST /profiles', () => {
    const { id: _i, todasEmpresas: _t, situacaoCatalogo: _s, objetivos: _o, obrigatorios: _b, cardsBase: _c, ...resto } = perfilBase();
    const objetivo = { id: 'qualificar', titulo: 'Qualificar', perguntas: PERGUNTAS };
    const r = definicaoPerfilSchema.safeParse({ ...resto, objetivos: [objetivo] });
    expect(r.success, JSON.stringify(r.success ? [] : r.error.issues)).toBe(true);
    expect(r.success && r.data.objetivos?.[0]?.perguntas).toEqual(PERGUNTAS);
  });

  it('respostas: lista de opções da pergunta, sem repetir, até o máximo', () => {
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': ['Cidade ou região', 'Pessoa ou empresa'] })).toEqual([]);
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': [] })).toEqual([]);
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': 'Cidade ou região' })).toEqual([{ pergunta: 'o-que-descobre', motivo: 'TIPO_INVALIDO' }]);
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': ['Outra coisa'] })).toEqual([{ pergunta: 'o-que-descobre', motivo: 'OPCAO_INVALIDA' }]);
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': ['Cidade ou região', 'Cidade ou região'] })).toEqual([{ pergunta: 'o-que-descobre', motivo: 'OPCAO_INVALIDA' }]);
    expect(validarRespostas(PERGUNTAS, { 'o-que-descobre': ['Cidade ou região', 'Pessoa ou empresa', 'Produto de interesse'] })).toEqual([
      { pergunta: 'o-que-descobre', motivo: 'OPCOES_DEMAIS', limite: 2 },
    ]);
    expect(textoDaViolacao({ campo: 'objetivo.respostas', motivo: 'OPCOES_DEMAIS', limite: 2 })).toBe('Marque no máximo 2 opções.');
    expect(textoDaViolacao({ campo: 'objetivo.respostas', motivo: 'OPCOES_DEMAIS', limite: 1 })).toBe('Marque só 1 opção.');
  });

  it('respostas gravadas: lista sem espaços nas pontas e sem repetição; lista vazia some', () => {
    expect(normalizarRespostas({ 'o-que-descobre': [' Cidade ou região ', 'Cidade ou região', ''], outra: [] }, PERGUNTAS.concat({ ...PRONTO, id: 'outra' }))).toEqual({
      'o-que-descobre': ['op-1'],
    });
  });

  it('lista vazia não entra no hash do rascunho (é o mesmo que não responder)', () => {
    const sem = configDeTeste({ objetivo: { id: 'qualificar', respostas: {} } });
    const vazia = configDeTeste({ objetivo: { id: 'qualificar', respostas: { 'o-que-descobre': [] } } });
    expect(hashRascunho(vazia, [])).toBe(hashRascunho(sem, []));
  });
});

describe('pergunta obrigatória', () => {
  it('conta como respondida só com resposta do tipo dela: o "Não" vale; texto vazio, lista vazia e opção fora da lista não', () => {
    expect(respondida(PRECO, false)).toBe(true);
    expect(respondida(PRECO, 'Sim')).toBe(false);
    expect(respondida(DESCOBRE, ['Cidade ou região'])).toBe(true);
    expect(respondida(DESCOBRE, [])).toBe(false);
    expect(respondida(DESCOBRE, 'Cidade ou região')).toBe(false);
    expect(respondida(DESCOBRE, ['Saiu da lista'])).toBe(false);
    expect(respondida(PRONTO, '  ')).toBe(false);
    expect(respondida({ id: 'x', texto: 'x', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'A' }, { id: 'op-2', texto: 'B' }] }, 'C')).toBe(false);
  });

  it('sem resposta, bloqueia só a publicação, na etapa do objetivo (passo 2, G4), uma pendência por pergunta', () => {
    const fatos: FatosValidacao = {
      status: 'RASCUNHO', config: configDeTeste(), pendenciasOpcao: [], basesSemItemPronto: [], totalVinculos: 1, canalConfigurado: true, testeValido: true,
      perguntasSemResposta: [{ id: 'passa-preco', texto: PRECO.texto }, { id: 'o-que-descobre', texto: DESCOBRE.texto }],
    };
    const r = validarPublicacao(fatos);
    const pendencias = r.etapas.flatMap((e) => e.pendencias).filter((p) => p.codigo === 'PERGUNTA_OBRIGATORIA');
    expect(pendencias.map((p) => [p.etapa, p.campo, p.referencia, p.bloqueia])).toEqual([
      ['objetivo', 'objetivo.respostas', 'passa-preco', 'publicacao'],
      ['objetivo', 'objetivo.respostas', 'o-que-descobre', 'publicacao'],
    ]);
    expect(pendencias[0]?.mensagem).toContain('O SDR pode passar preço?');
    expect(validarPublicacao({ ...fatos, perguntasSemResposta: [] }).etapas.flatMap((e) => e.pendencias).some((p) => p.codigo === 'PERGUNTA_OBRIGATORIA')).toBe(false);
  });
});

describe('prompt: resposta de várias opções', () => {
  const entrada = (respostas: Record<string, string | boolean | string[]>) => {
    const e = entradaDeTeste(configDeTeste({ objetivo: { id: 'qualificar', respostas } }));
    return { ...e, perfil: { ...e.perfil, objetivos: [{ id: 'qualificar', titulo: 'Qualificar', descricao: 'Qualifica.', perguntas: PERGUNTAS }] } };
  };

  it('entra como uma linha, na ordem da lista da Upp, só com as opções que ainda existem', () => {
    const { prompt } = compilarPrompt(entrada({ 'o-que-descobre': ['Pessoa ou empresa', 'Removida', 'Cidade ou região'] }));
    expect(prompt).toContain('- O que o SDR descobre antes de passar para o vendedor? Resposta: Cidade ou região, Pessoa ou empresa');
    expect(prompt).not.toContain('Removida');
  });

  it('sem opção válida marcada, não entra linha', () => {
    const { prompt } = compilarPrompt(entrada({ 'o-que-descobre': ['Removida'] }));
    expect(prompt).not.toContain('O que o SDR descobre');
    const { prompt: comTexto } = compilarPrompt(entrada({ 'o-que-descobre': 'Cidade ou região' }));
    expect(comTexto).not.toContain('O que o SDR descobre');
  });

  it('o aviso da opcional nunca vai ao prompt', () => {
    const { prompt } = compilarPrompt(entrada({ 'interessado-pronto': 'Quem compra em 30 dias' }));
    expect(prompt).toContain('Resposta: Quem compra em 30 dias');
    expect(prompt).not.toContain(PRONTO.aviso);
  });
});

describe('formato do campo objetivo.respostas', () => {
  it('aceita lista de textos (até 10 opções e o "Outro") ao lado de texto, sim/não e nulo; recusa lista com outro tipo ou grande demais', () => {
    expect(validarValorCampo('objetivo.respostas', { a: ['x', 'y'], b: true, c: 'texto', d: null }, {})).toBeNull();
    expect(validarValorCampo('objetivo.respostas', { a: ['x', 1] }, {})?.motivo).toBe('TIPO_INVALIDO');
    expect(validarValorCampo('objetivo.respostas', { a: Array.from({ length: 11 }, (_, i) => `o${i}`) }, {})).toBeNull();
    expect(validarValorCampo('objetivo.respostas', { a: Array.from({ length: 12 }, (_, i) => `o${i}`) }, {})?.motivo).toBe('TIPO_INVALIDO');
    expect(validarValorCampo('objetivo.respostas', { a: { x: 1 } }, {})?.motivo).toBe('TIPO_INVALIDO');
  });
});
