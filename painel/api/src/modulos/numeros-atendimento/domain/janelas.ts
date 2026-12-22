import { agoraLocal, somarDias } from '../../../compartilhado/domain/calendario';

/** Recentes: criados nos últimos 7 dias, relidos a cada coleta (não há filtro confirmado por data de atualização). */
export const DIAS_RECENTES = 7;

export interface DiasDaColeta {
  hoje: string;
  inicioRecentes: string;
  /** Primeiro dia do mês anterior: o começo do que é relido uma vez por dia. */
  inicioReleitura: string;
}

export function diasDaColeta(agora: Date, fuso: string): DiasDaColeta {
  const { data: hoje } = agoraLocal(agora, fuso);
  const ultimoDoMesAnterior = somarDias(`${hoje.slice(0, 8)}01`, -1);
  return { hoje, inicioRecentes: somarDias(hoje, -DIAS_RECENTES), inicioReleitura: `${ultimoDoMesAnterior.slice(0, 8)}01` };
}
