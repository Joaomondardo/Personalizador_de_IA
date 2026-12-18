import type { ReactNode } from 'react';
import { Icone } from './Icone';
import { cx } from './util';

interface Props {
  /** Parte em negrito ("Perfil:"). */
  rotulo?: string;
  children: ReactNode;
  /** Se informado, mostra o botao de remover. */
  aoRemover?: () => void;
  /** aria-label do botao de remover (ex.: "Remover filtro de perfil"). Obrigatorio com aoRemover. */
  rotuloRemover?: string;
}

/** Filtro aplicado (chip removivel). */
export function Chip({ rotulo, children, aoRemover, rotuloRemover }: Props) {
  return (
    <span className={cx('u-chip', !aoRemover && 'u-chip--sem-remover')}>
      <span className="u-break">
        {rotulo && <b>{rotulo} </b>}
        {children}
      </span>
      {aoRemover && (
        <button type="button" className="u-chip__clear" onClick={aoRemover} aria-label={rotuloRemover ?? 'Remover filtro'}>
          <Icone nome="x" />
        </button>
      )}
    </span>
  );
}
