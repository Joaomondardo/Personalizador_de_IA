import type { Metadata } from 'next';
import { ConteudoHabilidades } from './conteudo';

export const metadata: Metadata = { title: 'Habilidades' };

export default function PaginaHabilidades() {
  return <ConteudoHabilidades />;
}
