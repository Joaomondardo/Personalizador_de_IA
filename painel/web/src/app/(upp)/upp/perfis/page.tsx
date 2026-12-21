import type { Metadata } from 'next';
import { SoAdministradores } from './_componentes/SoAdministradores';
import { ConteudoPerfis } from './conteudo';

export const metadata: Metadata = { title: 'Perfis' };

export default function PaginaUppPerfis() {
  return (
    <SoAdministradores>
      <ConteudoPerfis />
    </SoAdministradores>
  );
}
