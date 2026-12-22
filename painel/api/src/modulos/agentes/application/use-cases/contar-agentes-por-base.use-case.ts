import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';

export interface AgentesPorBaseDto {
  /** Só bases com pelo menos um agente não arquivado: a que não vem aqui não é usada por nenhum. */
  bases: Array<{ baseId: string; agentes: number }>;
}

/** `GET /knowledge-bases/uso/agentes`: quantos agentes usam cada base, numa consulta só para a lista inteira. Só leitura. */
@Injectable()
export class ContarAgentesPorBaseUseCase {
  constructor(private readonly servico: ServicoAgente) {}

  async executar(ctx: ContextoAcesso): Promise<AgentesPorBaseDto> {
    return { bases: await this.servico.repositorio.contarAgentesPorBase(escopoDaEmpresa(ctx)) };
  }
}
