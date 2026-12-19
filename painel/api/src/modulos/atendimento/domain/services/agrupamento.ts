import { MAXIMO_CARACTERES_AGRUPADOS, MAXIMO_MENSAGENS_AGRUPADAS, type MensagemAnterior, type PayloadProcessar } from '../atendimento';

/**
 * Mensagens seguidas do mesmo contato (agrupamento). Cada mensagem vira um job que só roda depois da espera; quando roda e já existe
 * mensagem mais nova da mesma conversa esperando, ele repassa o seu texto para ela e termina sem responder. A última do grupo responde
 * tudo junto, uma vez só, com as chaves de idempotência dela. Nada aqui toca o banco.
 */

/** Separador entre as mensagens do grupo no texto que vai ao motor: uma por linha, na ordem em que chegaram. */
export const SEPARADOR_AGRUPADAS = '\n';

const instante = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

/** Chegada da primeira mensagem do grupo (ms). Sem `chegouEm` (job antigo), usa o `recebidoEm` do canal. */
export function inicioDoGrupo(d: PayloadProcessar): number {
  return instante(d.inicioAgrupamento) ?? instante(d.chegouEm) ?? instante(d.recebidoEm) ?? Date.now();
}

/** As mensagens que este job responde, as mais antigas primeiro, incluindo a dele. */
export function mensagensDoGrupo(d: PayloadProcessar): MensagemAnterior[] {
  return [...(d.anteriores ?? []), { id: d.mensagem.id, texto: d.mensagem.texto, recebidoEm: d.recebidoEm }];
}

export interface ConfigAgrupamento {
  /** Teto (ms) contado da primeira mensagem: passado dele, o job responde o que tem. 0 desliga o agrupamento. */
  tetoMs: number;
}

/**
 * Este job pode repassar o seu texto para uma mensagem mais nova? Só texto de primeira tentativa (reprocesso nunca agrupa), ainda
 * dentro do teto e com o grupo abaixo dos limites de tamanho.
 */
export function podeRepassar(d: PayloadProcessar, agora: number, cfg: ConfigAgrupamento): boolean {
  if (cfg.tetoMs <= 0) return false;
  if (d.tentativaReprocesso !== undefined || d.agrupadaEm) return false;
  if (d.mensagem.tipo !== 'texto' || !d.mensagem.texto.trim()) return false;
  if (agora - inicioDoGrupo(d) >= cfg.tetoMs) return false;
  const grupo = mensagensDoGrupo(d);
  // A mensagem mais nova entra no grupo também: o repasse deixa espaço para ela.
  if (grupo.length >= MAXIMO_MENSAGENS_AGRUPADAS) return false;
  return grupo.reduce((n, m) => n + m.texto.length, 0) <= MAXIMO_CARACTERES_AGRUPADOS;
}

/**
 * Junta o grupo que já estava na mensagem mais nova com o que chega agora: sem repetir id (um retry pode repassar de novo), na ordem
 * de chegada. A ordem do canal (`recebidoEm`) desempata; a ordem de inserção vale quando ela empata.
 */
export function juntarAnteriores(jaNoAlvo: MensagemAnterior[], chegando: MensagemAnterior[]): MensagemAnterior[] {
  const vistos = new Set<string>();
  const todas: Array<MensagemAnterior & { i: number }> = [];
  for (const m of [...jaNoAlvo, ...chegando]) {
    if (vistos.has(m.id)) continue;
    vistos.add(m.id);
    todas.push({ ...m, i: todas.length });
  }
  const ordem = (m: MensagemAnterior) => instante(m.recebidoEm) ?? 0;
  return todas.sort((a, b) => ordem(a) - ordem(b) || a.i - b.i).map(({ i: _i, ...m }) => m);
}

/**
 * O payload que o atendimento usa de fato: com mensagens anteriores, o texto vira o grupo inteiro (uma por linha). Assim o motor, a
 * falha guardada para reprocesso e o rastro veem o que o contato mandou, e a resposta usa o id da mensagem mais nova.
 */
export function comTextoDoGrupo(d: PayloadProcessar): PayloadProcessar {
  if (!d.anteriores?.length) return d;
  const texto = mensagensDoGrupo(d)
    .map((m) => m.texto)
    .filter((t) => t.trim())
    .join(SEPARADOR_AGRUPADAS);
  return { ...d, mensagem: { ...d.mensagem, texto } };
}
