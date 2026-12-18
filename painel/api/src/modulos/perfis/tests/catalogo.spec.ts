import { describe, expect, it } from 'vitest';
import { type CardBase, IDS_OBRIGAVEIS, lerCards, normalizarObrigatorios, OBRIGATORIOS_FIXOS, validarCards, validarCatalogo } from '../domain/catalogo';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

function corpo(extra: Record<string, unknown> = {}) {
  const { id: _i, todasEmpresas: _t, situacaoCatalogo: _s, objetivos: _o, obrigatorios: _b, cardsBase: _c, ...resto } = perfilBase();
  return { ...resto, ...extra };
}

describe('catálogo de agentes (E1.1)', () => {
  it('obrigatórios fixos (18/12): nome, saudação e horário; encerramento é opcional', () => {
    expect(OBRIGATORIOS_FIXOS).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
    expect(OBRIGATORIOS_FIXOS).not.toContain('identidade.encerramento');
    expect(IDS_OBRIGAVEIS).toContain('identidade.encerramento');
    for (const id of OBRIGATORIOS_FIXOS) expect(IDS_OBRIGAVEIS).toContain(id);
  });

  it('normalizar põe os fixos, tira repetição e segue a ordem da C2', () => {
    expect(normalizarObrigatorios([])).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
    expect(normalizarObrigatorios(['conhecimento.bases', 'identidade.encerramento', 'identidade.nome'])).toEqual([
      'identidade.nome',
      'identidade.saudacao',
      'identidade.encerramento',
      'horarios.faixas',
      'conhecimento.bases',
    ]);
  });

  it('não aceita ids que saíram da C2 nem dados da empresa', () => {
    for (const id of ['tom.notas', 'tom.formato', 'tom.exemplo', 'comportamento.descricao', 'empresa.cnpj', 'qualquer.coisa']) {
      expect(validarCatalogo({ obrigatorios: [id] }), id).toEqual([{ campo: 'obrigatorios', mensagem: expect.stringContaining(id) }]);
    }
  });

  it('objetivos: id no formato e sem repetição', () => {
    const o = (id: string) => ({ id, titulo: 'T', descricao: '', perguntasGuia: [], exemplos: [] });
    expect(validarCatalogo({ objetivos: [o('qualificar'), o('agendar-visita')] })).toEqual([]);
    expect(validarCatalogo({ objetivos: [o('Qualificar')] })[0]?.campo).toBe('objetivos.0.id');
    expect(validarCatalogo({ objetivos: [o('a'), o('a')] })[0]?.campo).toBe('objetivos.1.id');
  });

  it('schema do PUT: campos do catálogo opcionais; obrigatórios saem normalizados', () => {
    const sem = definicaoPerfilSchema.parse(corpo());
    expect(sem.situacaoCatalogo).toBeUndefined();
    expect(sem.objetivos).toBeUndefined();
    expect(sem.obrigatorios).toBeUndefined();

    const com = definicaoPerfilSchema.parse(
      corpo({ situacaoCatalogo: 'PUBLICADO', objetivos: [{ id: 'cobrar', titulo: 'Cobrar com cordialidade' }], obrigatorios: ['conhecimento.bases'] }),
    );
    expect(com.situacaoCatalogo).toBe('PUBLICADO');
    expect(com.objetivos).toEqual([{ id: 'cobrar', titulo: 'Cobrar com cordialidade', descricao: '', perguntasGuia: [], exemplos: [] }]);
    expect(com.obrigatorios).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas', 'conhecimento.bases']);
  });

  it('schema recusa situação desconhecida e obrigatório fora da C2', () => {
    expect(definicaoPerfilSchema.safeParse(corpo({ situacaoCatalogo: 'ARQUIVADO' })).success).toBe(false);
    const r = definicaoPerfilSchema.safeParse(corpo({ obrigatorios: ['tom.notas'] }));
    expect(r.success).toBe(false);
  });
});

describe('cards da base no catálogo (E3)', () => {
  const card = (id: string, obrigatorio = false): CardBase => ({ id, titulo: `Card ${id}`, paraQueServe: '', exemplo: '', orientacoes: [], obrigatorio });
  const quatro = [card('a', true), card('b', true), card('c'), card('d')];

  it('sem cards no corpo, nada é conferido (o PUT preserva os gravados)', () => {
    expect(validarCards(undefined, 'PUBLICADO')).toEqual([]);
  });

  it('rascunho aceita de 0 a 4 cards; publicado com cards exige 3 a 4, com ao menos 1 obrigatório; sem cards (demonstração) passa', () => {
    expect(validarCards([], 'RASCUNHO')).toEqual([]);
    expect(validarCards([], 'PUBLICADO')).toEqual([]);
    expect(validarCards([card('a')], 'RASCUNHO')).toEqual([]);
    expect(validarCards(quatro, 'PUBLICADO')).toEqual([]);
    expect(validarCards(quatro.slice(0, 2), 'PUBLICADO').map((p) => p.campo)).toEqual(['cardsBase']);
    expect(validarCards([card('a'), card('b'), card('c')], 'PUBLICADO').map((p) => p.campo)).toEqual(['cardsBase']);
  });

  it('no máximo 4 cards e 3 obrigatórios, em qualquer situação', () => {
    expect(validarCards([...quatro, card('e')], 'RASCUNHO')[0]?.mensagem).toContain('no máximo 4');
    expect(validarCards([card('a', true), card('b', true), card('c', true), card('d', true)], 'RASCUNHO')[0]?.mensagem).toContain('no máximo 3');
  });

  it('id do card no formato e sem repetição', () => {
    expect(validarCards([card('Com Espaço')], 'RASCUNHO')[0]?.campo).toBe('cardsBase.0.id');
    expect(validarCards([card('a'), card('a')], 'RASCUNHO')[0]?.campo).toBe('cardsBase.1.id');
  });

  it('validarCatalogo confere os cards junto com a situação', () => {
    expect(validarCatalogo({ situacaoCatalogo: 'PUBLICADO', cardsBase: [card('a')] }).map((p) => p.campo)).toEqual(['cardsBase']);
    expect(validarCatalogo({ situacaoCatalogo: 'RASCUNHO', cardsBase: [card('a')] })).toEqual([]);
  });

  it('lerCards descarta o que não tem formato e completa os textos', () => {
    expect(lerCards(null)).toEqual([]);
    expect(lerCards([{ id: 'x', titulo: 'X', obrigatorio: true, orientacoes: ['um', 2] }, { titulo: 'sem id' }, 'lixo'])).toEqual([
      { id: 'x', titulo: 'X', paraQueServe: '', exemplo: '', orientacoes: ['um'], obrigatorio: true },
    ]);
  });

  it('schema do PUT: cards opcionais, com padrões; publicado com menos de 3 é recusado', () => {
    expect(definicaoPerfilSchema.parse(corpo()).cardsBase).toBeUndefined();
    const ok = definicaoPerfilSchema.parse(corpo({ cardsBase: [{ id: 'faq', titulo: 'Perguntas frequentes' }] }));
    expect(ok.cardsBase).toEqual([{ id: 'faq', titulo: 'Perguntas frequentes', paraQueServe: '', exemplo: '', orientacoes: [], obrigatorio: false }]);
    expect(definicaoPerfilSchema.safeParse(corpo({ situacaoCatalogo: 'PUBLICADO', cardsBase: [{ id: 'faq', titulo: 'Perguntas frequentes', obrigatorio: true }] })).success).toBe(false);
  });
});
