import type { Bloqueio } from './obrigatorios-publicacao';

/** Id do card "Produtos e serviços" do seed: já é respondido na etapa "Produtos e serviços" (`empresa.produtos`), então não pede de novo na base (QA 19/12). */
export const CARD_PRODUTOS_SERVICOS = 'produtos-servicos';

/** Card da base (E3) como a validação o vê: só o que importa para a pendência. */
export interface CardParaValidar {
  id: string;
  titulo: string;
  obrigatorio: boolean;
  /** Por que o card é obrigatório agora, quando é pela condição do catálogo ("obrigatório se", PR T2). */
  motivo?: string;
}

export interface PendenciaCard {
  campo: 'conhecimento.bases';
  codigo: 'CARD_BASE_OBRIGATORIO';
  /** Id do card: a tela leva o cliente ao card certo. */
  referencia: string;
  mensagem: string;
  bloqueia: Bloqueio;
}

/**
 * Ids dos cards preenchidos contando o texto de `empresa.produtos` (etapa "Produtos e serviços"): com texto, o card `produtos-servicos`
 * conta como preenchido mesmo sem item na base, e nunca gera pendência (QA 19/12). Sem texto, vale só o que a base já tem.
 */
export function cardsPreenchidosComEmpresa(preenchidosNaBase: readonly string[], produtosDaEmpresa: string): string[] {
  const lista = [...preenchidosNaBase];
  if (produtosDaEmpresa.trim() && !lista.includes(CARD_PRODUTOS_SERVICOS)) lista.push(CARD_PRODUTOS_SERVICOS);
  return lista;
}

/** Texto PENDENTE de aprovação (docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, 10.4). */
export const mensagemCardObrigatorio = (titulo: string, motivo?: string) =>
  (titulo.trim() ? `Preencha o card "${titulo.trim()}" da base antes de publicar.` : 'Falta preencher um card obrigatório da base antes de publicar.') +
  // PR T2: o card obrigatório pela condição diz o motivo (texto aprovado pelo João em 21/12).
  (motivo ? ` Ele é obrigatório porque ${motivo}.` : '');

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
    lista.push({ campo: 'conhecimento.bases', codigo: 'CARD_BASE_OBRIGATORIO', referencia: card.id, mensagem: mensagemCardObrigatorio(card.titulo, card.motivo), bloqueia: 'publicacao' });
  }
  return lista;
}
