// Carrega o .env da raiz do repositório nos testes (o banco de integração vem de lá).
import { carregarArquivoEnv } from './src/compartilhado/infrastructure/ambiente';
import { exigirBancoDeTesteLocal } from './src/compartilhado/tests/trava-banco-teste';

// Nenhum teste liga os jobs de fundo (fila, expurgo por prazo, limpeza de falhas): o .env de desenvolvimento traz WORKER_ATIVO=true e
// uma aplicação de teste com o worker ligado varria o banco compartilhado (o expurgo apagava as linhas de outro arquivo de teste).
// Vem ANTES do .env porque o .env não sobrescreve o que já está no processo. Quem testa um job o constrói com o valor explícito.
process.env.WORKER_ATIVO = 'false';
carregarArquivoEnv();
// SEC-5: nenhum teste roda contra banco que não seja o de desenvolvimento local (porta 5452 ou liberada por variável).
exigirBancoDeTesteLocal();
