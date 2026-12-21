import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { ArmazenamentoUploadFs } from '../infrastructure/adapters/armazenamento-upload.fs';

let pasta: string;
let disco: ArmazenamentoUploadFs;
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'uploads-'));
  disco = new ArmazenamentoUploadFs({ UPLOAD_DIR: pasta } as Ambiente);
});
afterEach(() => rm(pasta, { recursive: true, force: true }));

it('abrir devolve o tamanho e o arquivo em partes pequenas, sem carregar tudo de uma vez', async () => {
  const original = randomBytes(300_000);
  const conteudo = await disco.abrir(await disco.salvar(original));
  expect(conteudo.tamanho).toBe(300_000);
  const partes: Buffer[] = [];
  for await (const p of conteudo.partes()) partes.push(p);
  expect(Math.max(...partes.map((p) => p.length))).toBeLessThanOrEqual(65_536);
  expect(Buffer.concat(partes).equals(original)).toBe(true);
});

it('abrir falha na hora se o arquivo não existe mais ou se o nome não é nosso', async () => {
  const nome = await disco.salvar(Buffer.from('x'));
  await disco.remover(nome);
  await expect(disco.abrir(nome)).rejects.toThrow();
  await expect(disco.abrir('../segredo')).rejects.toThrow('inválido');
});
