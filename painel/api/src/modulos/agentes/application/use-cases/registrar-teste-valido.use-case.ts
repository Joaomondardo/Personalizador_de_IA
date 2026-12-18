import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { escopoDaEmpresa } from '../permissoes';
import { AvaliadorAgente } from '../services/avaliador-agente';
import { ServicoAgente } from '../services/servico-agente';

/**
 * `AgentesApi.registrarTesteValido`: o módulo `teste` chama depois que o agente respondeu com o snapshot de `identidadeTestada`.
 * Só marca se o rascunho compilado AGORA ainda tem essa identidade de comportamento; senão o rascunho mudou durante o teste e nada é marcado.
 */
@Injectable()
export class RegistrarTesteValidoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    private readonly transacao: Transacao,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, identidadeTestada: string, t?: TransacaoCtx): Promise<boolean> {
    const ctx = escopoDaEmpresa(ctx0);
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    const trabalho = async (tx: TransacaoCtx): Promise<boolean> => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, tx);
      if (agente.status === 'ARQUIVADO') return false;
      const vinculos = await this.servico.repositorio.obterVinculos(ctx, agente.id, tx);
      const a = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, tx);
      if (a.compilacao.identidade !== identidadeTestada) return false;
      await this.servico.repositorio.registrarTeste(ctx, agente.id, identidadeTestada, tx);
      return true;
    };
    return t ? trabalho(t) : this.transacao.executar(ctx, trabalho);
  }
}
