import type { Metadata } from 'next';
import { Guias } from '../../../_componentes/Guias';
import { GUIAS_UPP } from '../../../_guias/upp';

export const metadata: Metadata = { title: 'Guias' };

export default function PaginaUppGuias() {
  return <Guias titulo="Guias" descricao="Guias de uso para a equipe da Upp." guias={GUIAS_UPP} />;
}
