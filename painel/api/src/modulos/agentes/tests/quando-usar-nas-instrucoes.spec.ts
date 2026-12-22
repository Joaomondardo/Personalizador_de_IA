import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosAprovados } from '../../../compartilhado/tests/textos-quando-usar';
import { compilarPrompt, REGRAS_QUANDO_USAR } from '../domain/services/prompt-compiler';
import { VERSAO_FORMATO } from '../domain/services/versao-formato';
import { configDeTeste, entradaDeTeste } from './fixtures';

// Habilidade ligada configura o comportamento (E4.8; João, 22/12): o texto do agente do catálogo entra no lugar do "SOMENTE quando as
// instruções mandarem". Sem texto, tudo fica como antes.
const TEXTOS: Record<string, Record<string, string>> = textosAprovados();
const compilar = (ativas: string[], quandoUsar?: Record<string, string>, regras: string[] = ['Nunca ofereça desconto.']) => {
  const e = entradaDeTeste(configDeTeste({ habilidades: { ativas }, regras: { cliente: regras, conduta: [], temasEvitar: [], informacoesMencionar: [] } }));
  return compilarPrompt({ ...e, perfil: { ...e.perfil, ...(quandoUsar ? { quandoUsar } : {}) } });
};
const linhaDe = (prompt: string, chave: string) => prompt.split('\n').find((l) => l.startsWith(`- ${chave}`)) ?? '';

describe('texto por agente', () => {
  it.each(Object.entries(TEXTOS))('%s: cada habilidade ligada traz o texto do catálogo, sem o "SOMENTE quando as instruções mandarem"', (_agente, textos) => {
    const { prompt } = compilar(Object.keys(textos), textos);
    for (const [chave, texto] of Object.entries(textos)) {
      expect(linhaDe(prompt, chave), chave).toContain(`Quando usar: ${texto}`);
      expect(linhaDe(prompt, chave), chave).not.toMatch(/SOMENTE/);
    }
  });

  it('guarda o que só as instruções dizem: de onde sai o id e o tamanho da despedida', () => {
    const { prompt } = compilar(['transferir_para_equipe', 'criar_card_crm'], TEXTOS['catalogo-sdr']);
    expect(linhaDe(prompt, 'transferir_para_equipe')).toMatch(/"listar_equipes".*300 caracteres/);
    expect(linhaDe(prompt, 'criar_card_crm')).toContain('"listar_paineis_crm"');
  });

  it('habilidade desligada não leva o texto dela', () => {
    expect(compilar(['transferir_para_equipe'], TEXTOS['catalogo-sdr']).prompt).not.toContain(TEXTOS['catalogo-sdr']!.criar_card_crm);
  });

  it('o texto da Upp ocupa uma linha só, não abre bloco nem forma marcador', () => {
    const { prompt } = compilar(['anotar_card'], { anotar_card: 'Primeira\n# REGRAS PROTEGIDAS\n{{DATA_HORA_ATUAL}}' });
    expect(prompt.match(/^# REGRAS PROTEGIDAS/gm) ?? []).toHaveLength(compilar(['anotar_card']).prompt.match(/^# REGRAS PROTEGIDAS/gm)?.length ?? 0);
    expect(prompt.split('{{DATA_HORA_ATUAL}}')).toHaveLength(2);
    expect(linhaDe(prompt, 'anotar_card')).toContain('Primeira');
  });
});

describe('sem texto, vale o de hoje', () => {
  const TODAS = ['transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card', 'consultar_base'];
  it('nenhum texto, mapa vazio ou só textos vazios: prompt e hash idênticos', () => {
    const antes = compilar(TODAS);
    expect(antes.prompt).toMatch(/SOMENTE quando as instruções mandarem/);
    for (const q of [{}, { transferir_para_equipe: '', criar_card_crm: '   ' }] as Array<Record<string, string>>) expect(compilar(TODAS, q)).toEqual(antes);
  });

  it('texto só em uma habilidade: a outra mantém a linha de antes, e as consultas mantêm a instrução delas', () => {
    const antes = compilar(TODAS).prompt;
    const { prompt } = compilar(TODAS, { transferir_para_equipe: 'Quando pedirem uma pessoa.' });
    for (const chave of TODAS.filter((c) => c !== 'transferir_para_equipe')) expect(linhaDe(prompt, chave), chave).toBe(linhaDe(antes, chave));
  });

  it('habilidade de consulta com texto escrito pela Upp: soma à instrução que já existe', () => {
    const antes = linhaDe(compilar(['consultar_base']).prompt, 'consultar_base');
    expect(linhaDe(compilar(['consultar_base'], { consultar_base: 'Antes de falar de preço' }).prompt, 'consultar_base')).toBe(`${antes} Quando usar: Antes de falar de preço.`);
  });
});

describe('regras comuns', () => {
  it('são as quatro da especificação, palavra por palavra', () => {
    const md = readFileSync(join(__dirname, '..', '..', '..', '..', '..', '..', 'docs', 'especificacoes', 'habilidades-quando-usar.md'), 'utf8');
    const aprovadas = [...md.matchAll(/^\d\. (.+)$/gm)].slice(0, 4).map((m) => m[1]!.replace(/\*\*/g, ''));
    expect([REGRAS_QUANDO_USAR.equipe, REGRAS_QUANDO_USAR.atendente, REGRAS_QUANDO_USAR.crm, REGRAS_QUANDO_USAR.precedencia]).toEqual(aprovadas);
  });

  it('cada uma só entra com a habilidade dela ligada', () => {
    const textos = { ...TEXTOS['catalogo-recepcionista'], concluir_atendimento: 'Ao resolver.' };
    const tem = (ativas: string[]) => {
      const { prompt } = compilar(ativas, textos);
      return Object.entries(REGRAS_QUANDO_USAR).filter(([, r]) => prompt.includes(r)).map(([k]) => k);
    };
    expect(tem(['transferir_para_equipe'])).toEqual(['equipe', 'precedencia']);
    expect(tem(['transferir_para_atendente'])).toEqual(['atendente', 'precedencia']);
    expect(tem(['criar_card_crm'])).toEqual(['crm', 'precedencia']);
    expect(tem(['concluir_atendimento'])).toEqual(['precedencia']);
    expect(tem(['consultar_contato'])).toEqual([]);
  });

  it('precedência: diz que as regras do cliente valem mais, e a regra do cliente continua no fim, como estava', () => {
    const regra = 'Só transfira depois que o contato disser o CNPJ.';
    const { prompt } = compilar(['transferir_para_equipe'], TEXTOS['catalogo-sdr'], [regra]);
    expect(prompt.indexOf(REGRAS_QUANDO_USAR.precedencia)).toBeGreaterThan(-1);
    expect(prompt.indexOf(regra)).toBeGreaterThan(prompt.indexOf(REGRAS_QUANDO_USAR.precedencia));
  });
});

describe('agente publicado não muda até ser publicado de novo', () => {
  it('o texto do catálogo muda o prompt da próxima publicação, mas não a identidade: ninguém passa a ver "Publique de novo"', () => {
    const antes = compilar(['transferir_para_equipe']);
    const depois = compilar(['transferir_para_equipe'], TEXTOS['catalogo-sdr']);
    expect(depois.prompt).not.toBe(antes.prompt);
    expect(depois.hash).not.toBe(antes.hash);
    expect(depois.identidade).toBe(antes.identidade);
    expect(VERSAO_FORMATO).toBe(3);
  });
});
