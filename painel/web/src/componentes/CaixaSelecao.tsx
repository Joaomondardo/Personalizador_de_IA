'use client';

import { createContext, useContext, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icone } from './Icone';
import { cx } from './util';

interface PropsMarca extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> {
  rotulo: ReactNode;
  descricao?: ReactNode;
}

export function CaixaSelecao({ rotulo, descricao, className, ...resto }: PropsMarca) {
  return (
    <label className={cx('u-check', className)}>
      <input {...resto} type="checkbox" className="u-check__input" />
      <span className="u-check__caixa" aria-hidden="true">
        <Icone nome="check" tamanho={16} />
      </span>
      <span className="u-check__texto">
        {rotulo}
        {descricao && <span className="u-check__desc">{descricao}</span>}
      </span>
    </label>
  );
}

interface ContextoGrupo {
  nome: string;
  valor: string | null;
  aoMudar: (valor: string) => void;
  desabilitado?: boolean;
}
const Grupo = createContext<ContextoGrupo | null>(null);

interface PropsGrupoRadio {
  /** Rotulo do grupo (legend). Aceita a marca de obrigatório junto do texto. */
  rotulo: ReactNode;
  valor: string | null;
  aoMudar: (valor: string) => void;
  desabilitado?: boolean;
  /** Cartoes lado a lado em vez de lista vertical. */
  children: ReactNode;
}

/** Agrupa Radio ou CartaoRadio. Setas movem a selecao (comportamento nativo do input radio). */
export function GrupoRadio({ rotulo, valor, aoMudar, desabilitado, children }: PropsGrupoRadio) {
  const nome = useId();
  return (
    <Grupo.Provider value={{ nome, valor, aoMudar, desabilitado }}>
      <fieldset className="u-radiogroup" disabled={desabilitado}>
        <legend className="u-label">{rotulo}</legend>
        {children}
      </fieldset>
    </Grupo.Provider>
  );
}

function useGrupo(valor: string) {
  const g = useContext(Grupo);
  if (!g) throw new Error('Radio e CartaoRadio precisam estar dentro de <GrupoRadio>.');
  return { name: g.nome, checked: g.valor === valor, onChange: () => g.aoMudar(valor), disabled: g.desabilitado };
}

interface PropsRadio {
  valor: string;
  rotulo: ReactNode;
  descricao?: ReactNode;
  desabilitado?: boolean;
}

export function Radio({ valor, rotulo, descricao, desabilitado }: PropsRadio) {
  const p = useGrupo(valor);
  return (
    <label className="u-check u-check--radio">
      <input type="radio" className="u-check__input" {...p} disabled={p.disabled || desabilitado} value={valor} />
      <span className="u-check__caixa" aria-hidden="true" />
      <span className="u-check__texto">
        {rotulo}
        {descricao && <span className="u-check__desc">{descricao}</span>}
      </span>
    </label>
  );
}

interface PropsCartaoRadio extends PropsRadio {
  titulo?: never;
  /** Conteúdo inline abaixo da descrição (ex.: selos). O cartão é um label: só elementos span. */
  extra?: ReactNode;
}

/** Opcao em cartao, com titulo e descricao (ex.: escolha de modo). */
export function CartaoRadio({ valor, rotulo, descricao, desabilitado, extra }: PropsCartaoRadio) {
  const p = useGrupo(valor);
  return (
    <label className="u-radiocard">
      <span className="u-check u-check--radio">
        <input type="radio" className="u-check__input" {...p} disabled={p.disabled || desabilitado} value={valor} />
        <span className="u-check__caixa" aria-hidden="true" />
      </span>
      <span>
        <span className="u-radiocard__titulo">{rotulo}</span>
        {descricao && <span className="u-radiocard__desc">{descricao}</span>}
        {extra}
      </span>
    </label>
  );
}
