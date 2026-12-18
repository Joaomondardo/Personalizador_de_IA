import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, CtxSistema, Publico, SessaoBasica } from '../../../../compartilhado/http/decorators';
import { SessaoService } from '../../../../compartilhado/http/sessao.service';
import { EntrarUseCase } from '../../application/use-cases/entrar.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { ObterSessaoUseCase } from '../../application/use-cases/obter-sessao.use-case';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly entrar: EntrarUseCase,
    private readonly logout: LogoutUseCase,
    private readonly obterSessao: ObterSessaoUseCase,
    private readonly sessao: SessaoService,
  ) {}

  /** Link assinado do Uppchannel -> cookie de sessão da conta. Toda recusa é o mesmo 401 `ACESSO_INDISPONIVEL`. */
  @Post('entrar')
  @Publico()
  @Throttle({ publico: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  async entrarPorLink(@CtxSistema() ctx: ContextoAcesso, @Body() corpo: unknown, @Res({ passthrough: true }) res: Response) {
    const r = await this.entrar.executar(ctx, corpo);
    await this.sessao.iniciar(res, r.sessao);
    return { conta: r.conta, pessoa: r.pessoa };
  }

  @Post('logout')
  @Publico()
  @HttpCode(204)
  async sair(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.logout.executar(req.ctx);
    this.sessao.encerrar(res);
  }

  /** Única rota que aceita também a sessão restrita da conta Upp (`UPP_SEM_ACESSO`): a web precisa saber o estado. */
  @Get('sessao')
  @SessaoBasica()
  sessaoAtual(@Ctx() ctx: ContextoAcesso, @Req() req: Request) {
    return this.obterSessao.executar(ctx, req.pessoaSessao ?? null, req.sessaoAssinada === true);
  }
}
