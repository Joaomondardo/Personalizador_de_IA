import type { StatusAgente } from './agente';

/** Estado que a tela mostra (spec 3.2): "Publicado com alterações pendentes" é derivado, não coluna. */
export type EstadoExibicao = 'RASCUNHO' | 'PUBLICADO' | 'PUBLICADO_COM_ALTERACOES' | 'ARQUIVADO';

export type EventoCicloDeVida = 'PUBLICAR' | 'ARQUIVAR' | 'RESTAURAR' | 'EDITAR';

export type ResultadoTransicao = { ok: true; status: StatusAgente } | { ok: false; motivo: 'AGENTE_ARQUIVADO' | 'JA_ARQUIVADO' | 'NAO_ARQUIVADO' };

/**
 * Máquina de estados do agente. RASCUNHO e PUBLICADO podem ser editados e publicados; ARQUIVADO só
 * aceita RESTAURAR (que devolve PUBLICADO se já houve versão, senão RASCUNHO). Nunca há exclusão.
 */
export function transicionar(status: StatusAgente, evento: EventoCicloDeVida, temVersaoPublicada: boolean): ResultadoTransicao {
  switch (evento) {
    case 'PUBLICAR':
      return status === 'ARQUIVADO' ? { ok: false, motivo: 'AGENTE_ARQUIVADO' } : { ok: true, status: 'PUBLICADO' };
    case 'EDITAR':
      return status === 'ARQUIVADO' ? { ok: false, motivo: 'AGENTE_ARQUIVADO' } : { ok: true, status };
    case 'ARQUIVAR':
      return status === 'ARQUIVADO' ? { ok: false, motivo: 'JA_ARQUIVADO' } : { ok: true, status: 'ARQUIVADO' };
    case 'RESTAURAR':
      return status !== 'ARQUIVADO' ? { ok: false, motivo: 'NAO_ARQUIVADO' } : { ok: true, status: temVersaoPublicada ? 'PUBLICADO' : 'RASCUNHO' };
  }
}

export function estadoExibicao(status: StatusAgente, alteracoesPendentes: boolean): EstadoExibicao {
  if (status === 'ARQUIVADO') return 'ARQUIVADO';
  if (status === 'RASCUNHO') return 'RASCUNHO';
  return alteracoesPendentes ? 'PUBLICADO_COM_ALTERACOES' : 'PUBLICADO';
}

/** Ocupa vaga todo agente não arquivado, inclusive rascunho (spec 2.3). */
export function ocupaVaga(status: StatusAgente): boolean {
  return status !== 'ARQUIVADO';
}

/** Só um agente PUBLICADO responde conversas reais (P6). */
export function atendeConversasReais(status: StatusAgente, temVersaoPublicada: boolean): boolean {
  return status === 'PUBLICADO' && temVersaoPublicada;
}
