// Período dos relatórios dos agentes de IA e leitura das respostas do cliente que o definem. Funções puras.
// Regras aprovadas pelo João em 21/12/2026: "últimos 7 dias" são os 7 dias completos antes de hoje; o período em andamento se compara com o mesmo trecho
// do período anterior; sem resposta de período, vale "últimos 7 dias".

import { agoraLocal, comoData, comoUtc, dataValida, DIA_MS, diasEntre, instanteLocal, somarDias } from '../../../../compartilhado/domain/calendario';
import { normalizarTexto } from '../../../../compartilhado/domain/escolha-da-resposta';

export const PERIODOS = ['hoje', 'ontem', 'ultimos_7_dias', 'mes_atual'] as const;
export type NomePeriodo = (typeof PERIODOS)[number];
export const PERIODO_PADRAO: NomePeriodo = 'ultimos_7_dias';
/** Período com datas próprias: tamanho máximo. */
export const MAXIMO_DIAS_PERIODO = 366;

export interface Periodo {
  nome: NomePeriodo | 'personalizado';
  /** Primeiro e último dia, inclusive (AAAA-MM-DD, no fuso da empresa). */
  inicio: string;
  fim: string;
  de: Date;
  /** Exclusivo. No período em andamento é o instante da leitura (ou o mesmo trecho, no período anterior). */
  ate: Date;
  emAndamento: boolean;
}

export interface PedidoPeriodo {
  periodo?: string;
  inicio?: string;
  fim?: string;
}

export type PeriodosResolvidos = { ok: true; atual: Periodo; anterior: Periodo } | { ok: false; detalhe: string };

// ---------- período ----------

const recusa = (detalhe: string): PeriodosResolvidos => ({ ok: false, detalhe });

/** O período pedido e o anterior, do mesmo tamanho. */
export function resolverPeriodo(pedido: PedidoPeriodo, agora: Date, fuso: string): PeriodosResolvidos {
  const { data: hoje, horaMs } = agoraLocal(agora, fuso);
  const montar = (nome: Periodo['nome'], inicio: string, fim: string, inicioAnterior: string, fimAnterior: string): PeriodosResolvidos => {
    const emAndamento = fim >= hoje;
    // Em andamento: os dois lados param na mesma hora do último dia, senão a comparação daria sempre "caiu".
    const fecho = (dia: string) => (emAndamento ? instanteLocal(dia, horaMs, fuso) : instanteLocal(somarDias(dia, 1), 0, fuso));
    return {
      ok: true,
      atual: { nome, inicio, fim, de: instanteLocal(inicio, 0, fuso), ate: emAndamento ? agora : fecho(fim), emAndamento },
      anterior: { nome, inicio: inicioAnterior, fim: fimAnterior, de: instanteLocal(inicioAnterior, 0, fuso), ate: fecho(fimAnterior), emAndamento: false },
    };
  };
  const comMesmoTamanho = (nome: Periodo['nome'], inicio: string, fim: string) => {
    const dias = diasEntre(inicio, fim);
    return montar(nome, inicio, fim, somarDias(inicio, -dias), somarDias(fim, -dias));
  };

  if (pedido.inicio || pedido.fim) {
    const { inicio, fim } = pedido;
    if (!inicio || !fim || !dataValida(inicio) || !dataValida(fim)) return recusa('Informe inicio e fim juntos, no formato AAAA-MM-DD, com datas que existem.');
    if (inicio > fim) return recusa('O inicio do período vem depois do fim. Troque as datas.');
    if (inicio > hoje) return recusa(`O período pedido ainda não começou: hoje é ${hoje}. Use um período que já passou.`);
    if (diasEntre(inicio, fim) > MAXIMO_DIAS_PERIODO) return recusa(`O período pode ter no máximo ${MAXIMO_DIAS_PERIODO} dias. Escolha um período menor.`);
    return comMesmoTamanho('personalizado', inicio, fim > hoje ? hoje : fim);
  }

  switch (pedido.periodo) {
    case 'hoje':
      return comMesmoTamanho('hoje', hoje, hoje);
    case 'ontem':
      return comMesmoTamanho('ontem', somarDias(hoje, -1), somarDias(hoje, -1));
    case 'ultimos_7_dias':
      return comMesmoTamanho('ultimos_7_dias', somarDias(hoje, -7), somarDias(hoje, -1));
    case 'mes_atual': {
      const inicio = `${hoje.slice(0, 8)}01`;
      const ultimoDoAnterior = somarDias(inicio, -1);
      const mesmoDia = `${ultimoDoAnterior.slice(0, 8)}${hoje.slice(8)}`;
      return montar('mes_atual', inicio, hoje, `${ultimoDoAnterior.slice(0, 8)}01`, mesmoDia < ultimoDoAnterior ? mesmoDia : ultimoDoAnterior);
    }
    default:
      return recusa(`Período desconhecido. Use um destes: ${PERIODOS.join(', ')}; ou informe inicio e fim no formato AAAA-MM-DD.`);
  }
}

/** Primeiro dia INTEIRO que a limpeza automática ainda não alcançou, com `dias` de guarda. */
export function primeiroDiaGuardado(agora: Date, dias: number, fuso: string): { data: string; instante: Date } {
  const data = somarDias(agoraLocal(new Date(agora.getTime() - dias * DIA_MS), fuso).data, 1);
  return { data, instante: instanteLocal(data, 0, fuso) };
}

// ---------- respostas do cliente ----------
// Dois formatos: o id da opção (`op-1`..., na ordem do catálogo) e o texto dela (versão publicada antes da migração 0010).

const PERIODO_DA_OPCAO: Readonly<Record<string, NomePeriodo>> = {
  ontem: 'ontem',
  'op 1': 'ontem',
  'ultimos 7 dias': 'ultimos_7_dias',
  'op 2': 'ultimos_7_dias',
  'mes atual': 'mes_atual',
  'op 3': 'mes_atual',
};

export function periodoDaResposta(valor: unknown): NomePeriodo | null {
  return typeof valor === 'string' ? (PERIODO_DA_OPCAO[normalizarTexto(valor)] ?? null) : null;
}

export function compararDaResposta(valor: unknown): boolean {
  return valor === true || (typeof valor === 'string' && normalizarTexto(valor) === 'sim');
}
