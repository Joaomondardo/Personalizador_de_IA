import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CAMPOS_COM_LIMITE as COM_LIMITE_PERFIS, CAMPOS_PERMISSAO as PERMISSAO_PERFIS, CHAVE_LIMITE_RESPOSTA as CHAVE_LIMITE_PERFIS } from '../../perfis/domain/campos';
import { CAMPOS_COM_LIMITE, CAMPOS_PERMISSAO, CHAVE_LIMITE_RESPOSTA, type ConfigAgente } from '../domain/config-agente';

interface DadosSeed {
  CAMPOS_PERMISSAO: string[];
  IDS_CONDUTA: string[];
  HABILIDADES: Array<{ chave: string; fase: number; implementada: boolean }>;
  REGRAS_PROTEGIDAS: Array<{ id: string; texto: string; visivelCliente: boolean }>;
  perfis(p: { provedorId: string; modelo: string; esforco: string | null }): Array<{
    nome: string;
    padroes: ConfigAgente;
    permissoes: Record<string, string>;
    habilidades: Record<string, string>;
    limites: Record<string, number>;
    objetivos?: Array<{ id: string }>;
  }>;
}

async function dadosSeed(): Promise<DadosSeed> {
  const caminho = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs');
  return import(pathToFileURL(caminho).href);
}

describe('tabela das 25 folhas: as TRÊS cópias (perfis, agentes e seed) são idênticas', () => {
  // `agentes/domain` usa a tabela em funções puras (comparar-configs, compilador); importá-la de `perfis` pela Api
  // criaria dependência domínio -> outro módulo. Por isso a cópia fica, e este teste a guarda.
  it('mesmas folhas, mesmos campos com limite e mesma chave do limite de resposta', async () => {
    const seed = await dadosSeed();
    const perfis = [...PERMISSAO_PERFIS].sort();
    expect(perfis).toHaveLength(25);
    expect([...CAMPOS_PERMISSAO].sort()).toEqual(perfis);
    expect([...seed.CAMPOS_PERMISSAO].sort()).toEqual(perfis);
    expect([...CAMPOS_COM_LIMITE].sort()).toEqual([...COM_LIMITE_PERFIS].sort());
    expect(CHAVE_LIMITE_RESPOSTA).toBe(CHAVE_LIMITE_PERFIS);
  });
});

describe('perfis do seed seguem o formato do rascunho (tipos de agentes/domain)', () => {
  it('as folhas de permissão do seed são exatamente as do domínio', async () => {
    const seed = await dadosSeed();
    expect([...seed.CAMPOS_PERMISSAO].sort()).toEqual([...CAMPOS_PERMISSAO].sort());
  });

  it('cada perfil cobre todas as folhas, tem as quatro regras e limites para os campos de texto', async () => {
    const seed = await dadosSeed();
    expect(seed.REGRAS_PROTEGIDAS).toHaveLength(4);
    const perfis = seed.perfis({ provedorId: 'p', modelo: 'm', esforco: null });
    expect(perfis).toHaveLength(11); // 2 de demonstração + 9 do catálogo (E1.1 e Gestor de Relatórios, ficha 009)
    for (const p of perfis) {
      expect(Object.keys(p.permissoes).sort()).toEqual([...CAMPOS_PERMISSAO].sort());
      for (const campo of [...CAMPOS_COM_LIMITE, CHAVE_LIMITE_RESPOSTA]) expect(p.limites[campo], `${p.nome}:${campo}`).toBeGreaterThan(0);
      for (const chave of p.padroes.habilidades.ativas) expect(seed.HABILIDADES.some((h) => h.chave === chave && h.implementada)).toBe(true);
    }
  });

  it('os dois perfis diferem nas permissões (campos ocultos; só `memoria.modo` fica em leitura: quem muda é a Upp)', async () => {
    const [geral, prevendas] = (await dadosSeed()).perfis({ provedorId: 'p', modelo: 'm', esforco: null });
    expect(Object.values(geral!.permissoes)).toContain('oculto');
    for (const perfil of [geral!, prevendas!]) {
      const emLeitura = Object.entries(perfil.permissoes).filter(([, n]) => n === 'leitura').map(([c]) => c);
      expect(emLeitura).toEqual(['memoria.modo']);
    }
    // 19/12: `ia.envio` (oculto) e `problemas.mensagem` (edicao) valem para todos os perfis; o que diferencia o Pré-vendas são as habilidades ocultas.
    const ocultos = (p: { permissoes: Record<string, string>; habilidades: Record<string, string> }) => [...Object.values(p.permissoes), ...Object.values(p.habilidades)].filter((n) => n === 'oculto').length;
    expect(ocultos(prevendas!)).toBeGreaterThan(ocultos(geral!));
    for (const perfil of [geral!, prevendas!]) {
      expect(perfil.permissoes['ia.envio']).toBe('oculto');
      expect(perfil.permissoes['problemas.mensagem']).toBe('edicao');
    }
  });
});

describe('regras de conduta', () => {
  it('o seed usa os mesmos ids do catálogo do domínio, e o padrão é todas ligadas', async () => {
    const seed = await dadosSeed();
    const { IDS_CONDUTA } = await import('../../../compartilhado/domain/regras-conduta');
    expect(seed.IDS_CONDUTA).toEqual([...IDS_CONDUTA]);
    for (const perfil of seed.perfis({ provedorId: 'x', modelo: 'm', esforco: null })) {
      expect(perfil.padroes.regras.conduta).toEqual([...IDS_CONDUTA]);
      expect(perfil.padroes.ia.temperatura).toBeNull();
      for (const campo of ['regras.conduta', 'regras.cliente', 'ia.temperatura', 'ia.provedorId', 'ia.modelo', 'ia.esforco']) expect(perfil.permissoes[campo], campo).toBe('edicao');
    }
  });
});

describe('saudação e encerramento (SAU-2)', () => {
  it('cada perfil libera os dois campos para edição e traz como padrão a sugestão do seu tom (os Gestores, a deles)', async () => {
    const { sugerir } = await import('../../../compartilhado/domain/sugestoes-tom');
    const { ehAgenteDeGestor } = await import('../../../compartilhado/domain/agente-de-gestor');
    for (const perfil of (await dadosSeed()).perfis({ provedorId: 'p', modelo: 'm', esforco: null })) {
      const gestor = ehAgenteDeGestor(perfil.objetivos ?? []);
      expect(gestor, perfil.nome).toBe(perfil.nome.startsWith('Gestor de '));
      const sugestao = sugerir(perfil.padroes.tom.preset, null, gestor);
      expect(perfil.padroes.identidade.saudacao, perfil.nome).toBe(sugestao.saudacao);
      expect(perfil.padroes.identidade.encerramento, perfil.nome).toBe(sugestao.encerramento);
      expect(perfil.permissoes['identidade.saudacao'], perfil.nome).toBe('edicao');
      expect(perfil.permissoes['identidade.encerramento'], perfil.nome).toBe('edicao');
      expect(perfil.limites).not.toHaveProperty('identidade.saudacao');
      expect(perfil.limites).not.toHaveProperty('identidade.encerramento');
    }
  });
});
