import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { nomeQueAssina } from '../../../../compartilhado/domain/assinatura';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AgentesApi, type VersaoPublicada } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi, type EventoAuditoria } from '../../../auditoria/application/api/auditoria.api';
import { ExecucaoApi, houveAcaoComEfeito, type SaidaExecucao } from '../../../execucao/application/api/execucao.api';
import { ErroJobPermanente, FilaApi, type GravacaoRepasse, type InfoJob } from '../../../fila/application/api/fila.api';
import {
  JANELA_AVISO_ENCERRADA_MS,
  JANELA_SEM_AGENTE_MS,
  JOB_MARCADOR_EXECUCAO,
  JOB_PROCESSAR_MENSAGEM,
  JOB_RESPONDER_MENSAGEM,
  MAXIMO_CARACTERES_AGRUPADOS,
  MAXIMO_MENSAGENS_AGRUPADAS,
  PRIORIDADE_ATENDIMENTO,
  type CategoriaAtendimento,
  type PayloadProcessar,
  type PayloadResponder,
  payloadProcessarSchema,
  sufixoReprocesso,
} from '../../domain/atendimento';
import { ehCodigoReprocessavel } from '../../domain/falha-mensagem';
import { comTextoDoGrupo, inicioDoGrupo, juntarAnteriores, mensagensDoGrupo, podeRepassar } from '../../domain/services/agrupamento';
import {
  type ConfigParaDecidir,
  type DecisaoEnvio,
  decidirInterrompida,
  decidirNaoTextual,
  decidirPosExecucao,
  type OrigemTextoProblema,
} from '../../domain/services/decisao-pos-execucao';
import { JanelaDeAvisos } from '../../domain/services/janela-avisos';
import { GuardaConversaEncerrada } from '../services/guarda-conversa-encerrada';
import { RegistroFalhas } from '../services/registro-falhas';
import { RegistroRastro } from '../services/registro-rastro';

const TENTATIVAS_ENFILEIRAR = 3;
/** Prefixo da trava por contato (memória por contato). É uma classe própria em `TravaPostgres`, com pool de conexões separado. */
const PREFIXO_TRAVA_CONTATO = 'atendimento-contato';
const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * Job `atendimento.processar_mensagem` (spec 7). Estado da mensagem, sem tabela própria, via chaves em `jobs`:
 * - `exec:<agente>:<canal>:<msg>`: marcador criado IMEDIATAMENTE antes de chamar o motor. Se já existe, o motor já foi
 *   chamado (ou estava sendo) numa tentativa anterior: NUNCA se chama de novo (spec 6.7); entrega mensagem de problemas.
 * - `ent:<canal>:<msg>`: a decisão pós-execução, gravada logo depois do motor. O job de resposta é idempotente
 *   (envio `resp:<msg>`, transferência `problemas:<msg>`), então um retry só refaz o envio.
 * Janela conhecida: se o processo cair entre a resposta do motor e a gravação da decisão, o retry entrega a
 * mensagem de problemas (sem transferir) e audita `atendimento.execucao_interrompida`.
 */
@Injectable()
export class ProcessarMensagemUseCase {
  private readonly logger = new Logger('Atendimento');
  private readonly avisosSemAgente = new JanelaDeAvisos(JANELA_SEM_AGENTE_MS);
  private readonly avisosSemContato = new JanelaDeAvisos(JANELA_SEM_AGENTE_MS);
  private readonly avisosEncerrada = new JanelaDeAvisos(JANELA_AVISO_ENCERRADA_MS);

  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(ExecucaoApi) private readonly execucao: ExecucaoApi,
    @Inject(FilaApi) private readonly fila: FilaApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly travas: TravaExclusiva,
    private readonly falhas: RegistroFalhas,
    private readonly guarda: GuardaConversaEncerrada,
    private readonly rastro: RegistroRastro,
    /** Só o teto do agrupamento. Ausente (testes que montam o caso de uso à mão): cada mensagem é respondida sozinha. */
    @Optional() @Inject(AMBIENTE) private readonly ambiente?: Pick<Ambiente, 'ATENDIMENTO_TETO_AGRUPAR_MS'>,
  ) {}

  /**
   * Uma mensagem por conversa de cada vez, entre processos (`pg_advisory_lock` em conexão própria, sem transação aberta
   * durante o motor). Dentro do processo a trava é pedida de forma síncrona, antes de qualquer await: a ordem se preserva.
   */
  executar(ctx: ContextoAcesso, bruto: Record<string, unknown>, job?: InfoJob): Promise<void> {
    const r = payloadProcessarSchema.safeParse(bruto);
    if (!r.success) return Promise.reject(new ErroJobPermanente('Payload do atendimento inválido.'));
    const dados = r.data;
    return this.travas.executar(`atendimento:${ctx.tenantId}:${dados.conversaId}`, () => this.processar(ctx, dados, job));
  }

  private async processar(ctx: ContextoAcesso, d: PayloadProcessar, job?: InfoJob): Promise<void> {
    // Repassada numa tentativa anterior (a marca foi gravada junto com o repasse): a mensagem mais nova responde por ela.
    if (d.agrupadaEm) return;
    if (job && (await this.repassar(ctx, d, job))) return;
    // Com mensagens anteriores, o motor, a falha guardada e o rastro recebem o grupo inteiro; as chaves seguem as da mensagem mais nova.
    const falhouDeNovo = await this.processarMensagem(ctx, comTextoDoGrupo(d));
    // Reprocesso que terminou sem voltar a falhar (ou sem ter o que fazer): a falha guardada deixa de esperar.
    if (d.tentativaReprocesso && !falhouDeNovo) await this.falhas.concluirReprocesso(ctx, d);
  }

  /**
   * Mensagens seguidas (agrupamento). Sob a trava da conversa: se já existe mensagem de texto mais nova da conversa esperando a vez, o
   * texto desta (e o das que ela já juntava) passa para lá e esta termina sem responder. Nada se perde: o repasse e a marca `agrupadaEm`
   * gravam na mesma transação. Nada responde duas vezes: um retry desta vê a marca e para; a mais nova responde uma vez, com as chaves
   * dela. Se a mais nova já estiver rodando (raro: esta atrasou mais que a espera), cada uma responde a sua.
   */
  private async repassar(ctx: ContextoAcesso, d: PayloadProcessar, job: InfoJob): Promise<boolean> {
    const tetoMs = this.ambiente?.ATENDIMENTO_TETO_AGRUPAR_MS ?? 0;
    if (!podeRepassar(d, Date.now(), { tetoMs })) return false;
    const inicio = inicioDoGrupo(d);
    const minhas = mensagensDoGrupo(d);
    const montar = (bruto: Record<string, unknown>): GravacaoRepasse | null => {
      const r = payloadProcessarSchema.safeParse(bruto);
      if (!r.success || r.data.agrupadaEm || !r.data.mensagem.texto.trim()) return null;
      const anteriores = juntarAnteriores(r.data.anteriores ?? [], minhas);
      // O alvo também entra no grupo: sem espaço para ele, esta responde o que tem.
      if (anteriores.length >= MAXIMO_MENSAGENS_AGRUPADAS) return null;
      if (anteriores.reduce((n, m) => n + m.texto.length, 0) > MAXIMO_CARACTERES_AGRUPADOS) return null;
      const inicioGrupo = Math.min(inicio, inicioDoGrupo(r.data));
      return {
        alvo: { anteriores, inicioAgrupamento: new Date(inicioGrupo).toISOString() },
        // O teto vale para o grupo: a mais nova nunca espera além de 45 s (padrão) contados da primeira mensagem.
        executarAte: new Date(inicioGrupo + tetoMs),
        sensiveis: ['anteriores'],
        atual: { agrupadaEm: r.data.mensagem.id },
      };
    };
    const alvo = await this.fila.repassarAoJobMaisNovo(
      ctx,
      {
        jobAtualId: job.id,
        tentativa: job.tentativa,
        tipo: JOB_PROCESSAR_MENSAGEM,
        agenteId: d.agenteId,
        conversaId: d.conversaId,
        contem: { canalTipo: d.canalTipo, mensagem: { tipo: 'texto' } },
      },
      montar,
    );
    return alvo !== null;
  }

  /** Devolve `true` quando a falha foi guardada de novo, para outro reprocesso (ela continua pendente). */
  private async processarMensagem(ctx: ContextoAcesso, d: PayloadProcessar): Promise<boolean> {
    const tenantId = ctx.exigirTenant();
    const inicio = Date.now();
    // O agente foi resolvido no webhook (pelo endereço). Só agente PUBLICADO responde: arquivado ou sem versão
    // publicada (pode ter mudado entre o recebimento e agora), o contato não recebe nada.
    const versao = await this.agentes.obterVersaoPublicada(ctx, d.agenteId);
    if (!versao) {
      await this.semAgente(ctx, d, 'AGENTE_NAO_PUBLICADO');
      return false;
    }
    const cfg: ConfigParaDecidir = {
      problemas: versao.config.problemas,
      envio: versao.config.ia.envio,
      problemaPadraoDoModelo: versao.problemaPadraoDoModelo ?? null,
    };
    const chaveMsg = `${d.agenteId}:${d.canalTipo}:${d.mensagem.id}${sufixoReprocesso(d.tentativaReprocesso)}`;

    // Memória por contato: duas conversas do mesmo contato dividem o mesmo thread no motor, então também dividem a trava (sempre
    // depois da trava da conversa, nesta ordem, para nunca haver ciclo). Sem id de contato o motor cai para a memória por sessão.
    const contatoId = d.contato.id.trim();
    const porContato = versao.execucao.memoria?.modo === 'contato';
    if (porContato && !contatoId && this.avisosSemContato.permitir(`${tenantId}:${d.agenteId}`)) {
      this.logger.warn(`Agente com memória por contato recebeu evento sem id de contato; memória por sessão nesta mensagem (empresa ${tenantId}, agente ${d.agenteId}).`);
    }
    if (porContato && contatoId) {
      return this.travas.executar(`${PREFIXO_TRAVA_CONTATO}:${tenantId}:${d.agenteId}:${contatoId}`, () =>
        this.atender(ctx, d, versao, cfg, chaveMsg, contatoId, inicio),
      );
    }
    return this.atender(ctx, d, versao, cfg, chaveMsg, contatoId, inicio);
  }

  private async atender(ctx: ContextoAcesso, d: PayloadProcessar, versao: VersaoPublicada, cfg: ConfigParaDecidir, chaveMsg: string, contatoId: string, inicio: number): Promise<boolean> {
    const tenantId = ctx.exigirTenant();

    // Conversa que o agente já transferiu ou concluiu (mensagem que entrou na fila antes do encerramento ser gravado): descartada aqui,
    // antes do marcador e do motor, sem gastar tokens e sem enviar nada (nem a mensagem de problemas).
    if (await this.guarda.estaEncerrada(ctx, { agenteId: d.agenteId, canalTipo: d.canalTipo, conversaId: d.conversaId })) {
      if (this.avisosEncerrada.permitir(d.agenteId)) {
        await this.registrar(ctx, {
          tipo: 'atendimento.ignorado_pos_encerramento',
          entidade: 'agent',
          entidadeId: d.agenteId,
          resumo: 'Mensagem de conversa já encerrada pelo agente: descartada sem resposta.',
          mudancas: { agenteId: d.agenteId, canalTipo: d.canalTipo, origem: 'processamento' },
        });
      }
      return false;
    }

    // Mensagem não textual (decisão provisória, docs/architecture.md §13: a fase 1 trata só texto): mensagem de problemas.
    if (d.mensagem.tipo !== 'texto' || !d.mensagem.texto.trim()) {
      await this.concluirDecisao(ctx, d, versao, decidirNaoTextual(cfg), null, inicio);
      return false;
    }

    // Dados da empresa (P3): lidos ANTES do marcador de execução, para uma falha de leitura cair no retry normal do job. O atendimento real
    // usa a versão PUBLICADA dos dados da empresa (DEV-364, EMP-4). `agora`: o horário de funcionamento diz se a empresa está aberta.
    const empresa = await this.agentes.dadosEmpresaParaExecucao(ctx, 'publicado', { nome: d.contato.nome, telefone: d.contato.telefone ?? '' }, undefined, new Date());
    const marcador = await this.fila.enfileirar(ctx, {
      tipo: JOB_MARCADOR_EXECUCAO,
      payload: { canal: d.canalTipo },
      prioridade: PRIORIDADE_ATENDIMENTO,
      // O marcador só prova que o motor foi chamado: não é fila de agente e nunca entra no cancelamento.
      agenteId: null,
      chaveIdempotencia: `exec:${chaveMsg}`,
    });
    if (marcador.duplicado) {
      await this.concluirDecisao(ctx, d, versao, decidirInterrompida(cfg), null, inicio);
      return false;
    }

    // Fora de transação. A ExecucaoApi nunca lança e nunca repete a chamada.
    const saida = await this.execucao.executar(ctx, {
      tenantId,
      agenteId: d.agenteId,
      snapshotId: versao.versaoId,
      modo: 'producao',
      conversaId: d.conversaId,
      mensagem: d.mensagem.texto,
      contato: { nome: d.contato.nome, telefone: d.contato.telefone ?? '' },
      ...(contatoId ? { contatoId } : {}),
      empresa,
      tempoLimiteS: versao.execucao.tempo_limite_s,
      comFormatador: Boolean(versao.execucao.formatacao),
    });
    const decisao = decidirPosExecucao(saida, cfg);
    // Encerramento de verdade (produção): a conversa fica guardada por 24 h, sob a trava da conversa, ANTES de gravar a decisão.
    if (saida.encerramento === 'transferido' || saida.encerramento === 'concluido') {
      await this.guarda.registrar(ctx, { agenteId: d.agenteId, canalTipo: d.canalTipo, conversaId: d.conversaId }, saida.encerramento);
    }
    // Falha de infraestrutura, não do contato: guarda o texto cifrado para a Upp reprocessar. Só `falha` com um destes códigos.
    const codigo = saida.codigoFalha;
    let guardar = decisao.categoria === 'falha' && saida.status === 'falha' && ehCodigoReprocessavel(codigo);
    // Se a execução que falhou já fez uma ação com efeito (nota, contato, card...), reprocessar nasceria com outro `request_id` e
    // repetiria a ação: a falha NÃO vai para reprocesso. `saida.acoes` já traz o que o `action_logs` registrou (ExecutarAgenteUseCase).
    if (guardar && houveAcaoComEfeito(saida.acoes)) {
      guardar = false;
      await this.registrar(ctx, {
        tipo: 'atendimento.falha_nao_reprocessavel',
        entidade: 'agent',
        entidadeId: d.agenteId,
        resumo: 'A execução falhou depois de uma ação com efeito: a mensagem não foi guardada para reprocesso, para não repetir a ação.',
        // Sem texto de mensagem, resposta, nome ou telefone.
        mudancas: { agenteId: d.agenteId, conversaId: d.conversaId, codigoFalha: codigo, motivo: 'ACAO_COM_EFEITO_REALIZADA' },
      });
    }
    if (guardar && ehCodigoReprocessavel(codigo)) await this.falhas.guardar(ctx, d, versao.versaoId, codigo);
    // Num reprocesso o contato já recebeu a mensagem de problemas na primeira falha: não recebe outra.
    const final = d.tentativaReprocesso !== undefined && decisao.categoria === 'falha' ? { ...decisao, texto: null } : decisao;
    await this.concluirDecisao(ctx, d, versao, final, saida, inicio);
    return guardar;
  }

  /** Grava a decisão (job idempotente de resposta) e audita. Se gravar falhar, lança: o retry cai no marcador. */
  private async concluirDecisao(ctx: ContextoAcesso, d: PayloadProcessar, versao: VersaoPublicada, decisao: DecisaoEnvio, saida: SaidaExecucao | null, inicio: number): Promise<void> {
    const payload: PayloadResponder = {
      canalTipo: d.canalTipo,
      conversaId: d.conversaId,
      idExterno: d.mensagem.id,
      agenteId: versao.agenteId,
      versaoId: versao.versaoId,
      texto: decisao.texto,
      ...(decisao.partes ? { partes: decisao.partes } : {}),
      assinatura: nomeQueAssina(versao.config.identidade),
      atrasoSegundos: decisao.atrasoSegundos,
      categoria: decisao.categoria,
      ...(d.tentativaReprocesso ? { tentativaReprocesso: d.tentativaReprocesso } : {}),
    };
    let ultimo: unknown;
    let criado = false;
    for (let i = 1; i <= TENTATIVAS_ENFILEIRAR; i++) {
      try {
        const job = await this.fila.enfileirar(ctx, {
          tipo: JOB_RESPONDER_MENSAGEM,
          payload: payload as unknown as Record<string, unknown>,
          prioridade: PRIORIDADE_ATENDIMENTO,
          chaveIdempotencia: `ent:${d.agenteId}:${d.canalTipo}:${d.mensagem.id}${sufixoReprocesso(d.tentativaReprocesso)}`,
          agenteId: d.agenteId,
          camposSensiveis: ['texto', 'assinatura', 'partes'],
        });
        criado = !job.duplicado;
        ultimo = undefined;
        break;
      } catch (erro) {
        ultimo = erro;
        if (i < TENTATIVAS_ENFILEIRAR) await dormir(200 * i);
      }
    }
    if (ultimo) throw ultimo;
    if (!criado) return; // já decidido por uma tentativa anterior: nada a auditar nem a rastrear de novo
    // Rastro da conversa (tela Conversas): o mesmo requestId do motor liga a token_audits e action_logs; sem motor, vazio. Nunca lança.
    await this.rastro.registrar(ctx, d, versao, decisao, saida, saida?.requestId ?? '');
    if (decisao.origemTextoProblema && decisao.origemTextoProblema !== 'agente' && decisao.texto) {
      // Só ids e a origem do texto: nada do contato nem o texto enviado.
      this.logger.log(`Mensagem de problema vazia na versão publicada: usado o ${decisao.origemTextoProblema === 'padrao_do_modelo' ? 'texto padrão do modelo' : 'texto fixo'} (empresa ${ctx.tenantId}, agente ${versao.agenteId}, versão ${versao.numero}).`);
    }
    await this.auditarAtendimento(ctx, d, versao, decisao.categoria, saida, Date.now() - inicio, decisao.texto ? decisao.origemTextoProblema : undefined);
  }

  private async semAgente(ctx: ContextoAcesso, d: PayloadProcessar, motivo: 'AGENTE_AUSENTE' | 'AGENTE_NAO_PUBLICADO'): Promise<void> {
    if (!this.avisosSemAgente.permitir(`${ctx.tenantId}:${d.agenteId}:${d.conversaId}`)) return;
    await this.registrar(ctx, {
      tipo: 'atendimento.sem_agente',
      entidade: 'conversa',
      entidadeId: d.conversaId,
      resumo: 'Mensagem recebida sem agente publicado para o canal. Nenhuma resposta foi enviada.',
      mudancas: { canalTipo: d.canalTipo, agenteId: d.agenteId, motivo },
    });
  }

  private async auditarAtendimento(ctx: ContextoAcesso, d: PayloadProcessar, versao: VersaoPublicada, categoria: CategoriaAtendimento, saida: SaidaExecucao | null, duracaoMs: number, origemProblema?: OrigemTextoProblema): Promise<void> {
    await this.registrar(ctx, {
      tipo: `atendimento.${categoria}`,
      entidade: 'agent',
      entidadeId: versao.agenteId,
      resumo: RESUMOS[categoria],
      // Sem texto de mensagem, resposta, nome ou telefone.
      mudancas: {
        agenteId: versao.agenteId,
        versao: versao.numero,
        conversaId: d.conversaId,
        status: saida?.status ?? null,
        codigoFalha: saida?.codigoFalha ?? null,
        encerramento: saida?.encerramento ?? null,
        duracaoMs,
        // De onde veio a mensagem de problemas (da versão, padrão do modelo ou texto fixo); sem o texto.
        ...(origemProblema ? { origemProblema } : {}),
      },
    });
  }

  private async registrar(ctx: ContextoAcesso, evento: EventoAuditoria): Promise<void> {
    try {
      await this.auditoria.registrar(ctx, evento);
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria do atendimento.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}

const RESUMOS: Record<CategoriaAtendimento, string> = {
  respondido: 'Mensagem atendida pelo agente.',
  encerrado: 'Atendimento encerrado pelo agente (transferência ou conclusão).',
  falha: 'O agente falhou; o contato recebeu a mensagem de problemas.',
  acao_nao_confirmada: 'Uma ação do agente não foi confirmada. A Upp deve verificar no Uppchannel antes de repetir.',
  execucao_interrompida: 'A execução foi interrompida depois de iniciada. Nada foi repetido; o contato recebeu a mensagem de problemas.',
  fora_horario: 'Mensagem recebida fora do horário de atendimento.',
  nao_textual: 'Mensagem sem texto recebida; o contato recebeu a mensagem de problemas.',
};
