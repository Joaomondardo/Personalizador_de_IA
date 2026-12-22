import { HABILIDADE_ALTERAR_CARD, HABILIDADE_ANOTAR_CARD, HABILIDADE_CRIAR_CARD, HABILIDADE_RESULTADO_CARD } from '../../../compartilhado/domain/config-acoes';

/** Só agem no card que o próprio agente criou na conversa: sem "Criar card" ligada, não têm o que usar. */
const DEPENDEM_DE_CRIAR_CARD: readonly string[] = [HABILIDADE_ALTERAR_CARD, HABILIDADE_ANOTAR_CARD, HABILIDADE_RESULTADO_CARD];

/**
 * Habilidades de card que este pedido LIGA sem "Criar card" (E4.8; João, 22/12). A que já estava ligada não conta: o rascunho de agente
 * existente não muda sozinho nem fica travado, e a tela avisa o que falta.
 */
export function ligadasSemCriarCard(antes: readonly string[], depois: readonly string[]): string[] {
  if (depois.includes(HABILIDADE_CRIAR_CARD)) return [];
  return depois.filter((chave) => DEPENDEM_DE_CRIAR_CARD.includes(chave) && !antes.includes(chave));
}
