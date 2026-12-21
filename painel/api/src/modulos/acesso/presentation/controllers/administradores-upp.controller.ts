import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { ConcederMasterUseCase } from '../../application/use-cases/conceder-master.use-case';
import { ConcederEquipeUseCase } from '../../application/use-cases/conceder-equipe.use-case';
import { ConsultarHistoricoAdministradoresUseCase } from '../../application/use-cases/consultar-historico-administradores.use-case';
import { ListarAdministradoresUppUseCase } from '../../application/use-cases/listar-administradores-upp.use-case';
import { RevogarEquipeUseCase } from '../../application/use-cases/revogar-equipe.use-case';
import { RevogarMasterUseCase } from '../../application/use-cases/revogar-master.use-case';
import {
  type ConcederMasterCorpo,
  concederMasterSchema,
  historicoAdministradoresQuery,
  type HistoricoAdministradoresQuery,
  type RevogarMasterCorpo,
  revogarMasterSchema,
} from '../schemas/administradores-upp.schema';

/**
 * Quem tem acesso à conta Upp (P9; DEV-361, P13): só MASTER dá e tira, tanto o de administrador quanto o de equipe (`team`). Cada acesso tem a
 * sua rota: o corpo nunca escolhe o papel. Sem `@SomenteCliente` (rota da Upp), escopo global,
 * checagem repetida no caso de uso. O responsável vem do contexto e da `pessoa.id` da sessão assinada, nunca do corpo.
 */
@Controller('upp-admins')
@Papeis('MASTER')
export class AdministradoresUppController {
  constructor(
    private readonly listar: ListarAdministradoresUppUseCase,
    private readonly historico: ConsultarHistoricoAdministradoresUseCase,
    private readonly conceder: ConcederMasterUseCase,
    private readonly revogar: RevogarMasterUseCase,
    private readonly concederEquipe: ConcederEquipeUseCase,
    private readonly revogarEquipe: RevogarEquipeUseCase,
  ) {}

  @Get()
  lista(@Ctx() ctx: ContextoAcesso) {
    return this.listar.executar(ctx);
  }

  @Get('history')
  async historicoDoLivro(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(historicoAdministradoresQuery)) q: HistoricoAdministradoresQuery) {
    const pagina = await this.historico.executar(ctx, q.cursor);
    return {
      itens: pagina.itens.map((i) => ({
        acao: i.acao,
        papel: i.papel,
        pessoaId: i.pessoaId,
        pessoaRotulo: i.pessoaRotulo,
        responsavelNome: i.responsavelNome,
        porOperador: i.porOperador,
        motivo: i.motivo,
        criadoEm: i.criadoEm,
      })),
      proximoCursor: pagina.proximoCursor,
    };
  }

  /** 201 com o item; 409 `MASTER_JA_CONCEDIDO` ou `EQUIPE_JA_CONCEDIDA`; 403 `RESPONSAVEL_NAO_MASTER`. */
  @Post()
  @Throttle({ padrao: { limit: 20, ttl: 60_000 } })
  concederMaster(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(concederMasterSchema)) corpo: ConcederMasterCorpo, @Req() req: Request) {
    return this.conceder.executar(ctx, corpo, req.pessoaSessao?.id);
  }

  /** 204; 409 `MASTER_NAO_CONCEDIDO` ou `ULTIMO_MASTER`; 403 `RESPONSAVEL_NAO_MASTER`; 429 acima de 3 revogações de outro MASTER por hora. */
  @Post('revoke')
  @Throttle({ padrao: { limit: 20, ttl: 60_000 } })
  @HttpCode(204)
  async revogarMaster(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(revogarMasterSchema)) corpo: RevogarMasterCorpo, @Req() req: Request): Promise<void> {
    await this.revogar.executar(ctx, corpo, req.pessoaSessao?.id);
  }

  /** Dar o acesso de equipe: 201 com o item; 409 `EQUIPE_JA_CONCEDIDA` ou `MASTER_JA_CONCEDIDO`; 403 `RESPONSAVEL_NAO_MASTER`. */
  @Post('team')
  @Throttle({ padrao: { limit: 20, ttl: 60_000 } })
  darEquipe(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(concederMasterSchema)) corpo: ConcederMasterCorpo, @Req() req: Request) {
    return this.concederEquipe.executar(ctx, corpo, req.pessoaSessao?.id);
  }

  /** Tirar o acesso de equipe: 204; 409 `EQUIPE_NAO_CONCEDIDA`; 403 `RESPONSAVEL_NAO_MASTER`. */
  @Post('team/revoke')
  @Throttle({ padrao: { limit: 20, ttl: 60_000 } })
  @HttpCode(204)
  async tirarEquipe(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(revogarMasterSchema)) corpo: RevogarMasterCorpo, @Req() req: Request): Promise<void> {
    await this.revogarEquipe.executar(ctx, corpo, req.pessoaSessao?.id);
  }
}
