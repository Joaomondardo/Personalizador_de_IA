import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../compartilhado/domain/papeis';

/** Só CLIENTE_GESTOR escreve (a conta Upp nem chega aqui: rota só de cliente). O controller já filtra; isto é a segunda trava. */
export function exigirEscrita(ctx: ContextoAcesso): void {
  if (!ehPapelGestor(ctx.papel)) throw new ErroProibido('Seu perfil só permite consultar as bases de conhecimento.');
}
