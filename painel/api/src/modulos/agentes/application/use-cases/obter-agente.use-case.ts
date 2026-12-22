import { Inject, Injectable } from '@nestjs/common';
import { origemDoAutor } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { constantesFormatacao } from '../../../../compartilhado/domain/formatacao-mensagem';
import { CATALOGO_CONDUTA } from '../../../../compartilhado/domain/regras-conduta';
import { ehAgenteDeGestor } from '../../../../compartilhado/domain/agente-de-gestor';
import { catalogoTons } from '../../../../compartilhado/domain/sugestoes-tom';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PerfisApi, cardObrigatorioAgora } from '../../../perfis/application/api/perfis.api';
import { objetivoExigeHorario } from '../../domain/horario-do-objetivo';
import { normalizarConfig } from '../../domain/config-padrao';
import { estadoExibicao } from '../../domain/estado';
import { comportamentoDaVersaoMudou, descongelarConfig } from '../../domain/services/config-versao';
import { identidadeDoTeste } from '../../domain/services/identidade-do-teste';
import { mensagemDaPendenciaOpcao } from '../../domain/services/validacao-publicacao';
import { escopoDaEmpresa, podeEscrever } from '../permissoes';
import { type BaseVinculada, AvaliadorAgente } from '../services/avaliador-agente';
import { ServicoAgente } from '../services/servico-agente';
import { CARD_PRODUTOS_SERVICOS } from '../../domain/services/cards-base-publicacao';
import { campoVisivel } from '../services/visibilidade';
import { DadosEmpresaPromptUseCase } from './dados-empresa-prompt.use-case';
import type { CardDoAgente, DetalheAgente, PendenciaOpcaoDto } from './dto';

/** `GET /agents/:id`: a config já projetada para o papel. Nada oculto sai daqui. */
@Injectable()
export class ObterAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    private readonly dadosEmpresa: DadosEmpresaPromptUseCase,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<DetalheAgente> {
    const ctx = escopoDaEmpresa(ctx0);
    const repo = this.servico.repositorio;
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    const agente = await this.servico.exigirAgente(ctx, agenteId, {}, t);
    const { perfil, indisponivel } = await this.servico.perfilParaLeitura(ctx, agente, t);
    const [vinculosBrutos, revisaoRascunho, ultimaRevisao, versao] = await Promise.all([
      repo.obterVinculos(ctx, agenteId, t),
      repo.contarRevisoesRascunho(ctx, agenteId, t),
      repo.ultimaRevisaoRascunho(ctx, agenteId, {}, t),
      agente.versaoPublicadaId ? repo.obterVersaoPorId(ctx, agente.versaoPublicadaId, t) : Promise.resolve(null),
    ]);
    const origem = agente.rascunhoOrigemVersaoId ? await repo.obterVersaoPorId(ctx, agente.rascunhoOrigemVersaoId, t) : null;

    const avaliacao = indisponivel ? null : await this.avaliador.avaliar(ctx, agente, vinculosBrutos, catalogos, t, perfil);

    // EMP-4: o teste vale para o comportamento do rascunho junto com o rascunho da empresa (João, 18/12, item 56).
    const testeValido =
      avaliacao !== null &&
      agente.testeHash !== null &&
      agente.testeHash === identidadeDoTeste(avaliacao.compilacao.identidade, await this.dadosEmpresa.impressaoDoRascunho(ctx, t));

    const ehUpp = ctx.ehUpp;
    const perfilProj = this.perfis.projetarParaPapel(perfil, ctx.papel);
    const config = this.perfis.projetarConfig(perfil, ctx.papel, normalizarConfig(agente.rascunho) as unknown as Record<string, unknown>);
    delete config.conhecimento;

    const frozen = versao ? descongelarConfig(versao.config) : null;
    const alteracoesPendentes = versao !== null && this.servico.rascunhoMudou(agente, versao, perfil);
    // Reaproveita a compilação que o detalhe já faz (nada compilado duas vezes). `false` com alterações de rascunho: aí o motivo já é o rascunho.
    // Compara o COMPORTAMENTO (identidade e versão do formato), não o texto: reescrever sem mudar o sentido não gera aviso.
    const promptDesatualizado =
      versao !== null && frozen !== null && avaliacao !== null && !alteracoesPendentes && comportamentoDaVersaoMudou(frozen.meta, avaliacao.compilacao.identidade);

    const vinculos: BaseVinculada[] =
      avaliacao?.vinculos ??
      vinculosBrutos.map((v) => ({ baseId: v.baseId, baseNome: '', revisaoId: v.revisaoId, numeroRevisao: null, revisaoAtualId: null, situacao: 'OK' as const }));
    const verBases = campoVisivel(perfilProj, ehUpp, 'conhecimento.bases');
    const preenchidos = new Set(avaliacao?.cardsPreenchidos ?? []);
    const naoProntos = (cardId: string) => (avaliacao?.itensNaoProntosDosCards ?? []).filter((i) => i.cardId === cardId);
    // A condição só segue para a tela quando o card não é obrigatório sempre: assim a tela recalcula o nível a cada resposta (PR T2, B5).
    const cards: CardDoAgente[] = perfil.cardsBase.map(({ obrigatorioSe, ...c }) => ({ ...c, obrigatorio: cardObrigatorioAgora({ obrigatorio: c.obrigatorio, ...(obrigatorioSe ? { obrigatorioSe } : {}) }, perfil.objetivos, normalizarConfig(agente.rascunho).objetivo), ...(obrigatorioSe && !c.obrigatorio ? { obrigatorioSe } : {}), orientacoes: [...c.orientacoes], preenchido: preenchidos.has(c.id), itensProcessando: naoProntos(c.id).reduce((n, i) => n + i.processando, 0), itensComErro: naoProntos(c.id).filter((i) => i.comErro > 0).map((i) => ({ baseId: i.baseId, quantidade: i.comErro })), ...(c.id === CARD_PRODUTOS_SERVICOS && avaliacao?.produtosDaEmpresaPreenchidos ? { preenchidoPelaEmpresa: true } : {}) }));
    const conhecimento = verBases
      ? { permissao: (ehUpp ? 'edicao' : perfilProj.permissoes['conhecimento.bases'] ?? 'leitura') as 'edicao' | 'leitura', vinculos, cards }
      : null;

    const pendencias: PendenciaOpcaoDto[] = (avaliacao?.pendencias ?? []).map((p) => {
      const visivel = campoVisivel(perfilProj, ehUpp, p.campo, p.referencia);
      return {
        campo: visivel ? p.campo : null,
        motivo: p.motivo,
        mensagem: visivel ? mensagemDaPendenciaOpcao(p.motivo) : 'Há uma configuração interna que precisa de ajuste. Fale com a Upp.',
        ...(visivel && p.referencia ? { referencia: p.referencia } : {}),
      };
    });

    const escreve = podeEscrever(ctx);
    const arquivado = agente.status === 'ARQUIVADO';
    // Pelos objetivos do modelo inteiro, não pelos projetados: o objetivo pode estar oculto ao cliente.
    const conversaComGestor = ehAgenteDeGestor(perfil.objetivos);
    return {
      id: agente.id,
      nome: agente.nome,
      perfil: perfilProj,
      perfilIndisponivel: indisponivel,
      iaRecomendada: iaRecomendadaDoPerfil(perfil.padroes),
      status: agente.status,
      estado: estadoExibicao(agente.status, alteracoesPendentes),
      versaoPublicada: versao ? { id: versao.id, numero: versao.numero, publicadaEm: versao.criadoEm, autorNome: versao.autorNome, nota: versao.nota } : null,
      alteracoesPendentes,
      promptDesatualizado,
      testeValido,
      testeEm: agente.testeEm,
      horarioEquipeObrigatorio: objetivoExigeHorario(normalizarConfig(agente.rascunho).objetivo?.id),
      revisaoRascunho,
      rascunhoAtualizadoEm: agente.rascunhoAtualizadoEm,
      ultimaAlteracao: ultimaRevisao && { origem: origemDoAutor(ultimaRevisao.autorNome), em: ultimaRevisao.criadoEm },
      ...(ehUpp ? { alteracoesDoClienteNaoPublicadas: await this.servico.clienteTemAlteracoesNaoPublicadas(ctx, agente, versao, perfil, t) } : {}),
      restauradoDaVersao: origem?.numero ?? null,
      config,
      catalogoConduta: CATALOGO_CONDUTA.map((r) => ({ id: r.id, texto: r.texto })),
      conversaComGestor,
      catalogoTons: catalogoTons(conversaComGestor),
      constantes: constantesFormatacao(),
      conhecimento,
      pendencias,
      alertasBase: verBases
        ? vinculos
            .filter((v) => v.situacao === 'REVISAO_NOVA' || v.situacao === 'BASE_ARQUIVADA')
            .map((v) => ({ baseId: v.baseId, baseNome: v.baseNome, motivo: v.situacao as 'REVISAO_NOVA' | 'BASE_ARQUIVADA' }))
        : [],
      canal: { tipo: agente.canalTipo, configurado: agente.webhookId !== null },
      permissoes: { editar: escreve && !arquivado, publicar: escreve && !arquivado, arquivar: escreve && !arquivado, restaurar: escreve && arquivado },
      arquivadoEm: agente.arquivadoEm,
      criadoEm: agente.criadoEm,
      atualizadoEm: agente.atualizadoEm,
    };
  }
}

/** `padroes` do perfil é JSON livre: lê só o que tem o tipo certo. */
function iaRecomendadaDoPerfil(padroes: Record<string, unknown>): { provedorId: string; modelo: string; esforco: string | null } | null {
  const ia = typeof padroes.ia === 'object' && padroes.ia !== null ? (padroes.ia as Record<string, unknown>) : {};
  if (typeof ia.provedorId !== 'string' || !ia.provedorId || typeof ia.modelo !== 'string' || !ia.modelo) return null;
  return { provedorId: ia.provedorId, modelo: ia.modelo, esforco: typeof ia.esforco === 'string' ? ia.esforco : null };
}
