// Etapas do editor que o guia usa (id, nomes e ordem do fluxo). A fonte e o registro de etapas do editor (`ETAPAS`); nada e copiado.
import { ETAPAS } from '../(app)/agentes/[id]/_editor/vocabulario';
import type { EtapaDoGuia } from '../_componentes/Guias';

export function etapasDoGuia(): EtapaDoGuia[] {
  return ETAPAS.map(({ id, titulo, curto }) => ({ id, titulo, curto }));
}
