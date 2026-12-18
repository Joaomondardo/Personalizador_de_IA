import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/**
 * "Provedor em uso" é uma pergunta sobre `agents`, tabela do módulo `agentes`. Este módulo não
 * consulta tabela alheia: o módulo `agentes` (Lote 2) registra a implementação real com
 * `ProvedoresApi.registrarConsultaUso`.
 */
export interface ConsultaUsoProvedor {
  /**
   * `false` na implementação padrão ("não sei"): enquanto ninguém responde, a remoção fica
   * bloqueada por segurança. A implementação real devolve `true`.
   */
  readonly implementada: boolean;
  /** Algum agente não arquivado (rascunho ou versão publicada) usa o provedor? */
  emUso(ctx: ContextoAcesso, provedorId: string): Promise<boolean>;
}

export const CONSULTA_USO_PADRAO: ConsultaUsoProvedor = {
  implementada: false,
  emUso: () => Promise.resolve(false),
};

/** Guarda a consulta registrada (mesmo padrão do RegistroValidadorSessao). */
@Injectable()
export class RegistroConsultaUsoProvedor {
  private consulta: ConsultaUsoProvedor = CONSULTA_USO_PADRAO;

  registrar(consulta: ConsultaUsoProvedor): void {
    this.consulta = consulta;
  }

  obter(): ConsultaUsoProvedor {
    return this.consulta;
  }
}
