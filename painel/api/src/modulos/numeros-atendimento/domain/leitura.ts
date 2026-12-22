import type { LinhaAgora } from './agregacao';

// O que os Gestores recebem dos números já copiados (especificação, seções 2, 6 e 7). Textos [PROPOSTA]: ainda sem o aceite do João.

export interface PeriodoPedido {
  nome: string;
  /** Primeiro e último dia, inclusive (AAAA-MM-DD, no fuso da empresa). */
  inicio: string;
  fim: string;
  emAndamento: boolean;
}

export interface PedidoNumeros {
  periodo: PeriodoPedido;
  /** `null` = sem comparação. */
  anterior: PeriodoPedido | null;
  /** Resposta crua de "Quais equipes acompanhar?": texto com nomes ou lista de ids. */
  equipes: unknown;
  porAtendente: boolean;
  agora?: Date;
}

/** Linha do período já somada por dia. */
export interface LinhaPeriodo {
  equipeId: string;
  atendenteId: string;
  canalId: string;
  origem: string;
  tipo: string;
  recebidos: number;
  concluidos: number;
  concluidosSoRobo: number;
  somaTempoAtendimentoS: number;
  qtdTempoAtendimento: number;
  somaPrimeiraRespostaS: number;
  qtdPrimeiraResposta: number;
}

export interface NumerosDoPeriodo {
  recebidos: number;
  concluidos: number;
  concluidos_so_robo: number;
  /** `null` = nenhum atendimento medido. */
  tempo_medio_atendimento_s: number | null;
  medidos_tempo_atendimento: number;
  tempo_medio_primeira_resposta_s: number | null;
  medidos_primeira_resposta: number;
}

export interface NumerosDeAgora {
  abertos: number;
  esperando: number;
  parados: number;
  nao_lidas: number;
}

type Grupo<T> = { nome: string } & T;
interface Grupos<T> {
  por_equipe?: Grupo<T>[];
  por_canal?: Grupo<T>[];
  por_atendente?: Grupo<T>[];
  por_origem?: Grupo<T>[];
  por_tipo?: Grupo<T>[];
  /** Alguma lista passou do limite de linhas. O total conta todos. */
  listas_cortadas?: true;
}

export type AgoraLido = { coletado_em: string; total: NumerosDeAgora | null } & Grupos<NumerosDeAgora>;
export type PeriodoLido = {
  nome: string;
  inicio: string;
  fim: string;
  em_andamento: boolean;
  coletado_em: string;
  /** Primeiro dia com números guardados, quando o período começa antes dele. */
  dados_desde?: string;
  total: NumerosDoPeriodo | null;
} & Grupos<NumerosDoPeriodo>;

export type DadosNumeros =
  | { situacao: 'sem_coleta'; avisos: string[] }
  | {
      situacao: 'ok';
      fuso: string;
      desatualizado?: true;
      demonstracao?: true;
      avisos: string[];
      agora: AgoraLido | null;
      periodo: PeriodoLido | null;
      periodo_anterior?: PeriodoLido;
      equipes_nao_encontradas?: string[];
      indisponiveis: { indicadores: readonly string[]; resposta: string };
    };

/** O que o Uppchannel não entrega de forma confiável (sondagem de 21/12). */
export const INDISPONIVEIS = {
  indicadores: ['tempo de espera', 'nota de satisfação (CSAT)', 'janela perto de fechar', 'transferências entre pessoas', 'reaberturas', 'abandonos'],
  resposta: 'O Uppchannel não entrega {indicador}, então não consigo informar.',
} as const;

const dataBr = (dia: string): string => dia.split('-').reverse().join('/');

export const AVISOS = {
  semColeta: (minutos: number) => `Ainda não tenho os números do atendimento. A primeira leitura acontece em até ${minutos} minutos depois de a habilidade ser ligada.`,
  conexao: 'A conexão com o Uppchannel precisa ser revista pela empresa.',
  desatualizado: (dia: string, hora: string) => `Estes números são de ${dataBr(dia)} às ${hora} e podem estar desatualizados.`,
  semFoto: 'Ainda não terminei de ler os atendimentos abertos, então não sei como está agora.',
  semRecentes: 'Ainda não terminei de ler os atendimentos do período, então não tenho esses números.',
  desde: (dia: string) => `Tenho números a partir de ${dataBr(dia)}.`,
  lendo: (de: string, ate: string) => `Ainda estou lendo os atendimentos de ${dataBr(de)} a ${dataBr(ate)}: os números desses dias podem estar incompletos.`,
  comparacaoEmAndamento: 'O período atual ainda não terminou e o anterior está com os dias inteiros: uma queda pode ser só o tempo que falta.',
  semNomes: 'Não consegui ler agora os nomes das equipes, dos atendentes ou dos canais.',
} as const;

/** Só a lista ativa tem nome: quem saiu dela aparece junto, sem id. */
export const SEM_NOME = {
  equipe: { ausente: 'sem equipe', naoListado: 'equipe não listada' },
  atendente: { ausente: 'sem atendente', naoListado: 'atendente não listado' },
  canal: { ausente: 'sem canal', naoListado: 'canal não listado' },
} as const;

const MAXIMO_LINHAS = 30;

/** Função que dá o nome de um id. Vazio = o atendimento não tem equipe, atendente ou canal. */
export type NomeDe = (id: string) => string;
export function nomeador(tipo: keyof typeof SEM_NOME, itens: ReadonlyArray<{ id: string; nome: string }>): NomeDe {
  const nomes = new Map(itens.map((i) => [i.id, i.nome]));
  return (id) => (id === '' ? SEM_NOME[tipo].ausente : (nomes.get(id) ?? SEM_NOME[tipo].naoListado));
}

export interface Nomes {
  equipe: NomeDe;
  canal: NomeDe;
  /** `null` = a empresa não quer números por atendente. */
  atendente: NomeDe | null;
}

const soma = <T>(linhas: readonly T[], campo: (l: T) => number): number => linhas.reduce((t, l) => t + campo(l), 0);
const media = (total: number, quantidade: number): number | null => (quantidade > 0 ? Math.round(total / quantidade) : null);

function somarPeriodo(l: readonly LinhaPeriodo[]): NumerosDoPeriodo {
  const [atendimento, resposta] = [soma(l, (x) => x.qtdTempoAtendimento), soma(l, (x) => x.qtdPrimeiraResposta)];
  return {
    recebidos: soma(l, (x) => x.recebidos),
    concluidos: soma(l, (x) => x.concluidos),
    concluidos_so_robo: soma(l, (x) => x.concluidosSoRobo),
    tempo_medio_atendimento_s: media(soma(l, (x) => x.somaTempoAtendimentoS), atendimento),
    medidos_tempo_atendimento: atendimento,
    tempo_medio_primeira_resposta_s: media(soma(l, (x) => x.somaPrimeiraRespostaS), resposta),
    medidos_primeira_resposta: resposta,
  };
}
const somarAgora = (l: readonly LinhaAgora[]): NumerosDeAgora => ({
  abertos: soma(l, (x) => x.abertos),
  esperando: soma(l, (x) => x.esperando),
  parados: soma(l, (x) => x.parados),
  nao_lidas: soma(l, (x) => x.naoLidas),
});

/** Junta por NOME: os ids sem nome viram uma linha só, e nenhum id sai daqui. */
function agrupar<L, N>(linhas: readonly L[], nomeDe: (l: L) => string, somar: (l: readonly L[]) => N): Grupo<N>[] {
  const grupos = new Map<string, L[]>();
  for (const l of linhas) grupos.set(nomeDe(l), [...(grupos.get(nomeDe(l)) ?? []), l]);
  return [...grupos].map(([nome, l]) => ({ nome, ...somar(l) }));
}

const alfabetica = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');
const SEM_NOME_DE_ATENDENTE: readonly string[] = Object.values(SEM_NOME.atendente);
/** Atendentes em ordem alfabética, nunca do maior para o menor: não é ranking. */
const atendentesEmOrdem = (a: { nome: string }, b: { nome: string }) =>
  Number(SEM_NOME_DE_ATENDENTE.includes(a.nome)) - Number(SEM_NOME_DE_ATENDENTE.includes(b.nome)) || alfabetica(a, b);

function montarGrupos<L extends LinhaAgora | LinhaPeriodo, N>(linhas: readonly L[], nomes: Nomes, somar: (l: readonly L[]) => N, tamanho: (n: N) => number): Grupos<N> {
  let cortou = false;
  const lista = (nomeDe: (l: L) => string, ordem: (a: Grupo<N>, b: Grupo<N>) => number = (a, b) => tamanho(b) - tamanho(a) || alfabetica(a, b)) => {
    const todos = agrupar(linhas, nomeDe, somar).sort(ordem);
    cortou ||= todos.length > MAXIMO_LINHAS;
    return todos.slice(0, MAXIMO_LINHAS);
  };
  // Origem e tipo só aparecem quando há mais de um: com um só, a linha repetiria o total.
  const seVariar = (campo: 'origem' | 'tipo') => {
    const l = lista((x) => (x as LinhaPeriodo)[campo] || 'não informado');
    return l.length > 1 ? l : null;
  };
  const ehPeriodo = linhas.length > 0 && 'origem' in linhas[0]!;
  const [origem, tipo] = ehPeriodo ? [seVariar('origem'), seVariar('tipo')] : [null, null];
  const { atendente } = nomes;
  return {
    por_equipe: lista((l) => nomes.equipe(l.equipeId)),
    por_canal: lista((l) => nomes.canal(l.canalId)),
    ...(atendente ? { por_atendente: lista((l) => atendente(l.atendenteId), atendentesEmOrdem) } : {}),
    ...(origem ? { por_origem: origem } : {}),
    ...(tipo ? { por_tipo: tipo } : {}),
    ...(cortou ? { listas_cortadas: true as const } : {}),
  };
}

export const numerosDoPeriodo = (l: readonly LinhaPeriodo[], nomes: Nomes) => ({ total: somarPeriodo(l), ...montarGrupos(l, nomes, somarPeriodo, (n) => n.recebidos) });
export const numerosDeAgora = (l: readonly LinhaAgora[], nomes: Nomes) => ({ total: somarAgora(l), ...montarGrupos(l, nomes, somarAgora, (n) => n.abertos) });
