'use client';

import { useId, type ReactNode } from 'react';

interface Props {
  marcado: boolean;
  aoMudar: (marcado: boolean) => void;
  rotulo: ReactNode;
  descricao?: ReactNode;
  desabilitado?: boolean;
  id?: string;
}

/** Liga/desliga (role="switch"). O rotulo descreve o que e ligado, nao o estado. */
export function Alternador({ marcado, aoMudar, rotulo, descricao, desabilitado, id }: Props) {
  const uid = useId();
  const botaoId = id ?? uid;
  return (
    <div className="u-toggle">
      <button
        type="button"
        id={botaoId}
        role="switch"
        aria-checked={marcado}
        aria-labelledby={`${botaoId}-rotulo`}
        aria-describedby={descricao ? `${botaoId}-desc` : undefined}
        className="u-toggle__trilho"
        disabled={desabilitado}
        onClick={() => aoMudar(!marcado)}
      />
      <label className="u-toggle__texto" id={`${botaoId}-rotulo`} htmlFor={botaoId}>
        {rotulo}
        {descricao && (
          <span id={`${botaoId}-desc`} className="u-toggle__desc">
            {descricao}
          </span>
        )}
      </label>
    </div>
  );
}
