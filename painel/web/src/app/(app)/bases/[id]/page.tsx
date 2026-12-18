import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConteudoBase } from './conteudo';

export const metadata: Metadata = { title: 'Base de conhecimento' };

export default function PaginaBase() {
  // useSearchParams (card do agente, E3.1) pede um limite de Suspense.
  return (
    <Suspense>
      <ConteudoBase />
    </Suspense>
  );
}
