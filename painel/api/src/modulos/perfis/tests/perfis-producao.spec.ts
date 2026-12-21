import { readFileSync } from 'node:fs';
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
  cardsBase?: Array<{ id: string; titulo: string; paraQueServe: string; exemplo: string; obrigatorio: boolean; orientacoes: string[] }>;
}
interface Seed {
  perfisDeProducao(o?: { comDemonstracao?: boolean }): PerfilSeed[];
  PERFIS_DE_DEMONSTRACAO: string[];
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

  it('G17 (b), João 20/12: os perfis de demonstração não vão para produção; o seed de desenvolvimento continua com os dois', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    expect(seed.PERFIS_DE_DEMONSTRACAO).toEqual(['atendimento-geral', 'pre-vendas']);
    const producao = seed.perfisDeProducao().map((p) => p.chave);
    expect(producao).toHaveLength(8);
    expect(producao.some((c) => seed.PERFIS_DE_DEMONSTRACAO.includes(c))).toBe(false);
    expect(producao.every((c) => c.startsWith('catalogo-'))).toBe(true);
    // Desenvolvimento (scripts/seed.mjs grava `perfis()`): os dois continuam, publicados; os e2e usam o "Atendimento geral".
    const desenvolvimento = seed.perfis({ provedorId: null, modelo: 'm', esforco: null });
    expect(desenvolvimento.filter((p) => seed.PERFIS_DE_DEMONSTRACAO.includes(p.chave)).map((p) => [p.nome, p.situacaoCatalogo])).toEqual([
      ['Atendimento geral', 'PUBLICADO'], ['Pré-vendas', 'PUBLICADO'],
    ]);
    // Só para os testes de migração: o bootstrap de antes de 20/12 levava os dois.
    expect(seed.perfisDeProducao({ comDemonstracao: true }).map((p) => p.chave).slice(0, 2)).toEqual(['atendimento-geral', 'pre-vendas']);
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

  it('cards dos 4 modelos em rascunho: iguais, campo a campo, à especificação aprovada; continuam em rascunho e o Gestor tem só 2', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const doc = readFileSync(join(__dirname, '..', '..', '..', '..', '..', '..', 'docs', 'especificacoes', 'cards-base-modelos-em-rascunho.md'), 'utf8');
    // Cada seção "## N. Modelo" do documento tem uma tabela com uma linha por card (a primeira célula é o id entre crases).
    const daEspecificacao = (titulo: string) => {
      const secao = doc.split(/^## /m).find((parte) => new RegExp(`^\\d+\\. ${titulo}\\r?\\n`).test(parte));
      if (!secao) throw new Error(`Seção "${titulo}" não encontrada na especificação.`);
      return secao.split(/\r?\n/).filter((linha) => linha.startsWith('| `')).map((linha) => {
        const [id = '', tituloCard = '', paraQueServe = '', orientacoes = '', exemplo = '', obrigatorio = ''] = linha.split('|').slice(1).map((c) => c.trim());
        return { id: id.replace(/`/g, ''), titulo: tituloCard, paraQueServe, exemplo, orientacoes: orientacoes.split('; '), obrigatorio: obrigatorio.startsWith('sim') };
      });
    };
    const modelos = { Vendedor: 4, 'Customer Success': 4, Suporte: 4, 'Gestor de Atendimento': 2 };
    for (const lista of [seed.perfisDeProducao(), seed.perfis({ provedorId: null, modelo: 'm', esforco: null })]) {
      for (const [nome, quantos] of Object.entries(modelos)) {
        const p = lista.find((x) => x.nome === nome);
        expect(p?.situacaoCatalogo, nome).toBe('RASCUNHO');
        expect(p?.cardsBase, nome).toHaveLength(quantos);
        expect(p?.cardsBase, nome).toEqual(daEspecificacao(nome));
        expect(validarCards(p?.cardsBase as never, 'RASCUNHO'), nome).toEqual([]);
      }
    }
    // O Gestor de Atendimento não tem perguntas frequentes e só o primeiro card é obrigatório (itens 92 e 94).
    const gestor = seed.perfisDeProducao().find((x) => x.nome === 'Gestor de Atendimento');
    expect(gestor?.cardsBase?.map((c) => `${c.id}${c.obrigatorio ? ' *' : ''}`)).toEqual(['equipes-responsaveis *', 'criterios-qualidade']);
  });
});
