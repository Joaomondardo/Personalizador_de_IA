import { ErroConflito, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { Empresa } from '../empresa';

export const LIMITE_MAXIMO_AGENTES = 10_000;

/**
 * Campos da rota de transição `/tenants/.../dados` (gravam em `tenants`, de onde as instruções do agente ainda leem até o EMP-4).
 * O horário de atendimento saiu (DEV-364). `nome` é o nome interno da conta: só a Upp altera.
 */
export const CAMPOS_DADOS_EMPRESA = ['nome', 'setor', 'produtos', 'diferenciais', 'publicoAlvo'] as const;
export type CampoDadosEmpresa = (typeof CAMPOS_DADOS_EMPRESA)[number];
export const CAMPOS_DADOS_CLIENTE: readonly CampoDadosEmpresa[] = ['setor', 'produtos', 'diferenciais', 'publicoAlvo'];

export function validarLimiteAgentes(limite: number): void {
  if (!Number.isInteger(limite) || limite < 0 || limite > LIMITE_MAXIMO_AGENTES) {
    throw new ErroValidacao('Confira os campos destacados.', [
      { campo: 'limiteAgentes', mensagem: `Informe um número inteiro de 0 a ${LIMITE_MAXIMO_AGENTES}.` },
    ]);
  }
}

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
