import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CartaoSelecao, EstadoBaseParaTeste, ItensNaoProntosDoCard, RevisaoResolvida, VinculoBase, VinculoValidado } from '../../domain/revisao';
import { ConsultarEstadoParaTesteUseCase } from '../use-cases/consultar-estado-para-teste.use-case';
import { ConsultarVinculosUseCase } from '../use-cases/consultar-vinculos.use-case';
import type { ConhecimentoApi } from './conhecimento.api';

@Injectable()
export class ConhecimentoApiService implements ConhecimentoApi {
  constructor(
    private readonly vinculos: ConsultarVinculosUseCase,
    private readonly estadoTeste: ConsultarEstadoParaTesteUseCase,
  ) {}

  validarRevisoes(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<VinculoValidado[]> {
    return this.vinculos.validar(ctx, vinculos, t);
  }

  revisoesDoRascunho(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<RevisaoResolvida[]> {
    return this.vinculos.resolver(ctx, vinculos, t);
  }

  estadoParaTeste(ctx: ContextoAcesso, baseId: string): Promise<EstadoBaseParaTeste> {
    return this.estadoTeste.executar(ctx, baseId);
  }

  cardsPreenchidos(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<string[]> {
    return this.vinculos.cardsProntos(ctx, vinculos, t);
  }

  itensNaoProntosDosCards(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<ItensNaoProntosDoCard[]> {
    return this.vinculos.itensNaoProntosDosCards(ctx, vinculos, t);
  }

  listarParaSelecao(ctx: ContextoAcesso, filtro?: { busca?: string }, t?: TransacaoCtx): Promise<CartaoSelecao[]> {
    return this.vinculos.paraSelecao(ctx, filtro?.busca, t);
  }
}
