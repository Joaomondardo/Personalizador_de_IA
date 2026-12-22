import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import type { ResultadoTrava } from '../../../../compartilhado/domain/trava-exclusiva';
import { NumerosAtendimentoApi } from '../../../numeros-atendimento/application/api/numeros-atendimento.api';
import type { Canal, CredenciaisCanal, ItemCatalogo, PainelCanal, RecursoCatalogo, ResultadoAcaoCanal } from '../../../canais/application/api/canais.api';
import type { AcaoGateway, DadosLista, DadosPainel, PedidoAcao, ResultadoAcao } from '../../domain/acao';
import { prepararLista } from '../../domain/services/lista-catalogo';
import {
  obterRegra,
  type PlanoAcao,
  type PlanoAlterarCard,
  type PlanoAnotarCard,
  type PlanoAtualizarContato,
  type PlanoConcluir,
  type PlanoConsultarPainel,
  type PlanoCriarCard,
  type PlanoLerAtividade,
  PlanoLerNumeros,
  type PlanoListar,
  type PlanoResultadoCard,
  type PlanoTransferir,
  type RegraAcao,
} from '../../domain/services/regras-acao';
import { ATIVIDADE_AGENTES_REPOSITORIO, type AtividadeAgentesRepositorio } from '../ports/atividade-agentes-repositorio.port';
import type { CardVinculado, CrmVinculoRepositorio } from '../ports/crm-vinculo-repositorio.port';
import { type ContextoInterno, lerAtividade } from './ler-atividade.estrategia';
import { lerNumeros } from './ler-numeros.estrategia';

/** Resultado da chamada ao canal. `incerta`: não se sabe se a ação aconteceu (vira "não confirmada"). */
export interface ResultadoCanalAcao {
  sucesso: boolean;
  detalhe: string;
  incerta?: boolean;
  /** A ação foi recusada ANTES de agir (nada chamado no canal): não grava `action_logs` e não gasta a tentativa. Ver `ResultadoAcao.repetivel`. */
  repetivel?: boolean;
  /**
   * O texto que o MODELO recebe no lugar de `detalhe`. Na simulação do teste, o texto de sucesso da produção no lugar do aviso de simulação
   * (ver `ResultadoSimulado.detalheModelo`). Na falha de consulta, a instrução de como seguir a conversa: `detalhe` fica só com o texto
   * para a pessoa (tela do chat de teste e histórico), nunca com a instrução.
   */
  detalheModelo?: string;
  /**
   * Só em transferir/concluir que FALHARAM depois de a despedida já ter sido entregue ao contato: o motor não pode deixar o agente dizer nada
   * mais nesta mensagem nem revelar a falha. Nunca em sucesso.
   */
  despedidaEnviada?: boolean;
  /** Só nas ações de encerramento: quantas vezes a chamada ao canal foi feita (1 = sem nova tentativa). Vai à auditoria, nunca ao motor. */
  tentativas?: number;
  dados: ResultadoAcao['dados'];
}

/**
 * Strategy de UMA habilidade do gateway (docs/architecture.md, seção 9): reúne a regra pura (`regra`,
 * com `planejar` e `simular`) e a chamada ao canal (`executar`). O caso de uso não conhece nenhuma ação.
 */
export interface EstrategiaAcao {
  readonly regra: RegraAcao;
  /** Recebe o canal inteiro: as ações de encerramento enviam a despedida por `canal.saida` ANTES de chamar `canal.acoes` (um lugar só). */
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao>;
  /**
   * Opcional: resultado do MODO TESTE quando a ação precisa de estado da conversa (as do CRM conferem o vínculo do card). Nunca chama o canal.
   * Sem ele, o gateway usa a simulação pura da regra (`regra.simular(plano)`).
   */
  simular?(pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao>;
  /**
   * Opcional: consulta que só lê o banco do painel. Com ela o gateway não usa o canal nem as credenciais dele, e o modo teste lê os mesmos
   * dados reais da empresa.
   */
  consultarInterno?(plano: PlanoAcao, contexto: ContextoInterno): Promise<ResultadoCanalAcao>;
}

/** CRM: o que as ações do card precisam saber da conversa. Ids do canal, nunca texto do contato. */
export interface ContextoCrm {
  ctx: ContextoAcesso;
  vinculos: CrmVinculoRepositorio;
  /** Tudo desta conversa é fictício (chat de teste ou demonstração): o vínculo também é gravado como fictício. */
  simulado: boolean;
  /** Id do contato no canal (do atendimento em curso). Lido sob demanda; `null` se indisponível ou se a conversa é simulada. */
  contatoId: () => Promise<string | null>;
  /**
   * Exclusão por conversa (chave do vínculo), entre processos: `{ obtida: false }` = não deu a vez no prazo e `fn` NÃO rodou.
   * Cobre "verificar vínculo, criar no canal e gravar o vínculo" da criação do card.
   */
  sobTrava<T>(fn: () => Promise<T>): Promise<ResultadoTrava<T>>;
  /** Registra na auditoria o card criado no canal sem vínculo gravado (`crm.card_orfao`). Só ids; nunca lança. */
  registrarOrfao(info: CardOrfao): Promise<void>;
}

/** O que a auditoria guarda de um card órfão: ids apenas, nenhum dado pessoal. */
export interface CardOrfao {
  cardId: string;
  painelId: string;
  conversaId: string;
  agenteId: string;
  /** `falha_ao_gravar`: a gravação falhou duas vezes. `vinculo_ja_existia`: outro card já estava ligado à conversa. */
  motivo: 'falha_ao_gravar' | 'vinculo_ja_existia';
}

/**
 * O que o gateway sabe da conversa em andamento além do pedido. O telefone do contato vem do atendimento em curso (o motor não o envia
 * ao gateway) e é dado pessoal: só vai para o canal, nunca para log, auditoria ou texto devolvido ao modelo.
 */
export interface ContextoConversa {
  telefone: string | null;
  crm: ContextoCrm;
  /** Listas do canal para as consultas do agente (cache de 60 s; no chat de teste também a lista real da empresa). */
  catalogo: ContextoCatalogo;
  /**
   * Prazo ABSOLUTO (epoch ms) da ação inteira: o motor espera o gateway por até 20 s, e as ações de encerramento (despedida + chamada + novas
   * tentativas) têm de caber nele. Cada chamada usa só o tempo que resta. Ausente = sem prazo (só os testes das demais ações).
   */
  prazoAte?: number;
}

export interface ContextoCatalogo {
  listar(recurso: RecursoCatalogo): Promise<ItemCatalogo[]>;
  painel(painelId: string): Promise<PainelCanal>;
}

class ConsultarContatoEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('consultar_contato');
  async executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const r = await canal.acoes.consultarContato(cred, pedido.conversaId, conversa.telefone);
    // O sucesso devolve o texto da produção (`textoSucesso`), nunca o do canal: o canal simulado (demonstração) diria "simulada" ao modelo,
    // que poderia repassar ao contato que não conseguiu confirmar. Só nome e telefone seguem ao modelo (as tags, se a API as trouxer, ficam de fora).
    return { sucesso: r.sucesso, detalhe: r.sucesso ? this.regra.textoSucesso(plano) : r.detalhe, incerta: r.incerta, dados: r.sucesso && r.dados ? { nome: r.dados.nome, telefone: r.dados.telefone } : null };
  }
}

const logger = new Logger('Acoes');

/**
 * Despedida ANTES do encerramento, pelo próprio canal e sem passar pela fila (a fila entregaria depois da chamada de encerramento).
 * É o ÚNICO lugar que a envia: o adaptador do canal não manda mensagem na transferência nem na conclusão. Se falhar, o encerramento segue
 * (a falha vai ao log sem o texto). A mensagem já vem assinada pela regra (`snapshot.assinatura`). Devolve `true` só quando o canal
 * confirmou a entrega: é o que liga a nova tentativa silenciosa e a supressão da resposta quando a ação seguinte falha. A despedida nunca
 * é reenviada.
 */
async function enviarDespedida(canal: Canal, cred: CredenciaisCanal, conversaId: string, mensagem: string | null): Promise<boolean> {
  if (!mensagem) return false;
  try {
    const r = await canal.saida.enviarMensagem(cred, { conversaId, texto: mensagem });
    if (!r.sucesso) logger.warn('A despedida não foi enviada; o encerramento segue.');
    return r.sucesso;
  } catch {
    logger.warn('A despedida não foi enviada (erro inesperado); o encerramento segue.');
    return false;
  }
}

/**
 * Nova tentativa em silêncio da chamada de encerramento depois de a despedida ter saído: o contato já se despediu e o atendimento não
 * pode ficar aberto por uma falha passageira. Só falhas marcadas `repetivelComSeguranca` pelo canal (429 e falha de conexão antes do
 * envio); 5xx, tempo esgotado e 4xx nunca se repetem. Nenhuma mensagem sai nas novas tentativas. O prazo (despedida + chamadas + esperas)
 * fica abaixo dos 20 s que o motor espera pelo gateway; um objeto exportado para os testes trocarem a espera e o prazo.
 */
export const REPETICAO_ENCERRAMENTO = {
  esperasMs: [400, 1200] as number[],
  /** Duração do prazo absoluto da ação, contada pelo caso de uso quando ela começa. */
  prazoMs: 12_000,
  esperar: (ms: number): Promise<void> => new Promise((resolver) => setTimeout(resolver, ms)),
};

const PRAZO_ESGOTADO = Symbol('prazo_esgotado');

/** Espera a promessa até `ms`; passado o prazo devolve `PRAZO_ESGOTADO` (a chamada em curso segue sozinha e o resultado dela é ignorado). */
async function noPrazo<T>(promessa: Promise<T>, ms: number): Promise<T | typeof PRAZO_ESGOTADO> {
  promessa.catch(() => undefined);
  let timer: NodeJS.Timeout | undefined;
  const limite = new Promise<typeof PRAZO_ESGOTADO>((resolver) => {
    timer = setTimeout(() => resolver(PRAZO_ESGOTADO), Math.max(0, ms));
  });
  try {
    return await Promise.race([promessa, limite]);
  } finally {
    clearTimeout(timer);
  }
}

const DETALHE_SEM_TEMPO_PARA_ENCERRAR = 'O tempo da ação acabou antes de chamar o Uppchannel.';
const DETALHE_ENCERRAMENTO_SEM_RESPOSTA = 'O Uppchannel não respondeu a tempo ao encerrar o atendimento.';
const DETALHE_ENCERRAMENTO_FALHA_INESPERADA = 'Falha inesperada ao falar com o canal.';

async function encerrarNoCanal(
  canal: Canal,
  cred: CredenciaisCanal,
  pedido: PedidoAcao,
  mensagem: string | null,
  chamar: () => Promise<ResultadoAcaoCanal>,
  textoSucesso: () => string,
  prazoAte: number = Date.now() + REPETICAO_ENCERRAMENTO.prazoMs,
): Promise<ResultadoCanalAcao> {
  const restante = (): number => prazoAte - Date.now();
  // Despedida não confirmada dentro do prazo vale como não enviada: o silêncio só vale quando ela comprovadamente saiu.
  const despedidaEnviada = (await noPrazo(enviarDespedida(canal, cred, pedido.conversaId, mensagem), restante())) === true;
  let tentativas = 0;
  let r: ResultadoAcaoCanal;
  try {
    if (restante() <= 0) {
      // A despedida consumiu o prazo e a chamada nem foi feita. Se a despedida saiu, o contato não pode receber mais nada: segue como não confirmada.
      return { sucesso: false, detalhe: DETALHE_SEM_TEMPO_PARA_ENCERRAR, incerta: despedidaEnviada, dados: null, tentativas, ...(despedidaEnviada ? { despedidaEnviada: true } : {}) };
    }
    tentativas = 1;
    const primeira = await noPrazo(chamar(), restante());
    r = primeira === PRAZO_ESGOTADO ? { sucesso: false, incerta: true, detalhe: DETALHE_ENCERRAMENTO_SEM_RESPOSTA } : primeira;
    while (despedidaEnviada && !r.sucesso && r.repetivelComSeguranca && tentativas <= REPETICAO_ENCERRAMENTO.esperasMs.length && restante() > REPETICAO_ENCERRAMENTO.esperasMs[tentativas - 1]!) {
      await REPETICAO_ENCERRAMENTO.esperar(REPETICAO_ENCERRAMENTO.esperasMs[tentativas - 1]!);
      const nova = await noPrazo(chamar(), restante());
      tentativas += 1;
      // Depois de uma tentativa que falhou, uma recusa (4xx) já não é definitiva: a anterior pode ter chegado ao canal.
      r = nova === PRAZO_ESGOTADO ? { sucesso: false, incerta: true, detalhe: DETALHE_ENCERRAMENTO_SEM_RESPOSTA } : !nova.sucesso && !nova.incerta ? { ...nova, incerta: true } : nova;
    }
  } catch {
    // Exceção depois da despedida (por exemplo, o limitador de taxa falhando numa repetição): a despedida continua valendo, e não se sabe o que houve com a ação.
    logger.error('Falha inesperada na chamada de encerramento ao canal.');
    r = { sucesso: false, incerta: true, detalhe: DETALHE_ENCERRAMENTO_FALHA_INESPERADA };
  }
  // O `detalhe` cita só a chave da configuração (nunca nome, id nem texto do contato).
  return { sucesso: r.sucesso, detalhe: r.sucesso ? textoSucesso() : r.detalhe, incerta: r.incerta, dados: null, tentativas, ...(despedidaEnviada && !r.sucesso ? { despedidaEnviada: true } : {}) };
}

class ConcluirAtendimentoEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('concluir_atendimento');
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoConcluir;
    return encerrarNoCanal(canal, cred, pedido, p.mensagem, () => canal.acoes.concluir(cred, pedido.conversaId, p.csat), () => this.regra.textoSucesso(plano), conversa.prazoAte);
  }
}

class TransferirAtendimentoEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('transferir_atendimento');
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoTransferir;
    return encerrarNoCanal(canal, cred, pedido, p.mensagem, () => canal.acoes.transferir(cred, pedido.conversaId, { tipo: p.destino.tipo, id: p.destino.id }), () => this.regra.textoSucesso(plano), conversa.prazoAte);
  }
}

class AtualizarContatoEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('atualizar_contato');
  async executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const r = await canal.acoes.atualizarContato(cred, pedido.conversaId, conversa.telefone, (plano as PlanoAtualizarContato).alteracoes);
    return { sucesso: r.sucesso, detalhe: r.sucesso ? this.regra.textoSucesso(plano) : r.detalhe, incerta: r.incerta, dados: null };
  }
}

// ---------- CRM (contrato/README.md, seção 3.4) ----------

/** Texto para o agente quando mover, anotar ou marcar resultado é pedido sem card ligado à conversa. Nunca se cria card escondido. */
export const DETALHE_CARD_INEXISTENTE = 'CARD_INEXISTENTE: ainda não existe um card do CRM para esta conversa. Crie o card antes de pedir isto.';
export const DETALHE_CARD_JA_EXISTE = 'Já existe um card do CRM ligado a esta conversa. Nenhum outro foi criado.';
const DETALHE_VINCULO_INDISPONIVEL = 'Não foi possível consultar o card desta conversa agora. Nada foi alterado.';
export const DETALHE_CARD_OCUPADO = 'O card desta conversa está sendo criado agora por outro pedido. Nada foi alterado; tente a ação de novo agora, sem citar erro nem detalhe técnico ao contato.';

const chaveDoVinculo = (pedido: PedidoAcao, crm: ContextoCrm) => ({ tenantId: pedido.tenantId, agenteId: pedido.agenteId, conversaId: pedido.conversaId, simulado: crm.simulado });

type Vinculo = { ok: true; card: CardVinculado | null } | { ok: false };

/** Lê o vínculo da conversa. Falha de leitura não vira "não confirmada": nada foi enviado ao canal. */
async function lerVinculo(pedido: PedidoAcao, crm: ContextoCrm): Promise<Vinculo> {
  try {
    return { ok: true, card: await crm.vinculos.obter(crm.ctx, chaveDoVinculo(pedido, crm)) };
  } catch {
    logger.error('Não foi possível ler o vínculo do card do CRM.');
    return { ok: false };
  }
}

const falha = (detalhe: string, detalheModelo?: string): ResultadoCanalAcao => ({ sucesso: false, detalhe, ...(detalheModelo ? { detalheModelo } : {}), dados: null });

/** Ação sobre o card JÁ existente (mover, anotar, resultado): sem vínculo, erro claro; com vínculo, `agir` recebe o card. */
async function comCardVinculado(pedido: PedidoAcao, conversa: ContextoConversa, agir: (card: CardVinculado) => Promise<ResultadoCanalAcao>): Promise<ResultadoCanalAcao> {
  const v = await lerVinculo(pedido, conversa.crm);
  if (!v.ok) return falha(DETALHE_VINCULO_INDISPONIVEL);
  // Nada foi chamado no canal e o agente pode criar o card e tentar de novo: a tentativa da ação não é gasta.
  if (!v.card) return { ...falha(DETALHE_CARD_INEXISTENTE), repetivel: true };
  return agir(v.card);
}

class CriarCardEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('criar_card_crm');

  async executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoCriarCard;
    // Duas mensagens do mesmo contato podem chegar juntas: a trava por conversa faz a segunda esperar a primeira e achar o vínculo gravado.
    // Nada foi chamado no canal se a vez não veio: o agente tenta de novo e a tentativa da ação não é gasta (`repetivel`).
    const t = await conversa.crm.sobTrava(() => this.criarSeNaoExiste(canal, cred, pedido, p, plano, conversa));
    return t.obtida ? t.valor : { ...falha(DETALHE_CARD_OCUPADO), repetivel: true };
  }

  private async criarSeNaoExiste(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, p: PlanoCriarCard, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const v = await lerVinculo(pedido, conversa.crm);
    if (!v.ok) return falha(DETALHE_VINCULO_INDISPONIVEL);
    // Idempotente por conversa: já existe card, então nada é criado e o agente fica sabendo.
    if (v.card) return { sucesso: true, detalhe: DETALHE_CARD_JA_EXISTE, dados: null };

    const contatoId = await conversa.crm.contatoId();
    const r = await canal.acoes.criarCard(cred, { etapaId: p.etapa.id, titulo: p.titulo, descricao: p.descricao, contatoId, conversaId: pedido.conversaId });
    if (!r.sucesso) return { sucesso: false, detalhe: r.detalhe, incerta: r.incerta, dados: null };
    if (!r.cardId) return { sucesso: false, detalhe: 'O Uppchannel não informou o identificador do card criado.', incerta: true, dados: null };
    await this.gravarVinculo(pedido, conversa, p, r.cardId, contatoId);
    return { sucesso: true, detalhe: this.regra.textoSucesso(plano), dados: null };
  }

  /**
   * O card já existe no canal: falha ao gravar o vínculo não desfaz nem muda o resultado. Tenta de novo uma vez (ainda sob a trava da
   * conversa); se falhar de novo, ou se `gravar` devolver `false` (outro card já ligado), registra `crm.card_orfao` na auditoria para
   * correção manual. O log não leva dado do card.
   */
  private async gravarVinculo(pedido: PedidoAcao, conversa: ContextoConversa, p: PlanoCriarCard, cardId: string, contatoId: string | null): Promise<void> {
    const orfao = { cardId, painelId: p.painelId, conversaId: pedido.conversaId, agenteId: pedido.agenteId };
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      try {
        const gravou = await conversa.crm.vinculos.gravar(conversa.crm.ctx, chaveDoVinculo(pedido, conversa.crm), { cardId, painelId: p.painelId, contatoId });
        if (!gravou) {
          // Não deveria ocorrer sob a trava; se ocorrer, este card ficou sem vínculo e duplica o que já estava ligado. Não se repete a gravação.
          logger.error('O card foi criado, mas a conversa já estava ligada a outro card.');
          await conversa.crm.registrarOrfao({ ...orfao, motivo: 'vinculo_ja_existia' });
        }
        return;
      } catch {
        logger.error(`O card foi criado, mas não foi possível gravar o vínculo com a conversa (tentativa ${tentativa} de 2).`);
      }
    }
    await conversa.crm.registrarOrfao({ ...orfao, motivo: 'falha_ao_gravar' });
  }

  /** Teste: sem chamar o canal, mas com a mesma regra de vínculo (um card fictício por conversa de teste). */
  async simular(pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoCriarCard;
    const t = await conversa.crm.sobTrava(async (): Promise<ResultadoCanalAcao> => {
      const v = await lerVinculo(pedido, conversa.crm);
      if (!v.ok) return falha(DETALHE_VINCULO_INDISPONIVEL);
      if (v.card) return { sucesso: true, detalhe: DETALHE_CARD_JA_EXISTE, dados: null };
      try {
        await conversa.crm.vinculos.gravar(conversa.crm.ctx, chaveDoVinculo(pedido, conversa.crm), { cardId: `teste-${randomUUID()}`, painelId: p.painelId, contatoId: null });
      } catch {
        return falha(DETALHE_VINCULO_INDISPONIVEL);
      }
      return { ...this.regra.simular(plano) };
    });
    return t.obtida ? t.valor : { ...falha(DETALHE_CARD_OCUPADO), repetivel: true };
  }
}

class AlterarCardEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('alterar_card_crm');
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoAlterarCard;
    return comCardVinculado(pedido, conversa, async (card) => {
      const r = await canal.acoes.moverCard(cred, card.cardId, p.etapa.id);
      return { sucesso: r.sucesso, detalhe: r.sucesso ? this.regra.textoSucesso(plano) : r.detalhe, incerta: r.incerta, dados: null };
    });
  }
  simular(pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return comCardVinculado(pedido, conversa, async () => ({ ...this.regra.simular(plano) }));
  }
}

class AnotarCardEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('anotar_card');
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoAnotarCard;
    return comCardVinculado(pedido, conversa, async (card) => {
      const r = await canal.acoes.anotarCard(cred, card.cardId, p.texto);
      return { sucesso: r.sucesso, detalhe: r.sucesso ? this.regra.textoSucesso(plano) : r.detalhe, incerta: r.incerta, dados: null };
    });
  }
  simular(pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return comCardVinculado(pedido, conversa, async () => ({ ...this.regra.simular(plano) }));
  }
}

class ResultadoCardEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('marcar_resultado_card');
  executar(canal: Canal, cred: CredenciaisCanal, pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoResultadoCard;
    return comCardVinculado(pedido, conversa, async (card) => {
      const r = await canal.acoes.marcarResultadoCard(cred, card.cardId, p.resultado, p.motivo?.id ?? null);
      return { sucesso: r.sucesso, detalhe: r.sucesso ? this.regra.textoSucesso(plano) : r.detalhe, incerta: r.incerta, dados: null };
    });
  }
  simular(pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return comCardVinculado(pedido, conversa, async () => ({ ...this.regra.simular(plano) }));
  }
}

// ---------- consultas ao catálogo (contrato/README.md, seção 3.5) ----------

/** Texto para a PESSOA (tela do chat de teste e histórico da ação). Texto aprovado pelo João em 21/12. */
export const DETALHE_LISTA_INDISPONIVEL = 'A consulta não está disponível agora.';
/** Instrução para o MODELO: nunca vai em `detalhe`, que é o que a tela mostra. */
export const DETALHE_MODELO_LISTA_INDISPONIVEL =
  'A consulta não está disponível agora. Pode tentar de novo uma vez; se não der, siga a conversa sem usar este dado, sem citar erro nem detalhe técnico. Se o contato perguntar sobre isso, diga apenas que ainda não foi possível fazer isso agora e ofereça continuar ajudando.';

/** Falha do canal na consulta: leitura sem efeito, então nunca "não confirmada". Nada de erro técnico nem de token no texto. */
async function consultando<T>(consulta: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false }> {
  try {
    return { ok: true, valor: await consulta() };
  } catch (erro) {
    logger.warn(`Consulta ao catálogo do canal falhou (${erro instanceof ErroAplicacao ? erro.codigo : 'erro inesperado'}).`);
    return { ok: false };
  }
}

class ListarEstrategia implements EstrategiaAcao {
  constructor(
    readonly regra: RegraAcao,
    private readonly recurso: RecursoCatalogo,
  ) {}

  /** Com limite configurado devolve SÓ os itens do limite, sem chamar o canal; sem limite, a lista da empresa (cache de 60 s). */
  executar(_canal: Canal, _cred: CredenciaisCanal, _pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return this.consultar(plano, conversa);
  }

  /** Teste: a mesma leitura, com o catálogo REAL que o contexto da conversa traz (só leitura; sem lista fictícia). */
  simular(_pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return this.consultar(plano, conversa);
  }

  private async consultar(plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoListar;
    let itens: readonly ItemCatalogo[];
    if (p.limite) {
      itens = p.limite;
    } else {
      const r = await consultando(() => conversa.catalogo.listar(this.recurso));
      if (!r.ok) return falha(DETALHE_LISTA_INDISPONIVEL, DETALHE_MODELO_LISTA_INDISPONIVEL);
      itens = r.valor;
    }
    const dados: DadosLista = prepararLista(itens, p.busca);
    return { sucesso: true, detalhe: this.regra.textoSucesso(plano), dados };
  }
}

class ConsultarPainelEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('consultar_painel_crm');

  executar(_canal: Canal, _cred: CredenciaisCanal, _pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return this.consultar(plano, conversa);
  }

  simular(_pedido: PedidoAcao, plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    return this.consultar(plano, conversa);
  }

  private async consultar(plano: PlanoAcao, conversa: ContextoConversa): Promise<ResultadoCanalAcao> {
    const p = plano as PlanoConsultarPainel;
    let painel: { id: string; nome: string; etapas: readonly ItemCatalogo[]; motivosPerda: readonly ItemCatalogo[] };
    if (p.painelLimite && p.limiteEtapas && p.limiteMotivos) {
      // Tudo limitado pela configuração: não precisa chamar o canal.
      painel = { id: p.painelLimite.id, nome: p.painelLimite.nome, etapas: p.limiteEtapas, motivosPerda: p.limiteMotivos };
    } else {
      const r = await consultando(() => conversa.catalogo.painel(p.painelId));
      if (!r.ok) return falha(DETALHE_LISTA_INDISPONIVEL, DETALHE_MODELO_LISTA_INDISPONIVEL);
      painel = { id: r.valor.id, nome: p.painelLimite?.nome ?? r.valor.nome, etapas: p.limiteEtapas ?? r.valor.etapas, motivosPerda: p.limiteMotivos ?? r.valor.motivosPerda };
    }
    const nome = prepararLista([{ id: painel.id, nome: painel.nome }], '').itens[0]?.nome ?? '';
    const dados: DadosPainel = {
      painel: { id: p.painelId, nome },
      etapas: prepararLista(painel.etapas, p.busca),
      motivos_perda: prepararLista(painel.motivosPerda, p.busca),
    };
    return { sucesso: true, detalhe: this.regra.textoSucesso(plano), dados };
  }
}

class LerAtividadeEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('ler_atividade_agentes');
  constructor(private readonly repositorio: AtividadeAgentesRepositorio) {}

  consultarInterno(plano: PlanoAcao, contexto: ContextoInterno): Promise<ResultadoCanalAcao> {
    return lerAtividade(this.repositorio, plano as PlanoLerAtividade, contexto);
  }

  executar(): Promise<ResultadoCanalAcao> {
    return Promise.reject(new Error('Consulta interna: não usa o canal.'));
  }
}

class LerNumerosEstrategia implements EstrategiaAcao {
  readonly regra = obterRegra('ler_numeros_atendimento');
  constructor(private readonly numeros: NumerosAtendimentoApi) {}

  consultarInterno(plano: PlanoAcao, contexto: ContextoInterno): Promise<ResultadoCanalAcao> {
    return lerNumeros(this.numeros, plano as PlanoLerNumeros, contexto);
  }

  executar(): Promise<ResultadoCanalAcao> {
    return Promise.reject(new Error('Consulta interna: não usa o canal.'));
  }
}

/** Factory das Strategies de ação: nenhum `if` por tipo de ação fora daqui. */
@Injectable()
export class EstrategiaAcaoFactory {
  /** Sem as fontes (só nos testes das outras ações) as leituras dos Gestores não existem. */
  constructor(@Inject(ATIVIDADE_AGENTES_REPOSITORIO) atividade?: AtividadeAgentesRepositorio, @Inject(NumerosAtendimentoApi) numeros?: NumerosAtendimentoApi) {
    if (atividade) this.estrategias.set('ler_atividade_agentes', new LerAtividadeEstrategia(atividade));
    if (numeros) this.estrategias.set('ler_numeros_atendimento', new LerNumerosEstrategia(numeros));
  }

  /** `protected`: os testes registram aqui ações com efeito falsas (nomes de CRM, ainda não implementados) para cobrir a idempotência e as travas. */
  protected readonly estrategias: Map<AcaoGateway, EstrategiaAcao> = new Map<AcaoGateway, EstrategiaAcao>([
    ['consultar_contato', new ConsultarContatoEstrategia()],
    ['listar_equipes', new ListarEstrategia(obterRegra('listar_equipes'), 'equipes')],
    ['listar_atendentes', new ListarEstrategia(obterRegra('listar_atendentes'), 'atendentes')],
    ['listar_etiquetas', new ListarEstrategia(obterRegra('listar_etiquetas'), 'etiquetas')],
    ['listar_paineis_crm', new ListarEstrategia(obterRegra('listar_paineis_crm'), 'paineis')],
    ['consultar_painel_crm', new ConsultarPainelEstrategia()],
    ['concluir_atendimento', new ConcluirAtendimentoEstrategia()],
    ['transferir_atendimento', new TransferirAtendimentoEstrategia()],
    ['atualizar_contato', new AtualizarContatoEstrategia()],
    ['criar_card_crm', new CriarCardEstrategia()],
    ['alterar_card_crm', new AlterarCardEstrategia()],
    ['anotar_card', new AnotarCardEstrategia()],
    ['marcar_resultado_card', new ResultadoCardEstrategia()],
  ]);

  /** Ações que mudam a conversa (regra com `comEfeito`). */
  acoesComEfeito(): string[] {
    return [...this.estrategias.values()].filter((e) => e.regra.comEfeito).map((e) => e.regra.acao);
  }

  /** Regra de um nome gravado em `action_logs` (texto livre): `null` se o gateway não conhece. */
  metadados(acao: string): RegraAcao | null {
    return this.estrategias.get(acao as AcaoGateway)?.regra ?? null;
  }

  obter(acao: AcaoGateway): EstrategiaAcao {
    const e = this.estrategias.get(acao);
    if (!e) throw new Error(`Ação sem estratégia: ${String(acao)}`);
    return e;
  }
}
