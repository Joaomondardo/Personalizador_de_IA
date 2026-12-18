import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CarregandoAcesso } from '../../_sessao/CarregandoAcesso';
import { PortaEntrada } from '../../_sessao/PortaEntrada';

export const metadata: Metadata = { title: 'Entrar' };

// Sem formulario: a entrada troca o link assinado pelo Uppchannel por uma sessao (ver PortaEntrada).
export default function PaginaEntrar() {
  return (
    <Suspense fallback={<CarregandoAcesso />}>
      <PortaEntrada />
    </Suspense>
  );
}
