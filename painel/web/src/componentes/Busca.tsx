'use client';

import type { InputHTMLAttributes } from 'react';
import { Icone } from './Icone';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  valor: string;
  aoMudar: (valor: string) => void;
  /** Rotulo acessivel (a busca nao tem rotulo visivel). */
  rotulo: string;
}

export function Busca({ valor, aoMudar, rotulo, placeholder = 'Buscar', ...resto }: Props) {
  return (
    <div className="u-search" role="search">
      <input {...resto} type="search" className="u-input" value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={placeholder} aria-label={rotulo} autoComplete="off" />
      {valor && (
        <button type="button" className="u-field__reveal u-search__limpar" onClick={() => aoMudar('')} aria-label="Limpar busca">
          <Icone nome="x" />
        </button>
      )}
      <span className="u-search__icone">
        <Icone nome="busca" />
      </span>
    </div>
  );
}
