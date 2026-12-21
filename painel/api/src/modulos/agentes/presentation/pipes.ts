import type { PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';
import { ErroNaoEncontrado, ErroValidacao } from '../../../compartilhado/domain/erros';
import { PipeZod } from '../../../compartilhado/http/pipe-zod';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é "não encontrado": não vaza nada e não chega ao banco. */
export class PipeUuid implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos este agente.', 'AGENTE_NAO_ENCONTRADO');
    return valor.toLowerCase();
  }
}

/** Número de versão: inteiro a partir de 1. */
export class PipeNumeroVersao implements PipeTransform<string, number> {
  transform(valor: string): number {
    const n = Number(valor);
    if (!/^\d+$/.test(valor) || !Number.isSafeInteger(n) || n < 1) throw new ErroNaoEncontrado('Não encontramos esta versão do agente.', 'VERSAO_NAO_ENCONTRADA');
    return n;
  }
}

/** PROPOSTA de texto (aguarda aprovação do João). Só aparece para quem chama a API sem a tela, ou com a tela aberta antes desta mudança. */
export const MENSAGEM_REVISAO_OBRIGATORIA = 'Não foi possível saber qual versão do rascunho você está vendo. Atualize a tela e tente de novo.';

/** `PipeZod` para rotas que exigem `revisaoBase`: a falta do campo tem código próprio (400 REVISAO_OBRIGATORIA), e não o genérico DADOS_INVALIDOS. */
export class PipeComRevisao<T extends ZodTypeAny> extends PipeZod<T> {
  override transform(valor: unknown): z.infer<T> {
    if ((valor as { revisaoBase?: unknown } | null | undefined)?.revisaoBase == null) {
      throw new ErroValidacao(MENSAGEM_REVISAO_OBRIGATORIA, [{ campo: 'revisaoBase', mensagem: 'Campo obrigatório.' }], 'REVISAO_OBRIGATORIA');
    }
    return super.transform(valor);
  }
}
