import { cx } from './util';

interface Props {
  largura?: string;
  altura?: string;
  forma?: 'bloco' | 'circulo' | 'pilula';
}

/** Bloco de carregamento. Decorativo: o contêiner que o usa anuncia "Carregando" (ver EsqueletoPagina). */
export function Esqueleto({ largura = '100%', altura = '1rem', forma = 'bloco' }: Props) {
  return <span className={cx('u-skeleton', forma === 'circulo' && 'u-skeleton--circulo', forma === 'pilula' && 'u-skeleton--pilula')} style={{ width: largura, height: altura, maxWidth: '100%' }} aria-hidden="true" />;
}

export function EsqueletoTexto({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="u-stack" style={{ gap: 'var(--up-space-2)' }} aria-hidden="true">
      {Array.from({ length: linhas }, (_, i) => (
        <Esqueleto key={i} largura={i === linhas - 1 ? '60%' : '100%'} />
      ))}
    </div>
  );
}

/** Esqueleto de pagina de listagem: titulo, barra e linhas. Anuncia "Carregando" para leitor de tela. */
export function EsqueletoPagina({ rotulo = 'Carregando' }: { rotulo?: string }) {
  return (
    <div className="u-page" role="status" aria-live="polite">
      <span className="u-sr-only">{rotulo}</span>
      <div className="u-stack" style={{ gap: 'var(--up-space-6)' }} aria-hidden="true">
        <div className="u-stack" style={{ gap: 'var(--up-space-2)' }}>
          <Esqueleto largura="16rem" altura="2.25rem" />
          <Esqueleto largura="8rem" altura="1rem" />
        </div>
        <Esqueleto altura="2.5rem" forma="pilula" largura="20rem" />
        <div className="u-card" style={{ padding: 'var(--up-space-6)' }}>
          <div className="u-stack">
            {Array.from({ length: 5 }, (_, i) => (
              <Esqueleto key={i} altura="1.25rem" largura={i % 2 ? '80%' : '100%'} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
