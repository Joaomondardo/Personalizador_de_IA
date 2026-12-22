import { HABILIDADE_TRANSFERIR_ATENDENTE, HABILIDADE_TRANSFERIR_EQUIPE } from '../../../../compartilhado/domain/config-acoes';
import { ehCampoHorario, faixaHorarioValida, juntarFaixas } from '../../../../compartilhado/domain/horario';
import { CATALOGO_CONDUTA } from '../../../../compartilhado/domain/regras-conduta';
import { CAMPOS_PERMISSAO } from '../config-agente';
import { jsonCanonico } from '../hash';
import { type CatalogosDoResumo, DIAS_DA_SEMANA, ETAPAS_DO_EDITOR, type EtapaDoEditor, type PerguntaDoResumo, ROTULO_CAMPO, TEXTOS, etapaDoEditor, textoDaAcao, textoDoEscalar, tituloDaEtapa } from './rotulos-campos';

// Comparador único por etapa (DEV-366, contrato C10; docs/especificacoes/dev-366-comparador-por-etapa.md). `resumo` diz o que a etapa tem;
// `diferenca` diz o que mudou de A para B. As duas usam a mesma normalização, para as telas nunca discordarem. Funções puras: recebem a
// config JÁ projetada para o papel e só olham os campos de `permissoes`. O que o papel não vê não sai: nem valor, nem rótulo, nem contagem.

/** Máximo do `texto` de um valor. O conteúdo inteiro segue em `bruto`, `itens`, `de` e `para`. */
export const MAXIMO_TEXTO_RESUMO = 200;

export interface ContextoResumo extends CatalogosDoResumo {
  /** Campos visíveis ao papel (`projetarParaPapel`). Ausente = oculto. */
  permissoes: Readonly<Record<string, 'leitura' | 'edicao'>>;
  /** O papel só consulta: o leitor da empresa e a equipe Upp, que vê todos os campos mas não edita o agente do cliente. Nada sai como editável. */
  somenteLeitura?: boolean;
  /** Agente dos Gestores, pelo modelo inteiro: `objetivos` vem vazio quando o objetivo está oculto ao papel. */
  conversaComGestor?: boolean;
}

export interface ValorResumido {
  texto: string;
  /** Só em campo de lista ou conjunto: uma linha por item. */
  itens?: string[];
  /** Só em campo de valor único: o valor como está na config. */
  bruto?: unknown;
}

export interface ItemDeResumo {
  campo: string;
  rotulo: string;
  valor: ValorResumido;
  editavel: boolean;
}

export interface ResumoEtapa {
  etapa: EtapaDoEditor;
  titulo: string;
  itens: ItemDeResumo[];
}

export type TipoMudanca = 'adicionado' | 'removido' | 'editado';

export interface Mudanca {
  campo: string;
  rotulo: string;
  tipo: TipoMudanca;
  /** Ausente em `adicionado`. */
  antes?: ValorResumido;
  /** Ausente em `removido`. */
  depois?: ValorResumido;
  /** Só em campo de lista ou conjunto. */
  itens?: Array<{ tipo: TipoMudanca; texto: string }>;
  /** Valores inteiros como estão na config (seção 4.3, regra 4), com os nomes que `etapas` já tinha antes deste formato. */
  de: unknown;
  para: unknown;
}

export interface MudancasEtapa {
  etapa: EtapaDoEditor;
  titulo: string;
  mudancas: Mudanca[];
}

type Registro = Record<string, unknown>;
const ehRegistro = (v: unknown): v is Registro => typeof v === 'object' && v !== null && !Array.isArray(v);

function lerCampo(config: Registro, campo: string): unknown {
  const [secao, nome] = campo.split('.') as [string, string];
  const s = config[secao];
  return ehRegistro(s) ? s[nome] : undefined;
}

/** A configuração das ações não é uma folha do perfil: segue `habilidades.ativas`. */
const CAMPO_ACOES = 'habilidades.acoes';
/** Campos na ordem da resposta. Os novos entram aqui antes de existir em `CAMPOS_PERMISSAO`: sem permissão, não aparecem. */
const CAMPOS_COMPARADOS: readonly string[] = [
  // Na etapa do tom e da identidade, a ordem é a da tela: tom, saudação, encerramento e assinar (E4.2).
  ...new Set<string>(['identidade.nome', 'tom.preset', 'identidade.saudacao', 'identidade.encerramento', 'identidade.assinar', ...CAMPOS_PERMISSAO, CAMPO_ACOES, 'regras.temasEvitar', 'regras.informacoesMencionar', 'horarios.faixas', 'horarios.mensagemFora']),
];

// --- Normalização -----------------------------------------------------------------------------------------------------------------

/** Pontas e espaços repetidos saem; a quebra de linha fica, porque muda o texto que o contato lê. */
const limpar = (t: string) => t.replace(/[^\S\n]+/g, ' ').trim();
const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);

/**
 * Valor de um campo escalar para comparar e mostrar. `null` = não preenchido (ausente e vazio são o mesmo estado). Nos interruptores,
 * `false` = desligado: o texto ou número guardado enquanto está desligado não vale nada, então não conta.
 */
function normalizarEscalar(campo: string, bruto: unknown): unknown {
  const o = ehRegistro(bruto) ? bruto : null;
  switch (campo) {
    case 'identidade.assinar':
      return bruto === true;
    case 'memoria.modo':
      return bruto ?? 'sessao';
    case 'ia.temperatura':
      return typeof bruto === 'number' ? bruto : 'padrao';
    case 'ia.envio': {
      if (bruto && !o) break;
      const s = o?.modo === 'atraso' ? Number(o.atrasoSegundos) : 0;
      return Number.isFinite(s) && s > 0 ? Math.trunc(s) : 0;
    }
    case 'ia.tetoTokens':
    case 'formatacao.limiteTokens':
      if (bruto && !o) break;
      return o?.ativo === true ? (o.valor ?? null) : false;
    case 'ia.instrucoes':
      if (bruto && !o) break;
      return o?.ativas === true ? limpar(String(o.texto ?? '')) : false;
    case 'formatacao.instrucoes':
      if (bruto && !o) break;
      return (o?.ativas === true && limpar(String(o.texto ?? ''))) || false;
  }
  if (typeof bruto === 'string') return limpar(bruto) || null;
  return bruto ?? null;
}

/** Item de uma lista: casado pela `chave`; `conteudo` diferente com a mesma chave é uma edição. */
interface Elemento {
  chave: string;
  conteudo: string;
  nome: string;
  /** O que vem depois do nome ("Segunda: 08:00 às 18:00"). Ausente em conjunto e em lista de textos. */
  valor?: string;
}

const conjunto = (nome: (id: string) => string) => (bruto: unknown): Elemento[] => textos(bruto).map((id) => ({ chave: id, conteudo: '', nome: nome(id) }));
const listaDeTextos = (bruto: unknown): Elemento[] => textos(bruto).map((t) => ({ chave: t.replace(/\s+/g, ' ').trim().toLowerCase(), conteudo: '', nome: t.trim() }));

/** Sem ordem nas listas, sem lista vazia e sem o que já é o padrão da ação. */
function canonizarAcao(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonizarAcao).sort((a, b) => (jsonCanonico(a) < jsonCanonico(b) ? -1 : 1));
  if (!ehRegistro(v)) return v;
  const ehPadrao = (k: string, x: unknown) =>
    x === undefined || (Array.isArray(x) && x.length === 0) || (/^permitir(Ganho|Perdido)$/.test(k) && x === true) || (/^permitir(Nome|Email|Anotacao)$/.test(k) && x === false);
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => !ehPadrao(k, x)).map(([k, x]) => [k, canonizarAcao(x)]));
}

// Mesmo valor de `perfis/domain/catalogo.ts` (PREFIXO_OUTRO): o domínio de agentes não importa outro módulo.
const PREFIXO_OUTRO = 'outro:';
/** Formato do id de opção. Os gerados pelo sistema começam por `op-`. */
const FORMATO_ID_OPCAO = /^[a-z0-9][a-z0-9-]{0,39}$/;
const ID_OPCAO_GERADO = /^op-[a-z0-9-]+$/;

/**
 * Partes da resposta a uma pergunta do objetivo, em texto. A resposta guarda o id da opção (antes de 21/12, o texto dela): sai o texto de hoje
 * da opção, na ordem do catálogo, e o "Outro" digitado por último. Opção que saiu do catálogo vira um texto neutro; `guardado` a distingue das
 * outras, só para comparar. Sem a pergunta no catálogo não dá para saber se o valor é texto ou id: o que tem cara de id não aparece.
 */
function partesDaResposta(p: PerguntaDoResumo | undefined, v: unknown): Array<{ texto: string; guardado: string }> {
  if (typeof v === 'boolean') return [{ texto: v ? 'Sim' : 'Não', guardado: '' }];
  const opcoes = p?.opcoes ?? [];
  const indisponivel = (guardado: string) => ({ texto: TEXTOS.opcaoIndisponivel, guardado });
  if (typeof v === 'string' && (p?.tipo === 'texto' || p?.tipo === 'link')) {
    const texto = limpar(v);
    return !texto ? [] : ID_OPCAO_GERADO.test(texto) ? [indisponivel(texto)] : [{ texto, guardado: '' }];
  }
  const marcadas = new Set<string>();
  const outros: string[] = [];
  const fora: string[] = [];
  for (const valor of textos(Array.isArray(v) ? v : [v]).map((t) => t.trim())) {
    const opcao = opcoes.find((o) => o.id === valor) ?? opcoes.find((o) => o.texto === valor);
    if (opcao) marcadas.add(opcao.id);
    else if (valor.startsWith(PREFIXO_OUTRO)) outros.push(valor.slice(PREFIXO_OUTRO.length).replace(/\s+/g, ' ').trim());
    else if (p?.tipo === 'escolha' || p?.tipo === 'multipla' || FORMATO_ID_OPCAO.test(valor)) fora.push(valor);
    else outros.push(limpar(valor));
  }
  return [
    ...opcoes.filter((o) => marcadas.has(o.id)).map((o) => ({ texto: limpar(o.texto), guardado: '' })),
    ...outros.filter(Boolean).map((texto) => ({ texto, guardado: '' })),
    ...fora.sort().map(indisponivel),
  ];
}

/** Como ler cada campo de lista. Campo fora daqui é escalar. */
const LISTAS: Readonly<Record<string, (bruto: unknown, ctx: ContextoResumo, config: Registro) => Elemento[]>> = {
  'regras.cliente': listaDeTextos,
  'regras.temasEvitar': listaDeTextos,
  'regras.informacoesMencionar': listaDeTextos,
  'regras.conduta': conjunto((id) => CATALOGO_CONDUTA.find((r) => r.id === id)?.texto ?? TEXTOS.regraIndisponivel),
  'habilidades.ativas': (bruto, ctx) => conjunto((k) => ctx.nomesHabilidades[k] ?? TEXTOS.habilidadeIndisponivel)(bruto),
  [CAMPO_ACOES]: (bruto, ctx) =>
    Object.entries(ehRegistro(bruto) ? bruto : {}).flatMap(([chave, config]) => {
      const canonica = canonizarAcao(config);
      if (!ehRegistro(canonica) || Object.keys(canonica).length === 0) return [];
      return [{ chave, conteudo: jsonCanonico(canonica), nome: ctx.nomesHabilidades[chave] ?? TEXTOS.habilidadeIndisponivel, valor: textoDaAcao(chave, config as Registro) }];
    }),
  'objetivo.respostas': (bruto, ctx, config) => {
    // A mesma pergunta pode existir em dois objetivos, com opções diferentes: vale primeiro a do objetivo escolhido nesta config.
    const escolhido = lerCampo(config, 'objetivo.id');
    const perguntas = [...ctx.objetivos.filter((o) => o.id === escolhido), ...ctx.objetivos].flatMap((o) => o.perguntas);
    return Object.entries(ehRegistro(bruto) ? bruto : {}).flatMap(([chave, v]) => {
      const pergunta = perguntas.find((p) => p.id === chave);
      const partes = partesDaResposta(pergunta, v);
      if (partes.length === 0) return [];
      return [{ chave, conteudo: jsonCanonico(partes), nome: pergunta?.texto ?? TEXTOS.perguntaIndisponivel, valor: [...new Set(partes.map((x) => x.texto))].join(', ') }];
    });
  },
  'conhecimento.bases': (bruto) =>
    (Array.isArray(bruto) ? bruto : []).filter(ehRegistro).map((b) => ({ chave: String(b.baseId), conteudo: String(b.revisaoId), nome: String(b.baseNome || TEXTOS.baseSemNome), valor: `revisão ${String(b.numero)}` })),
  'horarios.faixas': (bruto) => {
    const { faixas } = juntarFaixas(Array.isArray(bruto) ? bruto.filter(faixaHorarioValida) : []);
    return DIAS_DA_SEMANA.flatMap(({ dia, nome }) => {
      const valor = faixas.filter((f) => f.dia === dia).map((f) => `${f.inicio} às ${f.fim}`).join(' e ');
      return valor ? [{ chave: String(dia), conteudo: valor, nome, valor }] : [];
    });
  },
};

/** Um elemento por chave, na ordem da config. */
const porChave = (elementos: Elemento[]) => new Map(elementos.map((e) => [e.chave, e]));

// --- Texto ------------------------------------------------------------------------------------------------------------------------

function cortar(texto: string): string {
  const letras = [...texto];
  return letras.length <= MAXIMO_TEXTO_RESUMO ? texto : `${letras.slice(0, MAXIMO_TEXTO_RESUMO - 1).join('')}…`;
}

const linha = (e: Elemento) => (e.valor === undefined ? e.nome : `${e.nome}: ${e.valor}`);
const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function valorDaLista(campo: string, elementos: Map<string, Elemento>): ValorResumido {
  const n = elementos.size;
  if (n === 0) return { texto: TEXTOS.naoInformado, itens: [] };
  if (campo === 'horarios.faixas') {
    const itens = DIAS_DA_SEMANA.map(({ dia, nome }) => `${nome}: ${elementos.get(String(dia))?.valor ?? TEXTOS.semAtendimento}`);
    return { texto: contar(n, 'dia com atendimento', 'dias com atendimento'), itens };
  }
  return { texto: contar(n, 'item', 'itens'), itens: [...elementos.values()].map(linha) };
}

function valorDoEscalar(campo: string, bruto: unknown, ctx: ContextoResumo): ValorResumido {
  return { texto: cortar(textoDoEscalar(campo, normalizarEscalar(campo, bruto), ctx)), ...(bruto === undefined ? {} : { bruto }) };
}

const valorResumido = (campo: string, config: Registro, ctx: ContextoResumo): ValorResumido => {
  const lista = LISTAS[campo];
  const bruto = lerCampo(config, campo);
  return lista ? valorDaLista(campo, porChave(lista(bruto, ctx, config))) : valorDoEscalar(campo, bruto, ctx);
};

// --- Visibilidade -----------------------------------------------------------------------------------------------------------------

const nivel = (campo: string, ctx: ContextoResumo) => {
  // O horário da equipe não tem folha de permissão: vale para todo perfil (ver `visibilidade.ts`).
  if (ehCampoHorario(campo)) return ctx.somenteLeitura ? 'leitura' : 'edicao';
  const folha = campo === CAMPO_ACOES ? 'habilidades.ativas' : campo;
  if (!Object.prototype.hasOwnProperty.call(ctx.permissoes, folha)) return undefined;
  return ctx.somenteLeitura ? 'leitura' : ctx.permissoes[folha];
};

/**
 * "Temas a evitar" só existem com a transferência ligada (`dev-364-regras.md`). Se as habilidades não vieram (ocultas ao papel), não dá para
 * saber: vale só a permissão do campo.
 */
function transferenciaLigada(config: Registro): boolean {
  const ativas = lerCampo(config, 'habilidades.ativas');
  return !Array.isArray(ativas) || ativas.includes(HABILIDADE_TRANSFERIR_EQUIPE) || ativas.includes(HABILIDADE_TRANSFERIR_ATENDENTE);
}

/** Campos da etapa que o papel vê e que valem para `config`. */
const camposVisiveis = (etapa: EtapaDoEditor, config: Registro, ctx: ContextoResumo): string[] =>
  CAMPOS_COMPARADOS.filter((c) => etapaDoEditor(c) === etapa && nivel(c, ctx) !== undefined && (c !== 'regras.temasEvitar' || transferenciaLigada(config)));

/**
 * O modelo tem a etapa? Só a do objetivo depende de mais que os campos visíveis (mesma conta de `etapaObjetivoVisivel` do web): não existe sem
 * objetivos no perfil, nem com um objetivo só, já escolhido e sem perguntas.
 */
function etapaExiste(etapa: EtapaDoEditor, config: Registro, ctx: ContextoResumo): boolean {
  if (etapa !== 'objetivo') return true;
  const [unico, ...outros] = ctx.objetivos;
  if (!unico || nivel('objetivo.id', ctx) === undefined) return false;
  return outros.length > 0 || lerCampo(config, 'objetivo.id') !== unico.id || (unico.perguntas.length > 0 && nivel('objetivo.respostas', ctx) !== undefined);
}

// --- As duas funções --------------------------------------------------------------------------------------------------------------

/** O que a etapa diz em `config`. `null` = a etapa não existe para este modelo e papel. */
export function resumo(etapa: EtapaDoEditor, config: Registro, ctx: ContextoResumo): ResumoEtapa | null {
  if (!etapaExiste(etapa, config, ctx)) return null;
  // "Assinar" não existe para os Gestores: só aparece no agente que já tinha ligado, para a pessoa poder desligar (E4.2).
  const semAssinar = ctx.conversaComGestor && lerCampo(config, 'identidade.assinar') !== true;
  const itens = camposVisiveis(etapa, config, ctx).filter((campo) => !(semAssinar && campo === 'identidade.assinar')).map((campo) => ({
    campo,
    rotulo: ROTULO_CAMPO[campo] ?? campo,
    valor: valorResumido(campo, config, ctx),
    editavel: nivel(campo, ctx) === 'edicao',
  }));
  return itens.length > 0 ? { etapa, titulo: tituloDaEtapa(etapa, ctx.objetivos), itens } : null;
}

export function resumoPorEtapa(config: Registro, ctx: ContextoResumo): ResumoEtapa[] {
  return ETAPAS_DO_EDITOR.map((etapa) => resumo(etapa, config, ctx)).filter((r): r is ResumoEtapa => r !== null);
}

/** Itens que mudaram: os de A na ordem de A (saiu ou mudou), depois os novos de B. O horário segue a semana. */
function mudancasDosItens(campo: string, a: Map<string, Elemento>, b: Map<string, Elemento>): NonNullable<Mudanca['itens']> {
  const chaves = campo === 'horarios.faixas' ? DIAS_DA_SEMANA.map((d) => String(d.dia)) : [...new Set([...a.keys(), ...b.keys()])];
  // Base que entra ou sai: "Catálogo, revisão 1".
  const solto = (e: Elemento) => (campo === 'conhecimento.bases' ? `${e.nome}, ${e.valor}` : linha(e));
  return chaves.flatMap((chave): NonNullable<Mudanca['itens']> => {
    const antes = a.get(chave);
    const depois = b.get(chave);
    if (antes && !depois) return [{ tipo: 'removido', texto: campo === 'horarios.faixas' ? `${linha(antes)} → ${TEXTOS.semAtendimento}` : solto(antes) }];
    if (!antes && depois) return [{ tipo: 'adicionado', texto: solto(depois) }];
    if (!antes || !depois || antes.conteudo === depois.conteudo) return [];
    return [{ tipo: 'editado', texto: antes.valor === depois.valor ? `${depois.nome}: ${campo === 'objetivo.respostas' ? TEXTOS.respostaAlterada : TEXTOS.configuracaoAlterada}` : `${depois.nome}: ${antes.valor} → ${depois.valor}` }];
  });
}

function mudancaDoCampo(campo: string, configA: Registro, configB: Registro, ctx: ContextoResumo): Mudanca | null {
  const [de, para] = [lerCampo(configA, campo), lerCampo(configB, campo)];
  const lista = LISTAS[campo];
  let vazioAntes: boolean;
  let vazioDepois: boolean;
  let itens: Mudanca['itens'];
  if (lista) {
    const [a, b] = [porChave(lista(de, ctx, configA)), porChave(lista(para, ctx, configB))];
    itens = mudancasDosItens(campo, a, b);
    if (itens.length === 0) return null;
    [vazioAntes, vazioDepois] = [a.size === 0, b.size === 0];
  } else {
    const [a, b] = [normalizarEscalar(campo, de), normalizarEscalar(campo, para)];
    if (jsonCanonico(a) === jsonCanonico(b)) return null;
    [vazioAntes, vazioDepois] = [a === null, b === null];
  }
  return {
    campo,
    rotulo: ROTULO_CAMPO[campo] ?? campo,
    tipo: vazioAntes ? 'adicionado' : vazioDepois ? 'removido' : 'editado',
    ...(vazioAntes ? {} : { antes: valorResumido(campo, configA, ctx) }),
    ...(vazioDepois ? {} : { depois: valorResumido(campo, configB, ctx) }),
    ...(itens ? { itens } : {}),
    de: de ?? null,
    para: para ?? null,
  };
}

/**
 * O que mudou na etapa, de A para B. `null` = nada que este papel possa ver. A etapa basta existir em um dos lados; os
 * temas a evitar valem como estão em B (transferência desligada não vira "removido").
 */
export function diferenca(etapa: EtapaDoEditor, a: Registro, b: Registro, ctx: ContextoResumo): MudancasEtapa | null {
  if (!etapaExiste(etapa, a, ctx) && !etapaExiste(etapa, b, ctx)) return null;
  const mudancas = camposVisiveis(etapa, b, ctx)
    .map((campo) => mudancaDoCampo(campo, a, b, ctx))
    .filter((m): m is Mudanca => m !== null);
  return mudancas.length > 0 ? { etapa, titulo: tituloDaEtapa(etapa, ctx.objetivos), mudancas } : null;
}
