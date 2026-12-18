import { describe, expect, it } from 'vitest';
import { formatoConfigAcaoValido, pendenciaDeConfigAcao } from '../domain/config-acoes';

const destino = (chave: string, mais: Record<string, unknown> = {}) => ({ chave, tipo: 'equipe', id: `id-${chave}`, nome: chave.toUpperCase(), ...mais });

describe('configuração das ações de atendimento', () => {
  it('transferir: de 1 a 20 destinos com chave snake_case única; tipo equipe ou atendente', () => {
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('comercial'), destino('maria', { tipo: 'atendente' })] })).toBe(true);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: Array.from({ length: 21 }, (_, i) => destino(`d${i}`)) })).toBe(false);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: Array.from({ length: 20 }, (_, i) => destino(`d${i}`)) })).toBe(true);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('a'), destino('a')] })).toBe(false);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('Comercial Geral')] })).toBe(false);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('a', { tipo: 'robo' })] })).toBe(false);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('a', { quandoUsar: 'x'.repeat(201) })] })).toBe(false);
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: [destino('a', { extra: 1 })] })).toBe(false);
  });

  it('concluir: CSAT é um de três valores', () => {
    for (const csat of ['INTERACTION_ONLY', 'ALWAYS', 'NEVER']) expect(formatoConfigAcaoValido('concluir_atendimento', { csat })).toBe(true);
    expect(formatoConfigAcaoValido('concluir_atendimento', { csat: 'SEMPRE' })).toBe(false);
  });

  it('atualizar contato: etiquetas até 30, campos até 20, opção exige opções, chave do campo segura', () => {
    expect(formatoConfigAcaoValido('atualizar_contato', { permitirNome: true })).toBe(true);
    expect(formatoConfigAcaoValido('atualizar_contato', { etiquetas: Array.from({ length: 31 }, (_, i) => ({ chave: `t${i}`, id: `i${i}`, nome: 'T' })) })).toBe(false);
    expect(formatoConfigAcaoValido('atualizar_contato', { campos: Array.from({ length: 21 }, (_, i) => ({ chave: `c${i}`, nome: 'C', tipo: 'texto' })) })).toBe(false);
    expect(formatoConfigAcaoValido('atualizar_contato', { campos: [{ chave: 'plano', nome: 'P', tipo: 'opcao' }] })).toBe(false);
    expect(formatoConfigAcaoValido('atualizar_contato', { campos: [{ chave: 'plano', nome: 'P', tipo: 'opcao', opcoes: ['A', 'B'] }] })).toBe(true);
    expect(formatoConfigAcaoValido('atualizar_contato', { campos: [{ chave: '../x', nome: 'P', tipo: 'texto' }] })).toBe(false);
  });

  it('habilidade desconhecida passa livre (formato genérico); pendência só para as três', () => {
    expect(formatoConfigAcaoValido('outra_habilidade', { qualquer: 1 })).toBe(true);
    expect(pendenciaDeConfigAcao('consultar_base', undefined)).toBeNull();
  });

  it('pendências: a configuração é limite opcional; só a presente e fora do formato bloqueia', () => {
    for (const chave of ['transferir_atendimento', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm']) {
      expect(pendenciaDeConfigAcao(chave, undefined), chave).toBeNull();
      expect(pendenciaDeConfigAcao(chave, {}), chave).toBeNull();
    }
    expect(pendenciaDeConfigAcao('transferir_atendimento', { destinos: [] })).toBeNull();
    expect(pendenciaDeConfigAcao('transferir_atendimento', { destinos: [destino('a'), destino('a')] })?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    expect(pendenciaDeConfigAcao('transferir_atendimento', { destinos: [destino('a')] })).toBeNull();
    expect(pendenciaDeConfigAcao('concluir_atendimento', { csat: 'NEVER' })).toBeNull();
    expect(pendenciaDeConfigAcao('concluir_atendimento', { csat: 'SEMPRE' })?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirNome: false })).toBeNull();
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: true })).toBeNull();
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: 'sim' })?.mensagem).toMatch(/[a-z]/);
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: 'sim' })?.mensagem).not.toMatch(/—|–/);
  });
});
