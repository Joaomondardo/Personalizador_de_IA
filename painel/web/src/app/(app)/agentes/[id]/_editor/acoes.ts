// Configuracao das acoes de atendimento (`habilidades.acoes`): tipos, geracao de chave e saneamento do que vai ao servidor.
// Os limites e formatos espelham painel/api/src/compartilhado/domain/config-acoes.ts (a API e a fonte; aqui so evitamos enviar o que ela recusa).

/** Habilidade antiga (equipe e atendente juntos), RETIRADA: a API nao a devolve mais e nunca e oferecida. Fica so para ler configuracao antiga. */
export const HAB_TRANSFERIR = 'transferir_atendimento';
export const HAB_TRANSFERIR_EQUIPE = 'transferir_para_equipe';
export const HAB_TRANSFERIR_ATENDENTE = 'transferir_para_atendente';
export const HAB_CONCLUIR = 'concluir_atendimento';
export const HAB_CONTATO = 'atualizar_contato';
export const HAB_CRM = 'criar_card_crm';
export const HAB_MOVER_CARD = 'alterar_card_crm';
export const HAB_ANOTAR_CARD = 'anotar_card';
export const HAB_RESULTADO_CARD = 'marcar_resultado_card';
export const HABILIDADES_COM_CONFIG = [HAB_TRANSFERIR, HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE, HAB_CONCLUIR, HAB_CONTATO, HAB_CRM, HAB_MOVER_CARD, HAB_ANOTAR_CARD, HAB_RESULTADO_CARD] as const;
/** Habilidades que agem num card ja existente: so funcionam no card que o proprio agente criou na conversa. */
export const HABILIDADES_DE_CARD_EXISTENTE: readonly string[] = [HAB_MOVER_CARD, HAB_ANOTAR_CARD, HAB_RESULTADO_CARD];

export const NOME_HABILIDADE_ACAO: Record<string, string> = {
  [HAB_TRANSFERIR]: 'Transferir atendimento',
  [HAB_TRANSFERIR_EQUIPE]: 'Transferir para equipe',
  [HAB_TRANSFERIR_ATENDENTE]: 'Transferir para atendente',
  [HAB_CONCLUIR]: 'Concluir atendimento',
  [HAB_CONTATO]: 'Atualizar contato',
  [HAB_CRM]: 'Criar card no CRM',
  [HAB_MOVER_CARD]: 'Mover card no CRM',
  [HAB_ANOTAR_CARD]: 'Anotar no card do CRM',
  [HAB_RESULTADO_CARD]: 'Marcar card como ganho ou perdido',
};

export const LIMITES = { destinos: 20, etiquetas: 30, campos: 20, etapas: 20, motivos: 30, opcoes: 50, chave: 40, nome: 120, quandoUsar: 200, opcao: 100, id: 100 } as const;
const CHAVE = /^[a-z][a-z0-9_]{0,39}$/;
const CHAVE_CAMPO = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,59}$/;

export type RegraCsat = 'INTERACTION_ONLY' | 'ALWAYS' | 'NEVER';
export const CSAT_PADRAO: RegraCsat = 'INTERACTION_ONLY';

export interface Destino {
  chave: string;
  /** So na habilidade antiga `transferir_atendimento`; nas novas o tipo vem da propria habilidade. */
  tipo?: 'equipe' | 'atendente';
  id: string;
  nome: string;
  quandoUsar?: string;
}
export interface Etiqueta {
  chave: string;
  id: string;
  nome: string;
}
export type TipoCampo = 'texto' | 'numero' | 'opcao';
export interface CampoPersonalizado {
  chave: string;
  nome: string;
  tipo: TipoCampo;
  opcoes?: string[];
}

export interface ConfigTransferir {
  destinos?: Destino[];
}
export interface ConfigConcluir {
  csat?: RegraCsat;
}
export interface ConfigContato {
  permitirNome?: boolean;
  permitirEmail?: boolean;
  permitirAnotacao?: boolean;
  etiquetas?: Etiqueta[];
  campos?: CampoPersonalizado[];
}

export interface EtapaCrm {
  chave: string;
  id: string;
  nome: string;
  quandoUsar?: string;
}
export interface MotivoPerda {
  chave: string;
  id: string;
  nome: string;
}
export interface ConfigCrm {
  painel?: { id: string; nome: string };
  etapas?: EtapaCrm[];
  permitirMover?: boolean;
  permitirAnotar?: boolean;
  resultado?: { permitirGanho?: boolean; permitirPerdido?: boolean; motivos?: MotivoPerda[] };
}

export type AcoesConfig = Record<string, Record<string, unknown>>;

const ehLista = Array.isArray;

/** Destinos gravados em UMA habilidade de transferencia (a antiga por padrao). */
export function lerTransferir(acoes: AcoesConfig | undefined, chave: string = HAB_TRANSFERIR): Destino[] {
  const d = acoes?.[chave]?.destinos;
  return ehLista(d) ? (d as Destino[]) : [];
}
/** Todos os destinos limitados, das tres habilidades de transferencia (usado pelo chat de teste para dar nome ao destino). */
export function lerTodosDestinos(acoes: AcoesConfig | undefined): Destino[] {
  return [HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE, HAB_TRANSFERIR].flatMap((k) => lerTransferir(acoes, k));
}
export function lerConcluir(acoes: AcoesConfig | undefined): RegraCsat | undefined {
  const c = acoes?.[HAB_CONCLUIR]?.csat;
  return c === 'ALWAYS' || c === 'NEVER' || c === 'INTERACTION_ONLY' ? c : undefined;
}
export function lerContato(acoes: AcoesConfig | undefined): ConfigContato {
  const c = (acoes?.[HAB_CONTATO] ?? {}) as ConfigContato;
  return { ...c, etiquetas: ehLista(c.etiquetas) ? c.etiquetas : [], campos: ehLista(c.campos) ? c.campos : [] };
}

export interface LeituraCrm {
  painel?: { id: string; nome: string };
  etapas: EtapaCrm[];
  permitirMover: boolean;
  permitirAnotar: boolean;
  permitirGanho: boolean;
  permitirPerdido: boolean;
  motivos: MotivoPerda[];
}
/** Etapas de uma habilidade de CRM (`criar_card_crm` ou `alterar_card_crm`). */
export function lerEtapas(acoes: AcoesConfig | undefined, chave: string): EtapaCrm[] {
  const e = acoes?.[chave]?.etapas;
  return ehLista(e) ? (e as EtapaCrm[]) : [];
}
/** Motivos de perda permitidos em `marcar_resultado_card` (formato novo: `{ motivos }`). */
export function lerMotivos(acoes: AcoesConfig | undefined): MotivoPerda[] {
  const m = acoes?.[HAB_RESULTADO_CARD]?.motivos;
  return ehLista(m) ? (m as MotivoPerda[]) : [];
}

export function lerCrm(acoes: AcoesConfig | undefined): LeituraCrm {
  const c = (acoes?.[HAB_CRM] ?? {}) as ConfigCrm;
  const p = c.painel;
  const r = c.resultado && typeof c.resultado === 'object' ? c.resultado : {};
  return {
    painel: p && typeof p === 'object' && typeof p.id === 'string' ? p : undefined,
    etapas: ehLista(c.etapas) ? c.etapas : [],
    permitirMover: c.permitirMover === true,
    permitirAnotar: c.permitirAnotar === true,
    permitirGanho: r.permitirGanho === true,
    permitirPerdido: r.permitirPerdido === true,
    motivos: ehLista(r.motivos) ? r.motivos : [],
  };
}

/** "Comercial & Vendas" vira "comercial_vendas". Sem acento, minusculas, `_`, comeca por letra, no maximo 40, unica entre `usadas`. */
export function gerarChave(nome: string, usadas: Iterable<string>, prefixo = 'item'): string {
  const ocupadas = new Set(usadas);
  let base = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!base) base = prefixo;
  if (!/^[a-z]/.test(base)) base = `${prefixo}_${base}`;
  base = base.slice(0, LIMITES.chave).replace(/_+$/, '') || prefixo;
  if (!ocupadas.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const sufixo = `_${n}`;
    const candidata = `${base.slice(0, LIMITES.chave - sufixo.length).replace(/_+$/, '')}${sufixo}`;
    if (!ocupadas.has(candidata)) return candidata;
  }
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Problema de uma linha de campo personalizado (para mostrar na tela). `null` = completa. */
export function problemaDoCampo(c: CampoPersonalizado, todos: CampoPersonalizado[]): string | null {
  const chave = (c.chave ?? '').trim();
  if (!chave) return 'Informe a chave do campo no Uppchannel.';
  if (!CHAVE_CAMPO.test(chave)) return 'A chave deve ter só letras, números, ponto, hífen ou sublinhado, sem espaços.';
  if (todos.filter((o) => (o.chave ?? '').trim() === chave).length > 1) return 'Já existe um campo com esta chave.';
  if (!texto(c.nome)) return 'Informe o nome que será exibido.';
  if (c.tipo === 'opcao' && opcoesValidas(c).length === 0) return 'Informe ao menos uma opção.';
  return null;
}

function opcoesValidas(c: CampoPersonalizado): string[] {
  return (c.opcoes ?? [])
    .map((o) => texto(o).slice(0, LIMITES.opcao))
    .filter(Boolean)
    .slice(0, LIMITES.opcoes);
}

function sanearTransferir(chave: string, v: Record<string, unknown>): Record<string, unknown> {
  const antiga = chave === HAB_TRANSFERIR;
  const vistas = new Set<string>();
  const destinos: Destino[] = [];
  for (const d of lerTransferir({ [chave]: v }, chave)) {
    const nome = texto(d.nome).slice(0, LIMITES.nome);
    const id = texto(d.id);
    if (!CHAVE.test(d.chave ?? '') || vistas.has(d.chave) || !id || !nome) continue;
    // Habilidade antiga: o tipo e obrigatorio e segue no destino. Nas novas, o destino so tem chave, id e nome.
    if (antiga && d.tipo !== 'equipe' && d.tipo !== 'atendente') continue;
    vistas.add(d.chave);
    const quando = texto(d.quandoUsar).slice(0, LIMITES.quandoUsar);
    destinos.push({ chave: d.chave, ...(antiga ? { tipo: d.tipo } : {}), id: id.slice(0, LIMITES.id), nome, ...(quando ? { quandoUsar: quando } : {}) });
  }
  return { destinos: destinos.slice(0, LIMITES.destinos) };
}

function sanearContato(v: Record<string, unknown>): Record<string, unknown> {
  const c = lerContato({ [HAB_CONTATO]: v });
  const vistasE = new Set<string>();
  const etiquetas = c.etiquetas!.filter((e) => {
    if (!CHAVE.test(e.chave ?? '') || vistasE.has(e.chave) || !texto(e.id) || !texto(e.nome)) return false;
    vistasE.add(e.chave);
    return true;
  }).map((e) => ({ chave: e.chave, id: texto(e.id).slice(0, LIMITES.id), nome: texto(e.nome).slice(0, LIMITES.nome) }));
  const campos: CampoPersonalizado[] = [];
  for (const f of c.campos!) {
    if (problemaDoCampo(f, c.campos!)) continue;
    if (f.tipo !== 'texto' && f.tipo !== 'numero' && f.tipo !== 'opcao') continue;
    campos.push({ chave: texto(f.chave), nome: texto(f.nome).slice(0, LIMITES.nome), tipo: f.tipo, ...(f.tipo === 'opcao' ? { opcoes: opcoesValidas(f) } : {}) });
  }
  return {
    ...(typeof c.permitirNome === 'boolean' ? { permitirNome: c.permitirNome } : {}),
    ...(typeof c.permitirEmail === 'boolean' ? { permitirEmail: c.permitirEmail } : {}),
    ...(typeof c.permitirAnotacao === 'boolean' ? { permitirAnotacao: c.permitirAnotacao } : {}),
    etiquetas: etiquetas.slice(0, LIMITES.etiquetas),
    campos: campos.slice(0, LIMITES.campos),
  };
}

function sanearEtapas(lista: EtapaCrm[]): EtapaCrm[] {
  const vistas = new Set<string>();
  const saida: EtapaCrm[] = [];
  for (const e of lista) {
    const id = texto(e?.id);
    const nome = texto(e?.nome).slice(0, LIMITES.nome);
    if (!CHAVE.test(e?.chave ?? '') || vistas.has(e.chave) || !id || !nome) continue;
    vistas.add(e.chave);
    const quando = texto(e.quandoUsar).slice(0, LIMITES.quandoUsar);
    saida.push({ chave: e.chave, id: id.slice(0, LIMITES.id), nome, ...(quando ? { quandoUsar: quando } : {}) });
  }
  return saida.slice(0, LIMITES.etapas);
}

function sanearMotivos(lista: MotivoPerda[]): MotivoPerda[] {
  const vistos = new Set<string>();
  const saida: MotivoPerda[] = [];
  for (const m of lista) {
    const id = texto(m?.id);
    const nome = texto(m?.nome).slice(0, LIMITES.nome);
    if (!CHAVE.test(m?.chave ?? '') || vistos.has(m.chave) || !id || !nome) continue;
    vistos.add(m.chave);
    saida.push({ chave: m.chave, id: id.slice(0, LIMITES.id), nome });
  }
  return saida.slice(0, LIMITES.motivos);
}

function sanearCrm(v: Record<string, unknown>): Record<string, unknown> {
  const c = lerCrm({ [HAB_CRM]: v });
  const idPainel = texto(c.painel?.id);
  const nomePainel = texto(c.painel?.nome).slice(0, LIMITES.nome);
  const motivos = sanearMotivos(c.motivos);
  const rr = ((v as ConfigCrm).resultado ?? {}) as NonNullable<ConfigCrm['resultado']>;
  const resultado = {
    ...(typeof rr.permitirGanho === 'boolean' ? { permitirGanho: rr.permitirGanho } : {}),
    ...(typeof rr.permitirPerdido === 'boolean' ? { permitirPerdido: rr.permitirPerdido } : {}),
    ...(motivos.length ? { motivos } : {}),
  };
  const raw = v as ConfigCrm;
  // Painel e etapas so vao ao servidor juntos: painel sem etapa (ou o contrario) fica so na tela ate o limite estar completo.
  const etapas = sanearEtapas(c.etapas);
  const limiteCompleto = !!(idPainel && nomePainel) && etapas.length > 0;
  const quandoUsar = texto((raw as { quandoUsar?: unknown }).quandoUsar).slice(0, LIMITES.quandoUsar);
  // `permitirMover`, `permitirAnotar`, `resultado` e `quandoUsar` sao de rascunhos antigos: nao tem mais tela, mas seguem como vieram.
  return {
    ...(limiteCompleto ? { painel: { id: idPainel.slice(0, LIMITES.id), nome: nomePainel }, etapas } : {}),
    ...(quandoUsar ? { quandoUsar } : {}),
    ...(typeof raw.permitirMover === 'boolean' ? { permitirMover: raw.permitirMover } : {}),
    ...(typeof raw.permitirAnotar === 'boolean' ? { permitirAnotar: raw.permitirAnotar } : {}),
    ...(Object.keys(resultado).length ? { resultado } : {}),
  };
}

/** `alterar_card_crm`: so as etapas (o painel serve apenas para carregar a lista na tela e nao e enviado). */
function sanearMoverCard(v: Record<string, unknown>): Record<string, unknown> {
  const etapas = sanearEtapas(lerEtapas({ [HAB_MOVER_CARD]: v }, HAB_MOVER_CARD)).map(({ chave, id, nome }) => ({ chave, id, nome }));
  return etapas.length ? { etapas } : {};
}

/** `marcar_resultado_card`: so os motivos de perda permitidos. */
function sanearResultadoCard(v: Record<string, unknown>): Record<string, unknown> {
  const motivos = sanearMotivos(lerMotivos({ [HAB_RESULTADO_CARD]: v }));
  return motivos.length ? { motivos } : {};
}

/** Deixa a entrada de UMA habilidade no formato que a API aceita: linha incompleta fica so na tela e nao vai ao servidor. */
export function sanearEntrada(chave: string, v: Record<string, unknown>): Record<string, unknown> {
  if (chave === HAB_TRANSFERIR || chave === HAB_TRANSFERIR_EQUIPE || chave === HAB_TRANSFERIR_ATENDENTE) return sanearTransferir(chave, v);
  if (chave === HAB_CONCLUIR) return lerConcluir({ [HAB_CONCLUIR]: v }) ? { csat: lerConcluir({ [HAB_CONCLUIR]: v }) } : {};
  if (chave === HAB_CONTATO) return sanearContato(v);
  if (chave === HAB_CRM) return sanearCrm(v);
  if (chave === HAB_MOVER_CARD) return sanearMoverCard(v);
  if (chave === HAB_RESULTADO_CARD) return sanearResultadoCard(v);
  return v;
}

/**
 * O que vai no PATCH de `habilidades.acoes`: o objeto INTEIRO (a API troca o campo todo). So as entradas que o usuario pode
 * editar passam pelo saneamento; as demais seguem exatamente como vieram (a API compara e recusa qualquer diferenca).
 */
export function montarEnvio(acoes: AcoesConfig, editavel: (chave: string) => boolean): AcoesConfig {
  const saida: AcoesConfig = {};
  for (const [chave, v] of Object.entries(acoes)) saida[chave] = editavel(chave) ? sanearEntrada(chave, v) : v;
  return saida;
}

const ROTULO_CSAT: Record<RegraCsat, string> = { ALWAYS: 'sempre', NEVER: 'nunca', INTERACTION_ONLY: 'só quando um atendente participou' };

/** Existe limite gravado para esta habilidade? (entrada vazia ou ausente = sem limite: o agente usa tudo da empresa.) */
export function temLimite(chave: string, entrada: Record<string, unknown> | undefined): boolean {
  const acoes: AcoesConfig = { [chave]: entrada ?? {} };
  if (chave === HAB_TRANSFERIR || chave === HAB_TRANSFERIR_EQUIPE || chave === HAB_TRANSFERIR_ATENDENTE) return lerTransferir(acoes, chave).length > 0;
  if (chave === HAB_MOVER_CARD) return lerEtapas(acoes, chave).length > 0;
  if (chave === HAB_RESULTADO_CARD) return lerMotivos(acoes).length > 0;
  if (chave === HAB_CONCLUIR) return lerConcluir(acoes) !== undefined;
  if (chave === HAB_CONTATO) {
    const c = lerContato(acoes);
    return c.permitirNome === true || c.permitirEmail === true || c.permitirAnotacao === true || c.etiquetas!.length > 0 || c.campos!.length > 0;
  }
  if (chave === HAB_CRM) {
    const c = lerCrm(acoes);
    return !!c.painel || c.etapas.length > 0;
  }
  return false;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Resumo de uma linha do limite (para o bloco e para o historico). `null` = sem limite. */
export function resumoLimite(chave: string, entrada: Record<string, unknown> | undefined): string | null {
  if (!temLimite(chave, entrada)) return null;
  const acoes: AcoesConfig = { [chave]: entrada ?? {} };
  if (chave === HAB_TRANSFERIR) return `Limitado a ${plural(lerTransferir(acoes).length, 'destino', 'destinos')}`;
  if (chave === HAB_TRANSFERIR_EQUIPE) return `Limitado a ${plural(lerTransferir(acoes, chave).length, 'equipe', 'equipes')}`;
  if (chave === HAB_TRANSFERIR_ATENDENTE) return `Limitado a ${plural(lerTransferir(acoes, chave).length, 'atendente', 'atendentes')}`;
  if (chave === HAB_MOVER_CARD) return `Limitado a ${plural(lerEtapas(acoes, chave).length, 'etapa', 'etapas')}`;
  if (chave === HAB_RESULTADO_CARD) return `Limitado a ${plural(lerMotivos(acoes).length, 'motivo de perda', 'motivos de perda')}`;
  if (chave === HAB_CONCLUIR) return `Pesquisa de satisfação: ${ROTULO_CSAT[lerConcluir(acoes)!]}`;
  if (chave === HAB_CONTATO) {
    const c = lerContato(acoes);
    const itens = [c.permitirNome && 'nome', c.permitirEmail && 'e-mail', c.permitirAnotacao && 'anotação', c.etiquetas!.length > 0 && plural(c.etiquetas!.length, 'etiqueta', 'etiquetas'), c.campos!.length > 0 && plural(c.campos!.length, 'campo', 'campos')].filter(Boolean);
    return `Limitado a ${itens.join(', ')}`;
  }
  const c = lerCrm(acoes);
  const itens = [c.painel ? `painel ${c.painel.nome}` : 'sem painel', plural(c.etapas.length, 'etapa', 'etapas')];
  return `Limitado a ${itens.join(', ')}`;
}

/** Texto curto para listas de diferencas (publicacao e historico). Nunca mostra JSON. */
export function descreverAcoes(valor: unknown): string {
  if (!valor || typeof valor !== 'object') return 'Não informado';
  const acoes = valor as AcoesConfig;
  const partes: string[] = [];
  const limitado = (chave: string) => resumoLimite(chave, acoes[chave])?.replace(/^Limitado a /, 'limitado a ') ?? 'sem limite';
  const destinos = (chave: string) => {
    const d = lerTransferir(acoes, chave);
    return d.length ? `limitado a ${d.map((x) => x.nome).join(', ')}` : 'sem limite';
  };
  if (acoes[HAB_TRANSFERIR]) partes.push(`Transferir: ${destinos(HAB_TRANSFERIR)}`);
  if (acoes[HAB_TRANSFERIR_EQUIPE]) partes.push(`Transferir para equipe: ${destinos(HAB_TRANSFERIR_EQUIPE)}`);
  if (acoes[HAB_TRANSFERIR_ATENDENTE]) partes.push(`Transferir para atendente: ${destinos(HAB_TRANSFERIR_ATENDENTE)}`);
  if (acoes[HAB_CONCLUIR]) {
    const c = lerConcluir(acoes);
    partes.push(`Concluir: pesquisa de satisfação ${c ? ROTULO_CSAT[c] : 'no padrão'}`);
  }
  if (acoes[HAB_CONTATO]) partes.push(`Contato: ${limitado(HAB_CONTATO)}`);
  if (acoes[HAB_CRM]) partes.push(`Criar card: ${limitado(HAB_CRM)}`);
  if (acoes[HAB_MOVER_CARD]) partes.push(`Mover card: ${limitado(HAB_MOVER_CARD)}`);
  if (acoes[HAB_ANOTAR_CARD]) partes.push('Anotar no card: sem limite');
  if (acoes[HAB_RESULTADO_CARD]) partes.push(`Marcar ganho ou perdido: ${limitado(HAB_RESULTADO_CARD)}`);
  return partes.length ? partes.join('; ') : 'Nenhuma configuração';
}
