import { Fragment } from 'react';
import { Icone } from './Icone';
import { cx } from './util';

interface Props {
  passos: ReadonlyArray<string>;
  /** Indice (base 0) do passo atual. */
  atual: number;
}

/** Stepper de wizard. O passo atual leva aria-current="step"; os concluidos mostram check (texto + icone, nao so cor). */
export function Passos({ passos, atual }: Props) {
  return (
    <ol className="u-stepper" aria-label="Etapas">
      {passos.map((p, i) => (
        <Fragment key={p}>
          {i > 0 && <li className="u-stepper__linha" aria-hidden="true" />}
          <li className={cx('u-stepper__passo', i < atual && 'u-stepper__passo--feito')} aria-current={i === atual ? 'step' : undefined}>
            <span className="u-stepper__num">{i < atual ? <Icone nome="check" /> : i + 1}</span>
            <span>
              {p}
              {i < atual && <span className="u-sr-only"> (concluída)</span>}
            </span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
