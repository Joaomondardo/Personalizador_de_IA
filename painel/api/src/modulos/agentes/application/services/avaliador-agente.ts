import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ConhecimentoApi, type ItensNaoProntosDoCard } from '../../../conhecimento/application/api/conhecimento.api';
import { HabilidadesApi, type Habilidade } from '../../../habilidades/application/api/habilidades.api';
import { PerfisApi, type PerfilAgente } from '../../../perfis/application/api/perfis.api';
import { ProvedoresApi, type ProvedorDisponivel } from '../../../provedores/application/api/provedores.api';
import type { PendenciaOpcao } from '../../domain/agente';
import type { ConfigAgente, EsforcoRaciocinio } from '../../domain/config-agente';
import type { VinculoBaseAgente } from '../../domain/hash';
import type { AgenteRegistro } from '../../domain/registros';
import { CHAVE_LIMITE_RESPOSTA, habilidadesAtivas } from '../../domain/config-agente';
import { CARD_PRODUTOS_SERVICOS, cardsPreenchidosComEmpresa } from '../../domain/services/cards-base-publicacao';
import { compilarPrompt, type ResultadoCompilacao } from '../../domain/services/prompt-compiler';
import { erroPerfilIndisponivel } from '../erros-do-agente';
import { AGENTES_REPOSITORIO, type AgentesRepositorio, CONFIGURACAO_MOTOR, type ConfiguracaoMotor } from '../ports/agentes-repositorio.port';

export type SituacaoBase = 'OK' | 'REVISAO_NOVA' | 'BASE_ARQUIVADA' | 'INDISPONIVEL';

export interface BaseVinculada {
  baseId: string;
  baseNome: string;
  revisaoId: string;
  numeroRevisao: number | null;
  revisaoAtualId: string | null;
  situacao: SituacaoBase;
}

/** Dados globais (não dependem do agente): buscar ANTES de abrir transação com lock evita pedir conexão extra sob lock. */
export interface Catalogos {
  habilidades: Habilidade[];
  provedores: ProvedorDisponivel[];
  tempoLimiteS: number;
}

export interface Avaliacao {
  perfil: PerfilAgente;
  config: ConfigAgente;
  vinculos: BaseVinculada[];
  /** Opções que deixaram de existir (spec 3.1): bloqueiam teste e publicação. */
  pendencias: PendenciaOpcao[];
  basesSemItemPronto: Array<{ baseId: string; nome: string }>;
  /** Cards da base (E3) com item pronto nas bases vinculadas válidas. Só é consultado quando o perfil tem cards. */
  cardsPreenchidos?: string[];
  /** Itens dos cards processando ou com erro nas mesmas bases. Só informa a tela: não conta para publicar. */
  itensNaoProntosDosCards?: ItensNaoProntosDoCard[];
  /** `empresa.produtos` (etapa "Produtos e serviços") tem texto: o card `produtos-servicos` conta como preenchido sem item na base. */
  produtosDaEmpresaPreenchidos?: boolean;
  /** Site do rascunho de "Sobre a empresa" (`canais.site`); `''` sem site. Só é lido quando o perfil tem objetivo que exige o site (PR T2). */
  siteDaEmpresa?: string;
  /** Os dados da empresa já foram publicados alguma vez (EMP-5). Ausente: sem porta de empresas ou sem empresa no contexto. */
  empresaPublicada?: boolean;
  compilacao: ResultadoCompilacao;
}

export function perfilIndisponivel(id: string): PerfilAgente {
  return { id, nome: 'Perfil indisponível', descricao: '', funcao: '', metodo: '', idioma: 'português do Brasil', regrasProtegidas: [], padroes: {}, permissoes: {}, habilidades: {}, limites: {}, ativo: false, todasEmpresas: false, situacaoCatalogo: 'RASCUNHO', objetivos: [], obrigatorios: [], cardsBase: [], selos: [], quandoUsar: {} };
}

/**
 * Levanta tudo de que o PromptCompiler e a validação precisam (perfil, provedor, equipes, habilidades,
 * bases) pelas Apis públicas dos outros módulos, e compila. Não escreve nada.
 */
@Injectable()
export class AvaliadorAgente {
  constructor(
    @Inject(AGENTES_REPOSITORIO) private readonly repositorio: AgentesRepositorio,
    @Inject(CONFIGURACAO_MOTOR) private readonly configuracaoMotor: ConfiguracaoMotor,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(HabilidadesApi) private readonly habilidades: HabilidadesApi,
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
    // Opcional só para quem monta o avaliador à mão; no Nest é sempre fornecido.
    @Optional() @Inject(EmpresasApi) private readonly empresas?: EmpresasApi,
  ) {}

  async carregarCatalogos(ctx: ContextoAcesso): Promise<Catalogos> {
    const [habilidades, provedores, tempoLimiteS] = await Promise.all([
      this.habilidades.listar(ctx),
      this.provedores.listarDisponiveis(ctx),
      this.configuracaoMotor.tempoLimiteS(ctx),
    ]);
    return { habilidades, provedores, tempoLimiteS };
  }

  /** `ctx` já é o escopo da empresa do agente. */
  async avaliar(
    ctx: ContextoAcesso,
    agente: AgenteRegistro,
    vinculosBrutos: VinculoBaseAgente[],
    catalogos: Catalogos,
    t?: TransacaoCtx,
    perfilJaCarregado?: PerfilAgente,
  ): Promise<Avaliacao> {
    ctx.exigirTenant();
    const perfil = perfilJaCarregado ?? (await this.perfis.obterPerfil(ctx, agente.profileId, t));
    if (!perfil) {
      throw erroPerfilIndisponivel(ctx);
    }
    const config = agente.rascunho;
    const pendencias: PendenciaOpcao[] = [];

    // Provedor, modelo e esforço
    const provedor = config.ia.provedorId ? catalogos.provedores.find((p) => p.id === config.ia.provedorId) : undefined;
    if (config.ia.provedorId) {
      if (!provedor) pendencias.push({ campo: 'ia.provedorId', motivo: 'PROVEDOR_INDISPONIVEL' });
      else if (provedor.tipo === 'openai' && !provedor.temChave) pendencias.push({ campo: 'ia.provedorId', motivo: 'PROVEDOR_SEM_CHAVE' });
    }
    if (provedor && config.ia.modelo) {
      const modelo = provedor.modelos.find((m) => m.id === config.ia.modelo);
      if (!modelo) pendencias.push({ campo: 'ia.modelo', motivo: 'MODELO_INDISPONIVEL' });
      else if (config.ia.esforco && (!modelo.raciocinio || !modelo.esforcos.includes(config.ia.esforco))) {
        pendencias.push({ campo: 'ia.esforco', motivo: 'ESFORCO_INCOMPATIVEL' });
      }
    }

    // Formatação: o modelo é obrigatório e precisa existir no MESMO provedor do agente (o segundo modelo usa a mesma credencial).
    let modeloFormatacao = config.formatacao?.modelo?.trim() || null;
    // A conta cliente não escolhe este modelo (só a Upp, retorno do Luciano de 19/12): com a folha vazia ou com um modelo que o provedor
    // não tem, ele é resolvido na compilação (o primeiro recomendado do provedor ou, na falta dele, o próprio modelo do agente), sem
    // pendência. Nada é gravado no rascunho.
    let configCompilada = config;
    if (provedor && !provedor.modelos.some((m) => m.id === modeloFormatacao)) {
      const resolvido = provedor.modelos.find((m) => m.formatacao)?.id ?? provedor.modelos.find((m) => m.id === config.ia.modelo)?.id ?? null;
      if (resolvido) {
        modeloFormatacao = resolvido;
        configCompilada = { ...config, formatacao: { ...config.formatacao, modelo: resolvido } };
      }
    }
    let dadosFormatacao: { raciocinio: boolean; esforcos: readonly EsforcoRaciocinio[] } | undefined;
    if (!modeloFormatacao) pendencias.push({ campo: 'formatacao.modelo', motivo: 'FORMATACAO_MODELO_OBRIGATORIO' });
    else if (provedor) {
      const m = provedor.modelos.find((x) => x.id === modeloFormatacao);
      if (!m) pendencias.push({ campo: 'formatacao.modelo', motivo: 'FORMATACAO_MODELO_INDISPONIVEL' });
      else dadosFormatacao = { raciocinio: m.raciocinio, esforcos: m.esforcos as EsforcoRaciocinio[] };
    }

    // Habilidades: só as implementadas e habilitadas contam como funcionais
    const funcionais = new Set(catalogos.habilidades.filter((h) => h.implementada && h.habilitada).map((h) => h.chave));
    for (const chave of habilidadesAtivas(config.habilidades.ativas)) {
      if (!funcionais.has(chave)) pendencias.push({ campo: 'habilidades.ativas', motivo: 'HABILIDADE_INDISPONIVEL', referencia: chave });
    }

    // Bases
    const [validados, resolvidas, cartoes] = vinculosBrutos.length
      ? await Promise.all([
          this.conhecimento.validarRevisoes(ctx, vinculosBrutos, t),
          this.conhecimento.revisoesDoRascunho(ctx, vinculosBrutos, t),
          this.conhecimento.listarParaSelecao(ctx, undefined, t),
        ])
      : [[], [], []];
    const resolvidaPorBase = new Map(resolvidas.map((r) => [r.baseId, r]));
    const cartaoPorBase = new Map(cartoes.map((c) => [c.baseId, c]));
    const vinculos: BaseVinculada[] = [];
    const basesSemItemPronto: Array<{ baseId: string; nome: string }> = [];
    for (const v of validados) {
      const r = resolvidaPorBase.get(v.baseId);
      const situacao: SituacaoBase = !v.valido ? (v.motivo === 'BASE_ARQUIVADA' ? 'BASE_ARQUIVADA' : 'INDISPONIVEL') : r?.desatualizada ? 'REVISAO_NOVA' : 'OK';
      vinculos.push({
        baseId: v.baseId,
        baseNome: r?.baseNome ?? '',
        revisaoId: v.revisaoId,
        numeroRevisao: r?.numero ?? null,
        revisaoAtualId: r?.revisaoAtualId ?? null,
        situacao,
      });
      if (!v.valido) {
        pendencias.push({ campo: 'conhecimento.bases', motivo: 'BASE_INDISPONIVEL', referencia: v.baseId });
        continue;
      }
      const cartao = cartaoPorBase.get(v.baseId);
      if (cartao && cartao.revisaoAtualId === v.revisaoId && cartao.disponibilidade !== 'disponivel') {
        basesSemItemPronto.push({ baseId: v.baseId, nome: cartao.nome });
      }
    }

    const compilacao = compilarPrompt({
      perfil: {
        id: perfil.id,
        nome: perfil.nome,
        funcao: perfil.funcao,
        metodo: perfil.metodo,
        quandoUsar: perfil.quandoUsar,
        idioma: perfil.idioma,
        regrasProtegidas: perfil.regrasProtegidas.map((r) => ({ id: r.id, texto: r.texto })),
        limiteResposta: perfil.limites[CHAVE_LIMITE_RESPOSTA] ?? null,
        objetivos: perfil.objetivos.map((o) => ({ id: o.id, titulo: o.titulo, descricao: o.descricao, perguntas: o.perguntas })),
      },
      config: configCompilada,
      habilidades: catalogos.habilidades.map((h) => ({ chave: h.chave, nome: h.nome, descricao: h.descricao })),
      provedorTipo: provedor?.tipo ?? 'openai',
      ...(dadosFormatacao ? { modeloFormatacao: dadosFormatacao } : {}),
      modeloDeRaciocinio: provedor?.modelos.find((m) => m.id === config.ia.modelo)?.raciocinio ?? false,
      revisoesBase: vinculosBrutos.map((v) => v.revisaoId),
      tempoLimiteS: catalogos.tempoLimiteS,
    });

    // Cards da base (E3): só as bases vinculadas e válidas contam. Recomendados também, para a tela mostrar o que já tem conteúdo.
    const validos = validados.filter((v) => v.valido).map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId }));
    const [preenchidosNaBase, itensNaoProntosDosCards] =
      perfil.cardsBase.length && validos.length ? await Promise.all([this.conhecimento.cardsPreenchidos(ctx, validos, t), this.conhecimento.itensNaoProntosDosCards(ctx, validos, t)]) : [[], []];
    // QA 19/12: o texto de `empresa.produtos` (etapa "Produtos e serviços") já responde ao card de mesmo nome; não pede de novo na base.
    let produtosDaEmpresa = '';
    let siteDaEmpresa = '';
    const exigeSite = perfil.objetivos.some((o) => (o.exige ?? []).some((e) => e.campo === 'empresa.site'));
    if (this.empresas && ctx.tenantId && (exigeSite || perfil.cardsBase.some((c) => c.id === CARD_PRODUTOS_SERVICOS))) {
      const origem = await this.empresas.dadosParaInstrucoes(ctx, ctx.tenantId, 'rascunho', t);
      produtosDaEmpresa = origem?.produtos ?? '';
      siteDaEmpresa = origem?.dados?.canais?.site ?? '';
    }
    const produtosDaEmpresaPreenchidos = produtosDaEmpresa.trim().length > 0;
    const cardsPreenchidos = cardsPreenchidosComEmpresa(preenchidosNaBase, produtosDaEmpresa);

    // EMP-5: nunca publicada = a fonte 'publicado' não tem versão (`dados` nulo).
    const publicada = this.empresas && ctx.tenantId ? await this.empresas.dadosParaInstrucoes(ctx, ctx.tenantId, 'publicado', t) : undefined;
    const empresaPublicada = publicada ? publicada.dados !== null : undefined;

    return { perfil, config, vinculos, pendencias, basesSemItemPronto, cardsPreenchidos, itensNaoProntosDosCards, produtosDaEmpresaPreenchidos, siteDaEmpresa, ...(empresaPublicada === undefined ? {} : { empresaPublicada }), compilacao };
  }
}
