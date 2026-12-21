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
      // A descrição na lista é o título do objetivo escolhido (DEV-364; respeita a visibilidade do campo). Sem objetivo escolhido, é a
      // descrição do modelo do catálogo, a mesma que o cliente lê na etapa "Quem é o agente" (QA de 21/12, achado 14).
      const idVisivel = proj ? campoVisivel(proj, ctx.ehUpp, 'objetivo.id') : false;
      const idObjetivo = idVisivel ? (agente.rascunho.objetivo?.id ?? null) : null;
      const titulo = idObjetivo ? (perfil?.objetivos.find((o) => o.id === idObjetivo)?.titulo ?? '') : '';
      const objetivo = titulo.trim() || (proj?.descricao ?? '').trim();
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
        resumo: objetivo ? Array.from(objetivo).slice(0, RESUMO_MAX).join('') : null,
        canal: { tipo: agente.canalTipo, configurado: agente.webhookId !== null },
        arquivadoEm: agente.arquivadoEm,
        criadoEm: agente.criadoEm,
        atualizadoEm: agente.atualizadoEm,
      };
    });
    return { itens: resultado, total, pagina: filtro.pagina, porPagina: filtro.porPagina };
  }
}

