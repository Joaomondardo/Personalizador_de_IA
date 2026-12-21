import type { Metadata } from 'next';
import { etapasDoGuia } from '../../../_guias/etapas';
import { TEXTOS_GUIA } from '../../../_guias/textos';
import { ConteudoGuiasUpp } from './conteudo';

export const metadata: Metadata = { title: TEXTOS_GUIA.titulo };

export default function PaginaUppGuias() {
  return <ConteudoGuiasUpp etapas={etapasDoGuia()} />;
}
