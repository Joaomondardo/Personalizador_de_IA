import { Body, Controller, Get, HttpCode, Inject, Param, PipeTransform, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { TesteApi } from '../../application/api/teste.api';
import { type EnviarMensagemEntrada, enviarMensagemSchema, idAgenteSchema, serializarMensagem, serializarResultado } from '../schemas/teste.schema';

class PipeIdAgente implements PipeTransform<string, string> {
  transform(v: string): string {
    if (!idAgenteSchema.safeParse(v).success) throw new ErroNaoEncontrado('Não encontramos este agente.');
    return v;
  }
}

/** Sem regra de negócio: valida, delega ao TesteApi e serializa para o cliente. Empresa do contexto. */
@Controller('agents')
@SomenteCliente()
@Papeis('CLIENTE_GESTOR')
export class TesteController {
  constructor(@Inject(TesteApi) private readonly teste: TesteApi) {}

  @Get(':id/test')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', PipeIdAgente) id: string) {
    const e = await this.teste.obterEstado(ctx, id);
    return { ...e, mensagens: e.mensagens.map((m) => serializarMensagem(m)) };
  }

  @Post(':id/test/messages')
  @HttpCode(200)
  async enviar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeIdAgente) id: string, @Body(new PipeZod(enviarMensagemSchema)) corpo: EnviarMensagemEntrada) {
    const r = await this.teste.enviarMensagem(ctx, id, {
      mensagem: corpo.mensagem,
      ...(corpo.conversaId ? { conversaId: corpo.conversaId } : {}),
      ...(corpo.agoraSimulado ? { agoraSimulado: new Date(corpo.agoraSimulado) } : {}),
      ...(corpo.contatoTeste ? { contatoTeste: corpo.contatoTeste } : {}),
    });
    return serializarResultado(r);
  }

  @Post(':id/test/restart')
  @HttpCode(200)
  reiniciar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeIdAgente) id: string) {
    return this.teste.reiniciar(ctx, id);
  }
}
