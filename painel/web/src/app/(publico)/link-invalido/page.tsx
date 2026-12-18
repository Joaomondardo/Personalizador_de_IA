import type { Metadata } from 'next';
import { AcessoIndisponivel } from '../../_sessao/PortaEntrada';

export const metadata: Metadata = { title: 'Acesso indisponível' };

// Endereco antigo: toda recusa de acesso mostra a mesma tela generica.
export default function PaginaLinkInvalido() {
  return <AcessoIndisponivel />;
}
