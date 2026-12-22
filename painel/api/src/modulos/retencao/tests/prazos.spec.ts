import { describe, expect, it } from 'vitest';
import {
  CATEGORIAS_RETENCAO,
  diasEfetivos,
  normalizarPrazos,
  PISO_DIAS,
  PRAZOS_PADRAO,
  TABELA_DA_CATEGORIA,
} from '../domain/prazos';

describe('prazos de retenção', () => {
  it('padrão do produto e mapeamento para as tabelas', () => {
    expect(PRAZOS_PADRAO).toEqual({ rastro: 90, testeMensagens: 30, consumo: 365, consumoVisao: 365, acoes: 365, auditoria: 365, checagensConflito: 90, numerosAtendimento: 400, coletasAtendimento: 30 });
    expect(TABELA_DA_CATEGORIA).toEqual({
      rastro: 'execution_traces',
      testeMensagens: 'test_messages',
      consumo: 'token_audits',
      consumoVisao: 'vision_usages',
      acoes: 'action_logs',
      auditoria: 'audit_logs',
      checagensConflito: 'checagens_conflito',
      numerosAtendimento: 'service_metrics_daily',
      coletasAtendimento: 'service_metrics_collections',
    });
  });

  it('pisos espelham a função SQL e o padrão nunca fica abaixo do piso', () => {
    expect(PISO_DIAS).toEqual({ execution_traces: 7, test_messages: 7, token_audits: 90, vision_usages: 90, action_logs: 90, audit_logs: 180, checagens_conflito: 90, service_metrics_daily: 62, service_metrics_collections: 7 });
    for (const c of CATEGORIAS_RETENCAO) expect(PRAZOS_PADRAO[c]).toBeGreaterThanOrEqual(PISO_DIAS[TABELA_DA_CATEGORIA[c]]);
  });

  it('sem setting ou com valor que não é objeto vale o padrão', () => {
    for (const v of [null, undefined, 42, 'x', [], true]) expect(normalizarPrazos(v)).toEqual(PRAZOS_PADRAO);
  });

  it('aceita inteiros de 1 a 3650, inclusive em texto', () => {
    expect(normalizarPrazos({ rastro: 1, testeMensagens: '15', consumo: 3650, acoes: 180, auditoria: 400 })).toEqual({
      rastro: 1,
      testeMensagens: 15,
      consumo: 3650,
      consumoVisao: 365,
      acoes: 180,
      auditoria: 400,
      checagensConflito: 90,
      numerosAtendimento: 400,
      coletasAtendimento: 30,
    });
  });

  it('cada valor inválido cai no padrão sem afetar os outros', () => {
    expect(normalizarPrazos({ rastro: 0, testeMensagens: 3651, consumo: 10.5, acoes: 'abc', auditoria: -1 })).toEqual(PRAZOS_PADRAO);
    expect(normalizarPrazos({ rastro: 60, consumo: '', acoes: null, auditoria: Number.NaN })).toEqual({ ...PRAZOS_PADRAO, rastro: 60 });
  });

  it('ignora chaves desconhecidas', () => {
    expect(normalizarPrazos({ outra: 1, rastro: 45 })).toEqual({ ...PRAZOS_PADRAO, rastro: 45 });
  });

  it('prazo abaixo do piso vale o piso, como no banco', () => {
    expect(diasEfetivos('execution_traces', 1)).toBe(7);
    expect(diasEfetivos('audit_logs', 90)).toBe(180);
    expect(diasEfetivos('token_audits', 365)).toBe(365);
  });
});
