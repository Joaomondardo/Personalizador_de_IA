import type { Metadata } from 'next';
import { ConteudoBase } from './conteudo';

export const metadata: Metadata = { title: 'Base de conhecimento' };

export default function PaginaBase() {
  return <ConteudoBase />;
}
