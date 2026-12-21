// `test` da suite: igual ao do Playwright, mas esconde o selo flutuante do Next em desenvolvimento (ele cobre o canto
// inferior esquerdo, onde ficam o seletor de tema e a conta, e interceptaria cliques e screenshots).
import { randomBytes } from 'node:crypto';
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  // Cada teste sai de um IP de documentacao proprio, como as chamadas de `ajudantes.ts`: a entrada aceita 10 por minuto por IP, e a suite
  // inteira no mesmo IP batia nesse limite quando a maquina era rapida (a tela "Muitas entradas seguidas" no lugar da esperada).
  extraHTTPHeaders: async ({}, use) => {
    const [a = 0, b = 0] = randomBytes(2);
    await use({ 'X-Forwarded-For': `198.${18 + (a % 2)}.${b}.${1 + (a % 254)}` });
  },
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const estilo = document.createElement('style');
        estilo.textContent = 'nextjs-portal { display: none !important; }';
        document.head.appendChild(estilo);
      });
    });
    await use(page);
  },
});

export { expect };
