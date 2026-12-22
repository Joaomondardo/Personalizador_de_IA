import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHAVES_TOM, TOM_PADRAO, TONS, tomOuPadrao } from '../domain/tons';
import { ehAgenteDeGestor } from '../domain/agente-de-gestor';
import { catalogoTons, sugerir, trocarTom } from '../domain/sugestoes-tom';

// TOM-3 (DEV-362; docs/especificacoes/dev-362-tom.md, E2.2; plano, bloco TOM-3): sugestões por tom e regra da troca de tom.
// Os textos vêm do rascunho parte 2, seção 1 (revisão de 18/12), PENDENTES de aprovação da Upp. O teste lê a tabela do próprio
// rascunho para provar que o código copia os textos sem mudança.

const RASCUNHO = join(__dirname, '../../../../../docs/rascunhos/textos-para-aprovacao-upp-parte-2.md');

/** Linhas da tabela da seção 1: rótulo do tom, saudação e encerramento, sem as aspas. */
function tabelaDoRascunho(): Map<string, { saudacao: string; encerramento: string }> {
  const texto = readFileSync(RASCUNHO, 'utf8').replace(/\r\n/g, '\n');
  const secao = texto.slice(texto.indexOf('## 1. Sugestões de saudação'), texto.indexOf('## 2. Instrução fixa'));
  const linhas = new Map<string, { saudacao: string; encerramento: string }>();
  for (const l of secao.split('\n')) {
    const m = /^\| \*\*(.+?)\*\* \| "(.+)" \| "(.+)" \|$/.exec(l);
    if (m) linhas.set(m[1], { saudacao: m[2], encerramento: m[3] });
  }
  return linhas;
}

describe('catalogoTons (TOM-4: o que a tela recebe da API)', () => {
  it('traz os 6 tons na ordem da lista, com rótulo, descrição, exemplo e as sugestões de cada um', () => {
    const catalogo = catalogoTons();
    expect(catalogo.map((t) => t.chave)).toEqual([...CHAVES_TOM]);
    for (const t of catalogo) {
      const tom = tomOuPadrao(t.chave);
      expect(t).toEqual({ chave: tom.chave, rotulo: tom.rotulo, descricao: tom.descricao, ...sugerir(t.chave) });
    }
  });
});

describe('sugerir(tom, departamento)', () => {
  it('devolve, para cada um dos 6 tons, exatamente a saudação e o encerramento do rascunho parte 2, seção 1', () => {
    const tabela = tabelaDoRascunho();
    expect(tabela.size).toBe(6);
    for (const tom of TONS) {
      const linha = tabela.get(tom.rotulo);
      expect(linha, tom.rotulo).toBeDefined();
      expect(sugerir(tom.chave, null)).toEqual({ exemplo: tom.exemplo, saudacao: linha!.saudacao, encerramento: linha!.encerramento });
    }
  });

  it('guarda {{nome}} e {{empresa}} intactos: a troca é a cada conversa, não na hora de sugerir', () => {
    for (const chave of CHAVES_TOM) {
      const { saudacao, encerramento } = sugerir(chave, null);
      expect(saudacao).toContain('{{nome}}');
      expect(saudacao).toContain('{{empresa}}');
      for (const t of [saudacao, encerramento]) {
        for (const m of t.match(/\{\{[^}]*\}\}/g) ?? []) expect(['{{nome}}', '{{empresa}}']).toContain(m);
      }
    }
  });

  it('ignora o departamento (1ª versão: entra sem efeito)', () => {
    for (const chave of CHAVES_TOM) {
      const base = sugerir(chave, null);
      for (const departamento of [undefined, '', 'Financeiro', 'Comercial', 'Suporte']) expect(sugerir(chave, departamento)).toEqual(base);
    }
  });

  it('tom desconhecido cai no padrão, como o compilador', () => {
    expect(sugerir('inexistente', null)).toEqual(sugerir(TOM_PADRAO, null));
    expect(sugerir('', null)).toEqual(sugerir(tomOuPadrao('').chave, null));
  });

  it('cabe no limite fixo de 150 caracteres, contado no texto como escrito', () => {
    for (const chave of CHAVES_TOM) {
      const { saudacao, encerramento } = sugerir(chave, null);
      expect(saudacao.length).toBeLessThanOrEqual(150);
      expect(encerramento.length).toBeLessThanOrEqual(150);
    }
  });
});

describe('troca de tom', () => {
  const de = 'profissional';
  const para = 'formal';
  const antigo = sugerir(de, null);
  const novo = sugerir(para, null);

  it('texto igual à sugestão do tom anterior troca sem perguntar', () => {
    const r = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento: antigo.encerramento });
    expect(r).toEqual({ saudacao: novo.saudacao, encerramento: novo.encerramento, perguntar: [] });
  });

  it('espaços nas pontas não contam como edição', () => {
    const r = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: `  ${antigo.saudacao} `, encerramento: `${antigo.encerramento}\n` });
    expect(r).toEqual({ saudacao: novo.saudacao, encerramento: novo.encerramento, perguntar: [] });
  });

  it('texto editado não troca sem a resposta do cliente: fica como está e entra em "perguntar"', () => {
    const saudacao = 'Olá! Sou a Ana, da loja. Como posso ajudar?';
    const r = trocarTom({ tomAnterior: de, tomNovo: para, saudacao, encerramento: antigo.encerramento });
    expect(r).toEqual({ saudacao, encerramento: novo.encerramento, perguntar: ['saudacao'] });

    const encerramento = 'Até a próxima!';
    const s = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento });
    expect(s).toEqual({ saudacao: novo.saudacao, encerramento, perguntar: ['encerramento'] });

    const os2 = trocarTom({ tomAnterior: de, tomNovo: para, saudacao, encerramento });
    expect(os2).toEqual({ saudacao, encerramento, perguntar: ['saudacao', 'encerramento'] });
  });

  it('com a resposta do cliente: "usar a sugestão" troca, "manter" mantém, e nada fica para perguntar', () => {
    const saudacao = 'Olá! Sou a Ana, da loja. Como posso ajudar?';
    const encerramento = 'Até a próxima!';
    const entrada = { tomAnterior: de, tomNovo: para, saudacao, encerramento };
    expect(trocarTom(entrada, { saudacao: 'usarSugestao', encerramento: 'usarSugestao' })).toEqual({ saudacao: novo.saudacao, encerramento: novo.encerramento, perguntar: [] });
    expect(trocarTom(entrada, { saudacao: 'manter', encerramento: 'manter' })).toEqual({ saudacao, encerramento, perguntar: [] });
    expect(trocarTom(entrada, { saudacao: 'usarSugestao' })).toEqual({ saudacao: novo.saudacao, encerramento, perguntar: ['encerramento'] });
  });

  it('a resposta não mexe em texto não editado (ele troca de qualquer jeito)', () => {
    const r = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento: antigo.encerramento }, { saudacao: 'manter' });
    expect(r).toEqual({ saudacao: novo.saudacao, encerramento: novo.encerramento, perguntar: [] });
  });

  it('encerramento vazio (opcional, rodada 6) não é "editado": não pergunta e não quebra a troca da saudação', () => {
    for (const vazio of ['', '   ', '\n']) {
      const r = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento: vazio });
      expect(r.perguntar).toEqual([]);
      expect(r.saudacao).toBe(novo.saudacao);
      expect(r.encerramento).toBe('');
    }
    const saudacao = 'Olá! Sou a Ana, da loja. Como posso ajudar?';
    expect(trocarTom({ tomAnterior: de, tomNovo: para, saudacao, encerramento: '' })).toEqual({ saudacao, encerramento: '', perguntar: ['saudacao'] });
  });

  it('o departamento não muda a troca', () => {
    const a = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento: 'x', departamento: 'Financeiro' });
    const b = trocarTom({ tomAnterior: de, tomNovo: para, saudacao: antigo.saudacao, encerramento: 'x' });
    expect(a).toEqual(b);
  });

  it('mesmo tom: nada muda e nada pergunta', () => {
    const r = trocarTom({ tomAnterior: de, tomNovo: de, saudacao: 'editada', encerramento: antigo.encerramento });
    expect(r).toEqual({ saudacao: 'editada', encerramento: antigo.encerramento, perguntar: [] });
  });
});

describe('Gestores: sugestões próprias, iguais em todos os tons (aprovadas pelo João em 22/12, 00h04)', () => {
  const SAUDACAO = 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?';

  it('a saudação é a do gestor e o encerramento é vazio nos 6 tons; exemplo e rótulos do tom não mudam', () => {
    const geral = catalogoTons();
    expect(catalogoTons(true)).toEqual(geral.map((t) => ({ ...t, saudacao: SAUDACAO, encerramento: '' })));
  });

  it('quem é gestor sai do id dos objetivos do modelo, nunca do nome', () => {
    for (const id of ['resumir', 'relatorio-atendimento', 'relatorio-agentes', 'relatorio-completo']) expect(ehAgenteDeGestor([{ id }]), id).toBe(true);
    for (const id of ['qualificar', 'vender', 'triagem', 'segunda-via', 'resolver', 'acompanhar']) expect(ehAgenteDeGestor([{ id }]), id).toBe(false);
    expect(ehAgenteDeGestor([])).toBe(false);
  });

  it('trocar o tom não muda nem pergunta: a sugestão é a mesma, até para o texto antigo ou editado', () => {
    for (const saudacao of [SAUDACAO, sugerir('formal').saudacao, 'Oi, gestor.']) {
      for (const encerramento of ['', sugerir('formal').encerramento]) {
        expect(trocarTom({ tomAnterior: 'formal', tomNovo: 'proximo', saudacao, encerramento, paraGestor: true })).toEqual({ saudacao, encerramento, perguntar: [] });
      }
    }
  });
});
