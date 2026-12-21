import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroAplicacao, ErroConflito, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { PerfisApi } from '../../../perfis/application/api/perfis.api';
import { eventoAgentePublicado } from '../../domain/eventos/agente-publicado';
import { transicionar } from '../../domain/estado';
import type { AgenteRegistro } from '../../domain/registros';
import { montarEntrada, ROTULO_LISTA } from '../../domain/services/checagem-conflito';
import { comportamentoDaVersaoMudou, congelarConfig, type ConsumoCongelado, descongelarConfig } from '../../domain/services/config-versao';
import { identidadeDoTeste, impressaoDaEmpresa } from '../../domain/services/identidade-do-teste';
import { bloqueiaPublicacao } from '../../domain/services/validacao-publicacao';
import { escopoDaEmpresa, exigirEscrita } from '../permissoes';
import { AvaliadorAgente } from '../services/avaliador-agente';
import { ChecagemConflitoService, type ResultadoChecagem } from '../services/checagem-conflito.service';
import { ConferidorDestinos } from '../services/conferidor-destinos';
import { EstimadorConsumo } from '../services/estimador-consumo';
import { exigirRevisaoDaTela } from '../services/revisao-da-tela';
import { ServicoAgente } from '../services/servico-agente';
import type { ResumoVersaoPublicada } from './dto';
import { mascararValidacao, validarAgente } from './obter-validacao.use-case';

export const NOTA_MAXIMA = 280;

/** Como a checagem de conflito terminou nesta publicação (PROPOSTA: campo novo da resposta, usado para o aviso discreto quando ela não rodou). */
export type ChecagemDaPublicacao = 'dispensada' | 'desligada' | 'sem_conflito' | 'com_conflito_confirmado' | 'nao_rodou';

type PerfilDoAgente = Awaited<ReturnType<ServicoAgente['exigirPerfil']>>;
type Avaliacao = Awaited<ReturnType<AvaliadorAgente['avaliar']>>;
type Catalogos = Awaited<ReturnType<AvaliadorAgente['carregarCatalogos']>>;
type Destinos = Awaited<ReturnType<ConferidorDestinos['conferir']>>;
type ImpressaoEmpresa = ReturnType<typeof impressaoDaEmpresa>;

/** 409 da checagem: os itens saem só por lista, posição (ou id) e rótulo. O texto das regras e o da IA não voltam por aqui além da frase. */
function conflitoDeRegras(r: ResultadoChecagem): ErroAplicacao {
  return new ErroAplicacao('REGRAS_EM_CONFLITO', 'Encontramos regras que podem se contradizer. Revise antes de publicar.', 409, {
    checagemId: r.registro?.id ?? null,
    assinatura: r.assinatura,
    conflitos: r.conflitos.map((c) => ({
      frase: c.frase,
      itens: c.itens.map((i) => ({ lista: i.lista, ...(i.indice !== undefined ? { indice: i.indice } : { id: i.id }), rotulo: ROTULO_LISTA[i.lista] })),
    })),
  });
}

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
    private readonly checagem: ChecagemConflitoService,
  ) {}

  async executar(
    ctx0: ContextoAcesso,
    agenteId: string,
    entrada: { nota: string; revisaoBase: number; conflitos?: { confirmar: boolean; assinatura: string } },
  ): Promise<{ versao: ResumoVersaoPublicada; hash: string; checagem: ChecagemDaPublicacao }> {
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

    // Checagem de conflito entre as regras (DEV-364): ANTES do lock, porque a chamada é paga e demora. A confirmação nunca contorna pendência: com
    // pendência bloqueante a IA nem é chamada, e a transação repete a conferência de pendências com o rascunho no instante do bloqueio.
    const perfilPrevio = await this.servico.exigirPerfil(ctx, previo);
    const entradaChecagem = montarEntrada(previo.rascunho.regras, this.perfis.projetarParaPapel(perfilPrevio, ctx.papel).regrasVisiveis);
    if (entradaChecagem && this.checagem.ativa) {
      await this.conferirAntesDePagar(ctx, previo, perfilPrevio, catalogos, destinos, entrada.revisaoBase);
    }
    const resultadoChecagem = await this.checagem.checar(ctx, agenteId, hashPrevio, entradaChecagem);
    const confirmou =
      resultadoChecagem.estado === 'COM_CONFLITO' && entrada.conflitos?.confirmar === true && entrada.conflitos.assinatura === resultadoChecagem.assinatura;
    if (resultadoChecagem.estado === 'COM_CONFLITO' && !confirmou) throw conflitoDeRegras(resultadoChecagem);

    // Dados da empresa também antes do lock (depois da checagem, para a repetição das pendências ver a empresa de agora): a estimativa dentro da
    // transação é só CPU (sem I/O externo).
    const dadosEmpresa = await this.estimador.carregarDadosEmpresa(ctx);

    return this.transacao.executar(ctx, async (t) => {
      const agente = await this.servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      if (agente.rascunhoHash !== hashPrevio) {
        throw new ErroConflito('O rascunho foi alterado enquanto o agente era conferido. Tente publicar de novo.', 'RASCUNHO_ALTERADO');
      }
      // A tela que publica diz qual revisao do rascunho ela esta mostrando: se outra aba ou pessoa alterou, nao publica o que a tela nao mostra.
      await exigirRevisaoDaTela(repo, ctx, agente.id, entrada.revisaoBase, 'publicar', t);
      await this.exigirPodePublicar(ctx, agente, t);

      const perfil = await this.servico.exigirPerfil(ctx, agente, t);
      const vinculos = await repo.obterVinculos(ctx, agente.id, t);
      const avaliacao = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, t, perfil);

      const impressaoEmpresa = impressaoDaEmpresa(dadosEmpresa);
      this.exigirSemPendencia(ctx, agente, avaliacao, impressaoEmpresa, destinos, perfil);

      const { hash, identidade, versaoFormato, prompt, execucao } = avaliacao.compilacao;
      // EMP-4: testada = teste com este comportamento e com o rascunho da empresa de agora (o chat de teste usa o rascunho da empresa).
      const testada = agente.testeHash !== null && agente.testeHash === identidadeDoTeste(identidade, impressaoEmpresa);
      await this.exigirAlteracao(ctx, agente, identidade, t);

      // Consumo estimado por mensagem: só medida, para a versão e a auditoria. Não limita nem pede confirmação.
      const est = this.estimador.estimar(avaliacao, dadosEmpresa);
      const consumo: ConsumoCongelado = est
        ? {
            versaoEstimador: est.versaoEstimador,
            metodo: est.metodo,
            codificacao: est.codificacao,
            estimativaSimples: est.simples.estimativa,
            estimativaComAcoes: est.comAcoes.estimativa,
            estimativaFormatacao: est.formatacao,
            estimativaIndisponivel: false,
          }
        : { versaoEstimador: 0, estimativaIndisponivel: true };

      const numero = await repo.proximoNumeroVersao(ctx, agente.id, t);
      const versao = await repo.criarVersao(
        ctx,
        agente.id,
        {
          numero,
          config: congelarConfig(
            agente.rascunho,
            avaliacao.vinculos.map((v) => ({ baseId: v.baseId, baseNome: v.baseNome, revisaoId: v.revisaoId, numero: v.numeroRevisao ?? 0 })),
            {
              perfilId: perfil.id,
              perfilNome: perfil.nome,
              rascunhoHash: agente.rascunhoHash,
              formatoVersao: versaoFormato,
              identidade,
              // A marca só existe quando alguém publicou mesmo assim (a versão é imutável: não dá para marcar depois).
              ...(confirmou && resultadoChecagem.registro ? { conflitoConfirmado: true as const, checagemId: resultadoChecagem.registro.id } : {}),
            },
            consumo,
          ),
          promptCompilado: prompt,
          execucao,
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
          // Só literais e números: nunca texto de regra, frase da IA nem chave (caso 19).
          mudancas: { versao: numero, nota, testada, consumo: dadosDeAuditoria(consumo), checagem: chaveDaChecagem(resultadoChecagem, confirmou), conflitoConfirmado: confirmou },
        },
        t,
      );
      await this.checagem.registrarPublicacao(ctx, resultadoChecagem, versao.id, confirmou ? { porId: autor.autorId, porNome: autor.autorNome, porPapel: ctx.papel } : null, t);
      if (confirmou) {
        await this.auditoria.registrar(
          ctx,
          {
            tipo: 'agente.conflito_confirmado',
            entidade: 'agent',
            entidadeId: agente.id,
            resumo: `Publicado com regras em conflito, confirmado por quem publicou: ${agente.nome}, versão ${numero}`,
            mudancas: {
              versao: numero,
              quantidade: resultadoChecagem.conflitos.length,
              assinatura: resultadoChecagem.assinatura,
              checagemId: resultadoChecagem.registro?.id ?? null,
              papelDeQuemConfirmou: ctx.papel,
            },
          },
          t,
        );
      }
      if (resultadoChecagem.estado === 'NAO_RODOU' || resultadoChecagem.estado === 'DESLIGADA') {
        await this.auditoria.registrar(
          ctx,
          {
            tipo: 'agente.checagem_nao_rodou',
            entidade: 'agent',
            entidadeId: agente.id,
            resumo: `A checagem de conflito das regras não rodou: ${agente.nome}, versão ${numero}`,
            mudancas: { versao: numero, motivo: resultadoChecagem.motivo ?? null, duracaoMs: resultadoChecagem.duracaoMs ?? 0, assinatura: resultadoChecagem.assinatura },
          },
          t,
        );
      }
      this.eventos.emitir(eventoAgentePublicado({ tenantId, agenteId: agente.id, versaoId: versao.id, numero }), t);
      return { versao: { id: versao.id, numero, publicadaEm: versao.criadoEm, autorNome: versao.autorNome, nota }, hash, checagem: chaveDaChecagem(resultadoChecagem, confirmou) };
    });
  }

  /** Arquivado não publica, e a empresa precisa ter o acesso liberado. Vale dentro da transação e antes de pagar a checagem. */
  private async exigirPodePublicar(ctx: ContextoAcesso, agente: AgenteRegistro, t?: TransacaoCtx): Promise<void> {
    const r = transicionar(agente.status, 'PUBLICAR', agente.versaoPublicadaId !== null);
    if (!r.ok) throw new ErroConflito('Este agente está arquivado. Restaure-o para publicar.', 'AGENTE_ARQUIVADO');
    const acesso = await this.empresas.acesso(ctx, ctx.exigirTenant(), t);
    if (!acesso.acessoHabilitado) throw new ErroProibido('O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.', 'ACESSO_NAO_HABILITADO');
  }

  /** Pendência bloqueante: 400 `PUBLICACAO_BLOQUEADA`. Única fonte da regra, usada antes da checagem e de novo dentro da transação. */
  private exigirSemPendencia(ctx: ContextoAcesso, agente: AgenteRegistro, avaliacao: Avaliacao, impressaoEmpresa: ImpressaoEmpresa, destinos: Destinos, perfil: PerfilDoAgente): void {
    const validacao = validarAgente(agente, avaliacao, impressaoEmpresa, destinos);
    if (validacao.podePublicar) return;
    const visivel = mascararValidacao(validacao, this.perfis.projetarParaPapel(perfil, ctx.papel), ctx.ehUpp);
    const pendencias = visivel.etapas.flatMap((e) => e.pendencias).filter(bloqueiaPublicacao);
    throw new ErroAplicacao('PUBLICACAO_BLOQUEADA', 'Resolva as pendências do agente antes de publicar.', 400, { pendencias });
  }

  /** `SEM_ALTERACOES`: o comportamento do que está publicado é o que o código compilaria agora. */
  private async exigirAlteracao(ctx: ContextoAcesso, agente: AgenteRegistro, identidade: string, t?: TransacaoCtx): Promise<void> {
    if (!agente.versaoPublicadaId) return;
    const vigente = await this.servico.repositorio.obterVersaoPorId(ctx, agente.versaoPublicadaId, t);
    // Mesma regra do aviso "prompt desatualizado": só o comportamento conta, não o texto renderizado.
    if (vigente && !comportamentoDaVersaoMudou(descongelarConfig(vigente.config).meta, identidade)) {
      throw new ErroConflito('O agente já está publicado com estas configurações. Não há nada novo para publicar.', 'SEM_ALTERACOES');
    }
  }

  /**
   * As conferências baratas que a transação repete, feitas antes de pagar a IA: não se paga para checar o que já não publica. Sem bloqueio:
   * quem decide é a repetição dentro da transação.
   */
  private async conferirAntesDePagar(
    ctx: ContextoAcesso,
    agente: AgenteRegistro,
    perfil: PerfilDoAgente,
    catalogos: Catalogos,
    destinos: Destinos,
    revisaoBase: number,
  ): Promise<void> {
    const repo = this.servico.repositorio;
    await exigirRevisaoDaTela(repo, ctx, agente.id, revisaoBase, 'publicar');
    await this.exigirPodePublicar(ctx, agente);
    const vinculos = await repo.obterVinculos(ctx, agente.id);
    const avaliacao = await this.avaliador.avaliar(ctx, agente, vinculos, catalogos, undefined, perfil);
    const impressaoEmpresa = impressaoDaEmpresa(await this.estimador.carregarDadosEmpresa(ctx));
    this.exigirSemPendencia(ctx, agente, avaliacao, impressaoEmpresa, destinos, perfil);
    await this.exigirAlteracao(ctx, agente, avaliacao.compilacao.identidade);
  }
}

function chaveDaChecagem(r: ResultadoChecagem, confirmou: boolean): ChecagemDaPublicacao {
  if (r.estado === 'COM_CONFLITO') return confirmou ? 'com_conflito_confirmado' : 'sem_conflito';
  if (r.estado === 'DISPENSADA') return 'dispensada';
  if (r.estado === 'DESLIGADA') return 'desligada';
  return r.estado === 'NAO_RODOU' ? 'nao_rodou' : 'sem_conflito';
}

/** Só números, booleanos e códigos fixos: nunca prompt, regra, instrução, trecho ou mensagem (ADR, seção 6.4). */
function dadosDeAuditoria(c: ConsumoCongelado) {
  return {
    estimativa: c.estimativaComAcoes ?? null,
    estimativaSimples: c.estimativaSimples ?? null,
    estimativaIndisponivel: c.estimativaIndisponivel,
    metodo: c.metodo ?? null,
    versaoEstimador: c.versaoEstimador,
  };
}
