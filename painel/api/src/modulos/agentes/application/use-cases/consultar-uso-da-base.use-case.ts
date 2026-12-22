import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';

export interface RevisaoDaBase {
  id: string;
  numero: number;
}

export interface AgenteQueUsaABase {
  agenteId: string;
  nome: string;
  /** Revisão fixada no rascunho; `null` quando a base só está na versão publicada. */
  revisaoFixada: RevisaoDaBase | null;
  /** O agente responde conversas reais (tem versão publicada e não está arquivado). */
  publicada: boolean;
  /** Revisão desta base na versão publicada; `null` se ela não tem a base. */
  publicadaNaRevisao: number | null;
  desatualizado: boolean;
  arquivado?: true;
}

export interface UsoDaBaseDto {
  baseId: string;
  revisaoAtual: RevisaoDaBase | null;
  agentes: AgenteQueUsaABase[];
}

/** `GET /knowledge-bases/:id/uso`: prévia de impacto. Quem usa a base e em qual revisão; nenhum agente muda sozinho. Só leitura. */
@Injectable()
export class ConsultarUsoDaBaseUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
  ) {}

  async executar(ctx0: ContextoAcesso, baseId: string): Promise<UsoDaBaseDto> {
    const ctx = escopoDaEmpresa(ctx0);
    // 404 para base inexistente ou de outra empresa.
    const { revisaoAtualId } = await this.conhecimento.estadoParaTeste(ctx, baseId);
    const usos = (await this.servico.repositorio.usoDaBase(ctx, baseId)).filter((u) => u.revisaoNoRascunho || u.revisaoPublicada);
    const ids = new Set([revisaoAtualId, ...usos.flatMap((u) => [u.revisaoNoRascunho, u.revisaoPublicada])].filter((id): id is string => id !== null));
    const numeros = new Map((await this.conhecimento.revisoesDoRascunho(ctx, [...ids].map((revisaoId) => ({ baseId, revisaoId })))).map((r) => [r.revisaoId, r.numero]));
    const revisao = (id: string | null): RevisaoDaBase | null => (id === null ? null : { id, numero: numeros.get(id) ?? 0 });
    return {
      baseId,
      revisaoAtual: revisao(revisaoAtualId),
      agentes: usos.map((u) => ({
        agenteId: u.agenteId,
        nome: u.nome,
        revisaoFixada: revisao(u.revisaoNoRascunho),
        publicada: u.versaoPublicadaId !== null && u.status !== 'ARQUIVADO',
        publicadaNaRevisao: revisao(u.revisaoPublicada)?.numero ?? null,
        desatualizado: (u.revisaoNoRascunho ?? u.revisaoPublicada) !== revisaoAtualId,
        ...(u.status === 'ARQUIVADO' ? { arquivado: true as const } : {}),
      })),
    };
  }
}
