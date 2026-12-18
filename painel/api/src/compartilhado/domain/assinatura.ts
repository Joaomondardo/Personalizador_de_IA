// Assinatura da conversa (`*Nome do agente:*` + quebra de linha + texto). Função pura, usada em todo ponto em que o SISTEMA
// envia texto ao contato (envio pelo canal, mensagens fixas, painel de teste). O modelo nunca assina: o texto que
// ele devolve e o histórico que ele guarda ficam sem a assinatura.

/** Corte do nome na assinatura: o teto do nome do agente (`LIMITE_NOME_PADRAO`), acima de qualquer limite de perfil (60 no seed). */
export const TAMANHO_MAXIMO_NOME_ASSINATURA = 120;

// Sentinela interna (área de uso privado) para proteger o ZWJ legítimo entre emojis durante a limpeza.
const ZWJ_PROTEGIDO = '\uE000';

/**
 * Conta o tamanho como a assinatura corta: em code points (um emoji conta 1, nunca vira surrogate solto).
 * Usada também pela validação do limite de texto, para a contagem e o corte coincidirem.
 */
export function tamanhoEmCodePoints(texto: string): number {
  return Array.from(texto).length;
}

/**
 * Nome do agente pronto para a assinatura. Descarta quebras de linha e caracteres de controle (viram espaço), `*`, `_`, `~`,
 * crase e caracteres invisíveis/formatadores (`\p{Cf}`, U+3164 e outros fillers, U+00AD, U+180E), para que ele não quebre a
 * formatação nem injete texto na mensagem. Preserva o ZWJ (U+200D) entre emojis (sequências como família). O corte
 * é por code points. Pode devolver ''.
 */
export function limparNome(nome: unknown): string {
  if (typeof nome !== 'string') return '';
  const limpo = nome
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(new RegExp(ZWJ_PROTEGIDO, 'g'), '')
    // ZWJ só entre dois emojis (pictográficos, com modificador/VS16 opcionais antes) é mantido.
    .replace(/(?<=[\p{Extended_Pictographic}\u{1f3fb}-\u{1f3ff}\ufe0f])\u200d(?=\p{Extended_Pictographic})/gu, ZWJ_PROTEGIDO)
    .replace(/[\p{Cf}\u00ad\u180e\u115f\u1160\u3164\uffa0]/gu, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cortado = Array.from(limpo).slice(0, TAMANHO_MAXIMO_NOME_ASSINATURA).join('');
  // O corte pode deixar um ZWJ protegido pendurado no fim.
  return cortado.replace(new RegExp(`${ZWJ_PROTEGIDO}+$`), '').trim().replace(new RegExp(ZWJ_PROTEGIDO, 'g'), '\u200d');
}

/** O nome que assina (`identidade.nome` limpo), ou `null` quando a assinatura está desligada ou o nome limpo fica vazio. */
export function nomeQueAssina(identidade: { nome?: unknown; assinar?: unknown } | null | undefined): string | null {
  if (!identidade || identidade.assinar !== true) return null;
  return limparNome(identidade.nome) || null;
}

/**
 * `*Nome:*\ntexto`. Sem nome (ou sem texto) devolve o texto como veio. Se o texto já começa com o prefixo da
 * assinatura (o modelo imitou), não assina de novo.
 */
export function assinarTexto(texto: string, nome: string | null): string {
  if (!nome || !texto.trim()) return texto;
  const prefixo = `*${nome}:*`;
  if (texto.trimStart().toLocaleLowerCase().startsWith(prefixo.toLocaleLowerCase())) return texto;
  return `${prefixo}\n${texto}`;
}
