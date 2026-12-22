// "Quais ... entram?": resposta do cliente que escolhe itens pelo nome (texto livre) ou pelo id.

/** Compara sem acento, sem maiúscula e sem pontuação. */
export const normalizarTexto = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const MAXIMO_NAO_ENCONTRADOS = 5;
const MAXIMO_NOME = 60;

/** `ids: null` = todos. Nome que não existe volta em `naoEncontrados`; se nenhum existir, `ids` fica vazio (nunca cai para "todos" em silêncio). */
export function escolhidosDaResposta(valor: unknown, itens: ReadonlyArray<{ id: string; nome: string }>): { ids: ReadonlySet<string> | null; naoEncontrados: string[] } {
  const textos = (Array.isArray(valor) ? valor : [valor]).filter((v): v is string => typeof v === 'string');
  const partes = textos.flatMap((t) => t.split(/[,;/\n]+/)).map((t) => t.trim()).filter((t) => normalizarTexto(t) !== '');
  if (partes.length === 0 || partes.some((p) => /^tod[oa]s?( os agentes| as equipes)?$/.test(normalizarTexto(p)))) return { ids: null, naoEncontrados: [] };

  const achar = (parte: string) => itens.filter((i) => i.id.toLowerCase() === parte.toLowerCase() || normalizarTexto(i.nome) === normalizarTexto(parte)).map((i) => i.id);
  const ids = new Set<string>();
  const naoEncontrados: string[] = [];
  for (const parte of partes) {
    // O nome inteiro primeiro ("Compra e Venda"); só depois "Recepção e Vendas" como dois nomes.
    const inteiro = achar(parte);
    const pedacos = inteiro.length > 0 ? [parte] : parte.split(/\s+e\s+/i);
    for (const pedaco of pedacos) {
      const achados = achar(pedaco);
      achados.forEach((id) => ids.add(id));
      if (achados.length === 0) naoEncontrados.push(pedaco.trim().slice(0, MAXIMO_NOME));
    }
  }
  return { ids, naoEncontrados: naoEncontrados.slice(0, MAXIMO_NAO_ENCONTRADOS) };
}
