import type { Metadata } from 'next';
import { TEXTOS_DADOS_EMPRESA } from '../../_componentes/dados-empresa/textos';
import { ConteudoEmpresa } from './conteudo';

export const metadata: Metadata = { title: TEXTOS_DADOS_EMPRESA.titulo };

export default function PaginaEmpresa() {
  return <ConteudoEmpresa />;
}
