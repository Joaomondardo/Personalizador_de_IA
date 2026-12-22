import type { Metadata } from 'next';
import { ConteudoEmpresa } from '../conteudo';

export const metadata: Metadata = { title: 'Agentes' };

export default function PaginaUppAgentesDaEmpresa() {
  return <ConteudoEmpresa />;
}
