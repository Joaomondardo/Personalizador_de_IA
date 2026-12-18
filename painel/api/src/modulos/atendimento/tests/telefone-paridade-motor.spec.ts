import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ehChaveDeTelefone, limpezaDeTelefone, MARCA_TELEFONE } from '../domain/services/telefone-no-rastro';

/** Paridade com o motor: lê o arquivo ÚNICO `contrato/casos-mascara-telefone.json` (contrato/README.md). Nunca copie os casos. */
function achar(): string {
  let dir = __dirname;
  for (let i = 0; i < 12; i++) {
    const c = join(dir, 'contrato', 'casos-mascara-telefone.json');
    if (existsSync(c)) return c;
    dir = dirname(dir);
  }
  throw new Error('contrato/casos-mascara-telefone.json não encontrado');
}

interface Caso {
  id: string;
  tipo: 'texto' | 'valor' | 'corte';
  telefone_contato: string;
  entrada: unknown;
  esperado?: unknown;
  nao_contem?: string[];
  limitacao?: boolean;
}
const arquivo = JSON.parse(readFileSync(achar(), 'utf-8')) as { versao: number; casos: Caso[]; chaves: Array<{ entrada: string; esperado: boolean }> };

const LIMITE = 8000;

describe('paridade com o motor (contrato/casos-mascara-telefone.json)', () => {
  it('versão 1 do formato', () => expect(arquivo.versao).toBe(1));

  it.each(arquivo.casos)('$tipo: $id', (c) => {
    const limpar = limpezaDeTelefone(c.telefone_contato);
    if (c.tipo === 'corte') {
      const e = c.entrada as { posicoes: number[]; texto_telefone: string; deslocamento_final: number };
      for (const n of e.posicoes) {
        const trecho = 'a'.repeat(n) + e.texto_telefone + 'b'.repeat(e.deslocamento_final);
        const cortado = limpar.texto(trecho).slice(0, LIMITE);
        expect(cortado.length).toBeLessThanOrEqual(LIMITE);
        for (const s of c.nao_contem ?? []) expect(cortado, `posição ${n}`).not.toContain(s);
      }
      return;
    }
    const saida = c.tipo === 'texto' ? limpar.texto(c.entrada as string) : limpar.valor(c.entrada);
    if (c.limitacao) {
      expect(saida).toEqual(c.entrada); // risco aceito: se passar a mascarar, atualize o caso e o contrato
      return;
    }
    if (c.esperado !== undefined) {
      expect(saida).toEqual(c.esperado);
    } else {
      const serial = typeof saida === 'string' ? saida : JSON.stringify(saida);
      for (const s of c.nao_contem ?? []) expect(serial).not.toContain(s);
    }
  });

  it.each(arquivo.chaves)('chave $entrada => $esperado', (k) => {
    expect(ehChaveDeTelefone(k.entrada)).toBe(k.esperado);
  });

  it('a marca é a do contrato', () => expect(MARCA_TELEFONE).toBe('[telefone removido]'));
});
