import type { ReactNode } from 'react';
import { Botao } from './Botao';

/** "71 agentes encontrados". Sempre o verbo "encontrados" em listagem filtravel. */
export function textoContador(n: number, singular: string, plural: string, feminino = false): string {
  const verbo = feminino ? 'encontrada' : 'encontrado';
  return `${n} ${n === 1 ? singular : plural} ${n === 1 ? verbo : `${verbo}s`}`;
}

interface Props {
  titulo: string;
  /** Texto pequeno logo abaixo do titulo. Use `textoContador(n, 'agente', 'agentes')`. */
  contador?: string;
  descricao?: string;
  /** Ordem fixa da direita: secundarias, primaria, recarregar. */
  acoesSecundarias?: ReactNode;
  acaoPrimaria?: ReactNode;
  aoRecarregar?: () => void;
  recarregando?: boolean;
}

export function CabecalhoPagina({ titulo, contador, descricao, acoesSecundarias, acaoPrimaria, aoRecarregar, recarregando }: Props) {
  return (
    <header className="u-page-header">
      <div className="u-page-header__texto">
        <h1 className="u-page-header__titulo">{titulo}</h1>
        {contador && (
          <p className="u-page-header__contador" aria-live="polite">
            {contador}
          </p>
        )}
        {descricao && <p className="u-page-header__desc">{descricao}</p>}
      </div>
      {(acoesSecundarias || acaoPrimaria || aoRecarregar) && (
        <div className="u-page-header__acoes">
          {acoesSecundarias}
          {acaoPrimaria}
          {aoRecarregar && <Botao soIcone icone="recarregar" variante="secondary" aria-label="Recarregar" onClick={aoRecarregar} carregando={recarregando} />}
        </div>
      )}
    </header>
  );
}

/** Contêiner de conteudo da pagina (padding 32/24, 16 no mobile). */
export function Pagina({ children, larga }: { children: ReactNode; larga?: boolean }) {
  return <div className={larga ? 'u-page u-page--larga' : 'u-page'}>{children}</div>;
}
