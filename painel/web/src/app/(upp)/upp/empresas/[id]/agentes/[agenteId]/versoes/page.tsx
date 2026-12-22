import type { Metadata } from 'next';
import { ConteudoVersoes } from '../../../../../../../(app)/agentes/[id]/versoes/conteudo';
import { TelaDoCliente } from '../../../../_componentes/TelaDoCliente';

export const metadata: Metadata = { title: 'Histórico de versões' };

export default function PaginaUppVersoesDoAgente() {
  return (
    <TelaDoCliente oQue="um agente" carregandoRotulo="Carregando o histórico">
      <ConteudoVersoes />
    </TelaDoCliente>
  );
}
