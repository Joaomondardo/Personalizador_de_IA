'use client';

import { forwardRef, useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useCampo } from './Campo';
import { Icone, type NomeIcone } from './Icone';
import { cx } from './util';

export interface PropsEntrada extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Forca o estado de erro (visual + aria-invalid) fora de um <Campo>. Dentro de <Campo> vem do erro dele. */
  invalido?: boolean;
  /** Icone a esquerda, dentro do campo. */
  icone?: NomeIcone;
  /** Para type="password": botao de olho que revela o valor temporariamente. */
  revelavel?: boolean;
}

export const Entrada = forwardRef<HTMLInputElement, PropsEntrada>(function Entrada(
  { invalido, icone, revelavel, type = 'text', className, id, required, ...resto },
  ref,
) {
  const campo = useCampo();
  const [revelado, setRevelado] = useState(false);
  const ehSenha = type === 'password' && revelavel;
  const estaInvalido = invalido ?? campo?.invalido ?? false;
  const entrada = (
    <input
      {...resto}
      ref={ref}
      id={id ?? campo?.id}
      type={ehSenha && revelado ? 'text' : type}
      required={required ?? campo?.obrigatorio}
      aria-invalid={estaInvalido || undefined}
      aria-describedby={resto['aria-describedby'] ?? campo?.descricaoIds}
      className={cx('u-input', icone && 'u-input--com-icone', ehSenha && 'u-input--com-acao', className)}
    />
  );
  if (!icone && !ehSenha) return entrada;
  return (
    <div className="u-input-wrap">
      {icone && (
        <span className="u-input__icone">
          <Icone nome={icone} />
        </span>
      )}
      {entrada}
      {ehSenha && (
        <button type="button" className="u-field__reveal" onClick={() => setRevelado((v) => !v)} aria-label={revelado ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={revelado}>
          <Icone nome={revelado ? 'olho-fechado' : 'olho'} />
        </button>
      )}
    </div>
  );
});

export interface PropsAreaTexto extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalido?: boolean;
}

export const AreaTexto = forwardRef<HTMLTextAreaElement, PropsAreaTexto>(function AreaTexto({ invalido, className, id, required, ...resto }, ref) {
  const campo = useCampo();
  return (
    <textarea
      {...resto}
      ref={ref}
      id={id ?? campo?.id}
      required={required ?? campo?.obrigatorio}
      aria-invalid={(invalido ?? campo?.invalido) || undefined}
      aria-describedby={resto['aria-describedby'] ?? campo?.descricaoIds}
      className={cx('u-input', className)}
    />
  );
});
