'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { Icone } from './Icone';
import { cx } from './util';

interface ContextoCampo {
  id: string;
  rotuloId: string;
  descricaoIds: string | undefined;
  invalido: boolean;
  obrigatorio: boolean;
}

const Contexto = createContext<ContextoCampo | null>(null);

/** Props de acessibilidade que o controle herda de um <Campo> ao redor (id, aria-describedby, aria-invalid). */
export function useCampo() {
  return useContext(Contexto);
}

export interface PropsCampo {
  rotulo: string;
  obrigatorio?: boolean;
  /** Marca "(opcional)" ao lado do rotulo. */
  opcional?: boolean;
  ajuda?: ReactNode;
  /** Mensagem de erro junto ao campo. Falsy = sem erro. */
  erro?: string | null | false;
  /** Contador ancorado no canto inferior direito do controle. */
  contador?: { atual: number; max: number };
  /** Esconde o rotulo visualmente (continua para leitor de tela). Use so quando outro texto ja rotula o campo. */
  rotuloOculto?: boolean;
  semMargem?: boolean;
  children: ReactNode;
}

export function Campo({ rotulo, obrigatorio, opcional, ajuda, erro, contador, rotuloOculto, semMargem, children }: PropsCampo) {
  const id = useId();
  const rotuloId = `${id}-rotulo`;
  const ajudaId = ajuda ? `${id}-ajuda` : undefined;
  const erroId = erro ? `${id}-erro` : undefined;
  const contadorId = contador ? `${id}-contador` : undefined;
  const descricaoIds = [erroId, ajudaId, contadorId].filter(Boolean).join(' ') || undefined;
  const excedido = contador ? contador.atual > contador.max : false;

  return (
    <Contexto.Provider value={{ id, rotuloId, descricaoIds, invalido: Boolean(erro), obrigatorio: Boolean(obrigatorio) }}>
      <div className={cx('u-field', contador && 'u-field--contador', semMargem && 'u-field--sem-margem')}>
        <label id={rotuloId} htmlFor={id} className={cx('u-label', rotuloOculto && 'u-sr-only')}>
          {rotulo}
          {obrigatorio && (
            <span className="u-label__req" aria-hidden="true">
              *
            </span>
          )}
          {opcional && !obrigatorio && <span className="u-label__opt">(opcional)</span>}
        </label>
        <div className="u-field__control">
          {children}
          {contador && (
            <span id={contadorId} className={cx('u-counter', excedido && 'u-counter--excedido')} aria-live="off">
              {contador.atual}/{contador.max}
            </span>
          )}
        </div>
        {erro && (
          <p id={erroId} className="u-error" aria-live="polite">
            <Icone nome="erro" tamanho={16} />
            <span>{erro}</span>
          </p>
        )}
        {ajuda && (
          <p id={ajudaId} className="u-help">
            {ajuda}
          </p>
        )}
      </div>
    </Contexto.Provider>
  );
}
