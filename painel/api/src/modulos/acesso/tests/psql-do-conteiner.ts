// Roda o `psql` DENTRO do contêiner do banco de desenvolvimento, como `upp_dono`, contra bancos descartáveis (ver banco-descartavel.ts).
// É assim que os SQL de `implantacao/` rodam no servidor.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BancoTeste } from './banco-descartavel';

export const RAIZ = join(__dirname, '..', '..', '..', '..', '..', '..');
export const CONTEINER = process.env.TESTE_CONTEINER_BANCO ?? 'personalizador-v2-banco';
export const lerDaImplantacao = (arquivo: string) => readFileSync(join(RAIZ, 'implantacao', arquivo), 'utf8');

/**
 * O `psql` roda DENTRO do contêiner, fora do alcance da trava de banco de teste (que confere as URLs). Por isso o contêiner precisa ser o
 * MESMO servidor que a trava aprovou: tem de publicar a porta de `DATABASE_URL_DONO`. Contêiner de outro banco é recusado antes de qualquer `psql`.
 */
export function exigirConteinerDoBancoDeTeste(): void {
  const porta = new URL(process.env.DATABASE_URL_DONO ?? '').port;
  const r = spawnSync('docker', ['port', CONTEINER, '5432/tcp'], { encoding: 'utf8' });
  expect(r.status, 'contêiner do banco de desenvolvimento precisa estar no ar').toBe(0);
  const publicadas = (r.stdout ?? '').split(/\r?\n/).map((l) => l.trim().split(':').pop() ?? '').filter((p) => p !== '');
  expect(publicadas, 'o contêiner informado não publica a porta do banco de teste: não é o banco de desenvolvimento desta versão').toContain(porta);
}

export interface Saida { status: number | null; out: string }

function argumentos(b: BancoTeste, vars: Record<string, string>, semUm: boolean): string[] {
  const args = ['exec', '-i', CONTEINER, 'psql', '-U', 'upp_dono', '-d', b.nome, ...(semUm ? [] : ['-1']), '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  args.push('-f', '-');
  return args;
}

export function psqlAsync(b: BancoTeste, script: string, vars: Record<string, string>, { semUm = false } = {}): Promise<Saida> {
  return new Promise((resolve) => {
    const p = spawn('docker', argumentos(b, vars, semUm));
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (status) => resolve({ status, out }));
    p.stdin.end(script);
  });
}

export function psql(b: BancoTeste, script: string, vars: Record<string, string>, { semUm = false } = {}): Saida {
  const r = spawnSync('docker', argumentos(b, vars, semUm), { input: script, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}
