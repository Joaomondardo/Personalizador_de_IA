import type { PipeTransform } from '@nestjs/common';
import { ErroNaoEncontrado } from '../../../compartilhado/domain/erros';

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
