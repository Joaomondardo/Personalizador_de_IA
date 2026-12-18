'use client';

import { useEffect, useState } from 'react';

/** Acompanha uma media query. Comeca falso no servidor e na primeira pintura, e se corrige logo no primeiro efeito. */
export function useMedia(consulta: string): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const atualizar = () => setOk(m.matches);
    atualizar();
    m.addEventListener('change', atualizar);
    return () => m.removeEventListener('change', atualizar);
  }, [consulta]);
  return ok;
}

/**
 * Acompanha a largura da area de conteudo (`#conteudo`, ao lado da barra lateral), nao da janela.
 * Use junto com `@container conteudo (min-width: ...)` no CSS, com o mesmo limite em px.
 * Comeca falso no servidor e na primeira pintura, como `useMedia`.
 */
export function useLarguraConteudo(minimoPx: number): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const alvo = document.getElementById('conteudo');
    if (!alvo || typeof ResizeObserver === 'undefined') {
      const m = window.matchMedia(`(min-width: ${minimoPx}px)`);
      const atualizar = () => setOk(m.matches);
      atualizar();
      m.addEventListener('change', atualizar);
      return () => m.removeEventListener('change', atualizar);
    }
    const atualizar = () => setOk(alvo.clientWidth >= minimoPx);
    atualizar();
    const obs = new ResizeObserver(atualizar);
    obs.observe(alvo);
    return () => obs.disconnect();
  }, [minimoPx]);
  return ok;
}
