// `test` da suite: igual ao do Playwright, mas esconde o selo flutuante do Next em desenvolvimento (ele cobre o canto
// inferior esquerdo, onde ficam o seletor de tema e a conta, e interceptaria cliques e screenshots).
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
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
