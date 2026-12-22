import { Controller, Get, Param, type PipeTransform } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { ConsultarUsoDaBaseUseCase } from '../../application/use-cases/consultar-uso-da-base.use-case';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é "não encontrado", com o mesmo erro da base que não existe. */
class PipeUuidDaBase implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    return valor.toLowerCase();
  }
}

/** Fica em `agentes`, que já depende de `conhecimento`: o contrário seria ciclo. Leitura para gestor e leitor. */
@Controller('knowledge-bases')
@SomenteCliente()
export class UsoDaBaseController {
  constructor(private readonly uso: ConsultarUsoDaBaseUseCase) {}

  @Get(':id/uso')
  consultar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuidDaBase) id: string) {
    return this.uso.executar(ctx, id);
  }
}
