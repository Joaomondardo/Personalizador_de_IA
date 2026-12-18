import { createHash } from 'node:crypto';
import type { DadosEmpresaDoPrompt } from './prompt-compiler';

/**
 * EMP-4 (DEV-364), indicador de "testada": o chat de teste usa o RASCUNHO dos dados da empresa, então mudar esse rascunho deixa o agente
 * "não testado" (João, 18/12, como dono da E5; respostas, seção 5.4, item 56). `agents.teste_hash` guarda a identidade do teste: a
 * identidade de comportamento do rascunho do agente junto com a impressão do rascunho da empresa. A identidade de comportamento em si
 * (versões, "prompt desatualizado", snapshot) continua sem a empresa.
 */

/** Impressão do rascunho da empresa como ele entra nas instruções (sem o contato): muda só quando muda o texto que o agente recebe. */
export function impressaoDaEmpresa(empresa: DadosEmpresaDoPrompt): string {
  return createHash('sha256').update(JSON.stringify([empresa.dados, empresa.publicoAlvo])).digest('hex');
}

/** O que `agents.teste_hash` guarda e com o que é comparado. */
export function identidadeDoTeste(identidadeComportamento: string, impressaoEmpresa: string): string {
  return createHash('sha256').update(JSON.stringify(['teste', identidadeComportamento, impressaoEmpresa])).digest('hex');
}
