import type { Metadata } from 'next';
import { Guias } from '../../_componentes/Guias';
import { GUIAS_CLIENTE } from '../../_guias/cliente';

export const metadata: Metadata = { title: 'Guias' };

export default function PaginaGuias() {
  return <Guias titulo="Guias" descricao="Material de apoio para personalizar bem os seus agentes." guias={GUIAS_CLIENTE} />;
}
