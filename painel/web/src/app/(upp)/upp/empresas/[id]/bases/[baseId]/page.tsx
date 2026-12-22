import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConteudoBaseDoCliente } from './conteudo';

export const metadata: Metadata = { title: 'Base de conhecimento' };

export default function PaginaUppBaseDoCliente() {
  // A tela da base usa useSearchParams, que pede um limite de Suspense.
  return (
    <Suspense>
      <ConteudoBaseDoCliente />
    </Suspense>
  );
}
