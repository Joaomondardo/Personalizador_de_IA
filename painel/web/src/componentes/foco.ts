'use client';

import { useEffect, useRef, type RefObject } from 'react';

const FOCAVEIS = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  '[role="combobox"]:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focaveis(raiz: HTMLElement): HTMLElement[] {
  return Array.from(raiz.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

let travas = 0;
/** Pilha das sobreposicoes abertas: so a do topo responde a Tab e Escape (um Escape fecha uma so). */
const pilha: symbol[] = [];

/**
 * Sobreposicao modal: foco vai para dentro ao abrir, Tab circula dentro, Escape fecha, o foco volta ao
 * elemento que abriu e a rolagem da pagina fica travada. Implementado aqui para nao adicionar dependencia.
 */
export function useSobreposicao(aberto: boolean, aoFechar: () => void, raiz: RefObject<HTMLElement | null>) {
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    travas += 1;
    if (travas === 1) document.body.style.overflow = 'hidden';

    const ficha = Symbol('sobreposicao');
    pilha.push(ficha);

    const el = raiz.current;
    if (el) {
      const alvo = el.querySelector<HTMLElement>('[data-foco-inicial]') ?? focaveis(el).find((f) => !f.classList.contains('u-modal__x')) ?? focaveis(el)[0] ?? el;
      alvo.focus();
    }

    function tecla(e: KeyboardEvent) {
      const r = raiz.current;
      if (!r || pilha[pilha.length - 1] !== ficha) return;
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.stopPropagation();
        aoFecharRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const itens = focaveis(r);
      if (itens.length === 0) {
        e.preventDefault();
        r.focus();
        return;
      }
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      const ativo = document.activeElement as HTMLElement | null;
      if (!ativo || !r.contains(ativo)) {
        // Foco escapou (ex.: painel do Select em portal fechou): volta para dentro.
        e.preventDefault();
        (e.shiftKey ? ultimo : primeiro).focus();
      } else if (e.shiftKey && ativo === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && ativo === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      const pos = pilha.indexOf(ficha);
      if (pos >= 0) pilha.splice(pos, 1);
      travas -= 1;
      if (travas === 0) document.body.style.overflow = '';
      anterior?.focus?.();
    };
  }, [aberto, raiz]);
}
