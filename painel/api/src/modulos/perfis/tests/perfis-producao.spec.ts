import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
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
}
interface Seed {
  perfisDeProducao(): PerfilSeed[];
  catalogoHabilidades(o: { apenasImplementadas: boolean }): Array<{ chave: string }>;
  REGRAS_PROTEGIDAS: unknown[];
}

describe('perfis padrão do bootstrap de produção', () => {
  it('passam na mesma validação do POST /profiles e só citam habilidades do catálogo de produção', async () => {
    const seed = (await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href)) as Seed;
    const catalogo = new Set(seed.catalogoHabilidades({ apenasImplementadas: true }).map((h) => h.chave));
    const perfis = seed.perfisDeProducao();
    expect(perfis.map((p) => p.nome)).toEqual(['Atendimento geral', 'Pré-vendas']);
    for (const p of perfis) {
      const corpo = {
        nome: p.nome, descricao: p.descricao, funcao: p.funcao, idioma: 'português do Brasil',
        regrasProtegidas: seed.REGRAS_PROTEGIDAS, padroes: p.padroes, permissoes: p.permissoes, habilidades: p.habilidades, limites: p.limites, ativo: true,
      };
      const r = definicaoPerfilSchema.safeParse(corpo);
      expect(r.success, JSON.stringify(r.success ? [] : r.error.issues)).toBe(true);
      expect(Object.keys(p.habilidades).every((k) => catalogo.has(k))).toBe(true);
      const ativas = (p.padroes.habilidades as { ativas: string[] }).ativas;
      expect(ativas.every((k) => catalogo.has(k))).toBe(true);
      expect((p.padroes.ia as { tetoTokens: unknown }).tetoTokens).toEqual({ ativo: true, valor: 20000 });
    }
  });
});
