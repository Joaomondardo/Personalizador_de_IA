'use client';

import { useCarregar } from '@/lib/usarCarregar';
import { useAmbienteAgentes } from './ambiente';

/**
 * Empresa sem o token do Uppchannel guardado (tela Integração). Fonte única dos avisos de "sem token": etapa Habilidades,
 * topo do editor, lista de agentes e cartão. Se a leitura falhar (ou o papel não puder ler), devolve `false`: o aviso
 * simplesmente não aparece. `dep` refaz a leitura quando muda (id do agente ou da empresa).
 */
export function useSemTokenUppchannel(dep: string): boolean {
  const { semToken } = useAmbienteAgentes();
  return useCarregar((s) => semToken(s), [semToken, dep]).dados ?? false;
}

/**
 * As palavras de quem lê (E7.3; João, 22/12): os textos chegam com "chave de acesso", que é o que o cliente lê; para a Upp, o termo técnico
 * "token", com o aviso de que quem guarda é o cliente (texto aprovado pelo João em 21/12).
 */
export function textoDoToken(texto: string, naUpp: boolean): string {
  if (!naUpp) return texto;
  return texto
    .replace('Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela', 'Falta o cliente guardar o token do Uppchannel em Integração. Sem ele')
    .replace('Confira a chave de acesso', 'Peça ao cliente para conferir o token');
}

// Textos aprovados pelo João em 19/12/2026; "chave de acesso" no lugar de "token", em 22/12.
export const TEXTOS_SEM_TOKEN = {
  titulo: 'Publicado, mas as respostas não chegam ao cliente',
  corpo: 'Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais.',
  tituloLista: 'Há agente publicado, mas as respostas não chegam ao cliente',
  cartao: 'Publicado, mas as respostas não chegam ao cliente: falta a chave de acesso do Uppchannel.',
  tituloPublicar: 'Dá para publicar, mas as respostas não chegam ao cliente',
  link: 'Abrir Integração',
} as const;
