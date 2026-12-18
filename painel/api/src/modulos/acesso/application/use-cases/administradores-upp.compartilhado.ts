import { ErroAplicacao, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { pessoaReservada, rotuloReservado } from '../../domain/services/papel-da-sessao';

/** Recusas de negócio do livro que viram `acesso.master_recusado` (§5.7). Erros 503 não são recusa. */
export const MOTIVOS_DE_RECUSA = [
  'ULTIMO_MASTER',
  'MASTER_JA_CONCEDIDO',
  'MASTER_NAO_CONCEDIDO',
  'RESPONSAVEL_NAO_MASTER',
  'RESPONSAVEL_RESERVADO',
  'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO',
] as const;

export function motivoDeRecusa(erro: unknown): string | undefined {
  return erro instanceof ErroAplicacao && erro.status < 500 ? MOTIVOS_DE_RECUSA.find((m) => m === erro.codigo) : undefined;
}

/**
 * SEC-B2: o estado antes/depois que a auditoria da recusa pode afirmar, por motivo. Nos demais motivos o estado não é conhecido
 * (ex.: quem pediu não é MASTER), então os campos ficam fora em vez de gravar um valor falso numa trilha imutável.
 */
export function estadoDaRecusa(motivo: string): { antes?: { papel: string | null }; depois?: { papel: string | null } } {
  switch (motivo) {
    case 'ULTIMO_MASTER':
    case 'MASTER_JA_CONCEDIDO':
      return { antes: { papel: 'MASTER' }, depois: { papel: 'MASTER' } };
    case 'MASTER_NAO_CONCEDIDO':
      return { antes: { papel: null }, depois: { papel: null } };
    default:
      return {};
  }
}

/** Só MASTER concedido (checagem repetida no caso de uso, SEC-3) e com a `pessoaId` da sessão assinada validada. */
export function exigirMasterComPessoa(ctx: ContextoAcesso, responsavelPessoaId: string | undefined): string {
  if (ctx.papel !== 'MASTER' || !ctx.usuarioId || !responsavelPessoaId) throw new ErroProibido();
  return responsavelPessoaId;
}

/** Prefixo reservado fora de development/test (400 `PESSOA_ID_RESERVADO`). */
export function recusarPessoaReservada(pessoaId: string, aceitaFicticios: boolean): void {
  if (!aceitaFicticios && pessoaReservada(pessoaId)) {
    throw new ErroValidacao('Este identificador é reservado e não pode receber MASTER.', [{ campo: 'pessoaId', mensagem: 'Identificador reservado.' }], 'PESSOA_ID_RESERVADO');
  }
}

/** O rótulo vira o nome do responsável nas próximas operações (SEC-9): o prefixo reservado do gatilho é recusado antes (400). */
export function recusarRotuloReservado(rotulo: string): void {
  if (rotuloReservado(rotulo)) {
    throw new ErroValidacao('Este nome não pode ser usado.', [{ campo: 'pessoaRotulo', mensagem: 'Nome reservado.' }]);
  }
}
