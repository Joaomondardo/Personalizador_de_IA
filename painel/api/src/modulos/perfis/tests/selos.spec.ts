import { describe, expect, it } from 'vitest';
import { lerSelos, MAXIMO_SELOS, MAXIMO_TEXTO_SELO, validarSelos } from '../domain/catalogo';
import type { DefinicaoPerfil, PerfilCompleto } from '../domain/perfil';
import { projetarParaPapel } from '../domain/services/politica-campos';
import { montarPerfilParaCliente, paraPerfilAgente } from '../domain/services/visao-perfil';
import { definicaoPerfilSchema } from '../presentation/schemas/perfil.schema';
import { perfilBase } from './fixtures';

// Selos do cartão do catálogo (esteira por agente, seção 3: "Selo" de cada agente). Texto curto que o cliente lê no cartão do modelo.
// Os limites (até 3 selos, até 40 caracteres, sem repetição) foram aprovados pelo João em 21/12: a esteira só traz de 1 a 2 selos de até 28 caracteres.

function corpo(extra: Record<string, unknown> = {}) {
  const { id: _id, todasEmpresas: _t, ...resto } = perfilBase();
  return { ...resto, ...extra };
}

describe('validarSelos', () => {
  it('lista vazia e lista com os selos da esteira são válidas', () => {
    expect(validarSelos([])).toEqual([]);
    expect(validarSelos(['Não fecha venda'])).toEqual([]);
    expect(validarSelos(['Fala com o gestor', 'Não atende clientes'])).toEqual([]);
  });

  it('aceita no máximo MAXIMO_SELOS selos', () => {
    expect(MAXIMO_SELOS).toBe(3);
    expect(validarSelos(['a', 'b', 'c'])).toEqual([]);
    expect(validarSelos(['a', 'b', 'c', 'd']).map((p) => p.campo)).toEqual(['selos']);
  });

  it('cada selo tem de 1 a MAXIMO_TEXTO_SELO caracteres, em uma linha só', () => {
    expect(MAXIMO_TEXTO_SELO).toBe(40);
    expect(validarSelos(['x'.repeat(40)])).toEqual([]);
    expect(validarSelos(['x'.repeat(41)]).map((p) => p.campo)).toEqual(['selos.0']);
    expect(validarSelos(['Bom', '   ']).map((p) => p.campo)).toEqual(['selos.1']);
    expect(validarSelos(['Primeira linha\nsegunda linha']).map((p) => p.campo)).toEqual(['selos.0']);
  });

  it('não aceita selo repetido, ignorando maiúsculas e minúsculas e espaços nas pontas', () => {
    expect(validarSelos(['Fecha a venda', ' fecha a VENDA ']).map((p) => p.campo)).toEqual(['selos.1']);
  });
});

describe('lerSelos', () => {
  it('lê a lista gravada e descarta o que não é texto ou está vazio', () => {
    expect(lerSelos(['Fecha a venda', 3, null, '', '  ', 'Depois da venda'])).toEqual(['Fecha a venda', 'Depois da venda']);
  });

  it('valor ausente ou de outro formato vira lista vazia', () => {
    expect(lerSelos(undefined)).toEqual([]);
    expect(lerSelos(null)).toEqual([]);
    expect(lerSelos('Fecha a venda')).toEqual([]);
    expect(lerSelos({ 0: 'Fecha a venda' })).toEqual([]);
  });
});

describe('selos no corpo de POST e PUT /profiles', () => {
  it('sem o campo, a definição sai sem selos (PUT de tela antiga não apaga os gravados)', () => {
    const { selos: _selos, ...semSelos } = corpo();
    const r = definicaoPerfilSchema.safeParse(semSelos);
    expect(r.success).toBe(true);
    if (r.success) expect('selos' in r.data).toBe(false);
  });

  it('com o campo, tira os espaços das pontas', () => {
    const r = definicaoPerfilSchema.safeParse(corpo({ selos: ['  Não fecha venda  '] }));
    expect(r.success).toBe(true);
    if (r.success) expect((r.data as DefinicaoPerfil).selos).toEqual(['Não fecha venda']);
  });

  it('lista vazia é aceita e apaga os selos (diferente de ausente)', () => {
    const r = definicaoPerfilSchema.safeParse(corpo({ selos: [] }));
    expect(r.success).toBe(true);
    if (r.success) expect((r.data as DefinicaoPerfil).selos).toEqual([]);
  });

  it('erro de selo aponta o campo `selos` ou `selos.<posição>`', () => {
    const campos = (extra: Record<string, unknown>) => {
      const r = definicaoPerfilSchema.safeParse(corpo(extra));
      return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    };
    expect(campos({ selos: ['a', 'b', 'c', 'd'] })).toEqual(['selos']);
    expect(campos({ selos: ['ok', 'x'.repeat(41)] })).toEqual(['selos.1']);
    expect(campos({ selos: ['igual', 'Igual'] })).toEqual(['selos.1']);
    expect(campos({ selos: ['ok', ''] })).toEqual(['selos.1']);
  });
});

describe('selos nas visões do perfil (nunca dependem de permissão de campo)', () => {
  const perfil = perfilBase({}, {}, { selos: ['Fecha a venda'] });
  const completo: PerfilCompleto = { ...perfil, tenantIds: [], criadoEm: new Date(), atualizadoEm: new Date() };

  it('o cliente (gestor e leitor) e a Upp recebem os selos', () => {
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      expect(montarPerfilParaCliente(perfil, papel, []).selos).toEqual(['Fecha a venda']);
    }
    for (const papel of ['MASTER', 'UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      expect(projetarParaPapel(perfil, papel).selos, papel).toEqual(['Fecha a venda']);
    }
    expect(paraPerfilAgente(completo).selos).toEqual(['Fecha a venda']);
  });

  it('a visão devolve uma cópia: mexer nela não muda o perfil', () => {
    const visao = montarPerfilParaCliente(perfil, 'CLIENTE_GESTOR', []);
    visao.selos.push('outro');
    expect(perfil.selos).toEqual(['Fecha a venda']);
  });

  it('mesmo com todas as folhas ocultas, os selos continuam visíveis', () => {
    const oculto = perfilBase(Object.fromEntries(Object.keys(perfil.permissoes).map((k) => [k, 'oculto'])), {}, { selos: ['Fecha a venda'] });
    expect(montarPerfilParaCliente(oculto, 'CLIENTE_LEITOR', []).selos).toEqual(['Fecha a venda']);
  });
});
