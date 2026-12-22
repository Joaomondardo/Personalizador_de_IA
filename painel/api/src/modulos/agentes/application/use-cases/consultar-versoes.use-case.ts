import { ehAgenteDeGestor } from '../../../../compartilhado/domain/agente-de-gestor';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { HabilidadesApi } from '../../../habilidades/application/api/habilidades.api';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { ManifestoExecucao } from '../../domain/config-agente';
import type { AgenteRegistro, RevisaoRascunhoRegistro } from '../../domain/registros';
import { compararPorEtapa } from '../../domain/services/comparar-configs';
import { descongelarConfig } from '../../domain/services/config-versao';
import { type ContextoResumo, type MudancasEtapa, type ResumoEtapa, resumoPorEtapa } from '../../domain/services/resumo-por-etapa';
import { escopoDaEmpresa, podeEscrever } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import { campoVisivel } from '../services/visibilidade';

export interface ItemVersao {
  id: string;
  numero: number;
  autorNome: string;
  criadoEm: Date;
  nota: string;
  origem: string;
  vigente: boolean;
  /** Publicada mesmo com o aviso de regras em conflito (DEV-364). Marca congelada na versão. */
  publicadaComConflito: boolean;
}

/** Etapa do editor que mudou em relação à versão anterior: só o nome dela, sem os valores. */
export type EtapaAlterada = Pick<MudancasEtapa, 'etapa' | 'titulo'>;

export interface ItemDaLista extends ItemVersao {
  /** Etapas que mudaram desde a versão anterior, só com o que o papel vê. `null` na primeira versão; vazia quando nada visível mudou. */
  mudou: EtapaAlterada[] | null;
}

export interface DetalheVersao extends ItemVersao {
  /** Config projetada para o papel. Campo oculto não existe aqui. */
  config: Record<string, unknown>;
  /** O que cada etapa do editor tem nesta versão, em texto. Só etapas e campos visíveis ao papel. */
  resumo: ResumoEtapa[];
  /** Só MASTER e UPP. */
  promptCompilado: string | null;
  execucao: ManifestoExecucao | null;
}

/** Quem publicou uma versão e quando (decisão 8: o histórico mostra quem mudou e quando). */
export interface AutoriaVersao {
  numero: number;
  autorNome: string;
  criadoEm: Date;
}

export interface ComparacaoVersoes {
  a: number;
  b: number;
  versaoA: AutoriaVersao;
  versaoB: AutoriaVersao;
  /** HIS-1, C10 (João, 18/12, itens 45 e 57): por etapa do editor, na ordem da tela, só as etapas que mudaram, com antes e depois. */
  etapas: MudancasEtapa[];
}

/** Histórico de versões e de revisões do rascunho (leitura para qualquer papel da empresa). */
@Injectable()
export class ConsultarVersoesUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
  ) {}

  async listar(ctx0: ContextoAcesso, agenteId: string): Promise<ItemDaLista[]> {
    const ctx = escopoDaEmpresa(ctx0);
    const { agente, perfil } = await this.agenteEPerfil(ctx, agenteId);
    const [versoes, contexto] = await Promise.all([this.servico.repositorio.listarVersoes(ctx, agenteId), this.contextoResumo(ctx, perfil)]);
    // Da mais nova para a mais antiga: a anterior de cada uma é a próxima da lista.
    const configs = versoes.map((v) => this.configDaVersao(ctx, perfil, v.config));
    return versoes.map((v, i) => {
      const anterior = configs[i + 1];
      return {
        id: v.id,
        numero: v.numero,
        autorNome: v.autorNome,
        criadoEm: v.criadoEm,
        nota: v.nota,
        origem: v.origem,
        vigente: v.id === agente.versaoPublicadaId,
        publicadaComConflito: descongelarConfig(v.config).meta?.conflitoConfirmado === true,
        mudou: anterior ? compararPorEtapa(anterior, configs[i]!, contexto).map(({ etapa, titulo }) => ({ etapa, titulo })) : null,
      };
    });
  }

  async obter(ctx0: ContextoAcesso, agenteId: string, numero: number): Promise<DetalheVersao> {
    const ctx = escopoDaEmpresa(ctx0);
    const { agente, perfil } = await this.agenteEPerfil(ctx, agenteId);
    const [versao, contexto] = await Promise.all([this.versaoProjetada(ctx, agente, perfil, numero), this.contextoResumo(ctx, perfil)]);
    return { ...versao, resumo: resumoPorEtapa(versao.config, contexto) };
  }

  async comparar(ctx0: ContextoAcesso, agenteId: string, a: number, b: number): Promise<ComparacaoVersoes> {
    const ctx = escopoDaEmpresa(ctx0);
    const { agente, perfil } = await this.agenteEPerfil(ctx, agenteId);
    const [va, vb, contexto] = await Promise.all([
      this.versaoProjetada(ctx, agente, perfil, a),
      this.versaoProjetada(ctx, agente, perfil, b),
      this.contextoResumo(ctx, perfil),
    ]);
    const autoria = (v: ItemVersao): AutoriaVersao => ({ numero: v.numero, autorNome: v.autorNome, criadoEm: v.criadoEm });
    return { a, b, versaoA: autoria(va), versaoB: autoria(vb), etapas: compararPorEtapa(va.config, vb.config, contexto) };
  }

  async revisoesDoRascunho(ctx0: ContextoAcesso, agenteId: string): Promise<RevisaoRascunhoRegistro[]> {
    const ctx = escopoDaEmpresa(ctx0);
    await this.servico.exigirAgente(ctx, agenteId, {});
    return (await this.servico.repositorio.listarRevisoesRascunho(ctx, agenteId)).reverse();
  }

  private async agenteEPerfil(ctx: ContextoAcesso, agenteId: string): Promise<{ agente: AgenteRegistro; perfil: PerfilAgente }> {
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    return { agente, perfil: (await this.servico.perfilParaLeitura(ctx, agente)).perfil };
  }

  private async versaoProjetada(ctx: ContextoAcesso, agente: AgenteRegistro, perfil: PerfilAgente, numero: number): Promise<Omit<DetalheVersao, 'resumo'>> {
    const versao = await this.servico.repositorio.obterVersaoPorNumero(ctx, agente.id, numero);
    if (!versao) throw new ErroNaoEncontrado('Não encontramos esta versão do agente.', 'VERSAO_NAO_ENCONTRADA');
    return {
      id: versao.id,
      numero: versao.numero,
      autorNome: versao.autorNome,
      criadoEm: versao.criadoEm,
      nota: versao.nota,
      origem: versao.origem,
      vigente: versao.id === agente.versaoPublicadaId,
      publicadaComConflito: descongelarConfig(versao.config).meta?.conflitoConfirmado === true,
      config: this.configDaVersao(ctx, perfil, versao.config),
      promptCompilado: ctx.ehUpp ? versao.promptCompilado : null,
      execucao: ctx.ehUpp ? versao.execucao : null,
    };
  }

  /** O que o papel vê do perfil e os nomes do catálogo, para o comparador por etapa. */
  async contextoResumo(ctx: ContextoAcesso, perfil: PerfilAgente): Promise<ContextoResumo> {
    const [habilidades, provedores] = await Promise.all([this.habilidades.listar(ctx), this.provedores.listarDisponiveis(ctx)]);
    const { permissoes, objetivos } = this.perfis.projetarParaPapel(perfil, ctx.papel);
    return {
      permissoes,
      somenteLeitura: !podeEscrever(ctx),
      objetivos,
      conversaComGestor: ehAgenteDeGestor(perfil.objetivos),
      nomesHabilidades: Object.fromEntries(habilidades.map((h) => [h.chave, h.nome])),
      nomesProvedores: Object.fromEntries(provedores.map((p) => [p.id, p.nome])),
    };
  }

  /** Config (da versão ou, na revisão final, do rascunho no mesmo formato) projetada para o papel, com as bases quando ele as vê. */
  configDaVersao(ctx: ContextoAcesso, perfil: PerfilAgente, bruto: unknown): Record<string, unknown> {
    const { config, bases } = descongelarConfig(bruto);
    const projetada = this.perfis.projetarConfig(perfil, ctx.papel, config as unknown as Record<string, unknown>);
    const proj = this.perfis.projetarParaPapel(perfil, ctx.papel);
    if (campoVisivel(proj, ctx.ehUpp, 'conhecimento.bases')) {
      projetada.conhecimento = { bases: bases.map((b) => ({ baseId: b.baseId, baseNome: b.baseNome, revisaoId: b.revisaoId, numero: b.numero })) };
    }
    return projetada;
  }
}
