/** Disco temporário dos uploads. O nome devolvido é gerado aqui e é o que vai no payload do job. */
export interface ArmazenamentoUpload {
  salvar(conteudo: Buffer): Promise<string>;
  ler(nome: string): Promise<Buffer>;
  /** Idempotente: não falha se o arquivo já não existe. */
  remover(nome: string): Promise<void>;
}

export const ARMAZENAMENTO_UPLOAD = Symbol('ARMAZENAMENTO_UPLOAD');
