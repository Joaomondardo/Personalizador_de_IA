import type { Request } from 'express';

/**
 * Normaliza o caminho de uma URL para comparar prefixos de rota (`/internal`, `/webhooks`):
 * sem query/fragmento, percent-decoding repetido (com falha segura), `\` vira `/`, barras
 * repetidas colapsam, segmentos `.`/`..` resolvem e tudo vai para minúsculas. É o ÚNICO ponto que
 * decide "esta rota é interna?", para que guardas e limitadores nunca divirjam do roteador.
 */
export function normalizarCaminho(bruto: string): string {
  let c = bruto.split('#')[0]?.split('?')[0] ?? '';
  for (let i = 0; i < 3; i++) {
    let decodificado: string;
    try {
      decodificado = decodeURIComponent(c);
    } catch {
      break; // percent-encoding inválido: segue com o que já temos (comparação mais restritiva)
    }
    if (decodificado === c) break;
    c = decodificado;
  }
  c = c.replace(/\\/g, '/').toLowerCase();
  const pilha: string[] = [];
  for (const seg of c.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') pilha.pop();
    else pilha.push(seg);
  }
  return `/${pilha.join('/')}`;
}

/** Caminho normalizado da requisição, a partir da URL bruta (antes de qualquer montagem de rota). */
export function caminhoDaRequisicao(req: Pick<Request, 'originalUrl' | 'url'>): string {
  return normalizarCaminho(req.originalUrl || req.url || '/');
}

export function temPrefixo(caminhoNormalizado: string, prefixo: string): boolean {
  return caminhoNormalizado === prefixo || caminhoNormalizado.startsWith(`${prefixo}/`);
}

export function ehRotaInterna(req: Pick<Request, 'originalUrl' | 'url'>): boolean {
  return temPrefixo(caminhoDaRequisicao(req), '/internal');
}

export function ehWebhook(req: Pick<Request, 'originalUrl' | 'url'>): boolean {
  return temPrefixo(caminhoDaRequisicao(req), '/webhooks');
}
