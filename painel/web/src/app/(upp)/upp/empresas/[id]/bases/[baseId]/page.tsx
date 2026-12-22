import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConteudoBase } from '../../../../../../(app)/bases/[id]/conteudo';
import { TelaDoCliente } from '../../../_componentes/TelaDoCliente';

export const metadata: Metadata = { title: 'Base de conhecimento' };

export default function PaginaUppBaseDoCliente() {
  // A tela da base usa useSearchParams, que pede um limite de Suspense.
  return (
    <Suspense>
      <TelaDoCliente oQue="uma base" carregandoRotulo="Carregando a base">
        <ConteudoBase />
      </TelaDoCliente>
    </Suspense>
  );
}
