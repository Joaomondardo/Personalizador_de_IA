import { describe, expect, it } from 'vitest';
import { compararPorEtapa, etapaDoEditor } from '../domain/services/comparar-configs';
import type { ContextoResumo } from '../domain/services/resumo-por-etapa';
import { CAMPOS_PERMISSAO } from '../domain/config-agente';
import { configDeTeste } from './fixtures';

// HIS-1 (DEV-366), C10 (João, 18/12, como dono da E5; respostas, seção 5.4, itens 45 e 57): a comparação de versões é uma lista por etapa
// do editor, cada uma com os campos que mudaram e o antes e depois. O mesmo formato serve à revisão final antes de publicar.
const copia = () => JSON.parse(JSON.stringify(configDeTeste())) as Record<string, any>;
const ctx: ContextoResumo = { permissoes: Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, 'edicao' as const])), objetivos: [], nomesHabilidades: {}, nomesProvedores: {} };

describe('comparação por etapa do editor (HIS-1)', () => {
  it('agrupa por etapa, na ordem do editor, só com as etapas que mudaram', () => {
    const a = copia();
    const b = copia();
    b.tom.preset = 'formal';
    b.identidade.nome = 'Outro nome';
    b.ia.temperatura = 0.9;
    b.formatacao.instrucoes = 'Outra';
    const etapas = compararPorEtapa(a, b, ctx);
    // O nome do agente é do passo 1 ("Quem é o agente", G4).
    expect(etapas.map((e) => e.etapa)).toEqual(['quem', 'identidade', 'respostas']);
    expect(etapas[0]!.mudancas).toEqual([
      { campo: 'identidade.nome', rotulo: 'Nome do agente', tipo: 'editado', antes: { texto: 'Lia', bruto: 'Lia' }, depois: { texto: 'Outro nome', bruto: 'Outro nome' }, de: a.identidade.nome, para: 'Outro nome' },
    ]);
    expect(etapas[1]!.mudancas).toEqual([
      { campo: 'tom.preset', rotulo: 'Estilo de tom', tipo: 'editado', antes: { texto: 'Natural e Próximo', bruto: 'proximo' }, depois: { texto: 'Formal e Objetivo', bruto: 'formal' }, de: a.tom.preset, para: 'formal' },
    ]);
    // Na tela, a IA e a formatação são uma etapa só ("respostas"); a ordem dentro da etapa segue a dos campos.
    expect(etapas[2]!.mudancas.map((m) => m.campo)).toEqual(['formatacao.instrucoes', 'ia.temperatura']);
  });

  it('sem mudança, a lista é vazia', () => {
    expect(compararPorEtapa(copia(), copia(), ctx)).toEqual([]);
  });

  it('cada campo cai na etapa do editor: nome em quem; objetivo e perguntas em objetivo; saudação em identidade; IA, memória e problemas em respostas', () => {
    expect(etapaDoEditor('identidade.nome')).toBe('quem');
    expect(etapaDoEditor('objetivo.respostas')).toBe('objetivo');
    expect(etapaDoEditor('objetivo.id')).toBe('objetivo');
    expect(etapaDoEditor('tom.preset')).toBe('identidade');
    expect(etapaDoEditor('identidade.saudacao')).toBe('identidade');
    expect(etapaDoEditor('identidade.encerramento')).toBe('identidade');
    expect(etapaDoEditor('ia.modelo')).toBe('respostas');
    expect(etapaDoEditor('ia.envio')).toBe('respostas');
    expect(etapaDoEditor('memoria.modo')).toBe('respostas');
    expect(etapaDoEditor('problemas.mensagem')).toBe('respostas');
    expect(etapaDoEditor('conhecimento.bases')).toBe('conhecimento');
    expect(etapaDoEditor('habilidades.ativas')).toBe('habilidades');
    expect(etapaDoEditor('regras.cliente')).toBe('regras');
    expect(etapaDoEditor('regras.temasEvitar')).toBe('regras');
    expect(etapaDoEditor('regras.informacoesMencionar')).toBe('regras');
  });

  it('campo oculto ao papel (ausente das duas configs) não aparece', () => {
    const a = copia();
    const b = copia();
    delete a.ia;
    delete b.ia;
    b.tom.preset = 'formal';
    expect(compararPorEtapa(a, b, ctx).flatMap((e) => e.mudancas.map((m) => m.campo))).toEqual(['tom.preset']);
  });

  it('conhecimento.bases compara só base e revisão; memoria.modo ausente vale sessao', () => {
    const a = copia();
    const b = copia();
    a.conhecimento = { bases: [{ baseId: 'x', revisaoId: 'y', baseNome: 'X', numero: 1 }] };
    b.conhecimento = { bases: [{ baseId: 'x', revisaoId: 'y', baseNome: 'Nome novo', numero: 1 }] };
    delete a.memoria;
    b.memoria = { modo: 'sessao' };
    expect(compararPorEtapa(a, b, ctx)).toEqual([]);
  });
});
