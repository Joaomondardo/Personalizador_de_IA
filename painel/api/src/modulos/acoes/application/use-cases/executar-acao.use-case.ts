import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { CANAL_UPPCHANNEL } from '../../../../compartilhado/domain/canal-uppchannel';
import { ErroIndisponivel } from '../../../../compartilhado/domain/erros';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AgentesApi, type SnapshotAcao } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { AtendimentoApi } from '../../../atendimento/application/api/atendimento.api';
import { CanaisApi, type CredenciaisCanal, TIPOS_CANAL, type TipoCanal } from '../../../canais/application/api/canais.api';
import type { PedidoAcao, ResultadoAcao } from '../../domain/acao';
import { ehDetalheNaoConfirmado, marcarNaoConfirmada, type PlanoAcao, planejarAcao, RECUSAS } from '../../domain/services/planejar-acao';
import { avaliarTravasDaExecucao } from '../../domain/services/travas-execucao';
import { type CardOrfao, type ContextoCatalogo, type ContextoConversa, type ContextoCrm, EstrategiaAcaoFactory, REPETICAO_ENCERRAMENTO } from '../estrategias/estrategia-acao';
import { chaveTravaCard, sobTravaDoCard } from '../services/trava-card-conversa';
import { ACAO_LOG_REPOSITORIO, type AcaoLogRepositorio } from '../ports/acao-log-repositorio.port';
import { CRM_VINCULO_REPOSITORIO, type CrmVinculoRepositorio } from '../ports/crm-vinculo-repositorio.port';
import { RegistroConsultaSnapshotTeste } from '../ports/consulta-snapshot-teste.port';

/**
 * Canal das ações em produção quando o snapshot não informa `canalTipo` (campo opcional em `SnapshotAcao`).
 * Em MODO_DEMONSTRACAO a Factory devolve o canal simulado do mesmo jeito.
 */
const CANAL_PADRAO_ACOES: TipoCanal = CANAL_UPPCHANNEL;

const DETALHE_INDISPONIVEL = 'Não foi possível validar a versão do agente agora. A ação não foi feita; siga a conversa sem afirmar que foi feita e sem citar erro nem detalhe técnico. Se o contato perguntar sobre isso, diga apenas que ainda não foi possível fazer isso agora e ofereça continuar ajudando.';
const DETALHE_OUTRA_EMPRESA = 'Esta ação não pode ser executada para outra empresa.';
const DETALHE_OCUPADO = 'A ação não foi executada: o sistema está ocupado agora. Siga a conversa sem afirmar que foi feita e sem citar erro nem detalhe técnico. Se o contato perguntar sobre isso, diga apenas que ainda não foi possível fazer isso agora e ofereça continuar ajudando.';
const DETALHE_PEDIDO_INVALIDO = 'O pedido de ação está incompleto.';

interface Decidido {
  plano: PlanoAcao;
  canalTipo: TipoCanal;
}

interface Execucao {
  /** Recusada antes de agir: não grava `action_logs` e não gasta a tentativa (ver `ResultadoAcao.repetivel`). */
  repetivel?: boolean;
  sucesso: boolean;
  detalhe: string;
  simulada: boolean;
  detalheModelo?: string;
  /** Ver `ResultadoAcao.despedidaEnviada`. */
  despedidaEnviada?: boolean;
  /** Só auditoria: quantas chamadas ao canal a ação de encerramento precisou. Nunca volta ao motor. */
  tentativas?: number;
  dados: ResultadoAcao['dados'];
}

function canalDoSnapshot(s: SnapshotAcao): TipoCanal {
  const t = s.canalTipo as TipoCanal | undefined;
  return t && TIPOS_CANAL.includes(t) ? t : CANAL_PADRAO_ACOES;
}

@Injectable()
export class ExecutarAcaoUseCase {
  private readonly logger = new Logger('Acoes');

  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(CanaisApi) private readonly canais: CanaisApi,
    @Inject(AtendimentoApi) private readonly atendimento: AtendimentoApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(ACAO_LOG_REPOSITORIO) private readonly repositorio: AcaoLogRepositorio,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    private readonly consultaTeste: RegistroConsultaSnapshotTeste,
    private readonly estrategias: EstrategiaAcaoFactory,
    private readonly travas: TravaExclusiva,
    @Inject(CRM_VINCULO_REPOSITORIO) private readonly vinculos: CrmVinculoRepositorio,
  ) {}

  async executar(ctx: ContextoAcesso, pedido: PedidoAcao): Promise<ResultadoAcao> {
    const simuladaPorModo = pedido.modo === 'teste' || this.ambiente.MODO_DEMONSTRACAO;
    if (!pedido.requestId.trim() || !pedido.conversaId.trim()) return this.recusa(simuladaPorModo, DETALHE_PEDIDO_INVALIDO);

    // Contexto de tenant: um contexto de cliente só age na própria empresa; Upp e sistema entram no tenant do pedido.
    const ctxT = ctx.ehGlobal ? ctx.paraTenant(pedido.tenantId) : ctx.tenantId === pedido.tenantId ? ctx : null;
    if (!ctxT) return this.recusa(simuladaPorModo, DETALHE_OUTRA_EMPRESA);

    // Idempotência: mesma (snapshot, conversa, ação, execução) nunca executa duas vezes. Só ações com efeito.
    if (this.estrategias.obter(pedido.acao).regra.comEfeito) {
      // A trava é da EXECUÇÃO (não só da ação): o modelo pode pedir duas ações na mesma rodada, e as travas por execução leem o que a outra gravou.
      const chave = `${pedido.tenantId}|${pedido.snapshotId}|${pedido.conversaId}|${pedido.requestId}`;
      // Entre processos: o índice único `action_logs_idempotencia` é a garantia final; a trava evita chamar o canal duas vezes.
      try {
        return await this.travas.executar(`acao:${chave}`, () => this.processar(ctxT, pedido, true));
      } catch (erro) {
        // Sem conexão de trava no prazo: a trava NÃO foi obtida, então nada foi executado (diferente de "não confirmada").
        if (erro instanceof ErroIndisponivel) return this.recusa(simuladaPorModo, DETALHE_OCUPADO);
        throw erro;
      }
    }
    return this.processar(ctxT, pedido, false);
  }

  private async processar(ctxT: ContextoAcesso, pedido: PedidoAcao, comEfeito: boolean): Promise<ResultadoAcao> {
    if (comEfeito) {
      const anterior = await this.repositorio.buscarPorChave(ctxT, {
        tenantId: pedido.tenantId,
        snapshotId: pedido.snapshotId,
        conversaId: pedido.conversaId,
        acao: pedido.acao,
        requestId: pedido.requestId,
      });
      if (anterior) return { sucesso: anterior.sucesso, simulada: anterior.simulada, detalhe: anterior.detalhe, dados: null };
    }

    const simuladaPorModo = pedido.modo === 'teste' || this.ambiente.MODO_DEMONSTRACAO;
    const travada = await this.travasDaExecucao(ctxT, pedido);
    const decidido = travada ? { recusa: travada } : await this.decidir(ctxT, pedido);
    // Recusa de parâmetro ou de limite: a ação nem foi tentada. Nada vai a `action_logs` (nem ao índice de idempotência), então o modelo
    // pode corrigir e chamar de novo; só o log técnico sabe, sem dado pessoal. O motor limita quantas vezes ele repete.
    if ('recusa' in decidido && 'repetivel' in decidido && decidido.repetivel) {
      this.logger.log(`acao ${pedido.acao} recusada antes de agir`, { requestId: pedido.requestId, tenantId: pedido.tenantId, agenteId: pedido.agenteId, modo: pedido.modo });
      return { sucesso: false, simulada: simuladaPorModo, detalhe: decidido.recusa, dados: null, repetivel: true };
    }
    const final: Execucao = 'recusa' in decidido ? { sucesso: false, detalhe: decidido.recusa, simulada: simuladaPorModo, dados: null } : await this.agir(ctxT, pedido, decidido);
    // O mesmo vale quando a estratégia recusa antes de chamar o canal (por exemplo, mover um card que ainda não existe).
    if (final.repetivel) return { sucesso: false, simulada: final.simulada, detalhe: final.detalhe, dados: null, repetivel: true };

    const { tentativas, ...resultado } = final;
    const gravacao = await this.registrar(ctxT, pedido, resultado, 'plano' in decidido ? decidido.plano.destinoChave : undefined, tentativas);
    if (gravacao === 'duplicado' && comEfeito) {
      // Outra execução gravou a mesma chave primeiro (a trava falhou ou foi contornada): vale o registro dela.
      const vencedor = await this.repositorio.buscarPorChave(ctxT, {
        tenantId: pedido.tenantId,
        snapshotId: pedido.snapshotId,
        conversaId: pedido.conversaId,
        acao: pedido.acao,
        requestId: pedido.requestId,
      });
      if (vencedor) return { sucesso: vencedor.sucesso, simulada: vencedor.simulada, detalhe: vencedor.detalhe, dados: null };
    }
    return resultado;
  }

  /**
   * Travas por execução, lidas de `action_logs` pelo `request_id` (regras em `travas-execucao.ts`). Sem conseguir ler o histórico
   * a ação é recusada: nunca se segue sem saber se o atendimento já foi encerrado.
   */
  private async travasDaExecucao(ctxT: ContextoAcesso, pedido: PedidoAcao): Promise<string | null> {
    try {
      const anteriores = await this.repositorio.listarPorRequestId(ctxT, pedido.tenantId, pedido.requestId);
      const estrategias = this.estrategias;
      return avaliarTravasDaExecucao(pedido, estrategias.obter(pedido.acao).regra, anteriores, (acao) => estrategias.metadados(acao));
    } catch (erro) {
      this.logger.error('Falha ao ler o histórico da execução.', erro instanceof Error ? erro.message : String(erro));
      return DETALHE_INDISPONIVEL;
    }
  }

  /** Valida snapshot e habilidade. Devolve o plano, ou o motivo da recusa. */
  private async decidir(ctxT: ContextoAcesso, pedido: PedidoAcao): Promise<Decidido | { recusa: string; repetivel?: true }> {
    let snapshot: SnapshotAcao | null;
    try {
      if (pedido.modo === 'producao') {
        snapshot = await this.agentes.obterSnapshotParaAcao(ctxT, pedido.snapshotId, 'producao');
      } else {
        const consulta = this.consultaTeste.obter();
        // Sem consulta registrada o snapshot de teste não pode ser validado: recusa (nunca "sucesso" sem validar).
        if (!consulta) return { recusa: DETALHE_INDISPONIVEL };
        snapshot = await consulta.obter(ctxT, pedido.snapshotId);
      }
    } catch (erro) {
      this.logger.error('Falha ao consultar o snapshot da ação.', erro instanceof Error ? erro.message : String(erro));
      return { recusa: DETALHE_INDISPONIVEL };
    }
    if (!snapshot) return { recusa: RECUSAS.snapshotInvalido };

    const decisao = planejarAcao(pedido, snapshot, this.estrategias.obter(pedido.acao).regra);
    if (!decisao.ok) return { recusa: decisao.detalhe, ...(decisao.repetivel ? { repetivel: true as const } : {}) };

    return { plano: decisao.plano, canalTipo: canalDoSnapshot(snapshot) };
  }

  private async agir(ctxT: ContextoAcesso, pedido: PedidoAcao, d: Decidido): Promise<Execucao> {
    const estrategia = this.estrategias.obter(pedido.acao);

    if (estrategia.consultarInterno) return this.consultarInterno(ctxT, pedido, d);

    // Modo teste: sempre simulado, o canal nem é chamado. Ação que depende de estado da conversa (CRM) tem a sua própria simulação.
    if (pedido.modo === 'teste') return this.simularNoTeste(ctxT, pedido, d);

    const plano: PlanoAcao = d.plano;
    let cred: CredenciaisCanal;
    try {
      cred = await this.canais.obterCredenciais(ctxT, pedido.tenantId);
    } catch (erro) {
      this.logger.error('Falha ao ler as credenciais do canal.', erro instanceof Error ? erro.message : String(erro));
      return { sucesso: false, simulada: this.ambiente.MODO_DEMONSTRACAO, detalhe: 'Não foi possível ler a configuração da integração com o Uppchannel.', dados: null };
    }

    const canal = this.canais.obter(d.canalTipo);
    // Verdade sobre o que aconteceu: simulada = o canal usado foi o simulado (demonstração).
    const simulada = canal.tipo === 'simulado';
    // Prazo absoluto da ação inteira (despedida, chamada e novas tentativas), para caber nos 20 s que o motor espera pelo gateway.
    const prazoAte = Date.now() + REPETICAO_ENCERRAMENTO.prazoMs;
    try {
      const conversa: ContextoConversa = {
        telefone: simulada ? null : await this.telefoneDoContato(ctxT, pedido),
        crm: { ctx: ctxT, vinculos: this.vinculos, simulado: simulada, contatoId: () => (simulada ? Promise.resolve(null) : this.contatoIdDoContato(ctxT, pedido)), sobTrava: this.travaDoCard(pedido, simulada), registrarOrfao: (info) => this.registrarCardOrfao(ctxT, info) },
        catalogo: this.catalogoDaConversa(ctxT),
        prazoAte,
      };
      const r = await estrategia.executar(canal, cred, pedido, plano, conversa);
      return {
        sucesso: r.sucesso,
        simulada,
        detalhe: r.sucesso || !r.incerta ? r.detalhe : marcarNaoConfirmada(r.detalhe),
        dados: r.sucesso ? r.dados : null,
        // Só na falha: a instrução para o modelo vai separada do texto para a pessoa (`detalhe`).
        ...(!r.sucesso && r.detalheModelo ? { detalheModelo: r.detalheModelo } : {}),
        ...(r.repetivel ? { repetivel: true } : {}),
        ...(r.despedidaEnviada && !r.sucesso ? { despedidaEnviada: true } : {}),
        ...(r.tentativas ? { tentativas: r.tentativas } : {}),
      };
    } catch (erro) {
      // Exceção inesperada depois de chamar o canal: não se sabe se a ação aconteceu. Nunca "sucesso" falso.
      this.logger.error('Falha inesperada ao executar a ação no canal.', erro instanceof Error ? erro.message : String(erro));
      return { sucesso: false, simulada, detalhe: marcarNaoConfirmada('Falha inesperada ao falar com o canal.'), dados: null };
    }
  }

  /** Consulta que só lê o banco do painel: sem canal e sem credenciais. O telefone vale também na demonstração, onde a guarda é a mesma. */
  private async consultarInterno(ctxT: ContextoAcesso, pedido: PedidoAcao, d: Decidido): Promise<Execucao> {
    const simulada = pedido.modo === 'teste' || this.ambiente.MODO_DEMONSTRACAO;
    try {
      const r = await this.estrategias.obter(pedido.acao).consultarInterno!(d.plano, {
        ctx: ctxT,
        usuarioDoPainel: pedido.modo === 'teste',
        demonstracao: this.ambiente.MODO_DEMONSTRACAO,
        telefone: () => this.telefoneDoContato(ctxT, pedido),
      });
      return {
        sucesso: r.sucesso,
        simulada,
        detalhe: r.detalhe,
        dados: r.sucesso ? r.dados : null,
        ...(r.detalheModelo ? { detalheModelo: r.detalheModelo } : {}),
        ...(r.repetivel ? { repetivel: true } : {}),
      };
    } catch (erro) {
      this.logger.error('Falha inesperada na consulta interna.', erro instanceof Error ? erro.message : String(erro));
      return { sucesso: false, simulada, detalhe: 'A consulta não está disponível agora.', dados: null };
    }
  }

  /** Trava da conversa do card (chave do vínculo). Entre processos; ver `trava-card-conversa.ts`. */
  private travaDoCard(pedido: PedidoAcao, simulado: boolean): ContextoCrm['sobTrava'] {
    const chave = chaveTravaCard({ tenantId: pedido.tenantId, agenteId: pedido.agenteId, conversaId: pedido.conversaId, simulado });
    return (fn) => sobTravaDoCard(this.travas, chave, fn);
  }

  /** Auditoria do card criado no canal sem vínculo gravado. Só ids; falha da própria auditoria vai ao log e nunca muda o resultado da ação. */
  private async registrarCardOrfao(ctxT: ContextoAcesso, info: CardOrfao): Promise<void> {
    try {
      await this.auditoria.registrar(ctxT, {
        tipo: 'crm.card_orfao',
        entidade: 'conversa',
        entidadeId: info.conversaId,
        resumo: 'Card criado no Uppchannel sem vínculo com a conversa; requer correção manual.',
        mudancas: { cardId: info.cardId, painelId: info.painelId, conversaId: info.conversaId, agenteId: info.agenteId, motivo: info.motivo },
      });
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria do card órfão.', erro instanceof Error ? erro.message : String(erro));
    }
  }

  private async simularNoTeste(ctxT: ContextoAcesso, pedido: PedidoAcao, d: Decidido): Promise<Execucao> {
    const estrategia = this.estrategias.obter(pedido.acao);
    if (!estrategia.simular) return { ...estrategia.regra.simular(d.plano), simulada: true };
    try {
      const conversa: ContextoConversa = {
        telefone: null,
        crm: { ctx: ctxT, vinculos: this.vinculos, simulado: true, contatoId: () => Promise.resolve(null), sobTrava: this.travaDoCard(pedido, true), registrarOrfao: () => Promise.resolve() },
        catalogo: this.catalogoDaConversa(ctxT),
      };
      const r = await estrategia.simular(pedido, d.plano, conversa);
      return {
        sucesso: r.sucesso,
        detalhe: r.detalhe,
        simulada: true,
        ...(r.detalheModelo ? { detalheModelo: r.detalheModelo } : {}),
        dados: r.sucesso ? r.dados : null,
        ...(r.repetivel ? { repetivel: true } : {}),
      };
    } catch (erro) {
      this.logger.error('Falha inesperada ao simular a ação.', erro instanceof Error ? erro.message : String(erro));
      return { sucesso: false, simulada: true, detalhe: 'Não foi possível simular a ação agora. Nada foi alterado.', dados: null };
    }
  }

  /** Listas do canal para as consultas do agente. Só leitura: no chat de teste também vem do canal real da empresa (mesmo cache e credenciais da produção); só as ações com efeito são simuladas. */
  private catalogoDaConversa(ctxT: ContextoAcesso): ContextoCatalogo {
    return {
      listar: async (recurso) => (await this.canais.listarCatalogo(ctxT, recurso)).itens,
      painel: (painelId) => this.canais.obterPainelCrm(ctxT, painelId),
    };
  }

  /** Id do contato no canal (CRM), lido do atendimento em curso. Falha de leitura vale como "sem contato": o card nasce sem ele. Nunca vai a log. */
  private async contatoIdDoContato(ctxT: ContextoAcesso, pedido: PedidoAcao): Promise<string | null> {
    try {
      return await this.atendimento.contatoIdEmAtendimento(ctxT, { agenteId: pedido.agenteId, conversaId: pedido.conversaId });
    } catch {
      this.logger.warn('Não foi possível ler o id do contato da conversa em andamento.');
      return null;
    }
  }

  /**
   * Telefone do contato da conversa em andamento, lido do atendimento (job em execução). Falha de leitura vale como "sem telefone": a ação
   * falha de forma clara no canal, sem chamar a API. O telefone nunca vai para log nem para texto de erro.
   */
  private async telefoneDoContato(ctxT: ContextoAcesso, pedido: PedidoAcao): Promise<string | null> {
    try {
      return await this.atendimento.telefoneDoContatoEmAtendimento(ctxT, { agenteId: pedido.agenteId, conversaId: pedido.conversaId });
    } catch {
      this.logger.warn('Não foi possível ler o telefone do contato da conversa em andamento.');
      return null;
    }
  }

  private recusa(simulada: boolean, detalhe: string): ResultadoAcao {
    return { sucesso: false, simulada, detalhe, dados: null };
  }

  /** `action_logs` e auditoria. Falha ao registrar não muda o resultado de uma ação que já aconteceu. */
  private async registrar(ctxT: ContextoAcesso, pedido: PedidoAcao, r: ResultadoAcao, destinoChave?: string, tentativas?: number): Promise<'gravado' | 'duplicado' | 'erro'> {
    let gravacao: 'gravado' | 'duplicado' | 'erro' = 'gravado';
    try {
      const gravou = await this.repositorio.inserir(ctxT, {
        tenantId: pedido.tenantId,
        agenteId: pedido.agenteId,
        snapshotId: pedido.snapshotId,
        modo: pedido.modo,
        conversaId: pedido.conversaId,
        acao: pedido.acao,
        simulada: r.simulada,
        sucesso: r.sucesso,
        detalhe: r.detalhe,
        requestId: pedido.requestId,
      });
      if (!gravou) {
        gravacao = 'duplicado';
        this.logger.warn(`Ação ${pedido.acao} já tinha registro com esta chave de idempotência; o novo registro foi descartado.`);
      }
    } catch (erro) {
      gravacao = 'erro';
      this.logger.error('Não foi possível gravar o histórico da ação.', erro instanceof Error ? erro.message : String(erro));
    }
    this.logger.log(`acao ${pedido.acao} ${r.sucesso ? 'ok' : 'falha'}`, {
      requestId: pedido.requestId,
      tenantId: pedido.tenantId,
      agenteId: pedido.agenteId,
      snapshotId: pedido.snapshotId,
      modo: pedido.modo,
      acao: pedido.acao,
      sucesso: r.sucesso,
      simulada: r.simulada,
    });

    // Auditoria de resultado de ação externa REAL com efeito (spec 7.4).
    if (!r.simulada && this.estrategias.obter(pedido.acao).regra.comEfeito) {
      // A despedida já tinha saído e a ação falhou: o contato não fica sabendo (o motor suprime a resposta), então só a Upp enxerga o caso aqui.
      const aposDespedida = !r.sucesso && r.despedidaEnviada === true;
      // Um log de erro para a operação enxergar (fora do `try` da auditoria: vale mesmo se ela falhar). Só ids e a chave da ação: nunca texto nem dado do contato.
      if (aposDespedida) this.logger.error('acao falhou_apos_despedida', { requestId: pedido.requestId, tenantId: pedido.tenantId, agenteId: pedido.agenteId, acao: pedido.acao });
      try {
        await this.auditoria.registrar(ctxT, {
          tipo: r.sucesso ? 'acao.executada' : aposDespedida ? 'acao.falhou_apos_despedida' : 'acao.falhou',
          entidade: 'conversa',
          entidadeId: pedido.conversaId,
          resumo: r.sucesso
            ? `Ação ${pedido.acao} executada no Uppchannel.`
            : aposDespedida
              ? `Ação ${pedido.acao} não foi concluída no Uppchannel depois de a despedida ser enviada ao contato; o atendimento segue aberto e o contato não foi avisado da falha.`
              : `Ação ${pedido.acao} não foi concluída no Uppchannel.`,
          // Só ids, chave e resultado: nunca nome, e-mail, telefone, texto do contato nem valor gravado.
          mudancas: {
            acao: pedido.acao,
            agenteId: pedido.agenteId,
            snapshotId: pedido.snapshotId,
            sucesso: r.sucesso,
            ...(destinoChave ? { destinoChave } : {}),
            ...(aposDespedida ? { tentativas: tentativas ?? 1, naoConfirmada: ehDetalheNaoConfirmado(r.detalhe) } : {}),
          },
        });
      } catch (erro) {
        this.logger.error('Não foi possível gravar a auditoria da ação.', erro instanceof Error ? erro.message : String(erro));
      }
    }
    return gravacao;
  }
}
