// Carrega o .env da raiz do repositório nos testes (o banco de integração vem de lá).
import { carregarArquivoEnv } from './src/compartilhado/infrastructure/ambiente';
import { exigirBancoDeTesteLocal } from './src/compartilhado/tests/trava-banco-teste';

carregarArquivoEnv();
// SEC-5: nenhum teste roda contra banco que não seja o de desenvolvimento local (porta 5452 ou liberada por variável).
exigirBancoDeTesteLocal();
