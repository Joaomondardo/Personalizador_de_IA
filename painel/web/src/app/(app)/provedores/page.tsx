import type { Metadata } from 'next';
import { ConteudoProvedores } from './conteudo';

export const metadata: Metadata = { title: 'Provedores de IA' };

export default function PaginaProvedores() {
  return <ConteudoProvedores />;
}
