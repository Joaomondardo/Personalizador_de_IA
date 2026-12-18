import { describe, expect, it } from 'vitest';
import { CSAT_PADRAO, formatoConfigAcaoValido, pendenciaDeConfigAcao } from '../domain/config-acoes';

const destino = (chave: string, mais: Record<string, unknown> = {}) => ({ chave, id: `id-${chave}`, nome: chave.toUpperCase(), ...mais });

describe('configuração das ações de atendimento', () => {
  it('transferir para equipe e para atendente: até 20 destinos com chave snake_case única; a habilidade antiga não tem mais esquema', () => {
    for (const chave of ['transferir_para_equipe', 'transferir_para_atendente']) {
      expect(formatoConfigAcaoValido(chave, { destinos: [destino('comercial'), destino('maria')] }), chave).toBe(true);
      expect(formatoConfigAcaoValido(chave, { destinos: Array.from({ length: 21 }, (_, i) => destino(`d${i}`)) }), chave).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: Array.from({ length: 20 }, (_, i) => destino(`d${i}`)) }), chave).toBe(true);
      expect(formatoConfigAcaoValido(chave, { destinos: [destino('a'), destino('a')] }), chave).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: [destino('Comercial Geral')] }), chave).toBe(false);
      expect(formatoConfigAcaoValido(chave, { destinos: [{ chave: 'a', nome: 'A' }] }), chave).toBe(false);
    }
    // Sem esquema próprio vale só o formato genérico, como qualquer chave desconhecida; e não gera pendência.
    expect(formatoConfigAcaoValido('transferir_atendimento', { destinos: 'qualquer coisa' })).toBe(true);
    expect(pendenciaDeConfigAcao('transferir_atendimento', { destinos: 'qualquer coisa' })).toBeNull();
  });

  it('concluir: a pesquisa de satisfação saiu da v2 (SAU-1, João, 18/12): o campo csat não existe e quem o envia é recusado', () => {
    expect(CSAT_PADRAO).toBe('NEVER');
    expect(formatoConfigAcaoValido('concluir_atendimento', {})).toBe(true);
    for (const csat of ['INTERACTION_ONLY', 'ALWAYS', 'NEVER', 'SEMPRE']) expect(formatoConfigAcaoValido('concluir_atendimento', { csat }), csat).toBe(false);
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
    for (const chave of ['transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm']) {
      expect(pendenciaDeConfigAcao(chave, undefined), chave).toBeNull();
      expect(pendenciaDeConfigAcao(chave, {}), chave).toBeNull();
    }
    expect(pendenciaDeConfigAcao('transferir_para_equipe', { destinos: [] })).toBeNull();
    expect(pendenciaDeConfigAcao('transferir_para_equipe', { destinos: [destino('a'), destino('a')] })?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    expect(pendenciaDeConfigAcao('transferir_para_equipe', { destinos: [destino('a')] })).toBeNull();
    expect(pendenciaDeConfigAcao('concluir_atendimento', {})).toBeNull();
    expect(pendenciaDeConfigAcao('concluir_atendimento', { csat: 'NEVER' })?.codigo).toBe('ACAO_CONFIGURACAO_INVALIDA');
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirNome: false })).toBeNull();
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: true })).toBeNull();
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: 'sim' })?.mensagem).toMatch(/[a-z]/);
    expect(pendenciaDeConfigAcao('atualizar_contato', { permitirEmail: 'sim' })?.mensagem).not.toMatch(/—|–/);
  });
});
