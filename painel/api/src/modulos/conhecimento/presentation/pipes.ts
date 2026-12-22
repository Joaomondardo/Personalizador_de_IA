import type { PipeTransform } from '@nestjs/common';
import { ErroNaoEncontrado } from '../../../compartilhado/domain/erros';
import { PipeZod } from '../../../compartilhado/http/pipe-zod';
import { type FaqEntrada, faqSchema, type TextoCopiadoEntrada, textoCopiadoSchema } from './schemas/conhecimento.schema';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é tratado como "não encontrado": não vaza nada e não chega ao banco. */
export class PipeUuid implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos o que você procura.');
    return valor.toLowerCase();
  }
}

/** `PUT` do item: `{ texto }` para o texto copiado do cadastro; pergunta e resposta para os demais. */
export class PipeEdicaoDeItem implements PipeTransform<unknown, FaqEntrada | TextoCopiadoEntrada> {
  private readonly texto = new PipeZod(textoCopiadoSchema);
  private readonly faq = new PipeZod(faqSchema);
  transform(valor: unknown): FaqEntrada | TextoCopiadoEntrada {
    return typeof valor === 'object' && valor !== null && 'texto' in valor ? this.texto.transform(valor) : this.faq.transform(valor);
  }
}
