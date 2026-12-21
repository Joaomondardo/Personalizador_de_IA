import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

export type MidiaLida = 'image/png' | 'image/jpeg' | 'application/pdf';

/** Lê o texto (e descreve gráficos e fotos) de uma imagem ou de um PDF escaneado com um modelo de visão. Envia o arquivo ao provedor de IA. */
export interface LeituraImagem {
  texto: string;
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
}

export interface LeitorImagem {
  /**
   * Lança `ErroProcessamento` (definitivo) sem chave, arquivo recusado ou sem conteúdo legível; transitório em rede e limite do provedor.
   * Se a chamada foi ou pode ter sido paga, o erro é `ErroLeituraCobrada`.
   */
  lerTexto(ctx: ContextoAcesso, conteudo: Buffer, midia: MidiaLida): Promise<LeituraImagem>;
}

export const LEITOR_IMAGEM = Symbol('LEITOR_IMAGEM');
