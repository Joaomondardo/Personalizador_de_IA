import { type Habilidade, ehFuncional, type ResultadoChaves } from '../habilidade';

/**
 * Separa as chaves usáveis das inválidas, sem repetir chave. Na fase 1 "dependências" se resume a
 * implementada e habilitada (spec 5.4).
 */
export function classificarChaves(catalogo: Habilidade[], chaves: string[]): ResultadoChaves {
  const porChave = new Map(catalogo.map((h) => [h.chave, h]));
  const resultado: ResultadoChaves = { validas: [], invalidas: [] };
  for (const chave of new Set(chaves)) {
    const h = porChave.get(chave);
    if (!h) resultado.invalidas.push({ chave, motivo: 'INEXISTENTE' });
    else if (!h.implementada) resultado.invalidas.push({ chave, motivo: 'NAO_IMPLEMENTADA' });
    else if (!ehFuncional(h)) resultado.invalidas.push({ chave, motivo: 'DESABILITADA' });
    else resultado.validas.push(h);
  }
  return resultado;
}
