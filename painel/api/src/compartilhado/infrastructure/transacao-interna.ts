import type { Prisma } from '@prisma/client';
import type { TransacaoCtx } from '../domain/transacao';

/** Conteúdo real do `TransacaoCtx`: só a infraestrutura enxerga o cliente da transação. */
export class TransacaoInterna {
  private readonly aposCommit: Array<() => void> = [];

  constructor(readonly cliente: Prisma.TransactionClient) {}

  agendarAposCommit(acao: () => void): void {
    this.aposCommit.push(acao);
  }

  /** Chamado pelo PrismaService depois do commit. Falha de listener não desfaz a transação. */
  executarAposCommit(aoFalhar: (erro: unknown) => void): void {
    for (const acao of this.aposCommit.splice(0)) {
      try {
        acao();
      } catch (erro) {
        aoFalhar(erro);
      }
    }
  }

  comoCtx(): TransacaoCtx {
    return this as unknown as TransacaoCtx;
  }
}

export function internaDe(t: TransacaoCtx): TransacaoInterna {
  if (!(t instanceof TransacaoInterna)) throw new Error('TransacaoCtx inválido.');
  return t;
}
