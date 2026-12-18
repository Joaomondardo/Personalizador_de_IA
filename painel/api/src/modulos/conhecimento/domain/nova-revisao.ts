import { ErroConflito, ErroNaoEncontrado } from '../../../compartilhado/domain/erros';

/** Referência a um item dentro de uma revisão. `itemLogicoId` identifica o item através das edições. */
export interface ItemRef {
  itemId: string;
  itemLogicoId: string;
}

export type DeltaRevisao =
  | { tipo: 'ADICIONAR'; item: ItemRef }
  | { tipo: 'SUBSTITUIR'; item: ItemRef }
  | { tipo: 'REMOVER'; itemLogicoId: string };

/**
 * Revisão = conjunto imutável de itens. A nova revisão copia a anterior e aplica um único delta:
 * adicionar, substituir (editar cria outro item com o mesmo `itemLogicoId`) ou remover (arquivo lógico:
 * o item só deixa de entrar nas revisões seguintes; nada é apagado).
 */
export function aplicarDelta(atuais: readonly ItemRef[], delta: DeltaRevisao): ItemRef[] {
  const logicos = new Set(atuais.map((i) => i.itemLogicoId));
  switch (delta.tipo) {
    case 'ADICIONAR':
      if (logicos.has(delta.item.itemLogicoId)) throw new ErroConflito('Este item já faz parte da base.', 'ITEM_DUPLICADO');
      return [...atuais, delta.item];
    case 'SUBSTITUIR':
      if (!logicos.has(delta.item.itemLogicoId)) throw new ErroNaoEncontrado('Este item não está na revisão atual da base.', 'ITEM_NAO_ENCONTRADO');
      return atuais.map((i) => (i.itemLogicoId === delta.item.itemLogicoId ? delta.item : i));
    case 'REMOVER':
      if (!logicos.has(delta.itemLogicoId)) throw new ErroNaoEncontrado('Este item não está na revisão atual da base.', 'ITEM_NAO_ENCONTRADO');
      return atuais.filter((i) => i.itemLogicoId !== delta.itemLogicoId);
  }
}

const LIMITE_RESUMO = 200;

/** Resumo curto do que mudou, mostrado no histórico. */
export function resumirDelta(delta: DeltaRevisao['tipo'], titulo: string): string {
  const nome = titulo.length > 80 ? `${titulo.slice(0, 77)}...` : titulo;
  const texto =
    delta === 'ADICIONAR' ? `Item adicionado: ${nome}` : delta === 'SUBSTITUIR' ? `Item editado: ${nome}` : `Item arquivado: ${nome}`;
  return texto.slice(0, LIMITE_RESUMO);
}
