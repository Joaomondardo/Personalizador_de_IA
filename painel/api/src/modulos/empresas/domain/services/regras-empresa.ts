import { ErroConflito, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { Empresa } from '../empresa';

/**
 * Campos da rota de transição `/tenants/.../dados` (gravam em `tenants`). Desde o EMP-4 (DEV-364) só sobram o nome interno da conta
 * (só a Upp altera) e produtos e serviços (fica em `tenants` até a E3); setor, diferenciais e público-alvo vivem nos dados da empresa.
 */
export const CAMPOS_DADOS_EMPRESA = ['nome', 'produtos'] as const;
export type CampoDadosEmpresa = (typeof CAMPOS_DADOS_EMPRESA)[number];
export const CAMPOS_DADOS_CLIENTE: readonly CampoDadosEmpresa[] = ['produtos'];

/** A empresa master nunca perde o acesso: sem ela ninguém administra o sistema. */
export function validarAlteracaoAcesso(empresa: Empresa, novoValor: boolean): void {
  if (empresa.master && !novoValor) {
    throw new ErroConflito('A empresa master não pode ser desabilitada.', 'MASTER_NAO_DESABILITAVEL');
  }
}

/** Campos que o papel pode alterar nos dados da empresa. Recusa (403) em vez de ignorar em silêncio. */
export function validarCamposEditaveis(campos: readonly string[], ehUpp: boolean): void {
  if (ehUpp) return;
  const bloqueados = campos.filter((c) => !(CAMPOS_DADOS_CLIENTE as readonly string[]).includes(c));
  if (bloqueados.length) {
    throw new ErroProibido('Este campo só pode ser alterado pela Upp.', 'CAMPO_BLOQUEADO');
  }
}
