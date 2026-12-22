import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConteudoEmpresa } from '../conteudo';

export const metadata: Metadata = { title: 'Bases' };

export default function PaginaUppBasesDaEmpresa() {
  // A tela usa useSearchParams (`?aba=`), que pede um limite de Suspense.
  return (
    <Suspense>
      <ConteudoEmpresa />
    </Suspense>
  );
}
