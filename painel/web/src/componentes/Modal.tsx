'use client';

import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Botao } from './Botao';
import { Icone } from './Icone';
import { useSobreposicao } from './foco';
import { cx } from './util';

export interface PropsModal {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: string;
  tamanho?: 'sm' | 'md' | 'lg' | 'xl';
  /** Rodape: acoes alinhadas a direita, secundaria antes da primaria. Acao unica = so a primaria. */
  rodape?: ReactNode;
  /** Impede fechar com Escape, X e clique fora (ex.: enquanto salva). */
  bloqueado?: boolean;
  children?: ReactNode;
}

/**
 * Modal para criar, configurar e confirmar. Nao use para "refinar a lista que esta na tela" (popover) nem
 * para detalhe e edicao (Gaveta). Escape e X fecham; clique no veu NAO fecha (evita perder formulario).
 */
export function Modal({ aberto, aoFechar, titulo, descricao, tamanho = 'sm', rodape, bloqueado, children }: PropsModal) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  useSobreposicao(aberto, () => !bloqueado && aoFechar(), raiz);
  if (!aberto || typeof document === 'undefined') return null;
  return createPortal(
    <div className="u-overlay">
      <div ref={raiz} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={descricao ? `${id}-d` : undefined} tabIndex={-1} className={cx('u-modal', tamanho !== 'sm' && `u-modal--${tamanho}`)}>
        <div className="u-modal__head">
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
          <button type="button" className="u-modal__x" onClick={aoFechar} disabled={bloqueado} aria-label="Fechar">
            <Icone nome="x" />
          </button>
        </div>
        <div className="u-modal__body">{children}</div>
        {rodape && <div className="u-modal__foot">{rodape}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface PropsModalConfirmacao {
  aberto: boolean;
  aoFechar: () => void;
  aoConfirmar: () => void;
  titulo: string;
  /** O que acontece e se da para desfazer. */
  descricao: ReactNode;
  rotuloConfirmar?: string;
  rotuloCancelar?: string;
  /** Padrao true: acao irreversivel usa botao destrutivo solido. */
  destrutivo?: boolean;
  carregando?: boolean;
  /** Mantem o botao de confirmar desligado (ex.: enquanto a tela ainda busca o que a acao afeta). */
  confirmarDesabilitado?: boolean;
  erro?: string | null;
}

/** Confirmacao antes de acao irreversivel. O foco inicial vai para Cancelar (acao segura). */
export function ModalConfirmacao({ aberto, aoFechar, aoConfirmar, titulo, descricao, rotuloConfirmar = 'Excluir', rotuloCancelar = 'Cancelar', destrutivo = true, carregando, confirmarDesabilitado, erro }: PropsModalConfirmacao) {
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={titulo}
      bloqueado={carregando}
      rodape={
        <>
          <Botao variante="secondary" onClick={aoFechar} disabled={carregando} data-foco-inicial>
            {rotuloCancelar}
          </Botao>
          <Botao variante={destrutivo ? 'destructive' : 'primary'} onClick={aoConfirmar} carregando={carregando} disabled={confirmarDesabilitado}>
            {rotuloConfirmar}
          </Botao>
        </>
      }
    >
      <div className="u-stack">
        <div>{descricao}</div>
        {erro && (
          <p className="u-error" role="alert">
            <Icone nome="erro" />
            <span>{erro}</span>
          </p>
        )}
      </div>
    </Modal>
  );
}
