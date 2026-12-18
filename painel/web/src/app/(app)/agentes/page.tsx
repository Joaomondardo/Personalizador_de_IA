import type { Metadata } from 'next';
import { ConteudoAgentes } from './conteudo';

export const metadata: Metadata = { title: 'Agentes' };

export default function PaginaAgentes() {
  return <ConteudoAgentes />;
}
