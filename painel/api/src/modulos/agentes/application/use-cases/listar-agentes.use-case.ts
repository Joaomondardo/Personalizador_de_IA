import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { tomOuPadrao } from '../../../../compartilhado/domain/tons';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import { estadoExibicao } from '../../domain/estado';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import { campoVisivel } from '../services/visibilidade';
import type { FiltroListaAgentes } from '../ports/agentes-repositorio.port';
import type { ItemListaAgente, PaginaAgentes } from './dto';

const RESUMO_MAX = 160;

@Injectable()
export class ListarAgentesUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
  ) {}

  async executar(ctx0: ContextoAcesso, filtro: FiltroListaAgentes): Promise<PaginaAgentes> {
    const ctx = escopoDaEmpresa(ctx0);
    const { itens, total } = await this.servico.repositorio.listar(ctx, filtro);
    const perfisPorId = new Map<string, PerfilAgente | null>();
    for (const id of new Set(itens.map((i) => i.agente.profileId))) perfisPorId.set(id, await this.perfis.obterPerfil(ctx, id));

    const resultado: ItemListaAgente[] = itens.map(({ agente, versao }) => {
      const perfil = perfisPorId.get(agente.profileId) ?? null;
      const proj = perfil ? this.perfis.projetarParaPapel(perfil, ctx.papel) : null;
      const alteracoesPendentes = versao ? (versao.rascunhoHash ?? '') !== agente.rascunhoHash : false;
      const tomVisivel = proj ? campoVisivel(proj, ctx.ehUpp, 'tom.preset') : false;
      // A descrição na lista é o título do objetivo escolhido (DEV-364; respeita a visibilidade do campo); sem escolha, o início do texto curto.
      // Cada parte respeita a visibilidade da sua folha: o título pela escolha (objetivo.id), o texto curto pela própria folha.
      const idVisivel = proj ? campoVisivel(proj, ctx.ehUpp, 'objetivo.id') : false;
      const textoVisivel = proj ? campoVisivel(proj, ctx.ehUpp, 'objetivo.descricao') : false;
      const idObjetivo = idVisivel ? (agente.rascunho.objetivo?.id ?? null) : null;
      const titulo = idObjetivo ? (perfil?.objetivos.find((o) => o.id === idObjetivo)?.titulo ?? '') : '';
      const objetivo = (titulo || (textoVisivel ? agente.rascunho.objetivo?.descricao : '') || '').trim();
      const objetivoVisivel = idVisivel || textoVisivel;
      return {
        id: agente.id,
        nome: agente.nome,
        perfil: { id: agente.profileId, nome: perfil?.nome ?? 'Perfil indisponível' },
        status: agente.status,
        estado: estadoExibicao(agente.status, alteracoesPendentes),
        versaoPublicada: versao ? { numero: versao.numero, publicadaEm: versao.criadoEm } : null,
        alteracoesPendentes,
        tom: tomVisivel ? agente.rascunho.tom.preset : null,
        tomRotulo: tomVisivel ? tomOuPadrao(agente.rascunho.tom.preset).rotulo : null,
        resumo: objetivoVisivel && objetivo ? Array.from(objetivo).slice(0, RESUMO_MAX).join('') : null,
        canal: { tipo: agente.canalTipo, configurado: agente.webhookId !== null },
        arquivadoEm: agente.arquivadoEm,
        criadoEm: agente.criadoEm,
        atualizadoEm: agente.atualizadoEm,
      };
    });
    return { itens: resultado, total, pagina: filtro.pagina, porPagina: filtro.porPagina };
  }
}

