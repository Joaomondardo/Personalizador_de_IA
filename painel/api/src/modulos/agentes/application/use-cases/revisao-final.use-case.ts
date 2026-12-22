import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { jsonCanonico } from '../../domain/hash';
import { objetivoExigeHorario } from '../../domain/horario-do-objetivo';
import { montarEntrada } from '../../domain/services/checagem-conflito';
import { compararConfigs, compararPorEtapa } from '../../domain/services/comparar-configs';
import { comportamentoDaVersaoMudou, descongelarConfig } from '../../domain/services/config-versao';
import { type ItemDeResumo, type Mudanca, resumoPorEtapa } from '../../domain/services/resumo-por-etapa';
import { type EtapaDoEditor, TEXTOS } from '../../domain/services/rotulos-campos';
import type { PendenciaPublicacao } from '../../domain/services/validacao-publicacao';
import { escopoDaEmpresa, podeEscrever } from '../permissoes';
import { AvaliadorAgente, type SituacaoBase } from '../services/avaliador-agente';
import { ChecagemConflitoService } from '../services/checagem-conflito.service';
import { ServicoAgente } from '../services/servico-agente';
import { ConsultarVersoesUseCase } from './consultar-versoes.use-case';
import { ObterValidacaoUseCase } from './obter-validacao.use-case';

export interface EtapaDaRevisao {
  etapa: EtapaDoEditor;
  titulo: string;
  situacao: 'nova' | 'alterada' | 'igual';
  /** O que o rascunho tem nesta etapa. */
  resumo: ItemDeResumo[];
  /** O que muda em relação à versão vigente. Vazio na primeira publicação. */
  mudancas: Mudanca[];
  pendencias: PendenciaPublicacao[];
  /** Só na etapa da base: vínculos que pedem atenção (revisão mais nova, arquivada ou indisponível). */
  bases?: Array<{ baseId: string; nome: string; situacao: Exclude<SituacaoBase, 'OK'> }>;
}

export interface RevisaoFinal {
  /** Revisão do rascunho mostrada aqui: é a `revisaoBase` do `POST /agents/:id/publish`. */
  rascunhoRevisao: number;
  vigente: { numero: number; criadoEm: Date } | null;
  estado: 'primeira_publicacao' | 'alterado' | 'igual';
  comportamentoMudou: boolean;
  /** Nenhum campo mudou, mas a ordem de algum item visível sim. Falso quando a mudança está no que o papel não vê ou nas instruções do sistema. */
  soOrdemMudou: boolean;
  etapas: EtapaDaRevisao[];
  /** Pendências sem etapa neste agente (ex.: empresa nunca publicada). */
  pendencias: PendenciaPublicacao[];
  /** Publicar vai rodar a checagem de conflito entre as regras (DEV-364): ligada no servidor, e o cliente escreveu alguma regra. */
  confereRegras: boolean;
  /** Só para a Upp: publicar agora leva ao ar alteração feita pelo cliente. É aviso, não impede (DEV-361, 8.1). */
  alteracoesDoClienteNaoPublicadas?: boolean;
  empresa: { situacao: 'publicada' | 'alteracoes_nao_publicadas' | 'nunca_publicada'; podeEditar: boolean };
}

/** `GET /agents/:id/review` (DEV-366): o rascunho por etapa e o que muda desde a versão vigente, para revisar antes de publicar. Só leitura. */
@Injectable()
export class RevisaoFinalUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    private readonly validacao: ObterValidacaoUseCase,
    private readonly versoes: ConsultarVersoesUseCase,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly checagem: ChecagemConflitoService,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string): Promise<RevisaoFinal> {
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    await this.servico.exigirAgente(ctx, agenteId, {});
    // A revisão é lida ANTES do rascunho: se ele mudar no meio, a publicação é recusada em vez de levar o que a tela não mostrou.
    const rascunhoRevisao = await repo.contarRevisoesRascunho(ctx, agenteId);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    const perfil = await this.servico.exigirPerfil(ctx, agente);
    const [vinculos, catalogos, vigente, contexto, validacao, empresa] = await Promise.all([
      repo.obterVinculos(ctx, agenteId),
      this.avaliador.carregarCatalogos(ctx),
      agente.versaoPublicadaId ? repo.obterVersaoPorId(ctx, agente.versaoPublicadaId) : null,
      this.versoes.contextoResumo(ctx, perfil),
      this.validacao.executar(ctx, agenteId),
      this.situacaoDaEmpresa(ctx),
    ]);
    const avaliacao = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, undefined, perfil);

    const bases = avaliacao.vinculos.map((v) => ({ baseId: v.baseId, baseNome: v.baseNome, revisaoId: v.revisaoId, numero: v.numeroRevisao ?? 0 }));
    const rascunho = this.versoes.configDaVersao(ctx, perfil, { ...agente.rascunho, conhecimento: { bases } });
    const publicada = vigente ? this.versoes.configDaVersao(ctx, perfil, vigente.config) : null;

    const mudancas = new Map(publicada ? compararPorEtapa(publicada, rascunho, contexto).map((e) => [e.etapa, e.mudancas]) : []);
    const comportamentoMudou = !vigente || comportamentoDaVersaoMudou(descongelarConfig(vigente.config).meta, avaliacao.compilacao.identidade);
    // Objetivo que não usa horário e nada preenchido: a etapa só diria "Não informado", e o editor também a pula (João, 21/12).
    const { faixas = [], mensagemFora = '' } = agente.rascunho.horarios ?? {};
    const semHorario = !objetivoExigeHorario(agente.rascunho.objetivo?.id) && faixas.length === 0 && !mensagemFora.trim() && !mudancas.has('horarios');
    const resumos = resumoPorEtapa(rascunho, contexto).filter((e) => !(semHorario && e.etapa === 'horarios'));

    // Na tela, a IA faz parte de `respostas`, e a pendência do objetivo cai em "Quem é o agente" quando a etapa dele não existe.
    const existentes = new Set<string>(resumos.map((r) => r.etapa));
    const pendencias = new Map<string, PendenciaPublicacao[]>();
    for (const e of validacao.etapas) {
      const id = e.id === 'ia' ? 'respostas' : e.id === 'objetivo' && !existentes.has('objetivo') ? 'quem' : e.id;
      const destino = existentes.has(id) ? id : 'geral';
      pendencias.set(destino, [...(pendencias.get(destino) ?? []), ...e.pendencias]);
    }

    const comAtencao = avaliacao.vinculos.flatMap((v) => (v.situacao === 'OK' ? [] : [{ baseId: v.baseId, nome: v.baseNome || TEXTOS.baseSemNome, situacao: v.situacao }]));
    return {
      rascunhoRevisao,
      vigente: vigente ? { numero: vigente.numero, criadoEm: vigente.criadoEm } : null,
      // A mesma regra que aceita ou recusa (`SEM_ALTERACOES`) a publicação: instruções antigas ("Publique de novo") contam, mesmo sem campo mudado.
      estado: !vigente ? 'primeira_publicacao' : comportamentoMudou ? 'alterado' : 'igual',
      comportamentoMudou,
      soOrdemMudou: publicada !== null && comportamentoMudou && mudancas.size === 0 && compararConfigs(publicada, rascunho).length > 0,
      etapas: resumos.map(({ etapa, titulo, itens }) => ({
        etapa,
        titulo,
        situacao: !vigente ? 'nova' : mudancas.has(etapa) ? 'alterada' : 'igual',
        resumo: itens,
        mudancas: mudancas.get(etapa) ?? [],
        pendencias: pendencias.get(etapa) ?? [],
        ...(etapa === 'conhecimento' ? { bases: comAtencao } : {}),
      })),
      pendencias: pendencias.get('geral') ?? [],
      confereRegras: this.checagem.ativa && montarEntrada(agente.rascunho.regras, []) !== null,
      ...(ctx.ehUpp ? { alteracoesDoClienteNaoPublicadas: await this.servico.clienteTemAlteracoesNaoPublicadas(ctx, agente, vigente, perfil) } : {}),
      empresa: { situacao: empresa, podeEditar: podeEscrever(ctx) },
    };
  }

  private async situacaoDaEmpresa(ctx: ContextoAcesso): Promise<RevisaoFinal['empresa']['situacao']> {
    const tenantId = ctx.exigirTenant();
    const [publicado, rascunho] = await Promise.all([
      this.empresas.dadosParaInstrucoes(ctx, tenantId, 'publicado'),
      this.empresas.dadosParaInstrucoes(ctx, tenantId, 'rascunho'),
    ]);
    if (!publicado?.dados) return 'nunca_publicada';
    return rascunho?.dados && jsonCanonico(rascunho.dados) !== jsonCanonico(publicado.dados) ? 'alteracoes_nao_publicadas' : 'publicada';
  }
}
