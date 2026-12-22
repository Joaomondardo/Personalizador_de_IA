import { describe, expect, it } from 'vitest';
import type { DefinicaoPerfil } from '../domain/perfil';
import { validarDefinicaoPerfil } from '../domain/services/definicao-perfil';
import { aplicarPatch, validarPatch as validarPatchDominio } from '../domain/services/politica-campos';
import { configBase, perfilBase } from './fixtures';

// SAU-2 (DEV-364): saudação e encerramento têm limite FIXO de 150 caracteres cada, igual para todos os agentes, contado no texto como
// escrito (`{{nome}}` conta 8, `{{empresa}}` conta 11). O perfil não muda esse limite (João, 18/12; respostas, seção 5.3, itens 9 e 20; subiu de 119 para 150 em 21/12, 20h35).
const CAMPOS = ['identidade.saudacao', 'identidade.encerramento'] as const;

const validarPatch = (...a: Parameters<typeof validarPatchDominio> extends [infer P, infer Q, infer R, ...unknown[]] ? [P, Q, R] : never) => validarPatchDominio(a[0], a[1], a[2], configBase());
const violacoes = (r: ReturnType<typeof validarPatch>) => (r.ok ? [] : r.violacoes);

describe('SAU-2: limite fixo de 150 caracteres', () => {
  it.each(CAMPOS)('%s: 149 e 150 passam, 151 não', (campo) => {
    const p = perfilBase();
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: 'a'.repeat(149) })).toEqual({ ok: true });
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: 'a'.repeat(150) })).toEqual({ ok: true });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: 'a'.repeat(151) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
  });

  it.each(CAMPOS)('%s: os marcadores contam como escritos ({{nome}} = 8, {{empresa}} = 11)', (campo) => {
    const p = perfilBase();
    const nome = (resto: number) => `{{nome}}${'a'.repeat(resto)}`;
    const empresa = (resto: number) => `{{empresa}}${'a'.repeat(resto)}`;
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: nome(142) })).toEqual({ ok: true });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: nome(143) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: empresa(139) })).toEqual({ ok: true });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: empresa(140) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: `{{nome}}, da {{empresa}}${'a'.repeat(126)}` })).toEqual({ ok: true });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: `{{nome}}, da {{empresa}}${'a'.repeat(127)}` }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
  });

  // Decisão (João, 18/12): os espaços das pontas saem ao salvar, como no objetivo; o limite conta depois disso.
  it.each(CAMPOS)('%s: espaços das pontas saem ao salvar e não contam no limite', (campo) => {
    const p = perfilBase();
    const texto = `{{nome}}${'a'.repeat(142)}`;
    expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: `  ${texto} \n` })).toEqual({ ok: true });
    expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: `  ${texto}b \n` }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
    const [secao, folha] = campo.split('.') as [string, string];
    const salvo = aplicarPatch(p, 'CLIENTE_GESTOR', configBase(), { [campo]: `  ${texto} \n` }) as Record<string, Record<string, unknown>>;
    expect(salvo[secao]![folha]).toBe(texto);
    const soEspacos = aplicarPatch(p, 'CLIENTE_GESTOR', configBase(), { [campo]: '   ' }) as Record<string, Record<string, unknown>>;
    expect(soEspacos[secao]![folha]).toBe('');
  });

  it('encerramento vazio é aceito', () => {
    expect(validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'identidade.encerramento': '' })).toEqual({ ok: true });
  });

  it.each(CAMPOS)('%s: um limite no perfil não muda os 150, nem para mais nem para menos; a Upp também segue o limite', (campo) => {
    for (const limite of [10, 500]) {
      const p = perfilBase();
      (p.limites as Record<string, number>)[campo] = limite;
      expect(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: 'a'.repeat(150) })).toEqual({ ok: true });
      expect(violacoes(validarPatch(p, 'CLIENTE_GESTOR', { [campo]: 'a'.repeat(151) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
      expect(violacoes(validarPatch(p, 'UPP', { [campo]: 'a'.repeat(151) }))).toEqual([{ campo, motivo: 'LIMITE_EXCEDIDO', limite: 150 }]);
    }
  });

  it('a definição do perfil não aceita limite para os dois campos e confere os padrões pelos 150', () => {
    const def = (): DefinicaoPerfil => {
      const { id: _id, todasEmpresas: _t, ...resto } = perfilBase();
      return { ...resto, padroes: configBase(), limites: { ...resto.limites } };
    };
    expect(validarDefinicaoPerfil(def())).toEqual([]);
    const comLimite = def();
    comLimite.limites['identidade.saudacao'] = 50;
    expect(validarDefinicaoPerfil(comLimite).map((x) => x.campo)).toEqual(['limites.identidade.saudacao']);
    const longo = def();
    (longo.padroes.identidade as Record<string, unknown>).saudacao = 'a'.repeat(151);
    expect(validarDefinicaoPerfil(longo).map((x) => x.campo)).toEqual(['padroes.identidade.saudacao']);
  });
});
