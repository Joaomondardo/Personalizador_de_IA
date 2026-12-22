import type { Metadata } from 'next';
import { ConteudoEditorAgente } from '../../../../../../(app)/agentes/[id]/conteudo';
import { TelaDoCliente } from '../../../_componentes/TelaDoCliente';

export const metadata: Metadata = { title: 'Agente' };

export default function PaginaUppAgenteDoCliente() {
  return (
    <TelaDoCliente oQue="um agente" carregandoRotulo="Carregando o agente">
      <ConteudoEditorAgente />
    </TelaDoCliente>
  );
}
