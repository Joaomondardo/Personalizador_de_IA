import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroAplicacao, ErroConflito, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { eventoAgentePublicado } from '../../domain/eventos/agente-publicado';
import { transicionar } from '../../domain/estado';
import { comportamentoDaVersaoMudou, congelarConfig, type ConsumoCongelado, descongelarConfig } from '../../domain/services/config-versao';
import { identidadeDoTeste, impressaoDaEmpresa } from '../../domain/services/identidade-do-teste';
import { decidirPublicacaoPorConsumo, type ConfirmacaoConsumo, tetoDaVersao } from '../../domain/services/teto-tokens';
import { bloqueiaPublicacao } from '../../domain/services/validacao-publicacao';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { AvaliadorAgente } from '../services/avaliador-agente';
import { ConferidorDestinos } from '../services/conferidor-destinos';
import { EstimadorConsumo } from '../services/estimador-consumo';
import { ServicoAgente } from '../services/servico-agente';
import type { ResumoVersaoPublicada } from './dto';
import { mascararValidacao, validarAgente } from './obter-validacao.use-case';

export const NOTA_MAXIMA = 280;

const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/**
 * `POST /agents/:id/publish`: exige configuração sem pendência bloqueante. O teste NÃO é exigido (decisão do dono): vira indicador, e a
 * auditoria grava `testada` (calculada aqui, sob o lock: há teste válido para a identidade de comportamento que vai congelada).
 * Cria a versão imutável e aponta `versao_publicada_id` numa transação só, sob o lock do agente: nunca fica meio publicado.
 */
@Injectable()
export class PublicarAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly avaliador: AvaliadorAgente,
    private readonly estimador: EstimadorConsumo,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
    @Inject(PerfisApi) private readonly perfis: PerfisApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly conferidor: ConferidorDestinos,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: { nota: string; revisaoBase?: number; consumo?: ConfirmacaoConsumo }): Promise<{ versao: ResumoVersaoPublicada; hash: string }> {
    exigirEscrita(ctx0);
    const ctx = escopoDaEmpresa(ctx0);
    const tenantId = ctx.exigirTenant();
    const nota = entrada.nota.trim();
    if (!nota) throw new ErroValidacao('Escreva uma nota curta sobre esta publicação.', [{ campo: 'nota', mensagem: 'Campo obrigatório.' }]);
    if (nota.length > NOTA_MAXIMA) throw new ErroValidacao('A nota passa do limite.', [{ campo: 'nota', mensagem: `Use no máximo ${NOTA_MAXIMA} caracteres.` }]);
    const autor = this.servico.autor(ctx);
    const repo = this.servico.repositorio;
    // Dados globais antes do lock: sob lock só se usa a transação aberta (sem pedir outra conexão).
    const catalogos = await this.avaliador.carregarCatalogos(ctx);
    // Conferência dos ids no Uppchannel (pendência 4.3): chamada de rede, por isso ANTES do lock. Se o rascunho mudar até lá, pede nova tentativa.
    const previo = await this.servico.exigirAgente(ctx, agenteId, {});
    const destinos = await this.conferidor.conferir(ctx, previo.rascunho);
    const hashPrevio = previo.rascunhoHash;
    // Dados da empresa também antes do lock: a estimativa dentro da transação é só CPU (sem I/O externo).
    const dadosEmpresa = await this.estimador.carregarDadosEmpresa(ctx);
    const politica = this.estimador.politica();

    return this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      if (agente.rascunhoHash !== hashPrevio) {
        throw new ErroConflito('O rascunho foi alterado enquanto o agente era conferido. Tente publicar de novo.', 'RASCUNHO_ALTERADO');
      }
      // A tela que publica diz qual revisao do rascunho ela esta mostrando: se outra aba ou pessoa alterou, nao publica o que a tela nao mostra.
      if (entrada.revisaoBase !== undefined) {
        const revisaoAtual = await repo.contarRevisoesRascunho(ctx, agente.id, t);
        if (entrada.revisaoBase !== revisaoAtual) {
          throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', 'Este agente foi alterado por outra pessoa ou em outra aba. Atualize a tela para ver a versão mais recente antes de publicar.', 409, { revisaoAtual });
        }
      }
      const r = transicionar(agente.status, 'PUBLICAR', agente.versaoPublicadaId !== null);
      if (!r.ok) throw new ErroConflito('Este agente está arquivado. Restaure-o para publicar.', 'AGENTE_ARQUIVADO');
      const acesso = await this.empresas.acesso(ctx, tenantId, t);
      if (!acesso.acessoHabilitado) throw new ErroProibido('O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.', 'ACESSO_NAO_HABILITADO');

      const perfil = await this.servico.exigirPerfil(ctx, agente, t);
      const vinculos = await repo.obterVinculos(ctx, agente.id, t);
      const avaliacao = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, t, perfil);

      const impressaoEmpresa = impressaoDaEmpresa(dadosEmpresa);
      const validacao = validarAgente(agente, avaliacao, impressaoEmpresa, destinos);
      if (!validacao.podePublicar) {
        const visivel = mascararValidacao(validacao, this.perfis.projetarParaPapel(perfil, ctx.papel), ctx.ehUpp);
        const pendencias = visivel.etapas.flatMap((e) => e.pendencias).filter(bloqueiaPublicacao);
        throw new ErroAplicacao('PUBLICACAO_BLOQUEADA', 'Resolva as pendências do agente antes de publicar.', 400, { pendencias });
      }

      const { hash, identidade, versaoFormato, prompt, execucao } = avaliacao.compilacao;
      // EMP-4: testada = teste com este comportamento e com o rascunho da empresa de agora (o chat de teste usa o rascunho da empresa).
      const testada = agente.testeHash !== null && agente.testeHash === identidadeDoTeste(identidade, impressaoEmpresa);
      if (agente.versaoPublicadaId) {
        const vigente = await repo.obterVersaoPorId(ctx, agente.versaoPublicadaId, t);
        // Mesma regra do aviso "prompt desatualizado": só o comportamento conta, não o texto renderizado.
        if (vigente && !comportamentoDaVersaoMudou(descongelarConfig(vigente.config).meta, identidade)) throw new ErroConflito('O agente já está publicado com estas configurações. Não há nada novo para publicar.', 'SEM_ALTERACOES');
      }

      // Teto de tokens por mensagem: recalculado aqui, nunca confiando no número do navegador. Em modo `sombra` nada é exigido nem recusado:
      // a decisão que a regra tomaria vai para a versão e para a auditoria, para medir antes de ligar.
      const est = this.estimador.estimar(avaliacao, dadosEmpresa);
      let consumo: ConsumoCongelado = { versaoEstimador: 0, excecaoConfirmada: false, estimativaIndisponivel: true, modo: politica.modo };
      let decisaoDaRegra: string | null = null;
      let tetoExecucao = execucao.teto_tokens;
      let excesso = 0;
      if (est) {
        const e = est.estimativa.comAcoes.estimativa;
        const d = decidirPublicacaoPorConsumo(e, est.limites, entrada.consumo, politica);
        const detalhes = { estimativa: e, limite: est.limites.limitePorMensagem, maximo: est.limites.maximoAbsoluto, excesso: d.excesso };
        if (d.decisao === 'exige_confirmacao') {
          throw new ErroAplicacao(
            'CONSUMO_CONFIRMACAO_NECESSARIA',
            `Este agente passa do limite de consumo por mensagem (${milhar(est.limites.limitePorMensagem)} tokens). A estimativa é de ${milhar(e)} tokens. O custo vai para a chave de IA da sua empresa. Confirme para publicar.`,
            409,
            detalhes,
          );
        }
        if (d.decisao === 'acima_do_maximo') {
          throw new ErroAplicacao(
            'CONSUMO_ACIMA_DO_MAXIMO',
            `Este agente deve gastar cerca de ${milhar(e)} tokens por mensagem e o máximo permitido é ${milhar(est.limites.maximoAbsoluto)}. Reduza as instruções, a base ou as ações para publicar.`,
            422,
            detalhes,
          );
        }
        excesso = d.excesso;
        decisaoDaRegra = d.decisaoDaRegra;
        tetoExecucao = tetoDaVersao(execucao.teto_tokens, d.excecaoConfirmada, e);
        consumo = {
          versaoEstimador: est.estimativa.versaoEstimador,
          metodo: est.estimativa.metodo,
          codificacao: est.estimativa.codificacao,
          limitePorMensagem: est.limites.limitePorMensagem,
          maximoAbsoluto: est.limites.maximoAbsoluto,
          estimativaSimples: est.estimativa.simples.estimativa,
          estimativaComAcoes: e,
          estimativaFormatacao: est.estimativa.formatacao,
          excecaoConfirmada: d.excecaoConfirmada,
          estimativaIndisponivel: false,
          modo: politica.modo,
        };
      }

      const numero = await repo.proximoNumeroVersao(ctx, agente.id, t);
      const versao = await repo.criarVersao(
        ctx,
        agente.id,
        {
          numero,
          config: congelarConfig(
            agente.rascunho,
            avaliacao.vinculos.map((v) => ({ baseId: v.baseId, baseNome: v.baseNome, revisaoId: v.revisaoId, numero: v.numeroRevisao ?? 0 })),
            { perfilId: perfil.id, perfilNome: perfil.nome, rascunhoHash: agente.rascunhoHash, formatoVersao: versaoFormato, identidade },
            consumo,
          ),
          promptCompilado: prompt,
          // Só o teto de execução pode mudar (e só para cima, e só com exceção confirmada); o `hash` continua o da compilação.
          execucao: tetoExecucao === execucao.teto_tokens ? execucao : { ...execucao, teto_tokens: tetoExecucao },
          hash,
          nota,
          origem: 'PUBLICACAO',
          ...autor,
        },
        t,
      );
      await repo.definirVersaoPublicada(ctx, agente.id, versao.id, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'agente.publicado',
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Agente publicado: ${agente.nome}, versão ${numero}`,
          mudancas: { versao: numero, nota, testada, consumo: dadosDeAuditoria(consumo, excesso, decisaoDaRegra) },
        },
        t,
      );
      if (consumo.excecaoConfirmada) {
        await this.auditoria.registrar(
          ctx,
          {
            tipo: 'agente.consumo_excecao_confirmada',
            entidade: 'agent',
            entidadeId: agente.id,
            resumo: `Consumo acima do limite confirmado: ${agente.nome}, versão ${numero}`,
            mudancas: { versao: numero, ...dadosDeAuditoria(consumo, excesso, decisaoDaRegra) },
          },
          t,
        );
      }
      this.eventos.emitir(eventoAgentePublicado({ tenantId, agenteId: agente.id, versaoId: versao.id, numero }), t);
      return { versao: { id: versao.id, numero, publicadaEm: versao.criadoEm, autorNome: versao.autorNome, nota }, hash };
    });
  }
}

/** Só números, booleanos e códigos fixos: nunca prompt, regra, instrução, trecho ou mensagem (ADR, seção 6.4). */
function dadosDeAuditoria(c: ConsumoCongelado, excesso: number, decisaoDaRegra: string | null) {
  return {
    estimativa: c.estimativaComAcoes ?? null,
    estimativaSimples: c.estimativaSimples ?? null,
    limite: c.limitePorMensagem ?? null,
    maximo: c.maximoAbsoluto ?? null,
    excesso,
    excecaoConfirmada: c.excecaoConfirmada,
    estimativaIndisponivel: c.estimativaIndisponivel,
    metodo: c.metodo ?? null,
    versaoEstimador: c.versaoEstimador,
    modo: c.modo ?? null,
    decisaoDaRegra,
  };
}
