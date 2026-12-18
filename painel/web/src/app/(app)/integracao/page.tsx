import type { Metadata } from 'next';
import { ConteudoIntegracao } from './conteudo';

export const metadata: Metadata = { title: 'Integração' };

export default function PaginaIntegracao() {
  return <ConteudoIntegracao />;
}
