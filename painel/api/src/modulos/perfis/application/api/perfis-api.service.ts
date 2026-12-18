import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { PapelContexto } from '../../../../compartilhado/domain/papeis';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { PerfilAgente, PerfilProjetado, ResultadoValidacaoPatch } from '../../domain/perfil';
import { aplicarPatch, projetarConfig, projetarParaPapel, validarPatch } from '../../domain/services/politica-campos';
import { ObterPerfilDisponivelUseCase } from '../use-cases/obter-perfil-disponivel.use-case';
import type { PerfisApi } from './perfis.api';

@Injectable()
export class PerfisApiService implements PerfisApi {
  constructor(private readonly obter: ObterPerfilDisponivelUseCase) {}

  obterPerfil(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<PerfilAgente | null> {
    return this.obter.executar(ctx, perfilId, t);
  }

  obterModeloDoCatalogo(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<PerfilAgente | null> {
    return this.obter.executar(ctx, perfilId, t, { noCatalogo: true });
  }

  projetarParaPapel(perfil: PerfilAgente, papel: PapelContexto): PerfilProjetado {
    return projetarParaPapel(perfil, papel);
  }

  projetarConfig(perfil: PerfilAgente, papel: PapelContexto, config: Record<string, unknown>): Record<string, unknown> {
    return projetarConfig(perfil, papel, config);
  }

  validarPatch(
    perfil: PerfilAgente,
    papel: PapelContexto,
    patch: Record<string, unknown>,
    atual: Record<string, unknown>,
  ): ResultadoValidacaoPatch {
    return validarPatch(perfil, papel, patch, atual);
  }

  aplicarPatch(
    perfil: PerfilAgente,
    papel: PapelContexto,
    atual: Record<string, unknown>,
    patch: Record<string, unknown>,
  ): Record<string, unknown> {
    return aplicarPatch(perfil, papel, atual, patch);
  }
}
