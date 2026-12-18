import { Controller, Get } from '@nestjs/common';
import { ErroAplicacao } from '../domain/erros';
import { PrismaService } from '../infrastructure/prisma.service';
import { Publico, SemLimiteDeTaxa } from './decorators';

@Controller('saude')
export class SaudeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Publico()
  @SemLimiteDeTaxa()
  async verificar(): Promise<{ status: 'ok'; banco: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ErroAplicacao('BANCO_INDISPONIVEL', 'O banco de dados não respondeu.', 503);
    }
    return { status: 'ok', banco: 'ok' };
  }
}
