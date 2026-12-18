import { describe, expect, it } from 'vitest';
import { CAMPOS_PERMISSAO as CAMPOS_PERFIL, DEFINICAO_CAMPOS } from '../../perfis/domain/campos';
import { validarValorCampo } from '../../perfis/domain/services/valor-campo';
import { CAMPOS_PERMISSAO } from '../domain/config-agente';
import { configVazia, normalizarConfig } from '../domain/config-padrao';
import { hashRascunho } from '../domain/hash';
import { compararConfigs } from '../domain/services/comparar-configs';
import { compilarPrompt } from '../domain/services/prompt-compiler';
import { etapaDoCampo } from '../domain/services/validacao-publicacao';
import { configDeTeste, entradaDeTeste } from './fixtures';

describe('memória da conversa (memoria.modo)', () => {
  it('é uma folha das duas tabelas de campos, no catálogo do perfil como enum de sessao e contato', () => {
    expect(CAMPOS_PERMISSAO).toContain('memoria.modo');
    expect([...CAMPOS_PERFIL].sort()).toEqual([...CAMPOS_PERMISSAO].sort());
    expect(DEFINICAO_CAMPOS['memoria.modo']).toEqual({ tipo: 'enum', valores: ['sessao', 'contato'] });
  });

  it('o padrão é por sessão, também para rascunho e versão antigos sem a seção', () => {
    expect(configVazia().memoria).toEqual({ modo: 'sessao' });
    const antigo: Record<string, unknown> = { ...configDeTeste() };
    delete antigo.memoria;
    expect(normalizarConfig(antigo).memoria).toEqual({ modo: 'sessao' });
  });

  it('valida só sessao e contato', () => {
    expect(validarValorCampo('memoria.modo', 'sessao', {})).toBeNull();
    expect(validarValorCampo('memoria.modo', 'contato', {})).toBeNull();
    for (const ruim of ['para-sempre', '', null, 3, { modo: 'contato' }]) expect(validarValorCampo('memoria.modo', ruim, {})).toMatchObject({ motivo: 'TIPO_INVALIDO' });
  });

  it('o campo aparece na etapa "IA e formatação"', () => {
    expect(etapaDoCampo('memoria.modo')).toBe('respostas');
  });

  it('entra no hash do rascunho quando é por contato, e por sessão (ou ausente) não muda o hash de quem já existia', () => {
    const sem: Record<string, unknown> = { ...configDeTeste() };
    delete sem.memoria;
    const sessao = configDeTeste({ memoria: { modo: 'sessao' } });
    const contato = configDeTeste({ memoria: { modo: 'contato' } });
    expect(hashRascunho(sessao, [])).toBe(hashRascunho(sem, []));
    expect(hashRascunho(contato, [])).not.toBe(hashRascunho(sessao, []));
  });

  it('manifesto: só leva `memoria` quando é por contato (por sessão o manifesto e o hash do teste ficam como antes)', () => {
    const sessao = compilarPrompt(entradaDeTeste(configDeTeste({ memoria: { modo: 'sessao' } })));
    const contato = compilarPrompt(entradaDeTeste(configDeTeste({ memoria: { modo: 'contato' } })));
    expect('memoria' in sessao.execucao).toBe(false);
    expect(contato.execucao.memoria).toEqual({ modo: 'contato' });
    expect(contato.hash).not.toBe(sessao.hash);
    const sem: Record<string, unknown> = { ...configDeTeste() };
    delete sem.memoria;
    expect(compilarPrompt(entradaDeTeste(normalizarConfig(sem))).hash).toBe(sessao.hash);
  });

  it('comparar versões: ausente e sessao são a mesma coisa; sessao para contato é uma mudança', () => {
    expect(compararConfigs({ ia: {} }, { memoria: { modo: 'sessao' } }).map((d) => d.campo)).not.toContain('memoria.modo');
    expect(compararConfigs({ memoria: { modo: 'sessao' } }, { memoria: { modo: 'contato' } })).toContainEqual({ campo: 'memoria.modo', de: 'sessao', para: 'contato' });
  });
});
