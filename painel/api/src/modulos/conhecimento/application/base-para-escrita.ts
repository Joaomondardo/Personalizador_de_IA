import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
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
