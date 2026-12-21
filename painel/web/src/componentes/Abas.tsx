'use client';

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface ItemAba<V extends string = string> {
  id: V;
  rotulo: ReactNode;
  contador?: number;
  desabilitada?: boolean;
}

interface Props<V extends string> {
  itens: ReadonlyArray<ItemAba<V>>;
  ativa: V;
  aoMudar: (id: V) => void;
  rotulo: string;
  variante?: 'linha' | 'pilula';
  /** Prefixo dos ids para ligar cada aba ao seu painel: `${prefixoId}-aba-${id}` e `${prefixoId}-painel-${id}`. */
  prefixoId?: string;
}

/** Abas de estado (tablist). Para navegacao por rota use links com aria-current="page" dentro de .u-pilltabs. */
export function Abas<V extends string>({ itens, ativa, aoMudar, rotulo, variante = 'linha', prefixoId }: Props<V>) {
  const uid = useId();
  const prefixo = prefixoId ?? uid;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function teclado(e: KeyboardEvent<HTMLDivElement>) {
    const habilitadas = itens.map((it, i) => (it.desabilitada ? -1 : i)).filter((i) => i >= 0);
    const atual = itens.findIndex((i) => i.id === ativa);
    const pos = habilitadas.indexOf(atual);
    let destino: number | undefined;
    if (e.key === 'ArrowRight') destino = habilitadas[(pos + 1) % habilitadas.length];
    else if (e.key === 'ArrowLeft') destino = habilitadas[(pos - 1 + habilitadas.length) % habilitadas.length];
    else if (e.key === 'Home') destino = habilitadas[0];
    else if (e.key === 'End') destino = habilitadas[habilitadas.length - 1];
    if (destino === undefined) return;
    e.preventDefault();
    aoMudar(itens[destino].id);
    refs.current[destino]?.focus();
  }

  return (
    <div role="tablist" aria-label={rotulo} aria-orientation="horizontal" className={variante === 'pilula' ? 'u-pilltabs' : 'u-tabs'} onKeyDown={teclado}>
      {itens.map((it, i) => (
        <button
          key={it.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          id={`${prefixo}-aba-${it.id}`}
          // Só a aba ativa aponta para o painel: os painéis das outras não existem na página, e `aria-controls` para id inexistente é inválido (axe).
          // E só quando quem usa passou `prefixoId` (prometendo o painel com esse id); sem ele não há painel nenhum.
          aria-controls={prefixoId && it.id === ativa ? `${prefixo}-painel-${it.id}` : undefined}
          aria-selected={it.id === ativa}
          tabIndex={it.id === ativa ? 0 : -1}
          disabled={it.desabilitada}
          onClick={() => aoMudar(it.id)}
        >
          {it.rotulo}
          {typeof it.contador === 'number' && <span className="u-counter-badge u-counter-badge--neutral">{it.contador}</span>}
        </button>
      ))}
    </div>
  );
}

export function AbasPilula<V extends string>(props: Omit<Props<V>, 'variante'>) {
  return <Abas {...props} variante="pilula" />;
}
