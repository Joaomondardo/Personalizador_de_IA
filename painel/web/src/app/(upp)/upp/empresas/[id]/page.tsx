import type { Metadata } from 'next';
import { ConteudoEmpresa } from './conteudo';

export const metadata: Metadata = { title: 'Empresa' };

export default function PaginaUppEmpresa() {
  return <ConteudoEmpresa />;
}
