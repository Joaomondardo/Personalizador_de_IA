import type { Metadata } from 'next';
import { SoAdministradores } from '../_componentes/SoAdministradores';
import { ConteudoPerfil } from './conteudo';

export const metadata: Metadata = { title: 'Perfil de agente' };

export default function PaginaUppPerfil() {
  return (
    <SoAdministradores>
      <ConteudoPerfil />
    </SoAdministradores>
  );
}
