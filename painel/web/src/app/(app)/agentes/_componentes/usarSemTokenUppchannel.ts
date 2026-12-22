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
 * O token é guardado pelo cliente, em Integração: para a Upp, o texto diz isso. Texto aprovado pelo João em 21/12. O cliente lê "chave de acesso"
 * (João, 22/12); na Área da Upp o termo técnico fica.
 */
export function textoDoToken(texto: string, naUpp: boolean): string {
  if (!naUpp) return texto;
  return texto
    .replace(/Falta guardar (o token|a chave de acesso)/, 'Falta o cliente guardar o token')
    .replace(/Confira (o token|a chave de acesso)/, 'Peça ao cliente para conferir o token')
    .replace('Sem ela, esta habilidade', 'Sem ele, esta habilidade');
}

// Textos aprovados pelo João em 19/12/2026.
export const TEXTOS_SEM_TOKEN = {
  titulo: 'Publicado, mas as respostas não chegam ao cliente',
  corpo: 'Falta guardar o token do Uppchannel em Integração. Sem ele, o agente não consegue enviar as respostas nas conversas reais.',
  tituloLista: 'Há agente publicado, mas as respostas não chegam ao cliente',
  cartao: 'Publicado, mas as respostas não chegam ao cliente: falta o token do Uppchannel.',
  tituloPublicar: 'Dá para publicar, mas as respostas não chegam ao cliente',
  link: 'Abrir Integração',
} as const;
