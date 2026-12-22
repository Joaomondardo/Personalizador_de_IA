import type { PipeTransform } from '@nestjs/common';
import { ErroNaoEncontrado } from '../../../compartilhado/domain/erros';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é tratado como "não encontrado": não vaza nada e não chega ao banco. */
export class PipeUuid implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos o que você procura.');
    return valor.toLowerCase();
  }
}
