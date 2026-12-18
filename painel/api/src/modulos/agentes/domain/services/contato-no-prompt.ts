/**
 * Dados do contato que entram nas instruções do agente (nome e telefone). Funções puras, sem importar o compilador.
 * PRIVACIDADE: desde 16/12/2026 (decisão do dono, pendência 4.15) o telefone vai COMPLETO ao provedor de IA, nas instruções
 * (`telefoneParaPrompt`). Nada daqui vai a log, auditoria, hash nem identidade. A máscara fica para quem precisar mostrar só o final.
 */

/** Máximo de caracteres (code points) do nome no prompt. */
export const LIMITE_NOME_CONTATO = 60;

/**
 * ÚNICA lista de caracteres invisíveis que o painel tira de texto livre (nome do contato, horário de atendimento): zero-width e marcas
 * de direção (200B-200F, 202A-202E, 2060-2069, FEFF, 061C), bloco Tags (E0000-E007F), hífen suave (00AD), CGJ (034F), separador mongol
 * (180E), seletores de variação (FE00-FE0F) e preenchimentos de Hangul (115F, 1160, 3164, FFA0).
 */
export const CARACTERES_INVISIVEIS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u061c\u{e0000}-\u{e007f}\u00ad\u034f\u180e\ufe00-\ufe0f\u115f\u1160\u3164\uffa0]/gu;

export function removerInvisiveis(texto: string): string {
  return (texto ?? '').replace(CARACTERES_INVISIVEIS, '');
}

/**
 * Máscara parcial do telefone para o prompt. Nunca mostra mais que o DDD e os 2 últimos dígitos, e o formato é fixo (não revela o
 * comprimento): `(48) *****-**21` só para número NACIONAL (sem `+`, ou `+55`); com `+` e outro DDI ou sem DDD claro, `*****-**21`;
 * menos de 8 dígitos ou sem dígitos, `''` (a linha some). Vale só a primeira sequência de dígitos e separadores: letras a terminam
 * (ramal, `@lid`, texto solto) e o que vem depois não entra.
 */
export function mascararTelefoneParaPrompt(telefone: string): string {
  const corrido = removerInvisiveis((telefone ?? '').normalize('NFKC'));
  const trecho = /\+?\p{Nd}[\p{Nd}\s().\-]*/u.exec(corrido)?.[0] ?? '';
  const comMais = trecho.startsWith('+');
  let d = trecho.replace(/\D/g, '');
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2);
  else if (comMais) return d.length >= 8 ? `*****-**${d.slice(-2)}` : '';
  if (d.length < 8) return '';
  const finais = d.slice(-2);
  if (d.length === 10 || d.length === 11) return `(${d.slice(0, 2)}) *****-**${finais}`;
  return `*****-**${finais}`;
}

/** Máximo de dígitos de um telefone (E.164). Acima disso a entrada é ambígua e o telefone não vai ao prompt. */
export const MAXIMO_DIGITOS_TELEFONE = 15;

/**
 * Telefone completo para o prompt (decisão de 16/12/2026, pendência 4.15): só os dígitos, com `+` quando veio com `+`. Vale só a primeira
 * sequência de dígitos e separadores (ramal e texto depois ficam de fora). Vira `''` (sem linha de telefone, nunca truncado): menos de 8
 * dígitos; mais de `MAXIMO_DIGITOS_TELEFONE` (entrada ambígua, como dois números separados por espaço); identificador `@lid` do WhatsApp,
 * que não é telefone.
 */
export function telefoneParaPrompt(telefone: string): string {
  const corrido = removerInvisiveis((telefone ?? '').normalize('NFKC'));
  if (/@lid\b/i.test(corrido)) return '';
  const trecho = /\+?\p{Nd}[\p{Nd}\s().\-]*/u.exec(corrido)?.[0] ?? '';
  const d = trecho.replace(/\D/g, '');
  if (d.length < 8 || d.length > MAXIMO_DIGITOS_TELEFONE) return '';
  return trecho.startsWith('+') ? `+${d}` : d;
}

// Controles C0 (menos tab e quebras, tratados à parte) e DEL.
// eslint-disable-next-line no-control-regex
const CONTROLES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const QUEBRAS = /[\r\n\t\u0085\u2028\u2029]+/g;
// Telefone embutido no nome (já em NFKC: dígitos largos viram ASCII): 7 ou mais dígitos, com até 3 separadores não alfanuméricos entre eles.
const TELEFONE_NO_NOME = /[+(]?\p{Nd}(?:[^\p{L}\p{N}]{0,3}\p{Nd}){6,}/gu;

/**
 * Nome do contato pronto para ir ao prompt: sem controles, invisíveis nem quebras, sem telefone embutido, em até 60 code points e com
 * ao menos uma letra. Vazio = sem linha de nome. O escape de `#`, delimitadores e marcadores é do compilador (`valorEmLinha`).
 */
export function higienizarNomeDoContato(nome: string): string {
  const limpo = removerInvisiveis((nome ?? '').normalize('NFKC'))
    .replace(QUEBRAS, ' ')
    .replace(CONTROLES, '')
    .replace(TELEFONE_NO_NOME, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cortado = Array.from(limpo).slice(0, LIMITE_NOME_CONTATO).join('').trim();
  return /\p{L}/u.test(cortado) ? cortado : '';
}
