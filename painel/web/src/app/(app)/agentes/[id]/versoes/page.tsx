import type { Metadata } from 'next';
import { ConteudoVersoes } from './conteudo';

export const metadata: Metadata = { title: 'Histórico de versões' };

export default function PaginaVersoes() {
  return <ConteudoVersoes />;
}
