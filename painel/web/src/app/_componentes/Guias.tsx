'use client';

import { useMemo, useState } from 'react';
import { Alerta, Busca, CabecalhoPagina, EstadoVazio, Pagina } from '@/componentes';
import type { BlocoGuia, Guia } from '../_guias/tipos';

function dobrar(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function Bloco({ b }: { b: BlocoGuia }) {
  switch (b.t) {
    case 'p':
      return <p>{b.texto}</p>;
    case 'titulo':
      return <h3 className="u-guia__sub">{b.texto}</h3>;
    case 'passos':
      return (
        <ol className="u-guia__lista">
          {b.itens.map((i, n) => (
            <li key={n}>{i}</li>
          ))}
        </ol>
      );
    case 'lista':
      return (
        <ul className="u-guia__lista">
          {b.itens.map((i, n) => (
            <li key={n}>{i}</li>
          ))}
        </ul>
      );
    case 'aviso':
      return <Alerta tom={b.tom}>{b.texto}</Alerta>;
  }
}

/** Titulo, resumo e todo o texto dos blocos: a busca acha "token" ou "webhook" mesmo fora do titulo. */
function textoDoGuia(g: Guia): string {
  const partes = [g.titulo, g.resumo];
  for (const b of g.blocos) {
    if (b.t === 'p' || b.t === 'titulo' || b.t === 'aviso') partes.push(b.texto);
    else partes.push(...b.itens);
  }
  return partes.join(' ');
}

interface Props {
  titulo: string;
  descricao: string;
  guias: Guia[];
}

/** Guias estaticos: indice lateral, busca local por titulo e as secoes na ordem. Em 320px o indice vem antes do texto. */
export function Guias({ titulo, descricao, guias }: Props) {
  const [busca, setBusca] = useState('');
  const visiveis = useMemo(() => {
    const q = dobrar(busca.trim());
    return q ? guias.filter((g) => dobrar(textoDoGuia(g)).includes(q)) : guias;
  }, [busca, guias]);

  return (
    <Pagina larga>
      <CabecalhoPagina titulo={titulo} descricao={descricao} />
      <div className="u-guias">
        <aside className="u-guias__lateral" aria-label="Índice dos guias">
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar nos guias" placeholder="Buscar guia" />
          <nav aria-label="Guias">
            {visiveis.length === 0 ? (
              <p className="u-help">Nenhum guia com essa palavra.</p>
            ) : (
              <ol className="u-guias__indice">
                {visiveis.map((g) => (
                  <li key={g.id}>
                    <a className="u-guias__link" href={`#${g.id}`}>
                      {g.titulo}
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </nav>
        </aside>
        <div className="u-guias__corpo">
          {visiveis.length === 0 ? (
            <EstadoVazio icone="busca" titulo="Nenhum guia encontrado" descricao="Tente outra palavra ou limpe a busca para ver todos os guias." />
          ) : (
            visiveis.map((g) => (
              <article key={g.id} id={g.id} className="u-card u-guia" aria-labelledby={`${g.id}-titulo`}>
                <header className="u-card__head">
                  <div className="u-break">
                    <h2 id={`${g.id}-titulo`} className="u-card__titulo">{g.titulo}</h2>
                    <p className="u-card__desc">{g.resumo}</p>
                  </div>
                </header>
                <div className="u-card__body u-guia__corpo">
                  {g.blocos.map((b, i) => (
                    <Bloco key={i} b={b} />
                  ))}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </Pagina>
  );
}
