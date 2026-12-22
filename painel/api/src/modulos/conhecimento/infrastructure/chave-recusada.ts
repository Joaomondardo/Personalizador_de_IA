import { Logger } from '@nestjs/common';
import { ErroProcessamento } from '../domain/erros-item';

/** De onde veio a chave que o provedor de IA recusou. Nunca carrega a chave em si. */
export interface OrigemChave {
  provedorId: string | null;
  /** `true` = chave cadastrada pela própria empresa (tenantId não nulo): o cliente consegue revisá-la em Provedores. */
  chaveDaEmpresa: boolean;
}

// Texto aprovado pelo João em 21/12: 401 com chave da Upp. O cliente não tem como agir; a Upp é avisada pelo log.
export const MENSAGEM_CHAVE_401 = 'Não conseguimos processar este item agora. A equipe da Upp já foi avisada.';
// Texto aprovado pelo João em 21/12: 403 com chave da Upp.
export const MENSAGEM_CHAVE_403 = 'O provedor de IA não liberou este recurso para a chave cadastrada. A equipe da Upp já foi avisada.';
// Chave da própria empresa: mantém a orientação de revisar em Provedores.
export const MENSAGEM_CHAVE_DA_EMPRESA = 'O provedor de IA recusou a chave cadastrada. Revise a chave OpenAI da sua empresa em Provedores.';

const logger = new Logger('ProvedorIA');

/** Erro definitivo para 401/403 do provedor. Registra aviso com status e provedorId (nunca a chave). */
export function erroChaveRecusada(status: 401 | 403, origem: OrigemChave, onde: string): ErroProcessamento {
  logger.warn(`Provedor de IA recusou a chave (${onde}): status=${status} provedorId=${origem.provedorId ?? 'desconhecido'} chaveDaEmpresa=${origem.chaveDaEmpresa}`);
  if (origem.chaveDaEmpresa) return new ErroProcessamento(MENSAGEM_CHAVE_DA_EMPRESA, false);
  return new ErroProcessamento(status === 401 ? MENSAGEM_CHAVE_401 : MENSAGEM_CHAVE_403, false);
}
