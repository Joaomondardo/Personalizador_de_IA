'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSessao } from '@/app/_sessao/ProvedorSessao';
import type { ErroApi } from './api';

export interface Carregamento<T> {
  dados: T | null;
  setDados: (f: T | null | ((atual: T | null) => T | null)) => void;
  /** Primeira carga (sem dados ainda). */
  carregando: boolean;
  /** Recarga com dados ja na tela. */
  recarregando: boolean;
  erro: ErroApi | Error | null;
  recarregar: () => void;
  /** Recarrega sem piscar nem mostrar estado de carregando (ex.: evento em tempo real). */
  recarregarSilencioso: () => void;
}

/**
 * Carrega dados com cancelamento da chamada anterior, estado de erro e recarga.
 * 401 abre o aviso de sessao expirada (tratarErro). Refaz a carga quando `deps` mudam.
 */
export function useCarregar<T>(buscar: (sinal: AbortSignal) => Promise<T>, deps: ReadonlyArray<unknown>): Carregamento<T> {
  const { tratarErro } = useSessao();
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarregando, setRecarregando] = useState(false);
  const [erro, setErro] = useState<ErroApi | Error | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const silencioso = useRef(false);
  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;
  const temDados = useRef(false);

  useEffect(() => {
    const ctl = new AbortController();
    const quieto = silencioso.current;
    silencioso.current = false;
    if (!quieto) {
      if (temDados.current) setRecarregando(true);
      else setCarregando(true);
    }
    buscarRef
      .current(ctl.signal)
      .then((r) => {
        // Resposta de uma chamada já cancelada (veio outra depois): não vale mais.
        if (ctl.signal.aborted) return;
        temDados.current = true;
        setDados(r);
        setErro(null);
      })
      .catch((e: unknown) => {
        if (ctl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return;
        if (tratarErro(e)) return;
        setErro(e as Error);
      })
      .finally(() => {
        if (ctl.signal.aborted) return;
        setCarregando(false);
        setRecarregando(false);
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tentativa, tratarErro]);

  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  const recarregarSilencioso = useCallback(() => {
    silencioso.current = true;
    setTentativa((n) => n + 1);
  }, []);

  return { dados, setDados, carregando, recarregando, erro, recarregar, recarregarSilencioso };
}

/** Valor com atraso (busca digitada). */
export function useAtrasado<T>(valor: T, ms = 300): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = window.setTimeout(() => setV(valor), ms);
    return () => window.clearTimeout(t);
  }, [valor, ms]);
  return v;
}
