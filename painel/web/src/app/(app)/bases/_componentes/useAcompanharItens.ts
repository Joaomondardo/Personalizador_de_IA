'use client';

import { useEffect, useRef } from 'react';
import type { ItemBase } from '../../../_api/bases';

const INTERVALO_MS = 5_000;
const INTERVALO_LONGO_MS = 30_000;
/** Depois disto sem nenhum item mudar, a consulta fica mais espaçada. */
const FASE_RAPIDA_MS = 120_000;

/**
 * Pergunta de novo ao servidor enquanto há item "Processando" (DEV-361, 8.3): a Upp não recebe os eventos em tempo real da empresa.
 * Para sozinho quando nenhum item processa; com a aba do navegador escondida, faz uma pausa e consulta ao voltar.
 * `consultar` decide se já há uma consulta em andamento: chamá-lo de novo não pode cancelar a anterior, senão uma rede lenta nunca termina.
 */
export function useAcompanharItens(ligado: boolean, itens: ReadonlyArray<Pick<ItemBase, 'id' | 'status'>> | undefined, consultar: () => void): void {
  const consultarRef = useRef(consultar);
  consultarRef.current = consultar;
  const processando = ligado ? (itens ?? []).filter((i) => i.status === 'PROCESSANDO').map((i) => i.id).sort().join() : '';

  useEffect(() => {
    if (!processando) return;
    const inicio = Date.now();
    let espera: number | undefined;
    const agendar = () => {
      window.clearTimeout(espera);
      if (document.visibilityState === 'hidden') return;
      espera = window.setTimeout(() => {
        consultarRef.current();
        agendar();
      }, Date.now() - inicio < FASE_RAPIDA_MS ? INTERVALO_MS : INTERVALO_LONGO_MS);
    };
    const aoMudarVisibilidade = () => {
      if (document.visibilityState !== 'hidden') consultarRef.current();
      agendar();
    };
    agendar();
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => {
      window.clearTimeout(espera);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [processando]);
}
