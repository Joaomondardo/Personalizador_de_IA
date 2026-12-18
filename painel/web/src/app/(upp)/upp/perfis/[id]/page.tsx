import type { Metadata } from 'next';
import { ConteudoPerfil } from './conteudo';

export const metadata: Metadata = { title: 'Perfil de agente' };

export default function PaginaUppPerfil() {
  return <ConteudoPerfil />;
}
