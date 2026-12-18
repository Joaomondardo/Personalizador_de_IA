import type { ReactNode } from 'react';
import { Icone } from './Icone';
import { Selo } from './Selo';

interface Props {
  rotulo: string;
  /** Valor atual (so leitura). Vazio mostra o travessao sozinho como marcador de valor ausente. */
  valor?: ReactNode;
  ajuda?: ReactNode;
}

/** Campo visivel mas sem edicao: o valor e definido pela Upp para esta empresa. */
export function BloqueadoPelaUpp({ rotulo, valor, ajuda }: Props) {
  return (
    <div className="u-field">
      <div className="u-locked">
        <div className="u-locked__topo">
          <span className="u-label">{rotulo}</span>
          <Selo>
            <Icone nome="cadeado" tamanho={16} />
            Definido pela Upp
          </Selo>
        </div>
        <div className="u-locked__valor">{valor === undefined || valor === null || valor === '' ? '\u2014' : valor}</div>
      </div>
      {ajuda && <p className="u-help">{ajuda}</p>}
    </div>
  );
}
