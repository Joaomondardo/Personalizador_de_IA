import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * Testes de interface (E2E) do painel web. Rodam contra o painel JA em execucao (API e motor em modo demonstracao, banco local
 * com seed): nao sobem nem derrubam nada. Usam o Chrome instalado (nenhum navegador e baixado).
 * O painel tem de ser o build de producao (`next build` e depois `next start` na porta do E2E_WEB_URL), nao o `npm run web`:
 * navegacao-nao-trava.spec.ts procura os arquivos page-<hash>.js, que so existem no build.
 * Variaveis: E2E_WEB_URL (padrao http://localhost:3100, igual a WEB_URL da API), E2E_NAVEGADOR (chrome | msedge),
 * E2E_EVIDENCIAS (pasta dos screenshots, fora do repositorio), E2E_RELATORIO (pasta do relatorio HTML).
 * Por padrao, tudo o que os testes gravam vai para Downloads/etapa4-capturas, fora do repositorio.
 */
const baseURL = process.env.E2E_WEB_URL ?? 'http://localhost:3100';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  globalSetup: './e2e/preparar.ts',
  outputDir: process.env.E2E_RESULTADOS ?? join(homedir(), 'Downloads', 'etapa4-capturas', 'resultados'),
  fullyParallel: false,
  workers: 1, // um limite de 3 agentes por empresa e dados compartilhados: sem paralelismo
  retries: 0, // sem repetição: falha intermitente tem de aparecer (a API de dev em watch reinicia; rode com a API estável)
  timeout: 60_000,
  expect: { timeout: 20_000 }, // `next dev` compila cada rota na primeira visita
  reporter: [['list'], ['html', { open: 'never', outputFolder: process.env.E2E_RELATORIO ?? join(homedir(), 'Downloads', 'etapa4-capturas', 'relatorio') }]],
  use: {
    baseURL,
    channel: process.env.E2E_NAVEGADOR ?? 'chrome',
    locale: 'pt-BR',
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
