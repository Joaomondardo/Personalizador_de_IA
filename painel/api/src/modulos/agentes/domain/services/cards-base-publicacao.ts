import type { Bloqueio } from './obrigatorios-publicacao';

/** Card da base (E3) como a validação o vê: só o que importa para a pendência. */
export interface CardParaValidar {
  id: string;
  titulo: string;
  obrigatorio: boolean;
}

export interface PendenciaCard {
  campo: 'conhecimento.bases';
  codigo: 'CARD_BASE_OBRIGATORIO';
  /** Id do card: a tela leva o cliente ao card certo. */
  referencia: string;
  mensagem: string;
  bloqueia: Bloqueio;
}

/** Texto PENDENTE de aprovação (docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, 10.4). */
export const mensagemCardObrigatorio = (titulo: string) =>
  titulo.trim() ? `Preencha o card "${titulo.trim()}" da base antes de publicar.` : 'Falta preencher um card obrigatório da base antes de publicar.';

/**
 * Um card obrigatório conta como preenchido quando ao menos um item PRONTO dele está numa base vinculada e válida (E3, versão enxuta:
 * sem "ativar" à parte). Item processando ou com erro não conta. Card recomendado nunca gera pendência. Card repetido gera uma só.
 */
export function pendenciasDosCards(cards: readonly CardParaValidar[], preenchidos: readonly string[]): PendenciaCard[] {
  const prontos = new Set(preenchidos);
  const vistos = new Set<string>();
  const lista: PendenciaCard[] = [];
  for (const card of cards) {
    if (!card.obrigatorio || prontos.has(card.id) || vistos.has(card.id)) continue;
    vistos.add(card.id);
    lista.push({ campo: 'conhecimento.bases', codigo: 'CARD_BASE_OBRIGATORIO', referencia: card.id, mensagem: mensagemCardObrigatorio(card.titulo), bloqueia: 'publicacao' });
  }
  return lista;
}
