// Período dos relatórios dos agentes de IA e leitura das respostas do cliente que o definem. Funções puras.
// PROPOSTA (aguarda o João): "últimos 7 dias" são os 7 dias completos antes de hoje; o período em andamento se compara com o mesmo trecho
// do período anterior; sem resposta de período (Gestor de Atendimento), vale "últimos 7 dias".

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

const DIA_MS = 86_400_000;

// ---------- datas de calendário (texto AAAA-MM-DD, sem fuso) ----------

const comoUtc = (data: string): number => Date.parse(`${data}T00:00:00Z`);
const comoData = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const somarDias = (data: string, dias: number): string => comoData(comoUtc(data) + dias * DIA_MS);
const diasEntre = (inicio: string, fim: string): number => Math.round((comoUtc(fim) - comoUtc(inicio)) / DIA_MS) + 1;

function dataValida(texto: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(comoUtc(texto)) && comoData(comoUtc(texto)) === texto;
}

// ---------- instante no fuso da empresa ----------

/** Diferença do fuso para UTC, em ms, no instante dado. */
function deslocamento(instante: number, fuso: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(instante))
      .map((x) => [x.type, x.value]),
  );
  const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return local - Math.floor(instante / 1000) * 1000;
}

/** Instante em que o relógio da empresa marca `data` + `horaMs`. Duas passadas cobrem a troca de horário de verão. */
function instanteLocal(data: string, horaMs: number, fuso: string): Date {
  const alvo = comoUtc(data) + horaMs;
  const primeira = alvo - deslocamento(alvo, fuso);
  return new Date(alvo - deslocamento(primeira, fuso));
}

function agoraLocal(agora: Date, fuso: string): { data: string; horaMs: number } {
  const local = agora.getTime() + deslocamento(agora.getTime(), fuso);
  const data = comoData(local);
  return { data, horaMs: local - comoUtc(data) };
}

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
// Dois formatos: o texto da opção (hoje) e o id dela (`op-1`..., PR 54). Os ids seguem a ordem das opções no catálogo.

const normalizar = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const PERIODO_DA_OPCAO: Readonly<Record<string, NomePeriodo>> = {
  ontem: 'ontem',
  'op 1': 'ontem',
  'ultimos 7 dias': 'ultimos_7_dias',
  'op 2': 'ultimos_7_dias',
  'mes atual': 'mes_atual',
  'op 3': 'mes_atual',
};

export function periodoDaResposta(valor: unknown): NomePeriodo | null {
  return typeof valor === 'string' ? (PERIODO_DA_OPCAO[normalizar(valor)] ?? null) : null;
}

export function compararDaResposta(valor: unknown): boolean {
  return valor === true || (typeof valor === 'string' && normalizar(valor) === 'sim');
}

const MAXIMO_NAO_ENCONTRADOS = 5;
const MAXIMO_NOME = 60;

/**
 * "Quais agentes de IA entram?": texto livre com nomes (hoje) ou lista de ids. `ids: null` = todos. Nome que não existe volta em
 * `naoEncontrados`; se nenhum existir, `ids` fica vazio (nunca cai para "todos" em silêncio).
 */
export function agentesDaResposta(valor: unknown, agentes: ReadonlyArray<{ id: string; nome: string }>): { ids: ReadonlySet<string> | null; naoEncontrados: string[] } {
  const textos = (Array.isArray(valor) ? valor : [valor]).filter((v): v is string => typeof v === 'string');
  const partes = textos.flatMap((t) => t.split(/[,;/\n]+/)).map((t) => t.trim()).filter((t) => normalizar(t) !== '');
  if (partes.length === 0 || partes.some((p) => /^tod[oa]s?( os agentes)?$/.test(normalizar(p)))) return { ids: null, naoEncontrados: [] };

  const achar = (parte: string) => agentes.filter((a) => a.id === parte.toLowerCase() || normalizar(a.nome) === normalizar(parte)).map((a) => a.id);
  const ids = new Set<string>();
  const naoEncontrados: string[] = [];
  for (const parte of partes) {
    // O nome inteiro primeiro ("Compra e Venda"); só depois "Recepção e Vendas" como dois nomes.
    const inteiro = achar(parte);
    const pedacos = inteiro.length > 0 ? [parte] : parte.split(/\s+e\s+/i);
    for (const pedaco of pedacos) {
      const achados = achar(pedaco);
      achados.forEach((id) => ids.add(id));
      if (achados.length === 0) naoEncontrados.push(pedaco.trim().slice(0, MAXIMO_NOME));
    }
  }
  return { ids, naoEncontrados: naoEncontrados.slice(0, MAXIMO_NAO_ENCONTRADOS) };
}
