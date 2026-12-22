// Registro da Upp (DEV-361, entrega 7): o que cada linha mostra e, principalmente, o que ela nunca mostra.
import { describe, expect, it } from 'vitest';
import type { RegistroAuditoria } from '../../auditoria/application/api/auditoria.api';
import { linhaDoRegistro, TIPOS_DO_QUADRO } from '../application/services/linha-do-registro';

const bruto = (p: Partial<RegistroAuditoria>): RegistroAuditoria => ({
  id: 'id-1', tenantId: 't', autorId: 'autor-secreto', autorNome: 'Marina Fictícia', papel: 'MASTER', tipo: 'agente.publicado', entidade: 'agent',
  entidadeId: 'a', resumo: 'RESUMO QUE NÃO SAI', mudancas: null, requestId: 'req', criadoEm: new Date('2026-12-21T19:48:00Z'), ...p,
});
const acao = (tipo: string, mudancas: unknown = null) => linhaDoRegistro(bruto({ tipo, mudancas })).acao;

describe('linhaDoRegistro', () => {
  it('devolve só os campos combinados: nada do resumo, do id da pessoa, do pedido ou das mudanças', () => {
    const l = linhaDoRegistro(bruto({ mudancas: { versao: 4, nota: 'NOTA', testada: true, consumo: { total: 9 }, telefone: '+5548999990000', token: 'abc' } }));
    expect(l).toEqual({ id: 'id-1', quando: '2026-12-21T19:48:00.000Z', pessoa: 'Marina Fictícia', origem: 'UPP', tipo: 'agente.publicado', acao: 'Publicou a versão 4', versao: 4, revisao: null, campos: [] });
  });

  it('só nomes de campo conhecidos saem; número só sai se for número inteiro', () => {
    const l = linhaDoRegistro(bruto({ tipo: 'agente.alteracao_negada', mudancas: { campos: ['ia.modelo', 'horarios.faixas', '+5548999990000', 'sk-segredo', { a: 1 }, 7], revisao: '12 texto', versao: 1.5 } }));
    expect(l).toMatchObject({ campos: ['ia.modelo', 'horarios.faixas'], versao: null, revisao: null });
    expect(linhaDoRegistro(bruto({ mudancas: ['x'] }))).toMatchObject({ campos: [], versao: null, acao: 'Publicou uma versão' });
  });

  it.each([['MASTER', 'UPP'], ['UPP', 'UPP'], ['CLIENTE_GESTOR', 'CLIENTE'], ['CLIENTE_LEITOR', 'CLIENTE'], ['SISTEMA', 'SISTEMA'], ['', 'SISTEMA']])('papel %s vem de %s', (papel, origem) => {
    expect(linhaDoRegistro(bruto({ papel })).origem).toBe(origem);
  });

  it('nos dados da empresa, separa o rascunho do que vale na hora (nome interno, produtos e serviços)', () => {
    expect(acao('tenant.dados_alterados', { campos: ['cnpj', 'horario'] })).toBe('Editou o rascunho');
    expect(acao('tenant.dados_alterados', { campos: ['nome', 'produtos'] })).toBe('Mudou o nome interno ou os produtos e serviços');
    expect(acao('empresa.publicada', { numero: 2 })).toBe('Publicou a versão 2');
    expect(acao('empresa.versao_restaurada', { numero: 1 })).toBe('Restaurou a versão 1 no rascunho');
  });

  it('checagem de conflito (DEV-364): mostra a confirmação e a falha com a versão, sem motivo, assinatura nem id da checagem', () => {
    expect(acao('agente.conflito_confirmado', { versao: 4 })).toBe('Confirmou o conflito de regras ao publicar a versão 4');
    const l = linhaDoRegistro(bruto({ tipo: 'agente.checagem_nao_rodou', mudancas: { versao: 5, motivo: 'CHAVE_RECUSADA', assinatura: 'abc', checagemId: 'x', duracaoMs: 15000 } }));
    expect(l).toMatchObject({ acao: 'Checagem de conflito não rodou ao publicar a versão 5', versao: 5, campos: [] });
    expect(JSON.stringify(l)).not.toMatch(/CHAVE_RECUSADA|abc|15000/);
  });

  it('todo tipo de cada quadro tem uma ação escrita, e tipo de fora não vira linha', () => {
    for (const tipo of Object.values(TIPOS_DO_QUADRO).flat()) expect(acao(tipo), tipo).toMatch(/^[A-ZÁ]/);
    expect(() => acao('agente.webhook_gerado')).toThrow();
  });
});
