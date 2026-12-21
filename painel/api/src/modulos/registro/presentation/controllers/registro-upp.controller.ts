import { Controller, Get, Param, type PipeTransform, Query } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { ConsultarRegistroUseCase, type Pagina } from '../../application/use-cases/consultar-registro.use-case';

const uuid = z.string().uuid();
const empresa = () => new PipeZod(uuid);
/** Só a página. O que é lido vem do endereço; qualquer outro parâmetro é ignorado. O cursor é conferido por quem o gera (auditoria). */
const pagina = () => new PipeZod(z.object({ limite: z.coerce.number().int().min(1).max(200).optional(), cursor: z.string().min(1).max(200).optional() }));

/** Id malformado responde como as outras rotas do agente e da base: 404, sem chegar ao banco. */
class PipeId implements PipeTransform<string, string> {
  constructor(private readonly mensagem: string, private readonly codigo?: string) {}
  transform(valor: string): string {
    if (!uuid.safeParse(valor).success) throw new ErroNaoEncontrado(this.mensagem, this.codigo);
    return valor.toLowerCase();
  }
}
const agente = new PipeId('Não encontramos este agente.', 'AGENTE_NAO_ENCONTRADO');
const base = new PipeId('Não encontramos o que você procura.');

/** Quem fez o quê em cada empresa, com o nome da pessoa (DEV-361, entrega 7). Só a Upp: o cliente lê "Equipe Upp" e recebe 403 aqui. */
@Controller('tenants/:id')
@Papeis('MASTER', 'UPP')
export class RegistroUppController {
  constructor(private readonly registro: ConsultarRegistroUseCase) {}

  @Get('empresa/registro')
  daEmpresa(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Query(pagina()) q: Pagina) {
    return this.registro.daEmpresa(ctx, id, q);
  }

  @Get('agents/:agentId/registro')
  doAgente(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', agente) agenteId: string, @Query(pagina()) q: Pagina) {
    return this.registro.doAgente(ctx, id, agenteId, q);
  }

  @Get('knowledge-bases/:baseId/registro')
  daBase(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', base) baseId: string, @Query(pagina()) q: Pagina) {
    return this.registro.daBase(ctx, id, baseId, q);
  }
}
