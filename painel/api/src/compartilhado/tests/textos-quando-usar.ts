import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Os 21 textos aprovados pelo João, lidos da especificação: a migração 0024 e o seed são conferidos contra ela, palavra por palavra. */
export function textosAprovados(): Record<string, Record<string, string>> {
  const md = readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'docs', 'especificacoes', 'habilidades-quando-usar.md'), 'utf8');
  const saida: Record<string, Record<string, string>> = {};
  for (const m of md.matchAll(/^\| `(catalogo-[a-z-]+)` \| `([a-z_]+)`[^|]*\| (.+?) \|$/gm)) (saida[m[1]!] ??= {})[m[2]!] = m[3]!;
  return saida;
}
