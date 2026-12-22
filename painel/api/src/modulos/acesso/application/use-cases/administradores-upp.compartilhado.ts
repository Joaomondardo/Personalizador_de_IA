import { ErroAplicacao, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { type PapelConcedido, pessoaReservada, rotuloReservado } from '../../domain/services/papel-da-sessao';

/** Textos de cada acesso do livro, na auditoria e no alerta operacional. */
export interface TextosDoAcesso {
  papel: PapelConcedido;
  /** Prefixo do marcador `ALERTA_ADMIN_UPP operacao=...`. */
  alerta: string;
  tipos: { concedido: string; revogado: string; recusado: string };
  /** Como o acesso aparece nos resumos da auditoria e nas mensagens. */
  nome: string;
}

export const ACESSO_MASTER: TextosDoAcesso = {
  papel: 'MASTER',
  alerta: 'master',
  tipos: { concedido: 'acesso.master_concedido', revogado: 'acesso.master_revogado', recusado: 'acesso.master_recusado' },
  nome: 'MASTER',
};

/** Acesso de equipe (DEV-361, P13): trabalha nos agentes, nas bases e nos dados da empresa dos clientes; não administra nada. */
export const ACESSO_EQUIPE: TextosDoAcesso = {
  papel: 'UPP',
  alerta: 'equipe',
  tipos: { concedido: 'acesso.equipe_concedida', revogado: 'acesso.equipe_revogada', recusado: 'acesso.equipe_recusada' },
  nome: 'Acesso de equipe',
};

/** Recusas de negócio do livro que viram `acesso.master_recusado` ou `acesso.equipe_recusada` (§5.7). Erros 503 não são recusa. */
export const MOTIVOS_DE_RECUSA = [
  'ULTIMO_MASTER',
  'MASTER_JA_CONCEDIDO',
  'MASTER_NAO_CONCEDIDO',
  'EQUIPE_JA_CONCEDIDA',
  'EQUIPE_NAO_CONCEDIDA',
  'RESPONSAVEL_NAO_MASTER',
  'RESPONSAVEL_RESERVADO',
  'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO',
] as const;

export function motivoDeRecusa(erro: unknown): string | undefined {
  return erro instanceof ErroAplicacao && erro.status < 500 ? MOTIVOS_DE_RECUSA.find((m) => m === erro.codigo) : undefined;
}

type EstadoNaTrilha = { antes?: { papel: PapelConcedido | null }; depois?: { papel: PapelConcedido | null } };

/**
 * SEC-B2: o estado antes/depois que a auditoria da recusa pode afirmar, por motivo. Quem "não tem este acesso" pode ter o outro, então o
 * estado é lido do livro. Nos demais motivos ele não é conhecido (ex.: quem pediu não é MASTER), e os campos ficam fora em vez de gravar um
 * valor falso numa trilha imutável.
 */
export async function estadoDaRecusa(motivo: string, lerPapel: () => Promise<PapelConcedido | null>): Promise<EstadoNaTrilha> {
  const manteve = (papel: PapelConcedido | null) => ({ antes: { papel }, depois: { papel } });
  switch (motivo) {
    case 'ULTIMO_MASTER':
    case 'MASTER_JA_CONCEDIDO':
      return manteve('MASTER');
    case 'EQUIPE_JA_CONCEDIDA':
      return manteve('UPP');
    case 'MASTER_NAO_CONCEDIDO':
    case 'EQUIPE_NAO_CONCEDIDA':
      return manteve(await lerPapel());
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
    throw new ErroValidacao('Este identificador é reservado e não pode receber acesso.', [{ campo: 'pessoaId', mensagem: 'Identificador reservado.' }], 'PESSOA_ID_RESERVADO');
  }
}

/** O rótulo vira o nome do responsável nas próximas operações (SEC-9): o prefixo reservado do gatilho é recusado antes (400). */
export function recusarRotuloReservado(rotulo: string): void {
  if (rotuloReservado(rotulo)) {
    throw new ErroValidacao('Este nome não pode ser usado.', [{ campo: 'pessoaRotulo', mensagem: 'Nome reservado.' }]);
  }
}
