import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { nomeQueAssina, assinarTexto } from '../../../../compartilhado/domain/assinatura';
import { escolherMensagemDeProblema } from '../../../../compartilhado/domain/mensagem-problema';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroAplicacao, ErroConflito } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AcoesApi } from '../../../acoes/application/api/acoes.api';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ExecucaoApi } from '../../../execucao/application/api/execucao.api';
import { despedidaDoEncerramento, execucaoValida, MENSAGEM_ENCERRADO_SEM_DESPEDIDA, mensagemDeFalha } from '../../domain/services/falhas-teste';
import { formatacaoDoChatDeTeste } from '../../domain/services/formatacao-teste';
import { montarFontes } from '../../domain/services/fontes-teste';
import { mapearPendencias } from '../../domain/services/pendencias-teste';
import { LimiteSimultaneo } from '../../domain/services/limite-simultaneo';
import { decidirSessao } from '../../domain/services/sessao-teste';
import {
  AVISO_CONVERSA_INDISPONIVEL,
  AVISO_RASCUNHO_MUDOU,
  type AcaoTeste,
  CONTATO_DE_TESTE,
  type ContatoTeste,
  type EntradaTeste,
  LIMITE_TESTES_SIMULTANEOS,
  type MensagemTeste,
  type ResultadoMensagemTeste,
} from '../../domain/teste';
import { exigirEmpresaFechada } from '../permissoes';
import { ARMAZEM_MENSAGENS, type ArmazemMensagens } from '../ports/armazem-mensagens.port';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

@Injectable()
export class EnviarMensagemTesteUseCase {
  private readonly logger = new Logger('Teste');
  /** SEC-01: no máximo N chats de teste executando por empresa (por processo), para não prender conexões de trava. */
  private readonly simultaneos = new LimiteSimultaneo(LIMITE_TESTES_SIMULTANEOS);

  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(ExecucaoApi) private readonly execucao: ExecucaoApi,
    @Inject(AcoesApi) private readonly acoes: AcoesApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio,
    @Inject(ARMAZEM_MENSAGENS) private readonly armazem: ArmazemMensagens,
    private readonly transacao: Transacao,
    private readonly travas: TravaExclusiva,
    private readonly eventos: EmissorEventos,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string, entrada: EntradaTeste): Promise<ResultadoMensagemTeste> {
    exigirEmpresaFechada(ctx0);
    const ctx = ctx0.paraTenant(ctx0.exigirTenant());
    const tenantId = ctx.exigirTenant();
    const usuarioId = ctx.usuarioId ?? 'sistema';
    // Uma execução de teste por vez para cada (empresa, agente, usuário), entre processos (trava de sessão do Postgres,
    // sem transação aberta durante o motor). A chave NÃO é a conversa: duas mensagens concorrentes sem conversa
    // poderiam trocar a sessão ao mesmo tempo.
    // Reserva síncrona da vaga da empresa: confere e soma sem await no meio, então rajadas simultâneas não passam do limite.
    const liberar = this.simultaneos.reservar(tenantId);
    if (!liberar) {
      throw new ErroAplicacao('TESTES_SIMULTANEOS', 'Há testes demais em andamento nesta empresa. Aguarde um deles terminar e tente de novo.', 429, { aguardarSegundos: 5 });
    }
    try {
      const r = await this.travas.tentar(`teste:${tenantId}:${agenteId}:${usuarioId}`, () => this.processar(ctx, tenantId, usuarioId, agenteId, entrada));
      if (!r.obtida) throw new ErroConflito('O agente ainda está respondendo à mensagem anterior. Aguarde um instante.', 'TESTE_EM_ANDAMENTO');
      return r.valor;
    } finally {
      liberar();
    }
  }

  private async processar(ctx: ContextoAcesso, tenantId: string, usuarioId: string, agenteId: string, entrada: EntradaTeste): Promise<ResultadoMensagemTeste> {
    const compilado = await this.agentes.compilarRascunho(ctx, agenteId);
    if (compilado.pendencias.length > 0) {
      throw new ErroAplicacao('TESTE_BLOQUEADO', 'Há opções do rascunho que precisam ser corrigidas antes de testar.', 400, {
        pendencias: mapearPendencias(compilado.pendencias),
      });
    }

    // Transação 1: snapshot, sessão e a mensagem do usuário (com a cota diária). Precisa estar commitada antes do motor
    // (ele lê com outro papel de banco). Se a cota acabou, o erro desfaz a transação inteira: nada fica gravado.
    const mensagemUsuario: MensagemTeste = { id: randomUUID(), papel: 'usuario', texto: entrada.mensagem, criadoEm: new Date().toISOString() };
    const agoraSimulado = entrada.agoraSimulado ?? null;
    const preparo = await this.transacao.executar(ctx, async (t) => {
      const snapshot = await this.repositorio.garantirSnapshot(
        ctx,
        { agenteId, hash: compilado.hash, config: compilado.config, promptCompilado: compilado.promptCompilado, execucao: compilado.execucao },
        t,
      );
      const candidata = entrada.conversaId
        ? await this.repositorio.obterSessaoAberta(ctx, entrada.conversaId, agenteId, usuarioId, t)
        : await this.repositorio.sessaoAberta(ctx, agenteId, usuarioId, t);
      const decisao = decidirSessao({
        sessaoExiste: candidata !== null,
        hashDaSessao: candidata?.hashDoSnapshot ?? null,
        hashAtual: compilado.hash,
        conversaInformada: Boolean(entrada.conversaId),
      });
      let sessaoId: string;
      let contatoDaSessao: ContatoTeste = { ...CONTATO_DE_TESTE };
      if (decisao.acao === 'reutilizar' && candidata) {
        sessaoId = candidata.id;
        contatoDaSessao = candidata.contato;
      } else {
        await this.repositorio.encerrarSessoes(ctx, agenteId, usuarioId, t);
        const sessao = await this.repositorio.criarSessao(ctx, { agenteId, usuarioId, snapshotId: snapshot.id }, t);
        sessaoId = sessao.id;
        contatoDaSessao = sessao.contato;
        // Uma linha por conversa aberta pela Upp, na mesma transação: se a cota acabou, some junto. Sem o texto.
        if (ctx.ehUpp) {
          await this.auditoria.registrar(ctx, { tipo: 'teste.iniciado', entidade: 'agent', entidadeId: agenteId, resumo: 'Conversa de teste iniciada pela Upp.', mudancas: { conversaId: sessao.id } }, t);
        }
        // O aviso de recomeço é a primeira mensagem da sessão nova, gravada junto dela.
        const aviso = decisao.acao === 'nova' ? decisao.aviso : null;
        if (aviso === 'rascunho_mudou') await this.armazem.adicionar(ctx, sessao.id, this.sistema(AVISO_RASCUNHO_MUDOU), t);
        else if (aviso === 'conversa_indisponivel') await this.armazem.adicionar(ctx, sessao.id, this.sistema(AVISO_CONVERSA_INDISPONIVEL), t);
      }
      // Horário simulado e contato fictício ficam na sessão (spec 8, `test_sessions`): o chat os restaura ao reabrir.
      const contato = entrada.contatoTeste ?? contatoDaSessao;
      await this.repositorio.atualizarSessao(ctx, sessaoId, { horarioSimulado: agoraSimulado, ...(entrada.contatoTeste ? { contato: entrada.contatoTeste } : {}) }, t);

      const cota = await this.repositorio.cotaDiariaMensagens(ctx, t);
      const gravada = await this.armazem.adicionarNaCota(ctx, sessaoId, mensagemUsuario, cota, t);
      if (!gravada.registrada) {
        // Texto para a Upp aprovado pelo João em 21/12/2026 (DEV-361, seção 6). Não editar sem nova aprovação.
        const mensagem = ctx.ehUpp
          ? `A cota de ${cota} mensagens de teste da Upp nesta empresa acabou. Ela volta amanhã.`
          : `A cota diária de ${cota} mensagens de teste desta empresa acabou. Ela volta amanhã; fale com a Upp se precisar de mais.`;
        throw new ErroAplicacao('COTA_TESTE_ATINGIDA', mensagem, 429, { limiteDiario: cota });
      }
      return { sessaoId, snapshotId: snapshot.id, contato };
    });

    // Dados da empresa (P3), sem depender do hash do rascunho do agente. O teste usa o RASCUNHO dos dados da empresa (DEV-364, EMP-4).
    // A impressão desse rascunho é lida ANTES de executar: se a empresa mudar durante o teste, o teste não é marcado (item 56).
    const impressaoEmpresa = await this.agentes.impressaoEmpresaDoTeste(ctx);
    // `agora`: o horário simulado do chat de teste (ou o relógio) decide a linha "Situação agora" do horário de funcionamento.
    const empresa = await this.agentes.dadosEmpresaParaExecucao(ctx, 'rascunho', preparo.contato, undefined, agoraSimulado ?? new Date());
    // Fora de qualquer transação (I/O externo). Nunca repete a execução.
    const saida = await this.execucao.executar(ctx, {
      tenantId,
      agenteId,
      snapshotId: preparo.snapshotId,
      modo: 'teste',
      conversaId: preparo.sessaoId,
      mensagem: entrada.mensagem,
      // Nunca vai a log: o contato fictício é dado digitado pelo usuário.
      contato: { nome: preparo.contato.nome, telefone: preparo.contato.telefone },
      empresa,
      ...(agoraSimulado ? { agora: agoraSimulado.toISOString() } : {}),
      tempoLimiteS: compilado.execucao.tempo_limite_s,
      comFormatador: Boolean(compilado.execucao.formatacao),
    });

    const ehUpp = ctx.ehUpp;
    const acoes: AcaoTeste[] = saida.acoes.map((a) => ({ acao: a.acao, sucesso: a.sucesso, simulada: a.simulada, detalhe: a.detalhe }));
    const falhou = saida.status !== 'ok';
    let texto = saida.resposta;
    if (falhou) {
      // A mesma regra do atendimento real (#56): mensagem do rascunho vazia ou só com espaços -> texto padrão do modelo -> texto fixo.
      const padraoDoModelo = await this.agentes.problemaPadraoDoModelo(ctx, agenteId);
      texto = escolherMensagemDeProblema(compilado.config.problemas.mensagem, padraoDoModelo).texto;
    }

    // Transferiu ou concluiu (simulado): a despedida que o agente escreveu é a mensagem do agente (assinada) e o resto da resposta é descartado,
    // como em produção. Nem a mensagem de problemas aparece se a falha veio DEPOIS de encerrar.
    const encerrou = saida.encerramento === 'transferido' || saida.encerramento === 'concluido';
    const despedida = encerrou ? despedidaDoEncerramento(saida.acoes) : null;
    if (encerrou) texto = despedida ?? MENSAGEM_ENCERRADO_SEM_DESPEDIDA;

    // Formatação aplicada: uma bolha por mensagem, em ordem. A mensagem de problemas e qualquer outro caso é uma bolha só.
    const partes = !falhou && !encerrou && saida.mensagens && saida.mensagens.length > 0 ? saida.mensagens : [texto];
    const nomeAssinatura = nomeQueAssina(compilado.config.identidade);
    const base = Date.now();
    const mensagemAgente: MensagemTeste = {
      id: randomUUID(),
      papel: 'agente',
      // O chat mostra a mensagem como o contato a recebe, assinada pelo sistema, SÓ na primeira bolha. O que volta ao modelo é só `saida.resposta`.
      texto: encerrou && !despedida ? partes[0]! : assinarTexto(partes[0]!, nomeAssinatura),
      criadoEm: new Date(base).toISOString(),
      status: falhou && !encerrou ? 'falha' : 'ok',
      acoes,
      fontes: montarFontes(saida.fontes, ehUpp ? (saida.detalhes?.trechos ?? null) : null),
      ...(ehUpp && saida.detalhes
        ? { detalhes: { ferramentas: saida.detalhes.ferramentas, trechos: saida.detalhes.trechos, duracaoMs: saida.consumo.duracaoMs } }
        : {}),
    };
    // As demais bolhas só têm texto; `criadoEm` cresce a cada uma para a ordem do histórico ser estável.
    const restantes: MensagemTeste[] = partes.slice(1).map((parte, i) => ({
      id: randomUUID(),
      papel: 'agente',
      texto: parte,
      criadoEm: new Date(base + i + 1).toISOString(),
      status: 'ok',
      acoes: [],
      fontes: [],
    }));
    for (const m of [mensagemAgente, ...restantes]) await this.armazem.adicionar(ctx, preparo.sessaoId, m);

    // `agents.teste_hash` é a fonte: sobrevive a reinício e vale só para a identidade de comportamento de agora (o hash completo segue na sessão e no snapshot).
    let testeValido = await this.agentes.testeValidoPara(ctx, agenteId, compilado.identidade);
    if (execucaoValida(saida, { aceitarDemonstracao: this.aceitaDemonstracao() }) && (await this.agentes.registrarTesteValido(ctx, agenteId, compilado.identidade, undefined, impressaoEmpresa))) testeValido = true;

    if (falhou) {
      await this.auditar(ctx, {
        tipo: 'teste.falha',
        entidade: 'agent',
        entidadeId: agenteId,
        resumo: 'Falha na execução do chat de teste.',
        mudancas: { codigoFalha: saida.codigoFalha, encerramento: saida.encerramento },
      });
    }
    // Só ids: nunca o texto da conversa.
    this.eventos.emitir({ nome: 'teste.respondido', tenantId, usuarioId: ctx.usuarioId, dados: { agenteId, conversaId: preparo.sessaoId } });

    return {
      conversaId: preparo.sessaoId,
      mensagemUsuario,
      mensagemAgente,
      mensagensAgente: [mensagemAgente, ...restantes],
      // O status vem do motor. Atendimento encerrado pelo agente (transferência ou conclusão): `desligada`, sem a nota "formatação não
      // aplicada" (a resposta é só a despedida).
      formatacao: formatacaoDoChatDeTeste(saida.formatacao, encerrou),
      status: falhou ? 'falha' : 'ok',
      codigoFalha: saida.codigoFalha,
      mensagemFalha: falhou ? mensagemDeFalha(saida.codigoFalha) : null,
      encerramento: saida.encerramento,
      consumo: {
        tokensEntrada: saida.consumo.tokensEntrada,
        tokensSaida: saida.consumo.tokensSaida,
        tokensEntradaCache: saida.consumo.tokensEntradaCache,
        chamadasModelo: saida.consumo.chamadasModelo,
        modelo: saida.consumo.modelo,
      },
      demonstracao: saida.demonstracao,
      testeValido,
      hashRascunho: compilado.hash,
    };
  }

  /** INF-1: fora do desenvolvimento, resposta de demonstração não valida o teste (nem libera a publicação). */
  private aceitaDemonstracao(): boolean {
    return this.ambiente.NODE_ENV !== 'production';
  }

  private sistema(texto: string): MensagemTeste {
    return { id: randomUUID(), papel: 'sistema', texto, criadoEm: new Date().toISOString() };
  }

  private async auditar(ctx: ContextoAcesso, evento: Parameters<AuditoriaApi['registrar']>[1]): Promise<void> {
    try {
      await this.auditoria.registrar(ctx, evento);
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria do teste.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}
