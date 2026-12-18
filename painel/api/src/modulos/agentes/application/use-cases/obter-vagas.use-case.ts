import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { escopoDaEmpresa } from '../permissoes';
import { ControleVagas } from '../services/controle-vagas';
import type { VagasAgentes } from './dto';

/** `GET /agents/vagas`: "2 de 3 agentes" na tela. */
@Injectable()
export class ObterVagasUseCase {
  constructor(private readonly vagas: ControleVagas) {}

  executar(ctx: ContextoAcesso): Promise<VagasAgentes> {
    return this.vagas.situacao(escopoDaEmpresa(ctx));
  }
}
