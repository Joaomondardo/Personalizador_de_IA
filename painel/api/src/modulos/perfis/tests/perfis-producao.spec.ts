import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validarCards } from '../domain/catalogo';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';

interface PerfilSeed {
  chave: string;
  nome: string;
  descricao: string;
  funcao: string;
  padroes: Record<string, unknown>;
  permissoes: Record<string, string>;
  habilidades: Record<string, string>;
  limites: Record<string, number>;
  situacaoCatalogo?: string;
  objetivos?: unknown[];
  obrigatorios?: string[];
  cardsBase?: Array<{ id: string; titulo: string; obrigatorio: boolean; orientacoes: string[] }>;
}
interface Seed {
  perfisDeProducao(): PerfilSeed[];
  catalogoHabilidades(o: { apenasImplementadas: boolean }): Array<{ chave: string }>;
  REGRAS_PROTEGIDAS: unknown[];
  perfis(p: { provedorId: string | null; modelo: string; esforco: string | null }): PerfilSeed[];
}

describe('perfis padrão do bootstrap de produção', () => {
  it('passam na mesma validação do POST /profiles e só citam habilidades do catálogo de produção', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const catalogo = new Set(seed.catalogoHabilidades({ apenasImplementadas: true }).map((h) => h.chave));
    const perfis = seed.perfisDeProducao();
    expect(perfis.map((p) => p.nome)).toEqual([
      'Atendimento geral', 'Pré-vendas',
      'Financeiro', 'SDR', 'SDR consultivo', 'Recepcionista / Triagem', 'Vendedor', 'Customer Success', 'Suporte', 'Gestor de Atendimento',
    ]);
    for (const p of perfis) {
      const corpo = {
        nome: p.nome, descricao: p.descricao, funcao: p.funcao, idioma: 'português do Brasil',
        regrasProtegidas: seed.REGRAS_PROTEGIDAS, padroes: p.padroes, permissoes: p.permissoes, habilidades: p.habilidades, limites: p.limites, ativo: true,
        situacaoCatalogo: p.situacaoCatalogo, objetivos: p.objetivos, obrigatorios: p.obrigatorios, cardsBase: p.cardsBase,
      };
      const r = definicaoPerfilSchema.safeParse(corpo);
      expect(r.success, JSON.stringify(r.success ? [] : r.error.issues)).toBe(true);
      expect(Object.keys(p.habilidades).every((k) => catalogo.has(k))).toBe(true);
      const ativas = (p.padroes.habilidades as { ativas: string[] }).ativas;
      expect(ativas.every((k) => catalogo.has(k))).toBe(true);
      expect((p.padroes.ia as { tetoTokens: unknown }).tetoTokens).toEqual({ ativo: true, valor: 20000 });
    }
  });

  it('catálogo (18/12): em produção os 8 modelos nascem em rascunho (textos PENDENTE); no seed entram os 4 aprovados', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const producao = seed.perfisDeProducao().filter((p) => p.chave.startsWith('catalogo-'));
    expect(producao).toHaveLength(8);
    expect(producao.every((p) => p.situacaoCatalogo === 'RASCUNHO')).toBe(true);
    const publicados = seed.perfis({ provedorId: null, modelo: 'm', esforco: null }).filter((p) => p.chave.startsWith('catalogo-') && p.situacaoCatalogo === 'PUBLICADO');
    expect(publicados.map((p) => p.nome)).toEqual(['Financeiro', 'SDR', 'SDR consultivo', 'Recepcionista / Triagem']);
    for (const p of producao) {
      expect(p.obrigatorios?.slice(0, 3)).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas']);
      expect(p.obrigatorios).not.toContain('identidade.encerramento');
      expect(p.objetivos?.length).toBeGreaterThan(0);
    }
  });

  it('cards da base (E3, aprovados em 18/12): os 4 publicados têm 4 cards, de 1 a 3 obrigatórios, e passam na regra de publicar', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const publicados = seed.perfis({ provedorId: null, modelo: 'm', esforco: null }).filter((p) => p.chave.startsWith('catalogo-') && p.situacaoCatalogo === 'PUBLICADO');
    const titulos = Object.fromEntries(publicados.map((p) => [p.nome, (p.cardsBase ?? []).map((c) => `${c.titulo}${c.obrigatorio ? ' *' : ''}`)]));
    expect(titulos).toEqual({
      Financeiro: ['Como atender cada pedido *', 'Cobrança e negociação *', 'Identificação e sigilo *', 'Perguntas frequentes'],
      SDR: ['Produtos e serviços *', 'Regiões atendidas *', 'O que perguntar ao interessado *', 'Perguntas frequentes'],
      'SDR consultivo': ['Catálogo de produtos e aplicações *', 'Diagnóstico da necessidade *', 'Outros assuntos e limites *', 'Perguntas frequentes'],
      'Recepcionista / Triagem': ['O que a empresa faz e seus setores *', 'Assuntos que chegam *', 'O que perguntar em cada assunto', 'Perguntas frequentes'],
    });
    for (const p of publicados) {
      expect(validarCards(p.cardsBase as never, 'PUBLICADO'), p.nome).toEqual([]);
      expect(p.cardsBase?.every((c) => c.orientacoes.length > 0)).toBe(true);
    }
    // Fora da base (respostas, item 53): dados da empresa, horários, transferência e follow-up.
    const todos = publicados.flatMap((p) => p.cardsBase ?? []).map((c) => c.titulo.toLowerCase());
    expect(todos.some((t) => /horário|transfer|follow/.test(t))).toBe(false);
  });
});
