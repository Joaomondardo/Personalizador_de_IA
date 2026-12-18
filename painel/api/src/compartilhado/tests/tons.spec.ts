import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHAVES_TOM, TOM_PADRAO, TONS, tomOuPadrao } from '../domain/tons';
import { DEFINICAO_CAMPOS } from '../../modulos/perfis/domain/campos';
import { compilarPrompt } from '../../modulos/agentes/domain/services/prompt-compiler';
import { configDeTeste, entradaDeTeste } from '../../modulos/agentes/tests/fixtures';

// TOM-1 (docs/especificacoes/dev-362-tom.md; docs/planos/ordem-de-implementacao-joao.md, bloco TOM-1): lista única dos 6 tons,
// lida pela validação (PRESETS_TOM em perfis/domain/campos.ts) e pelo compilador (TOM em prompt-compiler.ts).
// Os textos são os que já estavam no código (os novos esperam a aprovação da Upp): a instrução vem do TOM do compilador.

// Cópia literal do `TOM` do prompt-compiler.ts antes da lista única: a instrução de cada tom não pode mudar neste bloco.
const INSTRUCAO_ANTES: Record<string, string> = {
  profissional: 'Profissional e acolhedor: linguagem educada e segura, que demonstra atenção e cuidado com quem está falando.',
  proximo: 'Natural e próximo: linguagem simpática e natural, como uma conversa do dia a dia, sem perder o respeito.',
  formal: 'Formal e objetivo: linguagem educada e profissional, sem gírias, indo direto ao ponto.',
  consultivo: 'Consultivo e persuasivo: faça perguntas para entender a necessidade, oriente como um especialista e mostre os benefícios do que recomenda, sem pressionar e sem exagerar.',
  tecnico: 'Técnico e didático: linguagem precisa, com os termos corretos do assunto, explicando passo a passo de um jeito fácil de entender.',
  descontraido: 'Descontraído e humanizado: linguagem leve e informal, calorosa, como uma pessoa conversando, sem perder o respeito.',
};

const tomDoPrompt = (preset: string) => {
  const base = configDeTeste();
  // `preset` como texto livre de propósito: o teste também passa tons fora da lista.
  return compilarPrompt(entradaDeTeste({ ...base, tom: { ...base.tom, preset: preset as typeof base.tom.preset } })).prompt;
};

describe('lista única de tons', () => {
  it('tem exatamente os 6 tons, nesta ordem, sem chave repetida', () => {
    expect(CHAVES_TOM).toEqual(['profissional', 'proximo', 'formal', 'consultivo', 'tecnico', 'descontraido']);
    expect(new Set(CHAVES_TOM).size).toBe(6);
    expect(TONS).toHaveLength(6);
  });

  it('todo tom tem rótulo, descrição, exemplo e instrução', () => {
    for (const tom of TONS) {
      expect(tom.rotulo.trim(), tom.chave).not.toBe('');
      expect(tom.descricao.trim(), tom.chave).not.toBe('');
      expect(tom.instrucao.trim(), tom.chave).not.toBe('');
      expect((tom.exemplo ?? '').trim(), tom.chave).not.toBe('');
    }
  });

  // TOM-4: o exemplo de cada tom é o "Exemplo de resposta" do rascunho parte 1, seção 1, PENDENTE de aprovação da Upp, copiado sem mudança.
  it('o exemplo de cada tom é o do rascunho parte 1, seção 1', () => {
    const texto = readFileSync(join(__dirname, '../../../../../docs/rascunhos/textos-para-aprovacao-upp.md'), 'utf8').replace(/\r\n/g, '\n');
    const secao = texto.slice(texto.indexOf('## 1. Os 6 tons'), texto.indexOf('## 2. '));
    const exemplos = [...secao.matchAll(/^\| \*\*Exemplo de resposta\*\* \[PROPOSTA\] \| "(.+)" \|$/gm)].map((m) => m[1]);
    expect(exemplos).toHaveLength(6);
    expect(TONS.map((t) => t.exemplo)).toEqual(exemplos);
  });

  it('a instrução de cada tom continua exatamente a de antes', () => {
    for (const tom of TONS) expect(tom.instrucao, tom.chave).toBe(INSTRUCAO_ANTES[tom.chave]);
  });

  it('o padrão é proximo e tom desconhecido cai em proximo', () => {
    expect(TOM_PADRAO).toBe('proximo');
    expect(tomOuPadrao('formal').chave).toBe('formal');
    expect(tomOuPadrao('inexistente').chave).toBe('proximo');
    expect(tomOuPadrao('').chave).toBe('proximo');
    expect(tomOuPadrao('toString').chave).toBe('proximo');
  });
});

describe('a validação e o compilador usam a mesma lista', () => {
  it('PRESETS_TOM (valores de tom.preset) é a lista única', () => {
    const def = DEFINICAO_CAMPOS['tom.preset'];
    expect(def.tipo).toBe('enum');
    expect(def.valores).toBe(CHAVES_TOM);
  });

  it('o compilador gera a instrução de cada tom da lista', () => {
    for (const tom of TONS) expect(tomDoPrompt(tom.chave), tom.chave).toContain(`Tom de voz: ${tom.instrucao}`);
  });

  it('no compilador, tom desconhecido cai em proximo', () => {
    expect(tomDoPrompt('inexistente')).toContain(`Tom de voz: ${INSTRUCAO_ANTES.proximo}`);
    expect(tomDoPrompt('toString')).toContain(`Tom de voz: ${INSTRUCAO_ANTES.proximo}`);
  });
});
