import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { AMBIENTE, type Ambiente, caminhoDaRaiz } from '../../../../compartilhado/infrastructure/ambiente';
import type { ArmazenamentoUpload, ConteudoEmPartes } from '../../application/ports/armazenamento-upload.port';

/** Nome gerado por nós: o payload do job é só isto, nunca um caminho vindo do usuário. */
const NOME_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.upload$/;

@Injectable()
export class ArmazenamentoUploadFs implements ArmazenamentoUpload {
  private readonly diretorio: string;

  constructor(@Inject(AMBIENTE) ambiente: Ambiente) {
    this.diretorio = caminhoDaRaiz(ambiente.UPLOAD_DIR);
  }

  async salvar(conteudo: Buffer): Promise<string> {
    await mkdir(this.diretorio, { recursive: true });
    const nome = `${randomUUID()}.upload`;
    await writeFile(join(this.diretorio, nome), conteudo, { mode: 0o600, flag: 'wx' });
    return nome;
  }

  async ler(nome: string): Promise<Buffer> {
    return readFile(this.caminho(nome));
  }

  async abrir(nome: string): Promise<ConteudoEmPartes> {
    const caminho = this.caminho(nome);
    const { size } = await stat(caminho);
    return { tamanho: size, partes: () => createReadStream(caminho) };
  }

  async remover(nome: string): Promise<void> {
    try {
      await unlink(this.caminho(nome));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
    }
  }

  private caminho(nome: string): string {
    if (!NOME_VALIDO.test(nome)) throw new Error('Nome de arquivo temporário inválido.');
    return join(this.diretorio, nome);
  }
}
