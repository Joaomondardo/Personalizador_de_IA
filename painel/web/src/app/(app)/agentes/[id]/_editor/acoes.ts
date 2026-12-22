// Configuracao das acoes de atendimento (`habilidades.acoes`): tipos, geracao de chave e saneamento do que vai ao servidor.
// Os limites e formatos espelham painel/api/src/compartilhado/domain/config-acoes.ts (a API e a fonte; aqui so evitamos enviar o que ela recusa).

export const HAB_TRANSFERIR_EQUIPE = 'transferir_para_equipe';
export const HAB_TRANSFERIR_ATENDENTE = 'transferir_para_atendente';
export const HAB_CONCLUIR = 'concluir_atendimento';
export const HAB_CONTATO = 'atualizar_contato';
export const HAB_CRM = 'criar_card_crm';
export const HAB_MOVER_CARD = 'alterar_card_crm';
export const HAB_ANOTAR_CARD = 'anotar_card';
export const HAB_RESULTADO_CARD = 'marcar_resultado_card';
export const HABILIDADES_COM_CONFIG = [HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE, HAB_CONCLUIR, HAB_CONTATO, HAB_CRM, HAB_MOVER_CARD, HAB_ANOTAR_CARD, HAB_RESULTADO_CARD] as const;
/** Habilidades que agem num card ja existente: so funcionam no card que o proprio agente criou na conversa. */
export const HABILIDADES_DE_CARD_EXISTENTE: readonly string[] = [HAB_MOVER_CARD, HAB_ANOTAR_CARD, HAB_RESULTADO_CARD];

export const NOME_HABILIDADE_ACAO: Record<string, string> = {
  [HAB_TRANSFERIR_EQUIPE]: 'Transferir para equipe',
  [HAB_TRANSFERIR_ATENDENTE]: 'Transferir para atendente',
  [HAB_CONCLUIR]: 'Concluir atendimento',
  [HAB_CONTATO]: 'Atualizar contato',
  [HAB_CRM]: 'Criar card no CRM',
  [HAB_MOVER_CARD]: 'Mover card no CRM',
  [HAB_ANOTAR_CARD]: 'Anotar no card do CRM',
  [HAB_RESULTADO_CARD]: 'Marcar card como ganho ou perdido',
};

/** Sem o "quando usar" do catálogo, transferências só acontecem quando as instruções mandarem (é o que o prompt diz). */
export const HABILIDADES_DE_TRANSFERIR: readonly string[] = [HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE];

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Os textos do cliente que vão ao prompt (respostas do objetivo, regras e instruções adicionais ligadas) falam em transferir ou encaminhar?
 * É só uma pista para o aviso do editor, nunca bloqueia: não confere se a instrução está certa, só se ela existe.
 */
export function instrucoesFalamDeTransferir(config: {
  objetivo?: { respostas?: Record<string, string | boolean | string[]> };
  regras?: { cliente?: string[] };
  ia?: { instrucoes?: { ativas: boolean; texto: string } };
}): boolean {
  const textos = [
    ...Object.values(config.objetivo?.respostas ?? {}).filter((v): v is string => typeof v === 'string'),
    ...(config.regras?.cliente ?? []),
    config.ia?.instrucoes?.ativas ? config.ia.instrucoes.texto : '',
  ];
  return textos.some((t) => /transf[ei]|encaminh/.test(semAcento(t)));
}

/**
 * Habilidades de transferir ligadas sem que ninguém diga quando usá-las: nem o catálogo ("quando usar" da habilidade), nem o cliente (um texto
 * dele ou um tema a evitar, que já manda passar para uma pessoa). João, 22/12.
 */
export function transferirSemInstrucao(
  config: Parameters<typeof instrucoesFalamDeTransferir>[0] & { regras?: { temasEvitar?: string[] }; habilidades?: { ativas?: string[] } },
  quandoUsar: Readonly<Record<string, string>> = {},
): string[] {
  if ((config.regras?.temasEvitar ?? []).some((t) => t.trim()) || instrucoesFalamDeTransferir(config)) return [];
  return HABILIDADES_DE_TRANSFERIR.filter((h) => (config.habilidades?.ativas ?? []).includes(h) && !quandoUsar[h]);
}

/**
 * Lista de habilidades ligadas depois de ligar ou desligar uma. Desligar "Criar card" desliga também as que só agem no card criado (as que o
 * cliente pode mudar): sozinhas, elas não teriam card. A configuração de cada uma nunca é apagada.
 */
export function ativasDepoisDeMudar(ativas: readonly string[], chave: string, ligar: boolean, podeMudar: (chave: string) => boolean): string[] {
  if (ligar) return [...ativas, chave];
  return ativas.filter((k) => k !== chave && !(chave === HAB_CRM && HABILIDADES_DE_CARD_EXISTENTE.includes(k) && podeMudar(k)));
}

export const LIMITES = { destinos: 20, etiquetas: 30, campos: 20, etapas: 20, motivos: 30, opcoes: 50, chave: 40, nome: 120, opcao: 100, id: 100 } as const;
const CHAVE = /^[a-z][a-z0-9_]{0,39}$/;
const CHAVE_CAMPO = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,59}$/;

export interface Destino {
  chave: string;
  id: string;
  nome: string;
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
}
export interface MotivoPerda {
  chave: string;
  id: string;
  nome: string;
}
export interface ConfigCrm {
  painel?: { id: string; nome: string };
  etapas?: EtapaCrm[];
}

export type AcoesConfig = Record<string, Record<string, unknown>>;

const ehLista = Array.isArray;

/** Destinos gravados em UMA habilidade de transferencia. */
export function lerTransferir(acoes: AcoesConfig | undefined, chave: string): Destino[] {
  const d = acoes?.[chave]?.destinos;
  return ehLista(d) ? (d as Destino[]) : [];
}
/** Todos os destinos limitados, das duas habilidades de transferencia (usado pelo chat de teste para dar nome ao destino). */
export function lerTodosDestinos(acoes: AcoesConfig | undefined): Destino[] {
  return [HAB_TRANSFERIR_EQUIPE, HAB_TRANSFERIR_ATENDENTE].flatMap((k) => lerTransferir(acoes, k));
}
export function lerContato(acoes: AcoesConfig | undefined): ConfigContato {
  const c = (acoes?.[HAB_CONTATO] ?? {}) as ConfigContato;
  return { ...c, etiquetas: ehLista(c.etiquetas) ? c.etiquetas : [], campos: ehLista(c.campos) ? c.campos : [] };
}

export interface LeituraCrm {
  painel?: { id: string; nome: string };
  etapas: EtapaCrm[];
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

export type ResultadoCard = 'ganho' | 'perdido';
/**
 * Resultados que `marcar_resultado_card` libera: `permitirGanho` e `permitirPerdido` (nomes do antigo), ausente = liberado, então o padrão
 * são os dois. Restrição restaurada em 18/12/2026 (João).
 */
export function lerResultados(acoes: AcoesConfig | undefined): ResultadoCard[] {
  const c = acoes?.[HAB_RESULTADO_CARD] ?? {};
  return [c.permitirGanho !== false && ('ganho' as const), c.permitirPerdido !== false && ('perdido' as const)].filter((r): r is ResultadoCard => r !== false);
}

export function lerCrm(acoes: AcoesConfig | undefined): LeituraCrm {
  const c = (acoes?.[HAB_CRM] ?? {}) as ConfigCrm;
  const p = c.painel;
  return {
    painel: p && typeof p === 'object' && typeof p.id === 'string' ? p : undefined,
    etapas: ehLista(c.etapas) ? c.etapas : [],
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
  const vistas = new Set<string>();
  const destinos: Destino[] = [];
  for (const d of lerTransferir({ [chave]: v }, chave)) {
    const nome = texto(d.nome).slice(0, LIMITES.nome);
    const id = texto(d.id);
    if (!CHAVE.test(d.chave ?? '') || vistas.has(d.chave) || !id || !nome) continue;
    vistas.add(d.chave);
    // O destino so tem chave, id e nome (o tipo vem da propria habilidade).
    destinos.push({ chave: d.chave, id: id.slice(0, LIMITES.id), nome });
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
    saida.push({ chave: e.chave, id: id.slice(0, LIMITES.id), nome });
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
  // Painel e etapas so vao ao servidor juntos: painel sem etapa (ou o contrario) fica so na tela ate o limite estar completo.
  const etapas = sanearEtapas(c.etapas);
  const limiteCompleto = !!(idPainel && nomePainel) && etapas.length > 0;
  // So painel e etapas: a API recusa qualquer outro campo (quandoUsar, permitirMover, permitirAnotar, resultado nao existem na v2).
  return limiteCompleto ? { painel: { id: idPainel.slice(0, LIMITES.id), nome: nomePainel }, etapas } : {};
}

/** `alterar_card_crm`: so as etapas (o painel serve apenas para carregar a lista na tela e nao e enviado). */
function sanearMoverCard(v: Record<string, unknown>): Record<string, unknown> {
  const etapas = sanearEtapas(lerEtapas({ [HAB_MOVER_CARD]: v }, HAB_MOVER_CARD)).map(({ chave, id, nome }) => ({ chave, id, nome }));
  return etapas.length ? { etapas } : {};
}

/**
 * `marcar_resultado_card`: os resultados liberados e os motivos de perda permitidos. Só o resultado DESLIGADO é enviado (`false`): ausente já é
 * liberado. Os dois desligados nunca saem daqui (a API recusa): nesse caso volta o padrão, os dois.
 */
function sanearResultadoCard(v: Record<string, unknown>): Record<string, unknown> {
  const motivos = sanearMotivos(lerMotivos({ [HAB_RESULTADO_CARD]: v }));
  const liberados = lerResultados({ [HAB_RESULTADO_CARD]: v });
  const saida: Record<string, unknown> = {};
  if (liberados.length === 1) saida[liberados[0] === 'ganho' ? 'permitirPerdido' : 'permitirGanho'] = false;
  if (motivos.length) saida.motivos = motivos;
  return saida;
}

/** Deixa a entrada de UMA habilidade no formato que a API aceita: linha incompleta fica so na tela e nao vai ao servidor. */
export function sanearEntrada(chave: string, v: Record<string, unknown>): Record<string, unknown> {
  if (chave === HAB_TRANSFERIR_EQUIPE || chave === HAB_TRANSFERIR_ATENDENTE) return sanearTransferir(chave, v);
  // Concluir não tem configuração: a pesquisa de satisfação saiu da v2 (SAU-1) e a API recusa o campo csat.
  if (chave === HAB_CONCLUIR) return {};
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

/** Existe limite gravado para esta habilidade? (entrada vazia ou ausente = sem limite: o agente usa tudo da empresa.) */
export function temLimite(chave: string, entrada: Record<string, unknown> | undefined): boolean {
  const acoes: AcoesConfig = { [chave]: entrada ?? {} };
  if (chave === HAB_TRANSFERIR_EQUIPE || chave === HAB_TRANSFERIR_ATENDENTE) return lerTransferir(acoes, chave).length > 0;
  if (chave === HAB_MOVER_CARD) return lerEtapas(acoes, chave).length > 0;
  if (chave === HAB_RESULTADO_CARD) return lerMotivos(acoes).length > 0;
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
  if (chave === HAB_TRANSFERIR_EQUIPE) return `Limitado a ${plural(lerTransferir(acoes, chave).length, 'equipe', 'equipes')}`;
  if (chave === HAB_TRANSFERIR_ATENDENTE) return `Limitado a ${plural(lerTransferir(acoes, chave).length, 'atendente', 'atendentes')}`;
  if (chave === HAB_MOVER_CARD) return `Limitado a ${plural(lerEtapas(acoes, chave).length, 'etapa', 'etapas')}`;
  if (chave === HAB_RESULTADO_CARD) return `Limitado a ${plural(lerMotivos(acoes).length, 'motivo de perda', 'motivos de perda')}`;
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
  if (acoes[HAB_TRANSFERIR_EQUIPE]) partes.push(`Transferir para equipe: ${destinos(HAB_TRANSFERIR_EQUIPE)}`);
  if (acoes[HAB_TRANSFERIR_ATENDENTE]) partes.push(`Transferir para atendente: ${destinos(HAB_TRANSFERIR_ATENDENTE)}`);
  if (acoes[HAB_CONTATO]) partes.push(`Contato: ${limitado(HAB_CONTATO)}`);
  if (acoes[HAB_CRM]) partes.push(`Criar card: ${limitado(HAB_CRM)}`);
  if (acoes[HAB_MOVER_CARD]) partes.push(`Mover card: ${limitado(HAB_MOVER_CARD)}`);
  if (acoes[HAB_ANOTAR_CARD]) partes.push('Anotar no card: sem limite');
  if (acoes[HAB_RESULTADO_CARD]) {
    const r = lerResultados(acoes);
    partes.push(`Marcar ganho ou perdido: ${r.length === 1 ? `só ${r[0]}, ` : ''}${limitado(HAB_RESULTADO_CARD)}`);
  }
  return partes.length ? partes.join('; ') : 'Nenhuma configuração';
}
