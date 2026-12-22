import type { PipeTransform } from '@nestjs/common';
import { ErroNaoEncontrado } from '../../../compartilhado/domain/erros';
import { idAgenteSchema } from './schemas/teste.schema';
import { idBaseSchema } from './schemas/teste-base.schema';

/** Id malformado é "não encontrado": não vaza nada e não chega ao banco. */
export class PipeIdBase implements PipeTransform<string, string> {
  transform(v: string): string {
    if (!idBaseSchema.safeParse(v).success) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    return v.toLowerCase();
  }
}

/** O mesmo, com o código que as outras rotas `/tenants/:id/knowledge-bases/:baseId` já devolvem. */
export class PipeIdBaseDaEmpresa implements PipeTransform<string, string> {
  transform(v: string): string {
    if (!idBaseSchema.safeParse(v).success) throw new ErroNaoEncontrado();
    return v.toLowerCase();
  }
}

/** O mesmo, com o código que as outras rotas `/tenants/:id/agents/:agentId` já devolvem. */
export class PipeIdAgenteDaEmpresa implements PipeTransform<string, string> {
  transform(v: string): string {
    if (!idAgenteSchema.safeParse(v).success) throw new ErroNaoEncontrado('Não encontramos este agente.', 'AGENTE_NAO_ENCONTRADO');
    return v.toLowerCase();
  }
}
