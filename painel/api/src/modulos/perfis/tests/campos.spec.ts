import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CAMPOS_COM_LIMITE, CAMPOS_DE_CONFIG, CAMPOS_PERMISSAO, CHAVE_LIMITE_RESPOSTA, REGRAS_PROTEGIDAS_PADRAO } from '../domain/campos';

interface DadosSeed {
  CAMPOS_PERMISSAO: string[];
  REGRAS_PROTEGIDAS: Array<{ id: string; texto: string; visivelCliente: boolean }>;
  perfis(p: { provedorId: string; modelo: string; esforco: string | null }): Array<{
    padroes: Record<string, unknown>;
    limites: Record<string, number>;
  }>;
}

async function dadosSeed(): Promise<DadosSeed> {
  const caminho = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs');
  return import(pathToFileURL(caminho).href);
}

// Proteção contra divergência: a tabela de perfis é copiada da de agentes (módulos não se importam).
describe('tabela de campos do módulo perfis', () => {
  it('tem as mesmas 21 folhas do seed (e, portanto, de agentes/domain)', async () => {
    const seed = await dadosSeed();
    expect(CAMPOS_PERMISSAO).toHaveLength(21);
    expect([...CAMPOS_PERMISSAO].sort()).toEqual([...seed.CAMPOS_PERMISSAO].sort());
  });

  it('os campos de limite são os do seed e as folhas de config são as 20 sem conhecimento.bases', async () => {
    const seed = await dadosSeed();
    const limitesDoSeed = Object.keys(seed.perfis({ provedorId: 'p', modelo: 'm', esforco: null })[0]!.limites).sort();
    expect([...CAMPOS_COM_LIMITE, CHAVE_LIMITE_RESPOSTA].sort()).toEqual(limitesDoSeed);
    expect(CAMPOS_DE_CONFIG).toHaveLength(20);
    expect(CAMPOS_DE_CONFIG).not.toContain('conhecimento.bases');
  });

  it('as quatro regras protegidas padrão são as do seed', async () => {
    const seed = await dadosSeed();
    expect(REGRAS_PROTEGIDAS_PADRAO).toEqual(seed.REGRAS_PROTEGIDAS);
  });
});

describe('catálogo de conduta no modelo de perfil', () => {
  it('GET /profiles/modelo devolve catalogoConduta na ordem de exibição', async () => {
    const { modeloDePerfil } = await import('../domain/services/visao-perfil');
    expect(modeloDePerfil().catalogoConduta.map((r) => r.id)).toEqual(['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes']);
  });
});
