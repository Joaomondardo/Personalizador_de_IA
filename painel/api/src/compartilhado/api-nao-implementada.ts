import { ErroNaoImplementado } from './domain/erros';

/**
 * Provider de esqueleto: qualquer método chamado lança `NAO_IMPLEMENTADO` (501).
 * Os lotes seguintes trocam este provider pela implementação real.
 * Ganchos de ciclo de vida do Nest, `then` (await) e símbolos devolvem `undefined`, senão o
 * Nest tentaria "chamá-los" na inicialização.
 */
export function apiNaoImplementada<T extends object>(modulo: string): T {
  return new Proxy({} as T, {
    get(_alvo, propriedade) {
      if (typeof propriedade === 'symbol' || propriedade === 'then' || /^(on|before)[A-Z]/.test(propriedade)) {
        return undefined;
      }
      return () => {
        throw new ErroNaoImplementado(`${modulo}.${propriedade}`);
      };
    },
  });
}
