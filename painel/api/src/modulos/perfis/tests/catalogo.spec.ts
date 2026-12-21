import { describe, expect, it } from 'vitest';
import { type CardBase, IDS_OBRIGAVEIS, LIMITE_RESPOSTA_PADRAO, lerCards, lerPerguntas, limiteDaPergunta, normalizarObrigatorios, OBRIGATORIOS_FIXOS, validarCards, validarCatalogo } from '../domain/catalogo';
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
    const o = (id: string) => ({ id, titulo: 'T', descricao: '', perguntas: [], exemplos: [] });
    expect(validarCatalogo({ objetivos: [o('qualificar'), o('agendar-visita')] })).toEqual([]);
    expect(validarCatalogo({ objetivos: [o('Qualificar')] })[0]?.campo).toBe('objetivos.0.id');
    expect(validarCatalogo({ objetivos: [o('a'), o('a')] })[0]?.campo).toBe('objetivos.1.id');
  });

  describe('perguntas do objetivo (Frente P)', () => {
    const objetivo = (perguntas: unknown[]) => ({ id: 'qualificar', titulo: 'Qualificar', descricao: '', exemplos: [], perguntas });
    const parse = (perguntas: unknown[]) => definicaoPerfilSchema.safeParse(corpo({ objetivos: [objetivo(perguntas)] }));
    const problemas = (perguntas: unknown[]) => {
      const r = parse(perguntas);
      return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    };

    it('os três tipos são aceitos; o limite do texto curto e as opções ficam só onde o tipo os usa', () => {
      const r = parse([
        { id: 'foco', texto: '  Quem atender primeiro?  ', tipo: 'texto', limite: 120, opcoes: ['sobra'], instrucaoSim: 'sobra' },
        { id: 'passa-preco', texto: 'Pode passar preço?', tipo: 'sim_nao', limite: 50, instrucaoSim: ' Só da base. ', instrucaoNao: '' },
        { id: 'canal', texto: 'Canal?', tipo: 'escolha', opcoes: [' WhatsApp ', 'E-mail'], limite: 10 },
      ]);
      expect(r.success).toBe(true);
      if (!r.success) return;
      expect(r.data.objetivos![0]!.perguntas).toEqual([
        { id: 'foco', texto: 'Quem atender primeiro?', tipo: 'texto', limite: 120 },
        { id: 'passa-preco', texto: 'Pode passar preço?', tipo: 'sim_nao', instrucaoSim: 'Só da base.' },
        { id: 'canal', texto: 'Canal?', tipo: 'escolha', opcoes: [{ id: 'op-1', texto: 'WhatsApp' }, { id: 'op-2', texto: 'E-mail' }] },
      ]);
    });

    it('sem limite gravado, o texto curto fica no padrão (300, aplicado na leitura)', () => {
      expect(parse([{ id: 'foco', texto: 'Quem?', tipo: 'texto' }]).success).toBe(true);
      expect(LIMITE_RESPOSTA_PADRAO).toBe(300);
      expect(limiteDaPergunta({ id: 'foco', texto: 'Quem?', tipo: 'texto' })).toBe(300);
      expect(limiteDaPergunta({ id: 'foco', texto: 'Quem?', tipo: 'texto', limite: 50 })).toBe(50);
    });

    it('recusa tipo desconhecido, id fora do formato ou repetido, texto vazio e limite fora de 1 a 1000', () => {
      expect(problemas([{ id: 'foco', texto: 'Quem?', tipo: 'numero' }])).toContain('objetivos.0.perguntas.0.tipo');
      expect(problemas([{ id: 'Foco Ruim', texto: 'Quem?', tipo: 'texto' }])).toContain('objetivos.0.perguntas.0.id');
      expect(problemas([{ id: 'a', texto: 'Quem?', tipo: 'texto' }, { id: 'a', texto: 'Onde?', tipo: 'texto' }])).toEqual(['objetivos.0.perguntas.1.id']);
      expect(problemas([{ id: 'a', texto: '   ', tipo: 'texto' }])).toContain('objetivos.0.perguntas.0.texto');
      for (const limite of [0, 1001, 1.5]) expect(problemas([{ id: 'a', texto: 'Quem?', tipo: 'texto', limite }]), String(limite)).toContain('objetivos.0.perguntas.0.limite');
      expect(parse([{ id: 'a', texto: 'Quem?', tipo: 'texto', limite: 1000 }]).success).toBe(true);
    });

    it('escolha exige de 2 a 10 opções diferentes, de até 80 caracteres', () => {
      const escolha = (opcoes?: string[]) => problemas([{ id: 'canal', texto: 'Canal?', tipo: 'escolha', ...(opcoes ? { opcoes } : {}) }]);
      expect(escolha()).toEqual(['objetivos.0.perguntas.0.opcoes']);
      expect(escolha(['Só uma'])).toEqual(['objetivos.0.perguntas.0.opcoes']);
      expect(escolha(['A', 'A'])).toEqual(['objetivos.0.perguntas.0.opcoes']);
      expect(escolha(Array.from({ length: 11 }, (_, i) => `Opção ${i}`))).toContain('objetivos.0.perguntas.0.opcoes');
      expect(escolha(['A', 'x'.repeat(81)])).toContain('objetivos.0.perguntas.0.opcoes.1');
      expect(escolha(['A', 'B'])).toEqual([]);
    });

    it('no máximo 10 perguntas por objetivo', () => {
      const muitas = Array.from({ length: 11 }, (_, i) => ({ id: `p-${i}`, texto: `Pergunta ${i}?`, tipo: 'texto' }));
      expect(problemas(muitas).length).toBeGreaterThan(0);
      expect(problemas(muitas.slice(0, 10))).toEqual([]);
    });

    it('lerPerguntas: objetivo gravado antes (perguntasGuia) vira perguntas de texto curto com o limite padrão; formato novo passa como está', () => {
      expect(lerPerguntas(undefined, ['Quem atende?', 'Onde?'])).toEqual([
        { id: 'pergunta-1', texto: 'Quem atende?', tipo: 'texto' },
        { id: 'pergunta-2', texto: 'Onde?', tipo: 'texto' },
      ]);
      expect(lerPerguntas([{ id: 'a', texto: 'Quem?', tipo: 'texto', limite: 80 }, { sem: 'id' }, { id: 'b', texto: 'x', tipo: 'inventado' }], ['ignorada'])).toEqual([{ id: 'a', texto: 'Quem?', tipo: 'texto', limite: 80 }]);
      expect(lerPerguntas(undefined, undefined)).toEqual([]);
    });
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
    expect(com.objetivos).toEqual([{ id: 'cobrar', titulo: 'Cobrar com cordialidade', descricao: '', perguntas: [], exemplos: [] }]);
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
