import { CANAL_UPPCHANNEL_GRAVADO } from './canal-gravado';

/**
 * O canal chama-se Uppchannel em todo o produto (decisão de 13/12/2026), mas linhas antigas e imutáveis (auditoria, histórico de
 * ações) foram gravadas com o nome anterior. Estas funções só mudam o que é MOSTRADO ou EXPORTADO; nada é reescrito no banco.
 */
const NOME_ANTIGO = 'Helena';
const SUBSTITUICOES: ReadonlyArray<readonly [RegExp, string]> = [
  [new RegExp(`\\bda ${NOME_ANTIGO}\\b`, 'g'), 'do Uppchannel'],
  [new RegExp(`\\bDa ${NOME_ANTIGO}\\b`, 'g'), 'Do Uppchannel'],
  [new RegExp(`\\bna ${NOME_ANTIGO}\\b`, 'g'), 'no Uppchannel'],
  [new RegExp(`\\bNa ${NOME_ANTIGO}\\b`, 'g'), 'No Uppchannel'],
  [new RegExp(`\\bpela ${NOME_ANTIGO}\\b`, 'g'), 'pelo Uppchannel'],
  [new RegExp(`(?<![\\p{L}])à ${NOME_ANTIGO}\\b`, 'gu'), 'ao Uppchannel'],
  [new RegExp(`\\bA ${NOME_ANTIGO}\\b`, 'g'), 'O Uppchannel'],
  [new RegExp(`\\ba ${NOME_ANTIGO}\\b`, 'g'), 'o Uppchannel'],
];

/** Texto de uma linha antiga com o nome atual do canal. */
export function comNomeAtualDoCanal(texto: string): string {
  return SUBSTITUICOES.reduce((t, [de, para]) => t.replace(de, para), texto);
}

/**
 * Cópia de um JSON de auditoria para exibição: a chave `helena` vira `uppchannel` e, nos campos `canalTipo`, `canal` e `canais` (lista,
 * de `conversa.visualizada` com mais de um canal), o valor gravado
 * do canal vira `uppchannel`. Outros textos ficam como estão (podem ser dado do cliente, como o nome de uma empresa).
 */
export function mudancasParaExibicao(valor: unknown, chave?: string): unknown {
  if (typeof valor === 'string') {
    return valor === CANAL_UPPCHANNEL_GRAVADO && (chave === 'canalTipo' || chave === 'canal' || chave === 'canais') ? 'uppchannel' : valor;
  }
  if (Array.isArray(valor)) return valor.map((v) => mudancasParaExibicao(v, chave));
  if (valor !== null && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k === CANAL_UPPCHANNEL_GRAVADO ? 'uppchannel' : k, mudancasParaExibicao(v, k)]));
  }
  return valor;
}
