import type { Request } from 'express';
import { ErroValidacao } from '../../../compartilhado/domain/erros';
import { MENSAGEM_CARD_INVALIDO, normalizarCardId } from '../domain/card-do-item';

/** Arquivo e card de um pedido multipart, já lido pelo `UploadDocumentoInterceptor`. O card vem como campo de texto, ao lado do arquivo. */
export function documentoDoPedido(req: Request): { nomeOriginal: string; conteudo: Buffer; cardId: string | null } {
  const arquivo = req.file;
  if (!arquivo) throw new ErroValidacao('Envie um arquivo.', [{ campo: 'arquivo', mensagem: 'Campo obrigatório.' }]);
  const cardId = normalizarCardId((req.body as Record<string, unknown> | undefined)?.cardId);
  if (cardId === false) throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'cardId', mensagem: MENSAGEM_CARD_INVALIDO }]);
  return { nomeOriginal: arquivo.originalname, conteudo: arquivo.buffer, cardId };
}
