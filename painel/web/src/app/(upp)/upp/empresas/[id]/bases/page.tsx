import type { Metadata } from 'next';
import { ConteudoEmpresa } from '../conteudo';

export const metadata: Metadata = { title: 'Bases' };

export default function PaginaUppBasesDaEmpresa() {
  return <ConteudoEmpresa />;
}
