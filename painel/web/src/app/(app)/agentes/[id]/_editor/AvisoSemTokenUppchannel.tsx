'use client';

import { Alerta, BotaoLink } from '@/componentes';
import { TEXTOS_SEM_TOKEN as T, useSemTokenUppchannel } from '../../_componentes/usarSemTokenUppchannel';

/**
 * Aviso no topo do editor: o agente está publicado, mas a empresa não guardou o token do Uppchannel, e sem ele a resposta
 * não é enviada. Fica fora do bloco recolhido "Consumo e webhook" (tem de aparecer sem abrir nada). Mesma leitura da etapa
 * Habilidades (GET /tenant/integration); se ela falhar, o editor segue sem o aviso.
 */
export function AvisoSemTokenUppchannel({ agenteId }: { agenteId: string }) {
  const semToken = useSemTokenUppchannel(agenteId);
  if (!semToken) return null;
  return (
    <Alerta tom="warning" titulo={T.titulo} acao={<BotaoLink href="/integracao" variante="outline-primary" tamanho="sm">{T.link}</BotaoLink>}>
      {T.corpo}
    </Alerta>
  );
}
