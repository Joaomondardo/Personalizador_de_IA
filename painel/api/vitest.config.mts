import { createRequire } from 'node:module';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);

// SWC no lugar do esbuild: o Nest precisa de decorators com metadados de tipo.
const opcoesSwc = {
  module: { type: 'es6' as const },
  jsc: {
    target: 'es2022' as const,
    parser: { syntax: 'typescript' as const, decorators: true },
    transform: { legacyDecorator: true, decoratorMetadata: true },
  },
};

/** O binário nativo do SWC não é assinado: máquinas com o Smart App Control do Windows ligado recusam a carga. */
function swcNativoCarrega(): boolean {
  try {
    require('@swc/core');
    return true;
  } catch {
    return false;
  }
}

/** Mesmo compilador, mesma versão e mesmas opções, em WebAssembly (mais lento, mas não depende de binário nativo). */
function swcWasm(): Plugin {
  const wasm = require('@swc/wasm') as { transformSync(codigo: string, opcoes: object): { code: string; map?: string } };
  return {
    name: 'swc-wasm',
    enforce: 'pre',
    config: () => ({ esbuild: false, oxc: false }),
    transform(codigo, id) {
      const arquivo = id.split('?')[0] ?? id;
      if (!/\.[cm]?ts$/.test(arquivo) || arquivo.includes('/node_modules/')) return null;
      const r = wasm.transformSync(codigo, { ...opcoesSwc, filename: arquivo, sourceMaps: true });
      return { code: r.code, map: r.map ?? null };
    },
  };
}

export default defineConfig({
  // O unplugin-swc carrega o binário nativo ao ser importado: por isso só é lido quando o binário carrega.
  plugins: [swcNativoCarrega() ? (require('unplugin-swc') as { default: { vite(o: object): Plugin } }).default.vite(opcoesSwc) : swcWasm()],
  test: {
    environment: 'node',
    include: ['src/**/tests/**/*.spec.ts'],
    globalSetup: ['./vitest.global.ts'],
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
