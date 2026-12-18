import { Injectable } from '@nestjs/common';
import type { CodificadorTokens } from '../../application/ports/codificador-tokens.port';
import type { Codificacao, Codificador } from '../../domain/services/contagem-tokens';

/** Marcas especiais (como `<|endoftext|>`) valem como texto comum, igual ao `tiktoken` do motor com `disallowed_special=()`. */
const COMO_TEXTO = { allowedSpecial: new Set<string>(), disallowedSpecial: new Set<string>() };

type Contador = (texto: string, opcoes?: typeof COMO_TEXTO) => number;

const CARREGADORES: Readonly<Record<Codificacao, () => Contador>> = {
  // Carga preguiçosa: o `require` só acontece na primeira contagem de cada codificação (a tabela de ranks é grande e leva ~1 s).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  o200k_base: () => (require('gpt-tokenizer/encoding/o200k_base') as { countTokens: Contador }).countTokens,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  cl100k_base: () => (require('gpt-tokenizer/encoding/cl100k_base') as { countTokens: Contador }).countTokens,
};

/**
 * Tokenizador real da API (`gpt-tokenizer`, MIT, JS puro, ranks embutidos: nada é baixado). Escolhido no passo B1 do ADR no lugar do `js-tiktoken`:
 * mesmos ranks, mesma contagem nos casos medidos, mas ~50 vezes mais rápido (3 ms contra ~140 ms para 20.000 caracteres). Instância única por processo.
 */
@Injectable()
export class CodificadorTokensGpt implements CodificadorTokens {
  private readonly prontos = new Map<Codificacao, Codificador | null>();

  para(codificacao: Codificacao | null): Partial<Record<Codificacao, Codificador>> {
    if (!codificacao) return {};
    const c = this.carregar(codificacao);
    return c ? { [codificacao]: c } : {};
  }

  private carregar(codificacao: Codificacao): Codificador | null {
    if (this.prontos.has(codificacao)) return this.prontos.get(codificacao) ?? null;
    let codificador: Codificador | null = null;
    try {
      const contar = CARREGADORES[codificacao]();
      codificador = { contar: (texto) => contar(texto, COMO_TEXTO) };
    } catch {
      codificador = null; // a contagem cai na aproximação; nunca derruba a estimativa
    }
    this.prontos.set(codificacao, codificador);
    return codificador;
  }
}
