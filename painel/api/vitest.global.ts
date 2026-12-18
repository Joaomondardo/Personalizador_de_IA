// Preparo e encerramento globais dos testes: roda UMA vez por execução do vitest, no processo principal (fora dos arquivos de teste).
// Dá um identificador à rodada (ele entra no nome dos bancos descartáveis) e remove esses bancos só depois do último teste.
// O porquê de remover só no fim está em src/compartilhado/tests/bancos-da-rodada.ts.
import { randomBytes } from 'node:crypto';
import type { TestProject } from 'vitest/node';
import { carregarArquivoEnv } from './src/compartilhado/infrastructure/ambiente';
import { removerBancosDaRodada, removerSobrasAntigas } from './src/compartilhado/tests/bancos-da-rodada';

let rodada = '';

export async function setup(projeto: TestProject): Promise<void> {
  carregarArquivoEnv();
  rodada = randomBytes(4).toString('hex');
  projeto.provide('rodadaDeTeste', rodada);
  await removerSobrasAntigas();
  // Modo `--watch`: cada nova execução começa sem os bancos da anterior (o modelo é refeito, então migração editada no meio vale).
  projeto.onTestsRerun(() => removerBancosDaRodada(rodada));
}

export async function teardown(): Promise<void> {
  await removerBancosDaRodada(rodada);
}
