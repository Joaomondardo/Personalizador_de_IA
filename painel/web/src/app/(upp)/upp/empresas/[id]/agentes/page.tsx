import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConteudoEmpresa } from '../conteudo';

export const metadata: Metadata = { title: 'Agentes' };

export default function PaginaUppAgentesDaEmpresa() {
  // A tela usa useSearchParams (`?aba=`), que pede um limite de Suspense.
  return (
    <Suspense>
      <ConteudoEmpresa />
    </Suspense>
  );
}
