import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Galeria } from './galeria';

export const metadata: Metadata = { title: 'Componentes (referência)', robots: { index: false, follow: false } };

// Rota so de desenvolvimento: fora da navegacao e inexistente em producao.
export default function PaginaComponentesRef() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Galeria />;
}
