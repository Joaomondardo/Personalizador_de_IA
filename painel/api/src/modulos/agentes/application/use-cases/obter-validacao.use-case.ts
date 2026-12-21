import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PerfisApi, type PerfilProjetado, cardObrigatorioAgora, exigenciasNaoAtendidas, motivoDaCondicao, perguntaObrigatoriaAgora, respondida } from '../../../perfis/application/api/perfis.api';
import type { PendenciaDestino } from '../../domain/services/conferir-destinos';
import { transferenciaValida } from '../../domain/services/transferencia-valida';
import { identidadeDoTeste, impressaoDaEmpresa } from '../../domain/services/identidade-do-teste';
import { type FatosValidacao, type ResultadoValidacao, type PendenciaPublicacao, validarPublicacao } from '../../domain/services/validacao-publicacao';
import { escopoDaEmpresa } from '../permissoes';
import { type Avaliacao, AvaliadorAgente } from '../services/avaliador-agente';
import { ConferidorDestinos } from '../services/conferidor-destinos';
import { EstimadorConsumo } from '../services/estimador-consumo';
import { ServicoAgente } from '../services/servico-agente';
import { campoVisivel } from '../services/visibilidade';
import type { AgenteRegistro } from '../../domain/registros';

const MENSAGEM_INTERNA = 'Há uma configuração interna que precisa de ajuste. Fale com a Upp.';

/** Esconde do cliente o nome de campo e a mensagem de pendências sobre campos que o perfil oculta. */
export function mascararValidacao(r: ResultadoValidacao, perfil: PerfilProjetado, ehUpp: boolean): ResultadoValidacao {
  if (ehUpp) return r;
  const mascarar = (p: PendenciaPublicacao): PendenciaPublicacao => {
    if (p.campo === null || campoVisivel(perfil, ehUpp, p.campo, p.referencia)) return p;
    return { etapa: p.etapa, campo: null, codigo: 'CONFIGURACAO_INTERNA', mensagem: MENSAGEM_INTERNA, ...(p.bloqueia ? { bloqueia: p.bloqueia } : {}) };
  };
  // Os avisos de objetivo vazio e de teto baixo são inúteis (e confuso) para quem não vê o campo: some em vez de virar "configuração interna".
  const oculto = (p: PendenciaPublicacao) => (p.codigo === 'SEM_OBJETIVO' || p.codigo === 'TETO_TOKENS_BAIXO') && p.campo !== null && !campoVisivel(perfil, ehUpp, p.campo, p.referencia);
  return { ...r, etapas: r.etapas.map((e) => ({ ...e, pendencias: e.pendencias.filter((p) => !oculto(p)).map(mascarar) })) };
}

/** Perguntas obrigatórias do objetivo escolhido sem resposta válida (esteira por agente, 20/12). Sem objetivo escolhido: nenhuma. */
function perguntasObrigatoriasSemResposta(avaliacao: Avaliacao): Array<{ id: string; texto: string; motivo?: string }> {
  const objetivo = avaliacao.config.objetivo;
  const perguntas = objetivo?.id ? (avaliacao.perfil.objetivos.find((o) => o.id === objetivo.id)?.perguntas ?? []) : [];
  const respostas: Record<string, unknown> = objetivo?.respostas ?? {};
  // "Obrigatória se" (PR T2): a pergunta pode ser obrigatória só quando outra resposta pede.
  const { objetivos } = avaliacao.perfil;
  return perguntas
    .filter((p) => perguntaObrigatoriaAgora(p, objetivos, objetivo) && !respondida(p, respostas[p.id]))
    .map((p) => {
      const motivo = p.obrigatoria !== true && p.obrigatoriaSe ? motivoDaCondicao(p.obrigatoriaSe, objetivos, objetivo) : undefined;
      return { id: p.id, texto: p.texto, ...(motivo ? { motivo } : {}) };
    });
}

/** Exigências do objetivo escolhido (base, site da empresa, habilidade) que valem agora e ainda não foram atendidas (PR T2). */
function exigenciasDoObjetivo(avaliacao: Avaliacao, nomeDaHabilidade?: (chave: string) => string | undefined): NonNullable<FatosValidacao['exigencias']> {
  const nao = exigenciasNaoAtendidas(avaliacao.perfil.objetivos, avaliacao.config.objetivo, {
    site: avaliacao.siteDaEmpresa ?? '',
    habilidades: avaliacao.config.habilidades.ativas,
    totalVinculos: avaliacao.vinculos.length,
  });
  return nao.map((e) => {
    const chave = e.campo.startsWith('habilidade:') ? e.campo.slice('habilidade:'.length) : undefined;
    const rotulo = chave ? nomeDaHabilidade?.(chave) : undefined;
    return { campo: e.campo, ...(rotulo ? { rotulo } : {}) };
  });
}

/**
 * Junta os fatos do agente (já levantados pelo avaliador) e aplica a validação pura. `impressaoEmpresa`: impressão do rascunho da empresa
 * de agora (`impressaoDaEmpresa`), porque o teste vale para o agente junto com esse rascunho (EMP-4; João, 18/12, item 56).
 */
export function validarAgente(agente: AgenteRegistro, avaliacao: Avaliacao, impressaoEmpresa: string, destinosCanal?: PendenciaDestino[], consumo?: FatosValidacao['consumo'], nomeDaHabilidade?: (chave: string) => string | undefined): ResultadoValidacao {
  return validarPublicacao({
    status: agente.status,
    config: avaliacao.config,
    pendenciasOpcao: avaliacao.pendencias,
    basesSemItemPronto: avaliacao.basesSemItemPronto,
    totalVinculos: avaliacao.vinculos.length,
    ...(avaliacao.empresaPublicada === undefined ? {} : { empresaPublicada: avaliacao.empresaPublicada }),
    obrigatorios: avaliacao.perfil.obrigatorios,
    objetivosCatalogo: avaliacao.perfil.objetivos.map((o) => o.id),
    perguntasSemResposta: perguntasObrigatoriasSemResposta(avaliacao),
    // Respostas padrão (Passo 2): temas cadastrados e se a transferência é válida (permitida, ligada e com destino válido).
    temasEvitar: (avaliacao.config.regras.temasEvitar ?? []).filter((t) => t.trim()).length,
    transferenciaValida: transferenciaValida(avaliacao.config.habilidades.ativas, avaliacao.perfil, destinosCanal),
    exigencias: exigenciasDoObjetivo(avaliacao, nomeDaHabilidade),
    cardsBase: avaliacao.perfil.cardsBase.map((c) => {
      const { objetivos } = avaliacao.perfil;
      const escolha = avaliacao.config.objetivo;
      const motivo = !c.obrigatorio && c.obrigatorioSe ? motivoDaCondicao(c.obrigatorioSe, objetivos, escolha) : undefined;
      return { ...c, obrigatorio: cardObrigatorioAgora(c, objetivos, escolha), ...(motivo ? { motivo } : {}) };
    }),
    cardsPreenchidos: avaliacao.cardsPreenchidos ?? [],
    canalConfigurado: agente.webhookId !== null,
    promptCaracteres: avaliacao.compilacao.prompt.length,
    ...(destinosCanal ? { destinosCanal } : {}),
    ...(consumo ? { consumo } : {}),
    testeValido: agente.testeHash !== null && agente.testeHash === identidadeDoTeste(avaliacao.compilacao.identidade, impressaoEmpresa),
  });
}

/** `GET /agents/:id/validation`: pendências em linguagem simples por etapa e `podePublicar`. */
@Injectable()
export class ObterValidacaoUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    private readonly estimador: EstimadorConsumo,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    private readonly conferidor: ConferidorDestinos,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<ResultadoValidacao> {
    const ctx = escopoDaEmpresa(ctx0);
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {}, t);
    const perfil = await this.servico.exigirPerfil(ctx, agente, t);
    const vinculos = await this.servico.repositorio.obterVinculos(ctx, agente.id, t);
    const avaliacao = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, t, perfil);
    const destinos = await this.conferidor.conferir(ctx, avaliacao.config);
    const dadosEmpresa = await this.estimador.carregarDadosEmpresa(ctx, t);
    const r = this.estimador.estimar(avaliacao, dadosEmpresa);
    const consumo = r ? { estimativa: r.comAcoes.estimativa, tokensDoPrompt: r.promptTokens } : undefined;
    return mascararValidacao(validarAgente(agente, avaliacao, impressaoDaEmpresa(dadosEmpresa), destinos, consumo, (chave) => catalogos.habilidades.find((h) => h.chave === chave)?.nome), this.perfis.projetarParaPapel(perfil, ctx.papel), ctx.ehUpp);
  }
}
