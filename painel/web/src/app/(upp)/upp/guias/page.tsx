import type { Metadata } from 'next';
import { Guias } from '../../../_componentes/Guias';
import { etapasDoGuia } from '../../../_guias/etapas';
import { TAREFAS_UPP } from '../../../_guias/tarefas';
import { TEXTOS_GUIA } from '../../../_guias/textos';

export const metadata: Metadata = { title: TEXTOS_GUIA.titulo };

export default function PaginaUppGuias() {
  return <Guias titulo={TEXTOS_GUIA.titulo} descricao={TEXTOS_GUIA.descricaoUpp} tarefas={TAREFAS_UPP} publico="upp" etapas={etapasDoGuia()} />;
}
