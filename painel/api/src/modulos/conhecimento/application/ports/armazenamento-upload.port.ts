/** Arquivo lido aos poucos: serve para enviar sem carregar tudo na memória. */
export interface ConteudoEmPartes {
  tamanho: number;
  /** Cada chamada lê do começo. As partes podem ter qualquer tamanho. */
  partes(): AsyncIterable<Buffer>;
}

/** Disco temporário dos uploads. O nome devolvido é gerado aqui e é o que vai no payload do job. */
export interface ArmazenamentoUpload {
  salvar(conteudo: Buffer): Promise<string>;
  ler(nome: string): Promise<Buffer>;
  /** Falha na hora se o arquivo não existe. */
  abrir(nome: string): Promise<ConteudoEmPartes>;
  /** Idempotente: não falha se o arquivo já não existe. */
  remover(nome: string): Promise<void>;
}

export const ARMAZENAMENTO_UPLOAD = Symbol('ARMAZENAMENTO_UPLOAD');
