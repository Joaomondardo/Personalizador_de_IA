'use client';

import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icone } from './Icone';
import { useSobreposicao } from './foco';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: string;
  /** Acoes no cabecalho (modo leitura: Editar etc.). */
  acoes?: ReactNode;
  /** Rodape do modo edicao: Cancelar / Salvar, a direita. */
  rodape?: ReactNode;
  bloqueado?: boolean;
  children?: ReactNode;
}

/** Drawer de 470px para detalhe (leitura) e edicao. E o padrao dominante para detalhe de item. */
export function Gaveta({ aberto, aoFechar, titulo, descricao, acoes, rodape, bloqueado, children }: Props) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  useSobreposicao(aberto, () => !bloqueado && aoFechar(), raiz);
  if (!aberto || typeof document === 'undefined') return null;
  return createPortal(
    <div className="u-overlay u-overlay--gaveta">
      <div ref={raiz} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={descricao ? `${id}-d` : undefined} tabIndex={-1} className="u-drawer">
        <div className="u-drawer__head">
          <div style={{ minWidth: 0 }}>
            <h2 id={`${id}-t`} className="u-modal__titulo">
              {titulo}
            </h2>
            {descricao && (
              <p id={`${id}-d`} className="u-modal__desc">
                {descricao}
              </p>
            )}
          </div>
          <div className="u-row">
            {acoes}
            <button type="button" className="u-modal__x" onClick={aoFechar} disabled={bloqueado} aria-label="Fechar">
              <Icone nome="x" />
            </button>
          </div>
        </div>
        <div className="u-drawer__body">{children}</div>
        {rodape && <div className="u-drawer__foot">{rodape}</div>}
      </div>
    </div>,
    document.body,
  );
}
