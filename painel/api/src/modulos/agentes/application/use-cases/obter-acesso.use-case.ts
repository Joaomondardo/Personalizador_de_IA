import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { escopoDaEmpresa } from '../permissoes';
import { ControleAcesso } from '../services/controle-acesso';
import type { AcessoAgentes } from './dto';

/** `GET /agents/acesso`: se a empresa já pode criar e publicar agentes. Substitui `GET /agents/vagas` (sem limite desde 18/12). */
@Injectable()
export class ObterAcessoUseCase {
  constructor(private readonly controle: ControleAcesso) {}

  executar(ctx: ContextoAcesso): Promise<AcessoAgentes> {
    return this.controle.situacao(escopoDaEmpresa(ctx));
  }
}
