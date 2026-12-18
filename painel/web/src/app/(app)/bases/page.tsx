import type { Metadata } from 'next';
import { ConteudoBases } from './conteudo';

export const metadata: Metadata = { title: 'Bases de conhecimento' };

export default function PaginaBases() {
  return <ConteudoBases />;
}
