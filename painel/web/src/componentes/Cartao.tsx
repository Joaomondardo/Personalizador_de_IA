import type { ElementType, ReactNode } from 'react';
import { cx } from './util';

interface Props {
  titulo?: ReactNode;
  descricao?: ReactNode;
  /** Acoes no canto superior direito do cabecalho. */
  acoes?: ReactNode;
  /** Rodape com acoes alinhadas a direita (secundaria antes da primaria). */
  rodape?: ReactNode;
  /** Nivel do titulo (h2 por padrao). */
  nivel?: 2 | 3 | 4;
  /** Sem padding no corpo (tabela ou lista que vai de borda a borda). */
  semPadding?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Cartao({ titulo, descricao, acoes, rodape, nivel = 2, semPadding, className, children }: Props) {
  const Titulo = `h${nivel}` as ElementType;
  return (
    <section className={cx('u-card', semPadding && 'u-card--sem-padding', className)}>
      {(titulo || acoes) && (
        <header className="u-card__head">
          <div className="u-break">
            {titulo && <Titulo className="u-card__titulo">{titulo}</Titulo>}
            {descricao && <p className="u-card__desc">{descricao}</p>}
          </div>
          {acoes && <div className="u-row">{acoes}</div>}
        </header>
      )}
      {children !== undefined && <div className="u-card__body">{children}</div>}
      {rodape && <footer className="u-card__foot">{rodape}</footer>}
    </section>
  );
}
