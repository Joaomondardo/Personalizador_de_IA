import { Selo } from '@/componentes';
import { ROTULO_ESTADO, type EstadoAgente } from '../../../_api/agentes';

/** Estado do agente em texto, nunca so cor (spec 3.2). Rascunho em ambar, Publicado em verde, Arquivado neutro. */
export function SeloEstado({ estado }: { estado: EstadoAgente }) {
  const texto = ROTULO_ESTADO[estado];
  if (estado === 'RASCUNHO') return <Selo status="rascunho">{texto}</Selo>;
  if (estado === 'PUBLICADO') return <Selo status="ativo">{texto}</Selo>;
  if (estado === 'PUBLICADO_COM_ALTERACOES') return <Selo status="pendente">{texto}</Selo>;
  return <Selo status="inativo">{texto}</Selo>;
}
