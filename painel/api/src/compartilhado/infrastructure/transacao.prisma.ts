import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../domain/contexto-acesso';
import { Transacao, type TransacaoCtx } from '../domain/transacao';
import { PrismaService } from './prisma.service';

@Injectable()
export class TransacaoPrisma extends Transacao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  executar<T>(ctx: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<T>): Promise<T> {
    return this.prisma.comContexto(ctx, (_tx, interna) => fn(interna.comoCtx()));
  }
}
