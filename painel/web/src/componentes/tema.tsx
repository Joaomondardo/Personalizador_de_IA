'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Icone } from './Icone';
import { Segmentado } from './Segmentado';
import { cx } from './util';

export type PreferenciaTema = 'claro' | 'escuro' | 'sistema';
import { CHAVE_TEMA as CHAVE } from './tema-script';
const EVENTO = 'up-tema-mudou';

function ler(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === 'claro' || v === 'escuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

function resolver(p: PreferenciaTema): 'light' | 'dark' {
  if (p === 'escuro') return 'dark';
  if (p === 'claro') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function aplicar(p: PreferenciaTema) {
  document.documentElement.setAttribute('data-theme', resolver(p));
}

function assinar(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener('storage', aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener('storage', aviso);
  };
}

/** Unico ponto do frontend que escreve data-theme em runtime (alem do script do <head>). */
export function useTema() {
  const preferencia = useSyncExternalStore(assinar, ler, () => 'sistema' as PreferenciaTema);

  useEffect(() => {
    aplicar(preferencia);
    if (preferencia !== 'sistema') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const aoMudar = () => aplicar('sistema');
    mq.addEventListener('change', aoMudar);
    return () => mq.removeEventListener('change', aoMudar);
  }, [preferencia]);

  const definir = useCallback((p: PreferenciaTema) => {
    try {
      localStorage.setItem(CHAVE, p);
    } catch {
      // Armazenamento bloqueado: o tema vale so ate recarregar.
    }
    aplicar(p);
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return { preferencia, definir };
}

/** Monte uma vez no layout raiz para manter "Sistema" sincronizado com o sistema operacional. */
export function AplicaTema() {
  useTema();
  return null;
}

export function SeletorTema() {
  const { preferencia, definir } = useTema();
  return (
    <Segmentado<PreferenciaTema>
      rotulo="Tema"
      tamanho="sm"
      valor={preferencia}
      aoMudar={definir}
      opcoes={[
        { valor: 'claro', rotulo: 'Claro' },
        { valor: 'escuro', rotulo: 'Escuro' },
        { valor: 'sistema', rotulo: 'Sistema' },
      ]}
    />
  );
}

/**
 * Tema dentro do cartao da conta, no rodape da barra lateral: Claro | Escuro | Sistema, sempre visivel.
 * Barra aberta e gaveta: icone com o texto curto visivel embaixo (WCAG 2.5.3: o nome acessivel e o texto visivel). No trilho o CSS
 * deixa o texto so para leitor de tela e a dica vem de `data-rotulo`. `aria-pressed` segue a preferencia gravada, entao "Sistema"
 * nunca e trocado em silencio por Claro/Escuro.
 */
export function TemaCartao({ className }: { className?: string }) {
  const { preferencia, definir } = useTema();
  const opcoes = [
    { valor: 'claro', rotulo: 'Claro', icone: 'sol' },
    { valor: 'escuro', rotulo: 'Escuro', icone: 'lua' },
    { valor: 'sistema', rotulo: 'Sistema', icone: 'monitor' },
  ] as const;
  return (
    <div className={cx('u-conta-lateral__tema', className)} role="group" aria-label="Tema">
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={preferencia === o.valor} data-rotulo={o.rotulo} onClick={() => definir(o.valor)}>
          <Icone nome={o.icone} tamanho={16} />
          <span className="u-conta-lateral__tema-rotulo">{o.rotulo}</span>
        </button>
      ))}
    </div>
  );
}
