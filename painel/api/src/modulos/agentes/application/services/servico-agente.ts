import { Inject, Injectable } from '@nestjs/common';
import { nomeParaOCliente } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import type { ConfigAgente } from '../../domain/config-agente';
import { ordenarVinculos, type VinculoBaseAgente } from '../../domain/hash';
import type { AgenteRegistro, MotivoRevisaoRascunho } from '../../domain/registros';
import { AGENTES_REPOSITORIO, type AgentesRepositorio } from '../ports/agentes-repositorio.port';
import { perfilIndisponivel } from './avaliador-agente';

/** Operações comuns aos use cases do agente. Sem regra própria: só busca, trava e grava revisão. */
@Injectable()
export class ServicoAgente {
  constructor(
    @Inject(AGENTES_REPOSITORIO) readonly repositorio: AgentesRepositorio,
    @Inject(PerfisApi) readonly perfis: PerfisApi,
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
  ) {}

  /** 404 se o agente não existe NA EMPRESA do contexto (agente de outra empresa nunca vaza). */
  async exigirAgente(ctx: ContextoAcesso, agenteId: string, opcoes: { bloquear?: boolean }, t?: TransacaoCtx): Promise<AgenteRegistro> {
    const agente = await this.repositorio.obter(ctx, agenteId, opcoes, t);
    if (!agente) throw new ErroNaoEncontrado('Não encontramos este agente.', 'AGENTE_NAO_ENCONTRADO');
    return agente;
  }

  exigirNaoArquivado(agente: AgenteRegistro): void {
    if (agente.status === 'ARQUIVADO') throw new ErroConflito('Este agente está arquivado. Restaure-o para continuar.', 'AGENTE_ARQUIVADO');
  }

  async exigirPerfil(ctx: ContextoAcesso, agente: AgenteRegistro, t?: TransacaoCtx): Promise<PerfilAgente> {
    const perfil = await this.perfis.obterPerfil(ctx, agente.profileId, t);
    if (!perfil) throw new ErroConflito('O perfil deste agente não está mais disponível para a sua empresa. Fale com a Upp.', 'PERFIL_INDISPONIVEL');
    return perfil;
  }

  /** Leitura nunca falha por perfil sumido: o cliente só deixa de ver os campos. */
  async perfilParaLeitura(ctx: ContextoAcesso, agente: AgenteRegistro, t?: TransacaoCtx): Promise<{ perfil: PerfilAgente; indisponivel: boolean }> {
    const perfil = await this.perfis.obterPerfil(ctx, agente.profileId, t);
    return perfil ? { perfil, indisponivel: false } : { perfil: perfilIndisponivel(agente.profileId), indisponivel: true };
  }

  /** Autor de versões e revisões. O cliente lê o nome (a Upp aparece como "Equipe Upp"); o id nunca sai na resposta. */
  autor(ctx: ContextoAcesso): { autorId: string; autorNome: string } {
    if (!ctx.usuarioId) throw new ErroProibido('Esta ação exige um usuário autenticado.');
    return { autorId: ctx.usuarioId, autorNome: nomeParaOCliente(ctx) };
  }

  /** Grava uma revisão imutável do rascunho (config e vínculos) e devolve o número dela. */
  async registrarRevisao(
    ctx: ContextoAcesso,
    agenteId: string,
    config: ConfigAgente,
    vinculos: VinculoBaseAgente[],
    motivo: MotivoRevisaoRascunho,
    t: TransacaoCtx,
    restauradaVersaoId?: string,
  ): Promise<number> {
    await this.repositorio.inserirRevisaoRascunho(
      ctx,
      agenteId,
      {
        config: { ...config, conhecimento: { bases: ordenarVinculos(vinculos).map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId })) } },
        motivo,
        restauradaVersaoId: restauradaVersaoId ?? null,
        ...this.autor(ctx),
      },
      t,
    );
    return this.repositorio.contarRevisoesRascunho(ctx, agenteId, t);
  }

  /**
   * `avisoBase` do agente: `BASE_ARQUIVADA` se alguma base vinculada foi arquivada, `REVISAO_NOVA` se alguma tem revisão
   * mais nova que a fixada no rascunho, senão `null`. A revisão fixada nunca é trocada sozinha.
   */
  async calcularAvisoBase(ctx: ContextoAcesso, vinculos: VinculoBaseAgente[], t?: TransacaoCtx): Promise<string | null> {
    if (!vinculos.length) return null;
    const resolvidas = await this.conhecimento.revisoesDoRascunho(ctx, vinculos, t);
    if (resolvidas.length < vinculos.length || resolvidas.some((r) => r.baseArquivada)) return 'BASE_ARQUIVADA';
    return resolvidas.some((r) => r.desatualizada) ? 'REVISAO_NOVA' : null;
  }
}
