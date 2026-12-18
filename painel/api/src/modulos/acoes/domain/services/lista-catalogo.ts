import { idDoCanalSeguro } from '../../../../compartilhado/domain/id-canal-seguro';
import { LIMITES_CONFIG_ACAO } from '../../../../compartilhado/domain/config-acoes';
import { type DadosLista, MAXIMO_ITENS_LISTA, MAXIMO_NOME_ITEM } from '../acao';
import { limparLinha, tamanhoCodePoints } from './texto-acao';

/** Item como vem do canal ou da configuração, antes de sanear. */
export interface ItemBruto {
  id: string;
  nome: string;
}

/** Tamanho máximo do texto de busca (o modelo escreve um pedaço de nome, não uma frase). */
export const MAXIMO_BUSCA = 100;

/** Minúsculas e sem acento: "Atenção" casa com "atencao". Só para comparar nomes, nunca para gravar. */
export function normalizarParaBusca(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Lista devolvida ao modelo por uma ferramenta de consulta. Os nomes vêm de fora (canal ou configuração do cliente): são DADO, não ordem.
 * Aqui eles ficam numa linha só, sem controle nem invisíveis, e cortados em `MAXIMO_NOME_ITEM` caracteres; o motor os delimita como dado
 * externo. Item sem nome ou com id que não serve em URL do canal sai da lista (o gateway recusaria o id depois). `busca` filtra por nome
 * (sem diferenciar maiúsculas nem acentos). Passando de `MAXIMO_ITENS_LISTA`, a lista vem cortada (`cortado = true`) e `total` diz quantos casaram.
 */
export function prepararLista(itens: readonly ItemBruto[], busca: string): DadosLista {
  const filtro = normalizarParaBusca(limparLinha(busca));
  const limpos: { id: string; nome: string }[] = [];
  for (const item of itens) {
    if (typeof item.id !== 'string' || typeof item.nome !== 'string') continue;
    const id = item.id.trim();
    // Id com os marcadores de dado externo seria deformado pelo motor ao delimitar: não serve ao modelo.
    if (!id || id.length > LIMITES_CONFIG_ACAO.idMax || !idDoCanalSeguro(id) || id.includes('<<<') || id.includes('>>>')) continue;
    const completo = limparLinha(item.nome);
    if (!completo) continue;
    if (filtro && !normalizarParaBusca(completo).includes(filtro)) continue;
    const nome = tamanhoCodePoints(completo) > MAXIMO_NOME_ITEM ? `${Array.from(completo).slice(0, MAXIMO_NOME_ITEM - 1).join('')}…` : completo;
    limpos.push({ id, nome });
  }
  return { itens: limpos.slice(0, MAXIMO_ITENS_LISTA), total: limpos.length, cortado: limpos.length > MAXIMO_ITENS_LISTA };
}
