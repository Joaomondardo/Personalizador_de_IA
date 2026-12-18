'use client';

import type { ReactNode } from 'react';
import { cx } from './util';

export interface OpcaoSegmentada<V extends string = string> {
  valor: V;
  rotulo: ReactNode;
  desabilitada?: boolean;
}

interface Props<V extends string> {
  opcoes: ReadonlyArray<OpcaoSegmentada<V>>;
  valor: V;
  aoMudar: (valor: V) => void;
  /** Rotulo do grupo para leitor de tela. Obrigatorio. */
  rotulo: string;
  /** `destaque`: opcao ativa em indigo solido (quando compete com outro controle na regiao). */
  variante?: 'padrao' | 'destaque';
  tamanho?: 'sm' | 'md';
}

/** 2 a 4 opcoes mutuamente exclusivas que cabem sem rolagem. Mais que isso: Abas ou Select. */
export function Segmentado<V extends string>({ opcoes, valor, aoMudar, rotulo, variante = 'padrao', tamanho = 'md' }: Props<V>) {
  return (
    <div role="group" aria-label={rotulo} className={cx('u-segmented', variante === 'destaque' && 'u-segmented--accent', tamanho === 'sm' && 'u-segmented--sm')}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={o.valor === valor} disabled={o.desabilitada} onClick={() => aoMudar(o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
