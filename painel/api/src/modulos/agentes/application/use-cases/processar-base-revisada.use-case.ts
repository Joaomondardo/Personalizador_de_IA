import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { DadosBaseRevisada } from '../../../conhecimento/application/api/conhecimento.api';
import { eventoAlertaBase, type MotivoAlertaBase } from '../../domain/eventos/alerta-base';
import { ServicoAgente } from '../services/servico-agente';

/**
 * Escuta `conhecimento.base_revisada`. A revisão fixada no rascunho NUNCA troca sozinha (a versão publicada é um
 * snapshot): o agente só passa a sinalizar "base com revisão nova" ou "base arquivada". A tela decide trocar ou remover.
 */
@Injectable()
export class ProcessarBaseRevisadaUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(dados: DadosBaseRevisada): Promise<number> {
    const ctx = ContextoAcesso.sistema('base-revisada').paraTenant(dados.tenantId);
    const repo = this.servico.repositorio;
    return this.transacao.executar(ctx, async (t) => {
      const agentes = await repo.agentesDaBase(ctx, dados.baseId, t);
      let avisados = 0;
      for (const { agenteId, nome } of agentes) {
        const agente = await repo.obter(ctx, agenteId, { bloquear: true }, t);
        if (!agente || agente.status === 'ARQUIVADO') continue;
        const vinculos = await repo.obterVinculos(ctx, agenteId, t);
        const aviso = await this.servico.calcularAvisoBase(ctx, vinculos, t);
        if (aviso !== agente.avisoBase) await repo.definirAvisoBase(ctx, agenteId, aviso, t);
        if (!aviso) continue;
        avisados++;
        const motivo: MotivoAlertaBase = dados.arquivada ? 'BASE_ARQUIVADA' : 'REVISAO_NOVA';
        this.eventos.emitir(eventoAlertaBase({ tenantId: dados.tenantId, agenteId, baseId: dados.baseId, motivo }), t);
        await this.auditoria.registrar(
          ctx,
          { tipo: 'agente.alerta_base', entidade: 'agent', entidadeId: agenteId, resumo: `Base vinculada ao agente ${nome} mudou: ${motivo === 'BASE_ARQUIVADA' ? 'arquivada' : 'revisão nova disponível'}`, mudancas: { baseId: dados.baseId, motivo } },
          t,
        );
      }
      return avisados;
    });
  }
}
