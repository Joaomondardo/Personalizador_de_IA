import { describe, expect, it } from 'vitest';
import { converterHabilidadesRetiradas, semHabilidadesRetiradas } from '../../../compartilhado/domain/config-acoes';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { normalizarRascunho, patchSemHabilidadesRetiradas } from '../domain/config-padrao';
import { definicaoSemHabilidadesRetiradas } from '../../perfis/domain/services/habilidades-retiradas';
import type { DefinicaoPerfil } from '../../perfis/domain/perfil';
import { configDeTeste, entradaDeTeste } from './fixtures';

const equipe = { chave: 'comercial', tipo: 'equipe', id: 'eq-1', nome: 'Comercial', quandoUsar: 'Pedido de proposta' };
const maria = { chave: 'maria', tipo: 'atendente', id: 'at-1', nome: 'Maria' };

describe('habilidade retirada transferir_atendimento', () => {
  it('rascunho antigo: a chave é ignorada ao ler e o manifesto e o hash saem iguais aos de um rascunho sem ela', () => {
    const comAntiga = configDeTeste({ habilidades: { ativas: ['consultar_base', 'transferir_atendimento'], acoes: { transferir_atendimento: { destinos: [equipe] } } } as never });
    const limpo = configDeTeste({ habilidades: { ativas: ['consultar_base'] } });
    const a = compilarPrompt(entradaDeTeste(comAntiga));
    const b = compilarPrompt(entradaDeTeste(limpo));
    expect(a.execucao.habilidades).toEqual(['consultar_base']);
    expect(a.execucao.acoes_por_habilidade).toBeUndefined();
    expect(a.hash).toBe(b.hash);
    expect(normalizarRascunho(comAntiga).habilidades).toEqual({ ativas: ['consultar_base'], acoes: {} });
  });

  it('PATCH: a chave sai de habilidades.ativas e de habilidades.acoes sem erro; o resto do patch fica', () => {
    const patch = {
      'habilidades.ativas': ['consultar_base', 'transferir_atendimento', 'transferir_para_equipe'],
      'habilidades.acoes': { transferir_atendimento: { destinos: [equipe] }, transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] } },
      'tom.notas': 'oi',
    };
    const limpo = patchSemHabilidadesRetiradas(patch);
    expect(limpo['habilidades.ativas']).toEqual(['consultar_base', 'transferir_para_equipe']);
    expect(Object.keys(limpo['habilidades.acoes'] as object)).toEqual(['transferir_para_equipe']);
    expect(limpo['tom.notas']).toBe('oi');
    expect(patch['habilidades.ativas']).toHaveLength(3); // não altera o original
    const semNada = { 'tom.notas': 'x' };
    expect(patchSemHabilidadesRetiradas(semNada)).toEqual(semNada);
  });

  it('restaurar versão antiga: sem destinos liga as duas novas, sem limite', () => {
    const r = converterHabilidadesRetiradas({ ativas: ['consultar_base', 'transferir_atendimento'], acoes: { transferir_atendimento: {} } });
    expect(r.ativas).toEqual(['consultar_base', 'transferir_para_equipe', 'transferir_para_atendente']);
    expect(r.acoes).toEqual({});
  });

  it('restaurar versão antiga: com destinos reparte por tipo e liga só o tipo que tem destino', () => {
    const so = converterHabilidadesRetiradas({ ativas: ['transferir_atendimento'], acoes: { transferir_atendimento: { destinos: [equipe] } } });
    expect(so.ativas).toEqual(['transferir_para_equipe']);
    expect(so.acoes).toEqual({ transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] } });
    const dois = converterHabilidadesRetiradas({ ativas: ['transferir_atendimento'], acoes: { transferir_atendimento: { destinos: [equipe, maria] } } });
    expect(dois.ativas).toEqual(['transferir_para_equipe', 'transferir_para_atendente']);
    expect(dois.acoes).toEqual({
      transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] },
      transferir_para_atendente: { destinos: [{ chave: 'maria', id: 'at-1', nome: 'Maria' }] },
    });
  });

  it('restaurar: habilidade nova já ligada não é sobrescrita; sem a antiga ativa a conversão só descarta a chave', () => {
    const r = converterHabilidadesRetiradas({ ativas: ['transferir_atendimento', 'transferir_para_equipe'], acoes: { transferir_para_equipe: { destinos: [{ chave: 'a', id: 'x', nome: 'A' }] } } });
    expect(r.ativas).toEqual(['transferir_para_equipe', 'transferir_para_atendente']);
    expect(r.acoes).toEqual({ transferir_para_equipe: { destinos: [{ chave: 'a', id: 'x', nome: 'A' }] } });
    const parada = { ativas: ['consultar_base'], acoes: { transferir_atendimento: { destinos: [equipe] } } };
    expect(converterHabilidadesRetiradas(parada)).toEqual({ ativas: ['consultar_base'], acoes: {} });
    const intacta = { ativas: ['consultar_base'] };
    expect(semHabilidadesRetiradas(intacta)).toBe(intacta);
  });

  it('perfil: a chave é descartada do nível por habilidade e dos padrões, sem mexer no resto', () => {
    const def = {
      habilidades: { consultar_base: 'edicao', transferir_atendimento: 'edicao' },
      padroes: { tom: { preset: 'formal' }, habilidades: { ativas: ['consultar_base', 'transferir_atendimento'], acoes: { transferir_atendimento: { destinos: [equipe] } } } },
    } as unknown as DefinicaoPerfil;
    const r = definicaoSemHabilidadesRetiradas(def);
    expect(r.habilidades).toEqual({ consultar_base: 'edicao' });
    expect(r.padroes).toEqual({ tom: { preset: 'formal' }, habilidades: { ativas: ['consultar_base'], acoes: {} } });
  });
});
