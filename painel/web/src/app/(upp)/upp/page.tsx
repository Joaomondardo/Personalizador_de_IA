import { redirect } from 'next/navigation';

/** /upp nao tem tela propria: abre a lista de empresas. */
export default function PaginaUpp() {
  redirect('/upp/empresas');
}
