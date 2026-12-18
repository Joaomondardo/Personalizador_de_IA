// Envio de arquivo (multipart) com progresso. O cliente JSON de api.ts nao serve para multipart.
// Erros viram ErroApi, no mesmo formato do resto do painel.
import { ErroApi } from './api';

export interface OpcoesUpload {
  campo?: string;
  aoProgresso?: (percentual: number) => void;
  sinal?: AbortSignal;
  /** Campos de texto enviados antes do arquivo (ex.: `cardId` do item da base). */
  campos?: Record<string, string>;
}

export function enviarArquivo<T>(caminho: string, arquivo: File, opcoes: OpcoesUpload = {}): Promise<T> {
  return new Promise<T>((resolver, rejeitar) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api${caminho.startsWith('/') ? caminho : `/${caminho}`}`);
    xhr.withCredentials = true;
    xhr.responseType = 'text';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opcoes.aoProgresso?.(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onerror = () => rejeitar(new ErroApi(0, 'SEM_CONEXAO', 'Não foi possível enviar o arquivo. Verifique sua conexão e tente de novo.'));
    xhr.onabort = () => rejeitar(new DOMException('Envio cancelado', 'AbortError'));
    xhr.onload = () => {
      let dados: unknown = null;
      try {
        dados = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        dados = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolver(dados as T);
        return;
      }
      const e = (dados && typeof dados === 'object' ? dados : {}) as Partial<{ codigo: string; mensagem: string; campos: Array<{ campo: string; mensagem: string }> }>;
      if (xhr.status === 413 && !e.codigo) {
        rejeitar(new ErroApi(413, 'ARQUIVO_MUITO_GRANDE', 'O arquivo é maior do que o limite permitido. Envie um arquivo menor.'));
        return;
      }
      rejeitar(new ErroApi(xhr.status, e.codigo ?? 'ERRO_DESCONHECIDO', e.mensagem ?? 'Algo deu errado. Tente novamente em instantes.', e.campos ?? []));
    };
    opcoes.sinal?.addEventListener('abort', () => xhr.abort());
    const form = new FormData();
    // Texto antes do arquivo: o multer le os campos na ordem em que chegam, entao o campo ja esta no corpo quando o arquivo chega.
    for (const [nome, valor] of Object.entries(opcoes.campos ?? {})) form.append(nome, valor);
    form.append(opcoes.campo ?? 'arquivo', arquivo);
    xhr.send(form);
  });
}
