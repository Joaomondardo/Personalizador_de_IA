// E3: o item da base pode pertencer a um card (o `id` de um card do agente do catálogo, `perfis/domain/catalogo.ts`).
// A base é da empresa e serve a vários agentes, por isso aqui só se confere o formato do id: o card que conta é o do agente que usa a base
// (a pendência de card obrigatório vazio é da validação de publicação do agente). Decidido pelo João em 18/12.

/** Mesmo formato do id de card e de objetivo no catálogo. */
const ID_CARD = /^[a-z0-9][a-z0-9-]{0,39}$/;

export const MENSAGEM_CARD_INVALIDO = 'Escolha um card da base válido.';

/** `undefined` e `''` = sem card (item livre); id inválido devolve `false`, para o chamador recusar com 400. */
export function normalizarCardId(valor: unknown): string | null | false {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string') return false;
  const id = valor.trim();
  if (id === '') return null;
  return ID_CARD.test(id) ? id : false;
}
