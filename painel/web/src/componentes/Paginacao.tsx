'use client';

import { Botao } from './Botao';
import { Select } from './Select';

interface Props {
  /** Pagina atual, base 1. */
  pagina: number;
  totalPaginas: number;
  aoMudar: (pagina: number) => void;
  porPagina?: number;
  opcoesPorPagina?: ReadonlyArray<number>;
  aoMudarPorPagina?: (n: number) => void;
}

/** Centralizada e sempre visivel, mesmo com uma pagina so. */
export function Paginacao({ pagina, totalPaginas, aoMudar, porPagina, opcoesPorPagina = [10, 25, 50], aoMudarPorPagina }: Props) {
  const total = Math.max(1, totalPaginas);
  return (
    <nav className="u-pagination" aria-label="Paginação">
      {aoMudarPorPagina && porPagina !== undefined && (
        <span className="u-pagination__tamanho">
          Itens por página
          <Select
            aria-label="Itens por página"
            valor={String(porPagina)}
            aoMudar={(v) => v && aoMudarPorPagina(Number(v))}
            opcoes={opcoesPorPagina.map((n) => ({ valor: String(n), rotulo: String(n) }))}
          />
        </span>
      )}
      <Botao soIcone icone="chevron-esquerda" variante="ghost" tamanho="sm" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)} />
      <span aria-live="polite">
        Página {pagina} de {total}
      </span>
      <Botao soIcone icone="chevron-direita" variante="ghost" tamanho="sm" aria-label="Próxima página" disabled={pagina >= total} onClick={() => aoMudar(pagina + 1)} />
    </nav>
  );
}
