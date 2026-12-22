// Marcadores {{nome}} e {{empresa}} da saudação e do encerramento (E4.2): inserir no cursor e trocar pelos nomes na prévia.
import { tamanhoComoAApi } from './troca-tom';

/**
 * Texto com o marcador no lugar da seleção (ou no cursor; sem `selecao`, no fim) e a posição do cursor depois dele. `null` = passaria do limite, contado
 * como a API conta.
 */
export function inserirMarcador(texto: string, marcador: string, selecao: { inicio: number; fim: number } | null, limite: number): { texto: string; cursor: number } | null {
  const { inicio, fim } = selecao ?? { inicio: texto.length, fim: texto.length };
  const novo = texto.slice(0, inicio) + marcador + texto.slice(fim);
  return tamanhoComoAApi(novo) > limite ? null : { texto: novo, cursor: inicio + marcador.length };
}

/** Troca os marcadores de uma vez só: o nome que tiver "{{empresa}}" escrito dentro fica como está. */
export function comOsNomes(texto: string, nome: string, empresa: string): string {
  return texto.replace(/\{\{(nome|empresa)\}\}/g, (_m, qual: string) => (qual === 'nome' ? nome : empresa));
}
