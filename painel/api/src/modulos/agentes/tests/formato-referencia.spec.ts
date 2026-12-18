import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { jsonCanonico } from '../domain/hash';
import { compilarPrompt, type EntradaCompilador } from '../domain/services/prompt-compiler';
import { REGISTRO_VERSOES_FORMATO, VERSAO_FORMATO } from '../domain/services/versao-formato';
import { entradaComMetodo, entradaCompleta, entradaFormalLonga, entradaMinima } from './referencia/entradas';

// Teste de referência do formato das instruções (item 3.4). O retrato é o que o compilador produz hoje para duas entradas fixas. Se o texto
// compilado mudar, o teste falha e obriga a decidir: o comportamento mudou (suba VERSAO_FORMATO em versao-formato.ts) ou foi só redação
// (atualize o retrato de propósito, com ATUALIZAR_RETRATO=1, e confira o diff do git na revisão).

const PASTA = resolve(__dirname, 'referencia');

function retrato(e: EntradaCompilador): string {
  const r = compilarPrompt(e);
  return [`VERSAO_FORMATO=${VERSAO_FORMATO}`, `identidade=${r.identidade}`, `hash=${r.hash}`, '', '=== prompt ===', r.prompt, '=== manifesto ===', jsonCanonico(r.execucao), ''].join('\n');
}

const MENSAGEM =
  'O texto compilado mudou. Se o comportamento mudou, suba VERSAO_FORMATO e registre o motivo em versao-formato.ts. Se foi só redação, atualize o retrato de propósito (ATUALIZAR_RETRATO=1).';

describe('formato de referência das instruções', () => {
  for (const [nome, entrada] of [['completo', entradaCompleta], ['minimo', entradaMinima], ['formal-longa', entradaFormalLonga], ['metodo', entradaComMetodo]] as const) {
    it(`o retrato "${nome}" bate com o texto compilado hoje`, () => {
      const caminho = resolve(PASTA, `${nome}.retrato.txt`);
      const atual = retrato(entrada());
      // Atualizar de propósito nunca vale em CI: lá um retrato ausente ou desatualizado tem de falhar.
      if (process.env.ATUALIZAR_RETRATO === '1' && !process.env.CI) writeFileSync(caminho, atual);
      expect(existsSync(caminho), `O retrato ${nome}.retrato.txt não existe. Gere-o de propósito com ATUALIZAR_RETRATO=1 e confira o diff.`).toBe(true);
      const gravado = readFileSync(caminho, 'utf8').replace(/\r\n/g, '\n');
      expect(atual, MENSAGEM).toBe(gravado);
      expect(gravado.split('\n')[0]).toBe(`VERSAO_FORMATO=${VERSAO_FORMATO}`);
    });
  }

  it('as duas entradas fixas são determinísticas e usam só dados fictícios', () => {
    expect(retrato(entradaCompleta())).toBe(retrato(entradaCompleta()));
    expect(retrato(entradaCompleta())).not.toBe(retrato(entradaMinima()));
  });

  it('o registro de versões do formato é contíguo, com data e motivo, e VERSAO_FORMATO é o último número', () => {
    REGISTRO_VERSOES_FORMATO.forEach((v, i) => {
      expect(v.numero).toBe(i + 1);
      expect(v.data).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.motivo.trim()).not.toBe('');
    });
    expect(VERSAO_FORMATO).toBe(REGISTRO_VERSOES_FORMATO[REGISTRO_VERSOES_FORMATO.length - 1]!.numero);
  });
});
