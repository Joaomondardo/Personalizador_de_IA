import type { HorarioEmpresa } from '../../../compartilhado/domain/horario-empresa';
import { diaLocal, minutosAbertos } from './calendario';

/** O que a conta usa de um atendimento lido. Sem contato, telefone nem texto. */
export interface AtendimentoLido {
  id: string;
  status: string;
  criadoEm: Date;
  iniciadoEm: Date | null;
  terminadoEm: Date | null;
  primeiraRespostaEm: Date | null;
  ultimaInteracaoEm: Date | null;
  atualizadoEm: Date | null;
  equipeId: string;
  atendenteId: string;
  canalId: string;
  temRobo: boolean;
  origem: string;
  tipo: string;
  naoLidas: number;
}

export const STATUS_ABERTOS = ['PENDING', 'IN_PROGRESS', 'STARTED'] as const;
const STATUS_ESPERANDO = 'PENDING';
const STATUS_CONHECIDOS: ReadonlySet<string> = new Set([...STATUS_ABERTOS, 'COMPLETED']);

export interface LinhaDia {
  dia: string;
  /** Dia em que o atendimento foi criado: a leitura troca as linhas por ele (migração 0021). */
  diaCriacao: string;
  equipeId: string;
  atendenteId: string;
  canalId: string;
  origem: string;
  tipo: string;
  recebidos: number;
  concluidos: number;
  concluidosSoRobo: number;
  outros: number;
  somaTempoAtendimentoS: number;
  qtdTempoAtendimento: number;
  somaPrimeiraRespostaS: number;
  qtdPrimeiraResposta: number;
}

export interface LinhaFoto {
  equipeId: string;
  atendenteId: string;
  canalId: string;
  abertos: number;
  esperando: number;
  parados: number;
  naoLidas: number;
}

/** Junta linhas da mesma combinação: campo de texto é chave, campo de número soma. A ordem dos campos não conta: o `jsonb` a troca. */
export function juntar<L extends LinhaDia | LinhaFoto>(linhas: readonly L[]): L[] {
  const por = new Map<string, L>();
  for (const linha of linhas) {
    const chave = JSON.stringify(Object.entries(linha).filter(([, v]) => typeof v === 'string').sort(([a], [b]) => (a < b ? -1 : 1)));
    const atual = por.get(chave);
    if (!atual) {
      por.set(chave, { ...linha });
      continue;
    }
    const soma = atual as unknown as Record<string, unknown>;
    for (const [campo, valor] of Object.entries(linha)) if (typeof valor === 'number') soma[campo] = (soma[campo] as number) + valor;
  }
  return [...por.values()];
}

/** Segundos inteiros de `de` a `ate`; nulo se faltar uma ponta ou se a diferença for negativa (não é medida). */
function segundos(de: Date | null, ate: Date | null): number | null {
  if (!de || !ate || ate < de) return null;
  return Math.round((ate.getTime() - de.getTime()) / 1000);
}

/** Só nome de enum vai a log; qualquer outro texto poderia trazer dado de contato. */
const nomeParaLog = (status: string) => (/^[A-Z][A-Z_]{0,39}$/.test(status) ? status : '(fora do formato)');

export function agregarPorDia(atendimentos: readonly AtendimentoLido[], fuso: string): { linhas: LinhaDia[]; desconhecidos: Map<string, number> } {
  const linhas: LinhaDia[] = [];
  const desconhecidos = new Map<string, number>();
  for (const a of atendimentos) {
    const diaCriacao = diaLocal(a.criadoEm, fuso);
    if (!STATUS_CONHECIDOS.has(a.status)) desconhecidos.set(nomeParaLog(a.status), (desconhecidos.get(nomeParaLog(a.status)) ?? 0) + 1);
    const base = { diaCriacao, equipeId: a.equipeId, atendenteId: a.atendenteId, canalId: a.canalId, origem: a.origem, tipo: a.tipo };
    const resposta = segundos(a.criadoEm, a.primeiraRespostaEm);
    linhas.push({
      dia: diaCriacao,
      ...base,
      ...ZERADO,
      recebidos: 1,
      outros: a.terminadoEm === null && !STATUS_CONHECIDOS.has(a.status) ? 1 : 0,
      somaPrimeiraRespostaS: resposta ?? 0,
      qtdPrimeiraResposta: resposta === null ? 0 : 1,
    });
    if (!a.terminadoEm) continue;
    const duracao = segundos(a.iniciadoEm, a.terminadoEm);
    const diaFim = diaLocal(a.terminadoEm, fuso);
    linhas.push({
      // Fim antes da criação é erro do dado: conta no dia da criação.
      dia: diaFim < diaCriacao ? diaCriacao : diaFim,
      ...base,
      ...ZERADO,
      concluidos: 1,
      concluidosSoRobo: a.temRobo && a.atendenteId === '' ? 1 : 0,
      somaTempoAtendimentoS: duracao ?? 0,
      qtdTempoAtendimento: duracao === null ? 0 : 1,
    });
  }
  return { linhas: juntar(linhas), desconhecidos };
}

const ZERADO = { recebidos: 0, concluidos: 0, concluidosSoRobo: 0, outros: 0, somaTempoAtendimentoS: 0, qtdTempoAtendimento: 0, somaPrimeiraRespostaS: 0, qtdPrimeiraResposta: 0 };

export interface ContextoDaFoto {
  agora: Date;
  horario: HorarioEmpresa | null;
  fuso: string;
  paradoMinutos: number;
}

/** Só recebe atendimentos abertos. */
export function agregarFoto(abertos: readonly AtendimentoLido[], c: ContextoDaFoto): LinhaFoto[] {
  return juntar(
    abertos.map((a) => {
      const desde = a.ultimaInteracaoEm ?? a.atualizadoEm ?? a.criadoEm;
      return {
        equipeId: a.equipeId,
        atendenteId: a.atendenteId,
        canalId: a.canalId,
        abertos: 1,
        esperando: a.status === STATUS_ESPERANDO ? 1 : 0,
        parados: minutosAbertos(desde, c.agora, c.horario, c.fuso, c.paradoMinutos) > c.paradoMinutos ? 1 : 0,
        naoLidas: a.naoLidas,
      };
    }),
  );
}
