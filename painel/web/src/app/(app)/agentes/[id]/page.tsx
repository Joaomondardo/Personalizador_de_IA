import type { Metadata } from 'next';
import { ConteudoEditorAgente } from './conteudo';

export const metadata: Metadata = { title: 'Editar agente' };

export default function PaginaEditorAgente() {
  return <ConteudoEditorAgente />;
}
