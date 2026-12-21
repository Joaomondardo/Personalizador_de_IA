import { describe, expect, it } from 'vitest';
import type { PapelContexto } from '../../../compartilhado/domain/papeis';
import { CAMPOS_PERMISSAO } from '../domain/campos';
import { aplicarPatch, projetarConfig, validarPatch } from '../domain/services/politica-campos';
import { configBase, perfilBase } from './fixtures';

// Horário da equipe (DEV-364): `horarios.faixas` e `horarios.mensagemFora` não têm folha de permissão; valem para todo perfil.

const faixa = (dia: number, inicio: string, fim: string) => ({ dia, inicio, fim });

describe('horário da equipe na política de campos', () => {
  it('não é folha de permissão: perfil sem nenhuma entrada de horário continua válido e o cliente gestor edita', () => {
    expect(CAMPOS_PERMISSAO.filter((c) => c.startsWith('horarios.'))).toEqual([]);
    const perfil = perfilBase({}, {}, {});
    expect(validarPatch(perfil, 'CLIENTE_GESTOR', { 'horarios.faixas': [faixa(1, '08:00', '12:00')], 'horarios.mensagemFora': 'Voltamos amanhã.' }, configBase())).toEqual({ ok: true });
  });

  it.each(['CLIENTE_LEITOR', 'SISTEMA'] as PapelContexto[])('%s só lê: o patch é recusado como somente leitura', (papel) => {
    const r = validarPatch(perfilBase(), papel, { 'horarios.faixas': [faixa(1, '08:00', '12:00')] }, configBase());
    expect(r).toEqual({ ok: false, violacoes: [{ campo: 'horarios.faixas', motivo: 'SOMENTE_LEITURA' }] });
  });

  it('formato: início de 00:00 a 23:59, fim até 24:00, início antes do fim, dia de 0 a 6', () => {
    const ruim = (valor: unknown) => validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'horarios.faixas': valor }, configBase());
    expect(ruim([faixa(1, '08:00', '24:00')])).toEqual({ ok: true });
    for (const torta of [[faixa(1, '24:00', '24:00')], [faixa(1, '12:00', '08:00')], [faixa(1, '08:00', '08:00')], [faixa(7, '08:00', '12:00')], [faixa(1, '8:00', '12:00')], 'x', null, [{ dia: 1 }]]) {
      expect(ruim(torta)).toMatchObject({ ok: false, violacoes: [{ campo: 'horarios.faixas', motivo: 'TIPO_INVALIDO' }] });
    }
  });

  it('o limite de 28 faixas conta depois de juntar', () => {
    const separadas = Array.from({ length: 29 }, (_, i) => faixa(i % 7, `${String(Math.floor(i / 7) * 5).padStart(2, '0')}:00`, `${String(Math.floor(i / 7) * 5).padStart(2, '0')}:30`));
    expect(validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'horarios.faixas': separadas }, configBase())).toMatchObject({ ok: false, violacoes: [{ motivo: 'LIMITE_EXCEDIDO', limite: 28 }] });
    const coladas = Array.from({ length: 29 }, (_, i) => faixa(1, `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, `${String(Math.floor((i + 1) / 2)).padStart(2, '0')}:${(i + 1) % 2 ? '30' : '00'}`)).slice(0, 20);
    expect(validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'horarios.faixas': coladas }, configBase())).toEqual({ ok: true });
  });

  it('a orientação de fora do expediente aceita até 300 caracteres (sem os espaços das pontas) e só texto', () => {
    const msg = (valor: unknown) => validarPatch(perfilBase(), 'CLIENTE_GESTOR', { 'horarios.mensagemFora': valor }, configBase());
    expect(msg('a'.repeat(300))).toEqual({ ok: true });
    expect(msg(` ${'a'.repeat(300)} `)).toEqual({ ok: true });
    expect(msg('a'.repeat(301))).toMatchObject({ ok: false, violacoes: [{ campo: 'horarios.mensagemFora', motivo: 'LIMITE_EXCEDIDO', limite: 300 }] });
    expect(msg(5)).toMatchObject({ ok: false, violacoes: [{ motivo: 'TIPO_INVALIDO' }] });
  });

  it('ao salvar, junta as faixas do mesmo dia (sobrepostas e encostadas), ordena e apara o texto', () => {
    const saida = aplicarPatch(perfilBase(), 'CLIENTE_GESTOR', configBase(), {
      'horarios.faixas': [faixa(2, '13:00', '18:00'), faixa(1, '11:00', '14:00'), faixa(1, '08:00', '12:00'), faixa(2, '08:00', '13:00')],
      'horarios.mensagemFora': '  Voltamos amanhã.  ',
    });
    expect(saida.horarios).toEqual({ faixas: [faixa(1, '08:00', '14:00'), faixa(2, '08:00', '18:00')], mensagemFora: 'Voltamos amanhã.' });
  });

  it('24:00 de um dia e 00:00 do seguinte continuam duas faixas (dias diferentes não juntam)', () => {
    const saida = aplicarPatch(perfilBase(), 'CLIENTE_GESTOR', configBase(), { 'horarios.faixas': [faixa(1, '22:00', '24:00'), faixa(2, '00:00', '02:00')] });
    expect((saida.horarios as { faixas: unknown[] }).faixas).toHaveLength(2);
  });

  it('a projeção mostra o horário a todo papel que lê o agente, mesmo com o resto oculto', () => {
    const oculto = perfilBase(Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, 'oculto'])) as never);
    const config = { ...configBase(), horarios: { faixas: [faixa(1, '08:00', '12:00')], mensagemFora: 'x' } };
    expect(projetarConfig(oculto, 'CLIENTE_LEITOR', config).horarios).toEqual({ faixas: [faixa(1, '08:00', '12:00')], mensagemFora: 'x' });
  });
});
