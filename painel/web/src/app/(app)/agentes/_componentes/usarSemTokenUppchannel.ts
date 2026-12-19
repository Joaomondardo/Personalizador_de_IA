'use client';

import { useCarregar } from '@/lib/usarCarregar';
import { integracaoApi } from '../../../_api/integracao';

/**
 * Empresa sem o token do Uppchannel guardado (tela Integração). Fonte única dos avisos de "sem token": etapa Habilidades,
 * topo do editor, lista de agentes e cartão. Se a leitura falhar (ou o papel não puder ler), devolve `false`: o aviso
 * simplesmente não aparece. `dep` refaz a leitura quando muda (id do agente ou da empresa).
 */
export function useSemTokenUppchannel(dep: string): boolean {
  const integracao = useCarregar((s) => integracaoApi.obter(s), [dep]);
  return integracao.dados ? !integracao.dados.uppchannel.configurada : false;
}

// PROPOSTA de texto (aguarda aprovação do João). O título é o pedido na tarefa; o corpo e o texto do cartão são sugestão.
export const TEXTOS_SEM_TOKEN = {
  titulo: 'Publicado, mas as respostas não chegam ao cliente',
  corpo: 'Falta guardar o token do Uppchannel em Integração. Sem ele, o agente não consegue enviar as respostas nas conversas reais.',
  tituloLista: 'Há agente publicado, mas as respostas não chegam ao cliente',
  cartao: 'Publicado, mas as respostas não chegam ao cliente: falta o token do Uppchannel.',
  tituloPublicar: 'Dá para publicar, mas as respostas não chegam ao cliente',
  link: 'Abrir Integração',
} as const;
