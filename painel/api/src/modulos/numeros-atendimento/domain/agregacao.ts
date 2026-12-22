import { agoraLocal } from '../../../compartilhado/domain/calendario';
import type { HorarioEmpresa } from '../../../compartilhado/domain/horario-empresa';
import type { DefinicaoSoRobo } from './configuracao';
import { minutosDeFuncionamento } from './horario-funcionamento';

// Contas dos números do atendimento (especificação, seções 2 e 6). Só números agregados: o id do atendimento não sai daqui.

export const STATUS_CONCLUIDO = 'COMPLETED';
export const STATUS_ESPERANDO = 'PENDING';
/** Valor que a API mandou e o painel não conhece: conta aqui e gera aviso no log. */
export const OUTROS = 'outros';
const TIPOS_CONHECIDOS: readonly string[] = ['INDIVIDUAL'];
const ORIGENS_CONHECIDAS: readonly string[] = ['Contato', 'Empresa'];

/** O que se usa de cada atendimento lido do canal. O id só evita contar duas vezes na mesma coleta. */
export interface Atendimento {
  id: string;
  status: string;
  tipo: string | null;
  origem: string | null;
  equipeId: string | null;
  atendenteId: string | null;
  canalId: string | null;
  comRobo: boolean;
  criadoEm: Date;
  inicioEm: Date | null;
  fimEm: Date | null;
  primeiraRespostaEm: Date | null;
  ultimaInteracaoEm: Date | null;
  naoLidas: number;
}

/** Vazio = o atendimento não tem equipe, atendente ou canal. */
interface Grupo {
  equipeId: string;
  atendenteId: string;
  canalId: string;
}

export interface LinhaDiaria extends Grupo {
  /** AAAA-MM-DD, no fuso da empresa. Dia do fato: criação para os recebidos, fim para os concluídos. */
  dia: string;
  /**
   * Dia em que os atendimentos da linha foram criados. A leitura é por data de criação, então regravar um dia de criação inteiro nunca apaga a
   * conclusão de um atendimento criado antes da janela lida.
   */
  criadoDia: string;
  origem: string;
  tipo: string;
  recebidos: number;
  recebidosStatusOutros: number;
  concluidos: number;
  concluidosSoRobo: number;
  somaTempoAtendimentoS: number;
  qtdTempoAtendimento: number;
  somaPrimeiraRespostaS: number;
  qtdPrimeiraResposta: number;
}

export interface LinhaAgora extends Grupo {
  abertos: number;
  esperando: number;
  parados: number;
  naoLidas: number;
}

const conhecido = (valor: string | null, lista: readonly string[]): string => (valor === null ? '' : lista.includes(valor) ? valor : OUTROS);
const grupoDe = (a: Atendimento): Grupo => ({ equipeId: a.equipeId ?? '', atendenteId: a.atendenteId ?? '', canalId: a.canalId ?? '' });

/** Segundos entre dois instantes; `null` quando falta um deles ou a ordem não faz sentido. */
function segundos(de: Date | null, ate: Date | null): number | null {
  if (!de || !ate || ate < de) return null;
  return Math.round((ate.getTime() - de.getTime()) / 1000);
}

export const diaLocal = (instante: Date, fuso: string): string => agoraLocal(instante, fuso).data;

export function agregarPorDia(atendimentos: readonly Atendimento[], soRobo: DefinicaoSoRobo, fuso: string, statusAbertos: readonly string[]): LinhaDiaria[] {
  const linhas = new Map<string, LinhaDiaria>();
  const linhaDe = (a: Atendimento, criadoDia: string, dia: string): LinhaDiaria => {
    const base = { dia, criadoDia, ...grupoDe(a), origem: conhecido(a.origem, ORIGENS_CONHECIDAS), tipo: conhecido(a.tipo, TIPOS_CONHECIDOS) };
    const chave = JSON.stringify(Object.values(base));
    const linha = linhas.get(chave) ?? {
      ...base, recebidos: 0, recebidosStatusOutros: 0, concluidos: 0, concluidosSoRobo: 0, somaTempoAtendimentoS: 0, qtdTempoAtendimento: 0, somaPrimeiraRespostaS: 0, qtdPrimeiraResposta: 0,
    };
    linhas.set(chave, linha);
    return linha;
  };

  for (const a of atendimentos) {
    const criadoDia = diaLocal(a.criadoEm, fuso);
    const recebido = linhaDe(a, criadoDia, criadoDia);
    recebido.recebidos += 1;
    if (a.status !== STATUS_CONCLUIDO && !statusAbertos.includes(a.status)) recebido.recebidosStatusOutros += 1;
    const resposta = segundos(a.criadoEm, a.primeiraRespostaEm);
    if (resposta !== null) {
      recebido.somaPrimeiraRespostaS += resposta;
      recebido.qtdPrimeiraResposta += 1;
    }
    if (a.status !== STATUS_CONCLUIDO || !a.fimEm) continue;
    const concluido = linhaDe(a, criadoDia, diaLocal(a.fimEm, fuso));
    concluido.concluidos += 1;
    if (a.atendenteId === null && (a.comRobo || soRobo === 'sem_atendente')) concluido.concluidosSoRobo += 1;
    const duracao = segundos(a.inicioEm, a.fimEm);
    if (duracao !== null) {
      concluido.somaTempoAtendimentoS += duracao;
      concluido.qtdTempoAtendimento += 1;
    }
  }
  return [...linhas.values()];
}

export function fotoDosAbertos(abertos: readonly Atendimento[], o: { paradoMinutos: number; agora: Date; horario: HorarioEmpresa | null; fuso: string }): LinhaAgora[] {
  const linhas = new Map<string, LinhaAgora>();
  for (const a of abertos) {
    const grupo = grupoDe(a);
    const chave = JSON.stringify(Object.values(grupo));
    const linha = linhas.get(chave) ?? { ...grupo, abertos: 0, esperando: 0, parados: 0, naoLidas: 0 };
    linhas.set(chave, linha);
    linha.abertos += 1;
    if (a.status === STATUS_ESPERANDO && a.atendenteId === null) linha.esperando += 1;
    if (a.ultimaInteracaoEm && minutosDeFuncionamento(a.ultimaInteracaoEm, o.agora, o.horario, o.fuso) > o.paradoMinutos) linha.parados += 1;
    linha.naoLidas += a.naoLidas;
  }
  return [...linhas.values()];
}

/** Para o log: `campo=valor` do que não é conhecido. Valor que não parece código não é escrito, para nunca levar dado de contato. */
export function valoresDesconhecidos(atendimentos: readonly Atendimento[], statusAbertos: readonly string[]): string[] {
  const achados = new Set<string>();
  const conferir = (campo: string, valor: string | null, lista: readonly string[]) => {
    if (valor === null || lista.includes(valor)) return;
    achados.add(`${campo}=${/^[A-Za-z_]{1,40}$/.test(valor) ? valor : '(fora do formato)'}`);
  };
  for (const a of atendimentos) {
    conferir('status', a.status, [STATUS_CONCLUIDO, ...statusAbertos]);
    conferir('tipo', a.tipo, TIPOS_CONHECIDOS);
    conferir('origem', a.origem, ORIGENS_CONHECIDAS);
  }
  return [...achados].sort().slice(0, 20);
}
