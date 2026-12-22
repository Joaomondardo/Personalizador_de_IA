import { Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { escolhidosDaResposta } from '../../../../compartilhado/domain/escolha-da-resposta';
import { FUSO_EMPRESA_PADRAO } from '../../../../compartilhado/domain/horario-empresa';
import { telefoneAutorizado } from '../../../../compartilhado/domain/telefone-autorizado';
import {
  type AgenteDaEmpresa,
  type DadosAtividade,
  type EstadoFonte,
  type FonteAtividade,
  FONTES,
  type LeituraDaFonte,
  montarNumeros,
  type NumerosDoPeriodo,
  publicadoNoPeriodo,
  RECUSA_SEM_ACESSO,
} from '../../domain/atividade-agentes';
import { type Periodo, primeiroDiaGuardado, resolverPeriodo } from '../../domain/services/periodo-atividade';
import type { PlanoLerAtividade } from '../../domain/services/regras-acao';
import type { DadosNumerosDosGestores } from '../../domain/acao';
import type { AtividadeAgentesRepositorio } from '../ports/atividade-agentes-repositorio.port';

const logger = new Logger('Acoes');

/** O que a consulta interna sabe de quem pergunta. */
export interface ContextoInterno {
  ctx: ContextoAcesso;
  /** Painel "Testar": quem pergunta é um usuário logado da empresa (João, 21/12/2026) e vê os números dela. */
  usuarioDoPainel: boolean;
  demonstracao: boolean;
  /** Telefone do contato do atendimento em curso. Dado pessoal: só serve para a comparação. */
  telefone: () => Promise<string | null>;
}

/** Mesmo formato de `ResultadoCanalAcao` (`estrategia-acao.ts`), só com o que uma leitura usa. */
export interface ResultadoLeitura {
  sucesso: boolean;
  detalhe: string;
  detalheModelo?: string;
  repetivel?: boolean;
  dados: DadosAtividade | DadosNumerosDosGestores | null;
}

const INDISPONIVEL: ResultadoLeitura = {
  sucesso: false,
  detalhe: 'Os números dos agentes não estão disponíveis agora.',
  detalheModelo: 'Os números dos agentes não estão disponíveis agora. Não estime nem invente nenhum número: diga que não conseguiu consultar agora e que a pessoa pode pedir de novo mais tarde.',
  dados: null,
};

/** `null` = pode ver. Vale para as duas leituras dos Gestores: no WhatsApp, só telefone de "Quem pode conversar com o Gestor?" (GA-1). */
export async function recusaDeAcesso(quemPode: unknown, c: ContextoInterno): Promise<ResultadoLeitura | null> {
  if (c.usuarioDoPainel || telefoneAutorizado(await c.telefone(), quemPode)) return null;
  return {
    sucesso: true,
    detalhe: 'Acesso negado: o telefone do contato não está na lista de quem pode conversar com o Gestor.',
    dados: { situacao: 'sem_acesso', resposta: RECUSA_SEM_ACESSO },
  };
}

/** Lê os números dos agentes de IA da empresa. O acesso é conferido ANTES de qualquer leitura: o modelo nunca recebe o que não pode dizer. */
export async function lerAtividade(repo: AtividadeAgentesRepositorio, plano: PlanoLerAtividade, c: ContextoInterno): Promise<ResultadoLeitura> {
  const recusa = await recusaDeAcesso(plano.quemPode, c);
  if (recusa) return recusa;

  const agora = new Date();
  const periodos = resolverPeriodo(plano.periodo, agora, FUSO_EMPRESA_PADRAO);
  if (!periodos.ok) return { sucesso: false, repetivel: true, detalhe: periodos.detalhe, dados: null };

  let todos: AgenteDaEmpresa[];
  let guarda: Record<FonteAtividade, number>;
  try {
    [todos, guarda] = [await repo.agentes(c.ctx), await repo.diasDeGuarda(c.ctx)];
  } catch (erro) {
    registrarFalha('agentes', erro);
    return INDISPONIVEL;
  }

  const contaveis = todos.filter((a) => !a.gestor);
  const escolha = escolhidosDaResposta(plano.agentesIncluidos, contaveis);
  const agentes = contaveis.filter((a) => escolha.ids === null || escolha.ids.has(a.id));
  const ler = (p: Periodo) => lerPeriodo(repo, c, p, agentes, guarda, agora);

  const atual = await ler(periodos.atual);
  if (FONTES.every((f) => atual.fontes[f].estado === 'indisponivel' && (atual.fontes[f] as { motivo: string }).motivo === 'falha_na_leitura')) return INDISPONIVEL;
  const gestores = todos.length - contaveis.length;
  const dados: DadosAtividade = {
    situacao: 'ok',
    coletado_em: agora.toISOString(),
    fuso: FUSO_EMPRESA_PADRAO,
    ...(c.demonstracao ? { demonstracao: true as const } : {}),
    periodo: atual,
    ...(plano.comparar ? { periodo_anterior: await ler(periodos.anterior) } : {}),
    ...(escolha.naoEncontrados.length > 0 ? { agentes_nao_encontrados: escolha.naoEncontrados } : {}),
    ...(gestores > 0 ? { gestores_fora_da_conta: gestores } : {}),
  };
  return { sucesso: true, detalhe: 'Números dos agentes de IA consultados.', dados };
}

async function lerPeriodo(
  repo: AtividadeAgentesRepositorio,
  c: ContextoInterno,
  periodo: Periodo,
  agentes: readonly AgenteDaEmpresa[],
  guarda: Record<FonteAtividade, number>,
  agora: Date,
): Promise<NumerosDoPeriodo> {
  const ids = agentes.filter((a) => publicadoNoPeriodo(a, periodo)).map((a) => a.id);
  const lerFonte = async (fonte: FonteAtividade): Promise<LeituraDaFonte> => {
    const limite = primeiroDiaGuardado(agora, guarda[fonte], FUSO_EMPRESA_PADRAO);
    if (limite.instante >= periodo.ate) return { estado: { estado: 'indisponivel', motivo: 'fora_da_guarda', dados_desde: limite.data }, medicao: null };
    if (ids.length === 0) return { estado: { estado: 'indisponivel', motivo: 'nenhum_agente_publicado' }, medicao: null };
    const cortado = limite.instante > periodo.de;
    const estado: EstadoFonte = cortado
      ? { estado: 'parcial', motivo: 'guarda', dados_desde: limite.data }
      : periodo.emAndamento
        ? { estado: 'parcial', motivo: 'em_andamento' }
        : { estado: 'completo' };
    try {
      return { estado, medicao: await repo[fonte](c.ctx, ids, { de: cortado ? limite.instante : periodo.de, ate: periodo.ate, comSimulados: c.demonstracao }) };
    } catch (erro) {
      registrarFalha(fonte, erro);
      return { estado: { estado: 'indisponivel', motivo: 'falha_na_leitura' }, medicao: null };
    }
  };
  // Uma de cada vez: cada leitura usa uma conexão do pool que também atende as conversas.
  const rastro = await lerFonte('rastro');
  const acoes = await lerFonte('acoes');
  const consumo = await lerFonte('consumo');
  return montarNumeros(periodo, agentes, { rastro, acoes, consumo });
}

function registrarFalha(fonte: string, erro: unknown): void {
  logger.error(`Falha ao ler a atividade dos agentes (${fonte}).`, erro instanceof Error ? erro.message : String(erro));
}
