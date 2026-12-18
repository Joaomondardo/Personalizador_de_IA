import { Suspense } from 'react';
import { CarregandoAcesso } from './_sessao/CarregandoAcesso';
import { PortaEntrada } from './_sessao/PortaEntrada';

export default function PaginaInicial() {
  return (
    <Suspense fallback={<CarregandoAcesso />}>
      <PortaEntrada />
    </Suspense>
  );
}
