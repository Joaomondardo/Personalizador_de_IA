import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import type { DefinicaoPerfil, PerfilCompleto } from '../../domain/perfil';
import { jsonEstavel } from '../../domain/services/json-estavel';
import { definicaoSemHabilidadesRetiradas } from '../../domain/services/habilidades-retiradas';
import { PERFIS_REPOSITORIO, type PerfisRepositorio } from '../ports/perfis-repositorio.port';
import { validarHabilidadesDoPerfil } from './validar-habilidades-do-perfil';

/** P7: a mudança vale só na próxima publicação de cada agente. */
export const AVISO_PUBLICACAO_PERFIL =
  'A alteração do perfil vale só a partir da próxima publicação de cada agente. Agentes já publicados continuam como estão.';

const PARTES: Array<keyof DefinicaoPerfil> = [
  'nome', 'descricao', 'funcao', 'metodo', 'idioma', 'regrasProtegidas', 'padroes', 'permissoes', 'habilidades', 'limites', 'ativo',
];

export interface ResultadoAtualizarPerfil {
  perfil: PerfilCompleto;
  aviso: string;
}

@Injectable()
export class AtualizarPerfilUseCase {
  constructor(
    @Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
  ) {}

  /** Substituição completa. Desativar um perfil é `ativo: false` (não há exclusão). */
  async executar(ctx: ContextoAcesso, id: string, definicao: DefinicaoPerfil): Promise<ResultadoAtualizarPerfil> {
    const def = definicaoSemHabilidadesRetiradas(definicao);
    await validarHabilidadesDoPerfil(ctx, this.habilidades, def);
    return this.transacao.executar(ctx, async (t) => {
      const antes = await this.repositorio.obterPorId(ctx, id, t);
      if (!antes) throw new ErroNaoEncontrado('Perfil não encontrado.', 'PERFIL_NAO_ENCONTRADO');
      // `metodo` ausente na definição = não mexe. A auditoria guarda só o NOME do campo, nunca o texto.
      const campos = PARTES.filter((p) => !(p === 'metodo' && def.metodo === undefined) && jsonEstavel(antes[p]) !== jsonEstavel(def[p]));
      if (!campos.length) return { perfil: antes, aviso: AVISO_PUBLICACAO_PERFIL };

      const depois = await this.repositorio.atualizar(ctx, id, def, t);
      if (!depois) throw new ErroNaoEncontrado('Perfil não encontrado.', 'PERFIL_NAO_ENCONTRADO');
      await this.auditoria.registrar(
        ctx,
        {
          tipo: antes.ativo !== depois.ativo && !depois.ativo ? 'perfil.desativado' : 'perfil.atualizado',
          entidade: 'agent_profile',
          entidadeId: id,
          resumo: `Perfil "${depois.nome}" atualizado (${campos.join(', ')}).`,
          mudancas: { campos, ativo: depois.ativo },
          tenantId: null,
        },
        t,
      );
      return { perfil: depois, aviso: AVISO_PUBLICACAO_PERFIL };
    });
  }
}
