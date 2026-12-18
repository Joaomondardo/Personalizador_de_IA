import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REGRAS_PROTEGIDAS_PADRAO } from '../domain/campos';
import type { DefinicaoPerfil } from '../domain/perfil';
import { normalizarPadroes, validarDefinicaoPerfil } from '../domain/services/definicao-perfil';
import { jsonEstavel } from '../domain/services/json-estavel';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

function definicao(extra: Partial<DefinicaoPerfil> = {}): DefinicaoPerfil {
  const { id: _id, todasEmpresas: _t, ...resto } = perfilBase();
  return { ...resto, ...extra };
}

const campos = (d: DefinicaoPerfil) => validarDefinicaoPerfil(d).map((p) => p.campo);

describe('validarDefinicaoPerfil', () => {
  it('uma definição completa é válida', () => {
    expect(validarDefinicaoPerfil(definicao())).toEqual([]);
  });

  it('os perfis do seed são válidos (guarda contra divergência com o seed)', async () => {
    const seed = await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href);
    for (const p of seed.perfis({ provedorId: 'p', modelo: 'gpt-5-mini', esforco: 'medium' })) {
      const def: DefinicaoPerfil = {
        nome: p.nome, descricao: p.descricao, funcao: p.funcao, idioma: 'português do Brasil',
        regrasProtegidas: seed.REGRAS_PROTEGIDAS, padroes: p.padroes, permissoes: p.permissoes,
        habilidades: p.habilidades, limites: p.limites, ativo: true,
      };
      expect(validarDefinicaoPerfil(def), p.nome).toEqual([]);
    }
  });

  describe('limites de consumo por mensagem (ADR teto-de-tokens, 6.1)', () => {
    const com = (limites: Record<string, number>) => definicao({ limites: { ...perfilBase().limites, ...limites } });

    it('são opcionais: ausentes valem o padrão do código (perfis existentes seguem válidos)', () => {
      expect(campos(definicao())).toEqual([]);
    });
    it('aceitam inteiros de 1.000 a 50.000, com o limite até o máximo', () => {
      expect(campos(com({ 'consumo.limitePorMensagem': 5000, 'consumo.maximoAbsoluto': 10_000 }))).toEqual([]);
      expect(campos(com({ 'consumo.limitePorMensagem': 1000, 'consumo.maximoAbsoluto': 1000 }))).toEqual([]);
      expect(campos(com({ 'consumo.limitePorMensagem': 50_000, 'consumo.maximoAbsoluto': 50_000 }))).toEqual([]);
      expect(campos(com({ 'consumo.maximoAbsoluto': 50_000 }))).toEqual([]);
    });
    it('recusa fora da faixa e não inteiro, apontando a chave', () => {
      expect(campos(com({ 'consumo.limitePorMensagem': 999 }))).toEqual(['limites.consumo.limitePorMensagem']);
      expect(campos(com({ 'consumo.maximoAbsoluto': 50_001 }))).toEqual(['limites.consumo.maximoAbsoluto']);
      expect(campos(com({ 'consumo.limitePorMensagem': 5000.5 }))).toEqual(['limites.consumo.limitePorMensagem']);
    });
    it('recusa limite acima do máximo (inclusive contra o padrão de 10.000 quando só o limite vem)', () => {
      expect(campos(com({ 'consumo.limitePorMensagem': 8000, 'consumo.maximoAbsoluto': 6000 }))).toEqual(['limites.consumo.maximoAbsoluto']);
      expect(campos(com({ 'consumo.limitePorMensagem': 12_000 }))).toEqual(['limites.consumo.limitePorMensagem']);
    });
  });

  it('permissoes precisa cobrir exatamente as folhas conhecidas', () => {
    const d = definicao();
    delete d.permissoes['objetivo.descricao'];
    (d.permissoes as Record<string, string>)['identidade.inexistente'] = 'edicao';
    (d.permissoes as Record<string, string>)['tom.preset'] = 'admin';
    expect(campos(d).sort()).toEqual(['permissoes.identidade.inexistente', 'permissoes.objetivo.descricao', 'permissoes.tom.preset']);
  });

  it('habilidades: nível e chave válidos', () => {
    const d = definicao({ habilidades: { 'Chave Ruim': 'edicao', consultar_base: 'tudo' as never } });
    expect(campos(d).sort()).toEqual(['habilidades.Chave Ruim', 'habilidades.consultar_base']);
  });

  it('as quatro regras protegidas padrão não podem ser removidas, mas novas podem ser adicionadas', () => {
    const semUma = definicao({ regrasProtegidas: REGRAS_PROTEGIDAS_PADRAO.filter((r) => r.id !== 'sem-invencao') });
    expect(validarDefinicaoPerfil(semUma)).toEqual([{ campo: 'regrasProtegidas', mensagem: expect.stringContaining('sem-invencao') }]);
    const comNova = definicao({ regrasProtegidas: [...REGRAS_PROTEGIDAS_PADRAO, { id: 'nova-regra', texto: 'Nunca prometer prazo.', visivelCliente: false }] });
    expect(validarDefinicaoPerfil(comNova)).toEqual([]);
  });

  it('regras: id repetido ou inválido e texto vazio', () => {
    const d = definicao({
      regrasProtegidas: [...REGRAS_PROTEGIDAS_PADRAO, { id: 'idioma', texto: 'repetida', visivelCliente: true }, { id: 'Id Ruim', texto: ' ', visivelCliente: true }],
    });
    expect(campos(d).sort()).toEqual(['regrasProtegidas.4.id', 'regrasProtegidas.5.id', 'regrasProtegidas.5.texto']);
  });

  it('limites: chaves conhecidas, obrigatórias e valores positivos', () => {
    const d = definicao();
    delete d.limites['resposta.tamanhoMaximo'];
    d.limites['campo.invalido'] = 10;
    d.limites['objetivo.descricao'] = 0;
    expect(campos(d).sort()).toEqual(['limites.campo.invalido', 'limites.objetivo.descricao', 'limites.resposta.tamanhoMaximo']);
  });

  it('comportamento.descricao: limite obrigatório e no máximo 4000 (teto do campo, menor que o geral)', () => {
    const d = definicao();
    d.limites['comportamento.descricao'] = 4001;
    expect(validarDefinicaoPerfil(d)).toEqual([{ campo: 'limites.comportamento.descricao', mensagem: 'Use um número inteiro de 1 a 4000.' }]);
    d.limites['comportamento.descricao'] = 4000;
    expect(validarDefinicaoPerfil(d)).toEqual([]);
    delete d.limites['comportamento.descricao'];
    expect(campos(d)).toEqual(['limites.comportamento.descricao']);
  });

  it('padroes: faltando folha, valor inválido e texto acima do limite do próprio perfil', () => {
    const d = definicao();
    const padroes = d.padroes as Record<string, Record<string, unknown>>;
    delete padroes.objetivo!.descricao;
    padroes.identidade!.nome = 'x'.repeat(21);
    padroes.tom!.preset = 'informal';
    expect(validarDefinicaoPerfil(d).map((p) => p.campo).sort()).toEqual(['padroes.identidade.nome', 'padroes.objetivo.descricao', 'padroes.tom.preset']);
  });

  it('padroes não precisa de conhecimento.bases (vínculos ficam fora da config)', () => {
    expect(campos(definicao())).not.toContain('padroes.conhecimento.bases');
  });
});

describe('normalizarPadroes', () => {
  it('mantém só as folhas conhecidas', () => {
    const saida = normalizarPadroes({ ...(perfilBase().padroes), segredo: 'x', ia: { ...(perfilBase().padroes.ia as object), lixo: 1 } });
    expect(JSON.stringify(saida)).not.toContain('segredo');
    expect(JSON.stringify(saida)).not.toContain('lixo');
    expect(saida).toHaveProperty(['ia', 'modelo']);
  });
});

describe('definicaoPerfilSchema (zod)', () => {
  const corpo = () => {
    const { id: _i, todasEmpresas: _t, cardsBase: _c, ...resto } = perfilBase();
    return resto;
  };

  it('aceita o corpo completo e aplica os padrões de idioma e ativo', () => {
    const { idioma: _i, ativo: _a, ...semPadroes } = corpo();
    const r = definicaoPerfilSchema.safeParse(semPadroes);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.idioma).toBe('português do Brasil');
      expect(r.data.ativo).toBe(true);
    }
  });

  it('devolve os problemas por campo (permissões, regras e limites)', () => {
    const c = corpo();
    delete (c.permissoes as Record<string, unknown>)['ia.modelo'];
    c.regrasProtegidas = c.regrasProtegidas.slice(1);
    const r = definicaoPerfilSchema.safeParse(c);
    expect(r.success).toBe(false);
    if (!r.success) {
      const caminhos = r.error.issues.map((i) => i.path.join('.'));
      expect(caminhos).toContain('permissoes.ia.modelo');
      expect(caminhos).toContain('regrasProtegidas');
    }
  });

  it('recusa tipos errados antes das regras do domínio', () => {
    expect(definicaoPerfilSchema.safeParse({ ...corpo(), limites: { 'objetivo.descricao': 'x' } }).success).toBe(false);
    expect(definicaoPerfilSchema.safeParse({ ...corpo(), nome: '' }).success).toBe(false);
  });
});

describe('jsonEstavel', () => {
  it('ignora a ordem das chaves', () => {
    expect(jsonEstavel({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: 2 } })).toBe(jsonEstavel({ a: { c: 2, d: [1, { y: 2, z: 1 }] }, b: 1 }));
    expect(jsonEstavel({ a: 1 })).not.toBe(jsonEstavel({ a: 2 }));
  });
});
