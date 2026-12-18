import type { Metadata } from 'next';
import { ConteudoAdministradores } from './conteudo';

export const metadata: Metadata = { title: 'Administradores da Upp' };

export default function PaginaUppAdministradores() {
  return <ConteudoAdministradores />;
}
