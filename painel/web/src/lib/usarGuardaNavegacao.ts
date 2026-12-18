'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

/**
 * Guarda de alteracoes nao salvas. O App Router nao tem evento de troca de rota, entao, enquanto `ativo`:
 * - clique em link interno (`a[href]`) e interceptado e abre a confirmacao (`pendente` traz o destino);
 * - fechar ou recarregar a aba dispara o aviso do navegador (`beforeunload`).
 * Limite conhecido: o botao Voltar do navegador nao e interceptavel; nesse caso so o aviso de fechar a aba vale.
 */
export function useGuardaNavegacao(ativo: boolean) {
  const router = useRouter();
  const [pendente, setPendente] = useState<string | null>(null);

  useEffect(() => {
    if (!ativo) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const clique = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const alvo = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(alvo instanceof HTMLAnchorElement)) return;
      if (alvo.target && alvo.target !== '_self') return;
      if (alvo.hasAttribute('download')) return;
      const url = new URL(alvo.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setPendente(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener('beforeunload', aviso);
    document.addEventListener('click', clique, true);
    return () => {
      window.removeEventListener('beforeunload', aviso);
      document.removeEventListener('click', clique, true);
    };
  }, [ativo]);

  const cancelar = useCallback(() => setPendente(null), []);
  const confirmar = useCallback(() => {
    const destino = pendente;
    setPendente(null);
    // Sem o ouvinte de clique ativo nesta navegacao: ele ja foi consumido pelo clique original.
    if (destino) router.push(destino);
  }, [pendente, router]);

  return { pendente, confirmar, cancelar };
}
