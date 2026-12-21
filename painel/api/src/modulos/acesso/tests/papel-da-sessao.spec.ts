import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { PAPEIS, temAcesso } from '../../../compartilhado/domain/papeis';
import { papelDaSessao, pessoaReservada, rotuloReservado } from '../domain/services/papel-da-sessao';

const AGORA = 1_800_000_000_000;
const base = { contaMaster: true, assinada: true, pessoaId: 'pessoa-1', concessao: { papel: 'MASTER' as const, ultimaRevogacaoEmMs: null, rotulo: 'Ana' }, emitidaEmMs: AGORA, aceitaFicticios: false };

describe('U1: papelDaSessao', () => {
  it('sem assinatura dá UPP_SEM_ACESSO, mesmo com pessoaId concedida', () => {
    expect(papelDaSessao({ ...base, assinada: false })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...base, assinada: false, concessao: null })).toBe('UPP_SEM_ACESSO');
  });
  it('assinada sem pessoaId dá UPP_SEM_ACESSO; com concessão vigente dá MASTER; sem linha dá UPP_SEM_ACESSO', () => {
    expect(papelDaSessao({ ...base, pessoaId: undefined })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...base, pessoaId: null })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao(base)).toBe('MASTER');
    expect(papelDaSessao({ ...base, concessao: { papel: null, ultimaRevogacaoEmMs: null, rotulo: null } })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...base, concessao: null })).toBe('UPP_SEM_ACESSO');
  });
  it('revogada: cookie 30 s ou mais depois da revogação dá UPP_SEM_ACESSO; antes disso é sessão inválida, mesmo reconcedida', () => {
    const rev = AGORA - 60_000;
    expect(papelDaSessao({ ...base, emitidaEmMs: rev + 30_000, concessao: { papel: null, ultimaRevogacaoEmMs: rev, rotulo: null } })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...base, emitidaEmMs: rev + 29_999, concessao: { papel: null, ultimaRevogacaoEmMs: rev, rotulo: null } })).toBeNull();
    expect(papelDaSessao({ ...base, emitidaEmMs: rev - 1, concessao: { papel: 'MASTER', ultimaRevogacaoEmMs: rev, rotulo: 'Ana' } })).toBeNull();
    expect(papelDaSessao({ ...base, emitidaEmMs: rev + 30_000, concessao: { papel: 'MASTER', ultimaRevogacaoEmMs: rev, rotulo: 'Ana' } })).toBe('MASTER');
  });
  it('prefixo reservado em qualquer caixa dá UPP_SEM_ACESSO sem aceitaFicticios; com ele, segue a concessão', () => {
    for (const p of ['demo-upp', 'DEMO-x', 'Aceite-x', 'e2e-upp', 'E2E-Y']) {
      expect(papelDaSessao({ ...base, pessoaId: p })).toBe('UPP_SEM_ACESSO');
      expect(papelDaSessao({ ...base, pessoaId: p, aceitaFicticios: true })).toBe('MASTER');
    }
    expect(pessoaReservada('demonstracao')).toBe(false);
  });
  it('acesso de equipe: UPP, com as mesmas exigências do de administrador (assinatura, pessoa, sem prefixo reservado)', () => {
    const equipe = { ...base, concessao: { papel: 'UPP' as const, ultimaRevogacaoEmMs: null, rotulo: 'Eva' } };
    expect(papelDaSessao(equipe)).toBe('UPP');
    expect(papelDaSessao({ ...equipe, assinada: false })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...equipe, pessoaId: null })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...equipe, pessoaId: 'demo-eva' })).toBe('UPP_SEM_ACESSO');
    expect(papelDaSessao({ ...equipe, concessao: { ...equipe.concessao, ultimaRevogacaoEmMs: AGORA } })).toBeNull();
  });
  it('papel que a regra não conhece no livro nunca vira acesso', () => {
    for (const papel of ['CLIENTE_GESTOR', 'SISTEMA', 'master', '']) {
      expect(papelDaSessao({ ...base, concessao: { papel: papel as 'MASTER', ultimaRevogacaoEmMs: null, rotulo: 'Ana' } }), papel).toBe('UPP_SEM_ACESSO');
    }
  });
  it('UPP só nasce de concessão de equipe, e a conta cliente dá CLIENTE_GESTOR', () => {
    for (const assinada of [true, false]) for (const concessao of [base.concessao, null]) expect(papelDaSessao({ ...base, assinada, concessao })).not.toBe('UPP');
    expect(papelDaSessao({ ...base, contaMaster: false, assinada: false, concessao: null, pessoaId: undefined })).toBe('CLIENTE_GESTOR');
  });
  it('rotuloReservado: prefixos do gatilho sem espaços e em minúsculas', () => {
    for (const r of ['quebra de vidro: x', ' Quebra  de\u00a0Vidro:x', 'OPERADOR: Fulano', 'operador:x']) expect(rotuloReservado(r), r).toBe(true);
    for (const r of ['Ana Souza', 'Quebra de vidro sem dois pontos', 'Operadora: x']) expect(rotuloReservado(r), r).toBe(false);
  });
});

describe('U7: UPP_SEM_ACESSO e lista positiva', () => {
  it('ContextoAcesso.deUsuario com UPP_SEM_ACESSO dá escopo tenant; MASTER dá global', () => {
    const d = { usuarioId: 'u', usuarioNome: 'n', tenantId: 't', requestId: 'r' };
    expect(ContextoAcesso.deUsuario({ ...d, papel: 'UPP_SEM_ACESSO' }).escopo).toBe('tenant');
    expect(ContextoAcesso.deUsuario({ ...d, papel: 'UPP_SEM_ACESSO' }).ehUpp).toBe(false);
    expect(ContextoAcesso.deUsuario({ ...d, papel: 'MASTER' }).escopo).toBe('global');
  });
  it('temAcesso: só MASTER, UPP, CLIENTE_GESTOR e CLIENTE_LEITOR', () => {
    expect(PAPEIS.filter(temAcesso)).toEqual(['MASTER', 'UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR']);
    for (const p of ['UPP_SEM_ACESSO', 'SISTEMA', '', 'master', 'QUALQUER']) expect(temAcesso(p)).toBe(false);
  });
});
