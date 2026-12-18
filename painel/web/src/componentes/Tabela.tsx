'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EstadoVazio } from './Estados';
import { Esqueleto } from './Esqueleto';
import { cx } from './util';

export interface ColunaTabela<T> {
  id: string;
  cabecalho: ReactNode;
  celula: (item: T) => ReactNode;
  alinhamento?: 'esquerda' | 'centro' | 'direita';
  /** Para coluna so de ações com cabeçalho visualmente oculto, passe rotuloOculto. */
  rotuloOculto?: boolean;
  /** Largura minima (ex.: '12rem'), util para evitar que a coluna principal esprema. */
  larguraMinima?: string;
}

interface Props<T> {
  /** Legenda acessivel da tabela (obrigatoria). */
  legenda: string;
  colunas: ReadonlyArray<ColunaTabela<T>>;
  linhas: ReadonlyArray<T>;
  chave: (item: T) => string;
  carregando?: boolean;
  /** Quantas linhas de esqueleto ao carregar. */
  linhasEsqueleto?: number;
  /** Conteudo quando nao ha linhas. Padrao: EstadoVazio de tabela. */
  vazio?: ReactNode;
  selecionadas?: ReadonlySet<string>;
  /** Linha clicavel: fornece tambem um controle focavel na propria linha (link/botao) para teclado. */
  aoClicarLinha?: (item: T) => void;
}

const ALINHA = { esquerda: undefined, centro: 'u-centro', direita: 'u-direita' } as const;

export function Tabela<T>({ legenda, colunas, linhas, chave, carregando, linhasEsqueleto = 5, vazio, selecionadas, aoClicarLinha }: Props<T>) {
  // WCAG 2.1.1 (e 1.4.10): quando a tabela rola para o lado, a regiao rolavel precisa de foco e nome para o teclado alcancar as colunas
  // cortadas (e a tecla de seta rolar). So entra na ordem de Tab quando ha de fato o que rolar; sem rolagem, nao cria parada de foco.
  const wrap = useRef<HTMLDivElement>(null);
  const [rola, setRola] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const medir = () => setRola(el.scrollWidth > el.clientWidth + 1);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    const tabela = el.querySelector('table');
    if (tabela) obs.observe(tabela);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={wrap} className="u-table-wrap" {...(rola ? { tabIndex: 0, role: 'region', 'aria-label': legenda } : {})}>
      <table className="u-table" aria-busy={carregando || undefined}>
        <caption className="u-sr-only">{legenda}</caption>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c.id} scope="col" className={cx(ALINHA[c.alinhamento ?? 'esquerda'])} style={c.larguraMinima ? { minWidth: c.larguraMinima } : undefined}>
                {c.rotuloOculto ? <span className="u-sr-only">{c.cabecalho}</span> : c.cabecalho}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {carregando
            ? Array.from({ length: linhasEsqueleto }, (_, i) => (
                <tr key={`e${i}`} aria-hidden="true">
                  {colunas.map((c) => (
                    <td key={c.id}>
                      <Esqueleto altura="1rem" largura={i % 2 ? '70%' : '90%'} />
                    </td>
                  ))}
                </tr>
              ))
            : linhas.map((item) => {
                const k = chave(item);
                return (
                  <tr key={k} aria-selected={selecionadas?.has(k) || undefined} data-clicavel={aoClicarLinha ? 'true' : undefined} onClick={aoClicarLinha ? () => aoClicarLinha(item) : undefined}>
                    {colunas.map((c) => (
                      <td key={c.id} className={cx(ALINHA[c.alinhamento ?? 'esquerda'])}>
                        {c.celula(item)}
                      </td>
                    ))}
                  </tr>
                );
              })}
          {!carregando && linhas.length === 0 && (
            <tr>
              <td colSpan={colunas.length}>{vazio ?? <EstadoVazio nivel="tabela" titulo="Nenhum registro encontrado" />}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
