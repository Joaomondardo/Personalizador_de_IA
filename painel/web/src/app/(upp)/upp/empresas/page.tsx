import type { Metadata } from 'next';
import { ConteudoEmpresas } from './conteudo';

export const metadata: Metadata = { title: 'Empresas' };

export default function PaginaUppEmpresas() {
  return <ConteudoEmpresas />;
}
