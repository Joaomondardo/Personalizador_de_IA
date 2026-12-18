import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { transicionar } from '../../domain/estado';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { ControleVagas } from '../services/controle-vagas';
import { ServicoAgente } from '../services/servico-agente';
import type { DetalheAgente } from './dto';
import { ObterAgenteUseCase } from './obter-agente.use-case';

/**
 * Arquivar libera a vaga, tira o agente do atendimento e solta o canal (o índice único de canal só vale
 * entre não arquivados). Restaurar exige vaga, devolve o status de antes e preserva histórico e última versão.
 * Nunca há exclusão.
 */
@Injectable()
export class AlterarArquivamentoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    private readonly vagas: ControleVagas,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterAgenteUseCase,
  ) {}

  async arquivar(ctx0: ContextoAcesso, agenteId: string): Promise<DetalheAgente> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    await this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      const r = transicionar(agente.status, 'ARQUIVAR', agente.versaoPublicadaId !== null);
      if (!r.ok) throw new ErroConflito('Este agente já está arquivado.', 'AGENTE_JA_ARQUIVADO');
      await this.servico.repositorio.definirStatus(ctx, agente.id, { status: r.status, arquivadoEm: new Date() }, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'agente.arquivado',
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Agente arquivado: ${agente.nome}`,
        },
        t,
      );
    });
    return this.obter.executar(ctx, agenteId);
  }

  async restaurar(ctx0: ContextoAcesso, agenteId: string): Promise<DetalheAgente> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    await this.transacao.executar(ctx, async (t) => {
      // Mesma ordem de lock de criar e duplicar: primeiro o tenant, depois o agente.
      await this.vagas.reservar(ctx, t);
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      const r = transicionar(agente.status, 'RESTAURAR', agente.versaoPublicadaId !== null);
      if (!r.ok) throw new ErroConflito('Este agente não está arquivado.', 'AGENTE_NAO_ARQUIVADO');
      await this.servico.repositorio.definirStatus(ctx, agente.id, { status: r.status, arquivadoEm: null }, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'agente.restaurado', entidade: 'agent', entidadeId: agente.id, resumo: `Agente restaurado: ${agente.nome}`, mudancas: { status: r.status } },
        t,
      );
    });
    return this.obter.executar(ctx, agenteId);
  }
}
