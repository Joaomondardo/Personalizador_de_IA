import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { ServicoAgente } from '../services/servico-agente';
import type { UsoDaBaseApi, UsoDaBasePeloAgente } from './uso-da-base.api';

@Injectable()
export class UsoDaBaseApiService implements UsoDaBaseApi {
  constructor(
    private readonly servico: ServicoAgente,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
  ) {}

  async porAgente(ctx: ContextoAcesso, { baseId, cardId, bloquear }: { baseId: string; cardId: string; bloquear?: boolean }, t: TransacaoCtx): Promise<UsoDaBasePeloAgente[]> {
    if (bloquear) await this.servico.repositorio.travarAgentes(ctx, t);
    const usos = (await this.servico.repositorio.usoDaBase(ctx, baseId, t)).filter((u) => u.status !== 'ARQUIVADO');
    const temCard = new Map<string, boolean>();
    for (const profileId of new Set(usos.map((u) => u.profileId))) {
      const perfil = await this.perfis.obterPerfil(ctx, profileId, t);
      temCard.set(profileId, !perfil || perfil.cardsBase.some((c) => c.id === cardId));
    }
    return usos.map(({ profileId, ...u }) => ({ ...u, temCard: temCard.get(profileId) ?? true }));
  }
}
