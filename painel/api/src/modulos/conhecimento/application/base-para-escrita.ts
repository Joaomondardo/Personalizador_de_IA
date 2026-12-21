import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import type { ItemRef } from '../domain/nova-revisao';
import type { BaseConhecimento } from '../domain/tipos';
import type { ConhecimentoRepositorio } from './ports/conhecimento-repositorio.port';

export const MENSAGEM_BASE_NAO_ENCONTRADA = 'Não encontramos esta base de conhecimento.';
export const MENSAGEM_ITEM_NAO_ENCONTRADO = 'Não encontramos este item na base.';

/** Base do tenant do contexto, com a linha travada, e que aceita mudanças (não arquivada). */
export async function carregarBaseParaEscrita(
  repositorio: ConhecimentoRepositorio,
  ctx: ContextoAcesso,
  baseId: string,
  t?: TransacaoCtx,
): Promise<BaseConhecimento> {
  const base = await repositorio.obterBase(ctx, baseId, { bloquear: true }, t);
  if (!base) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');
  if (base.arquivadaEm) throw new ErroConflito('Esta base está arquivada. Restaure a base para alterar o conteúdo.', 'BASE_ARQUIVADA');
  return base;
}

/** Textos PROPOSTA (especificação da DEV-361, seção 8.2). "Outra pessoa" nunca diz quem foi, nem se é da Upp. */
const CONFLITOS_DO_ITEM = {
  EDITAR: {
    alterado: 'Esta pergunta foi alterada por outra pessoa enquanto você editava. Nada foi salvo. Copie o seu texto e atualize a tela para ver a versão atual.',
    arquivado: 'Esta pergunta foi arquivada por outra pessoa. Nada foi salvo. Se ainda precisar dela, adicione de novo.',
  },
  OUTRA_ACAO: {
    alterado: 'Este item foi alterado por outra pessoa. Nada foi feito. Atualize a tela para ver a versão atual.',
    arquivado: 'Este item já foi arquivado por outra pessoa.',
  },
} as const;

/**
 * O item existe na base, mas pode ter saído da revisão atual enquanto a tela estava aberta: se há outro com o mesmo `itemLogicoId`, foi editado;
 * se não há, foi arquivado. Chame com a linha da base travada. Item que não existe na base não passa por aqui: continua 404.
 */
export function exigirItemNaRevisaoAtual(item: ItemRef, refs: ItemRef[], acao: keyof typeof CONFLITOS_DO_ITEM): void {
  if (refs.some((r) => r.itemId === item.itemId)) return;
  const mensagens = CONFLITOS_DO_ITEM[acao];
  if (refs.some((r) => r.itemLogicoId === item.itemLogicoId)) throw new ErroConflito(mensagens.alterado, 'ITEM_DESATUALIZADO');
  throw new ErroConflito(mensagens.arquivado, 'ITEM_ARQUIVADO');
}
