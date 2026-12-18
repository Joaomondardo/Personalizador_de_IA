import type { CategoriaAtendimento, PayloadProcessar } from './atendimento';
import { z } from 'zod';
import type { DecisaoEnvio } from './services/decisao-pos-execucao';
import { type LimpezaTelefone, ehChaveDeTelefone, limpezaDeTelefone, MARCA_TELEFONE } from './services/telefone-no-rastro';

/**
 * Rastro de execução em produção (docs/arquitetura/rastro-conversas-e-retencao.md). Uma linha por mensagem do contato com decisão
 * gravada: metadados em claro (ids, categoria, contadores, consumo) e o conteúdo inteiro CIFRADO. O telefone do contato é mascarado
 * em todo texto do conteúdo e, nas ferramentas, também somem as chaves de telefone. Limite conhecido: o motor corta cada item de
 * ferramenta/trecho em 8.000 caracteres. O motor novo mascara o telefone ANTES de cortar e marca `cortado: true` no item: o painel
 * só aplica a máscara normal. LEGADO: motor antigo (sem `cortado`) cortava antes de mascarar; para ele o painel ainda descarta a cauda
 * numérica de todo item que chega com 8.000 caracteres (`aparar` e `limparItemCortado`), a remover quando o motor antigo sair.
 */

/** Corte de cada resultado/argumentos de ferramenta (serializado) e de cada trecho: o rastro não cresce sem controle. */
export const MAX_CARACTERES_ITEM_RASTRO = 8000;
export const MAX_FERRAMENTAS_RASTRO = 30;
export const MAX_TRECHOS_RASTRO = 30;
/** Linha do tempo de uma conversa: no máximo as 500 mensagens mais recentes. */
export const MAX_LINHAS_CONVERSA = 500;
export const LIMITE_CONVERSAS_PADRAO = 20;
export const LIMITE_CONVERSAS_MAXIMO = 50;
/** Tamanho máximo do `pg_snapshot` em texto aceito no cursor da lista (cerca de 200 transações simultâneas). */
export const SNAPSHOT_CURSOR_MAX_CHARS = 4096;
/**
 * Tamanho máximo do cursor (`<JSON base64url>.<HMAC-SHA256 base64url>`) que a rota aceita. Pior caso real: snapshot de 4096 + id de
 * conversa de 200 caracteres (até 1200 com escapes JSON) + instantes e canal ~ 5,5 mil bytes de JSON = ~7,3 mil em base64url, mais
 * 1 do ponto e 43 da assinatura = ~7,4 mil: cabe em 8192 com folga (o teste do pior caso confere).
 */
export const CURSOR_CONVERSAS_MAX_CHARS = 8192;
/** Id de conversa e canal: o mesmo limite do payload do atendimento. */
export const IDENTIFICADOR_MAX_CHARS = 200;

const SUBSTITUTO_ISOLADO = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/**
 * Id de conversa ou canal vindo de fora (rota ou cursor): 1 a 200 caracteres, sem NUL (o Postgres recusa `\u0000` em texto: 500) e bem
 * formado em UTF-16 (um substituto isolado não vira UTF-8 e também derrubava a consulta).
 */
export const identificadorValido = (v: string): boolean =>
  v.length >= 1 && v.length <= IDENTIFICADOR_MAX_CHARS && !v.includes('\u0000') && !SUBSTITUTO_ISOLADO.test(v);

export interface FerramentaRastro {
  nome: string;
  argumentos: unknown;
  resultado: unknown;
  /** Presente quando argumentos ou resultado passaram de 8.000 caracteres e viraram texto cortado. */
  cortado?: true;
}

export interface TrechoRastro {
  fonte: string;
  texto: string;
  cortado?: true;
}

export interface AcaoRastro {
  acao: string;
  sucesso: boolean;
  simulada: boolean;
  /** Gravado como veio; o nome atual do canal é aplicado só ao servir ao cliente. */
  detalhe: string;
  /** Despedida que o agente escreveu ao transferir ou concluir (o que o contato recebeu nesse caso). */
  despedida?: string | null;
}

export interface ConteudoRastro {
  v: 1;
  /**
   * `telefone`: número do contato como veio do canal, para a Upp conferir com o UppChannel (só a visão `upp` o devolve; a conta cliente
   * nunca o recebe). Ausente nas linhas gravadas antes de 16/12/2026. Fica no conteúdo CIFRADO e sai com o rastro no prazo de retenção.
   */
  contato: { nome: string; telefone?: string };
  mensagem: { texto: string; tipo: string };
  /** `original`: o que o modelo respondeu (nulo sem motor). `enviada`: o que o contato recebeu, sem a assinatura. */
  resposta: { original: string | null; enviada: string[] };
  fontes: Array<{ tipo: string; nome: string; revisao: number }>;
  trechos: TrechoRastro[];
  ferramentas: FerramentaRastro[];
  acoes: AcaoRastro[];
  formatacao: { status: string; motivo: string | null } | null;
}

/** O que o rastro usa da saída do motor (forma estrutural de `SaidaExecucao`, sem importar o módulo `execucao` no domínio). */
export interface SaidaParaRastro {
  status: 'ok' | 'falha';
  resposta: string;
  codigoFalha: string | null;
  encerramento: 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida' | null;
  acoes: Array<{ acao: string; sucesso: boolean; simulada: boolean; detalhe: string; despedida?: string | null }>;
  fontes: Array<{ tipo: string; nome: string; revisao: number }>;
  consumo: { tokensEntrada: number; tokensSaida: number; duracaoMs: number };
  detalhes: {
    ferramentas: Array<{ nome: string; argumentos: unknown; resultado: unknown; cortado?: true }>;
    trechos: Array<{ fonte: string; texto: string; cortado?: true }>;
  } | null;
  formatacao?: { status: string; motivo: string | null } | null;
}

export interface VersaoParaRastro {
  versaoId: string;
  numero: number;
}

/** Metadados em claro (colunas de `execution_traces`) e o conteúdo a cifrar. */
export interface RastroMontado {
  agenteId: string;
  versaoId: string;
  versaoNumero: number;
  canalTipo: string;
  conversaId: string;
  mensagemId: string;
  requestId: string;
  categoria: CategoriaAtendimento;
  status: 'ok' | 'falha' | null;
  codigoFalha: string | null;
  encerramento: string | null;
  qtdFerramentas: number;
  qtdFontes: number;
  tokensEntrada: number;
  tokensSaida: number;
  duracaoMs: number;
  conteudo: ConteudoRastro;
}

/** Caractere que pode fazer parte de um telefone formatado (dígito, espaço, separador, `+`, sublinhado e travessões Unicode). */
const CARACTERE_DE_TELEFONE = /[\d\s().+\-/_\u2010-\u2015\u2212]/;

/**
 * Descarta a cauda formada só por dígitos e separadores (equivale a `/[\d\s().+\-\/_\u2010-\u2015\u2212]+$/`, em laço para não ter
 * custo quadrático em texto com longas sequências de espaços). Num item cortado pelo motor o fim pode ser o começo de um telefone
 * (ex.: os 12 primeiros dígitos), que nenhuma máscara reconhece.
 */
export function aparar(texto: string): string {
  let fim = texto.length;
  while (fim > 0 && CARACTERE_DE_TELEFONE.test(texto[fim - 1]!)) fim--;
  return texto.slice(0, fim);
}

/**
 * `"chave": valor` com valor texto (inclusive cortado no meio), lista, objeto ou escalar. Só para texto de JSON cortado, que não dá mais
 * para ler como estrutura; nunca roda sobre JSON inteiro serializado (quebraria o parse).
 */
const PAR_CHAVE_VALOR = /("(?:[^"\\]|\\.)*")(\s*:\s*)("(?:[^"\\]|\\.)*(?:"|$)|\[[^\]]*(?:\]|$)|\{[^}]*(?:\}|$)|[^,}\]\s"]*)/g;

function limparItemCortado(bruto: string, limpar: LimpezaTelefone): string {
  const cortado = aparar(bruto.slice(0, MAX_CARACTERES_ITEM_RASTRO));
  const semValores = cortado.replace(PAR_CHAVE_VALOR, (par, chave: string, separador: string) =>
    ehChaveDeTelefone(chave.slice(1, -1)) ? `${chave}${separador}"${MARCA_TELEFONE}"` : par,
  );
  return limpar.texto(semValores).slice(0, MAX_CARACTERES_ITEM_RASTRO);
}

/** Texto que já chegou no tamanho do corte do motor. JSON que se lê inteiro segue pelo caminho estrutural. */
function chegouCortado(v: unknown): v is string {
  if (typeof v !== 'string' || v.length < MAX_CARACTERES_ITEM_RASTRO) return false;
  try {
    const lido: unknown = JSON.parse(v);
    return lido === null || typeof lido !== 'object';
  } catch {
    return true;
  }
}

/** Valor dentro do limite fica como veio; acima, vira o texto serializado cortado em 8.000 caracteres. */
function cortarValor(valor: unknown): { valor: unknown; cortado: boolean } {
  const v = valor === undefined ? null : valor;
  const serializado = typeof v === 'string' ? v : (JSON.stringify(v) ?? 'null');
  if (serializado.length <= MAX_CARACTERES_ITEM_RASTRO) return { valor: v, cortado: false };
  return { valor: serializado.slice(0, MAX_CARACTERES_ITEM_RASTRO), cortado: true };
}

function itemDeFerramenta(v: unknown, limpar: LimpezaTelefone, motorCortou: boolean): { valor: unknown; cortado: boolean } {
  // Motor novo (`cortado: true`): o telefone já foi mascarado ANTES do corte; só a máscara estrutural normal do painel (defesa em
  // profundidade), sem apará a cauda numérica nem a passada de "chave": valor.
  if (motorCortou) return { valor: cortarValor(limpar.valor(v)).valor, cortado: true };
  // LEGADO (motor antigo, sem `cortado`) - remover quando todos os motores enviarem `cortado`: texto que chegou no tamanho do corte
  // tem a cauda numérica e os valores de chave de telefone descartados, depois a máscara. Os demais valores (inclusive JSON inteiro)
  // são limpos pela estrutura ANTES do corte do painel, que então nunca deixa meio telefone para trás.
  if (chegouCortado(v)) return { valor: limparItemCortado(v, limpar), cortado: true };
  return cortarValor(limpar.valor(v));
}

function ferramentaDoRastro(f: { nome: string; argumentos: unknown; resultado: unknown; cortado?: true }, limpar: LimpezaTelefone): FerramentaRastro {
  const motorCortou = f.cortado === true;
  const argumentos = itemDeFerramenta(f.argumentos, limpar, motorCortou);
  const resultado = itemDeFerramenta(f.resultado, limpar, motorCortou);
  return {
    nome: limpar.texto(f.nome),
    argumentos: argumentos.valor,
    resultado: resultado.valor,
    ...(motorCortou || argumentos.cortado || resultado.cortado ? { cortado: true as const } : {}),
  };
}

function trechoDoRastro(t: { fonte: string; texto: string; cortado?: true }, limpar: LimpezaTelefone): TrechoRastro {
  const fonte = limpar.texto(t.fonte);
  // Motor novo: já mascarou antes de cortar; só a máscara estrutural normal, sem apara de cauda.
  if (t.cortado === true) return { fonte, texto: limpar.texto(t.texto).slice(0, MAX_CARACTERES_ITEM_RASTRO), cortado: true };
  // LEGADO (motor antigo, sem `cortado`) - remover junto com `aparar`: trecho que chegou cortado (8.000 caracteres) recebe a mesma
  // limpeza do fim dos itens de ferramenta.
  if (t.texto.length >= MAX_CARACTERES_ITEM_RASTRO) return { fonte, texto: limparItemCortado(t.texto, limpar), cortado: true };
  const texto = limpar.texto(t.texto);
  if (texto.length <= MAX_CARACTERES_ITEM_RASTRO) return { fonte, texto };
  return { fonte, texto: texto.slice(0, MAX_CARACTERES_ITEM_RASTRO), cortado: true };
}

/**
 * Monta o rastro de uma mensagem. Função pura. `enviada` é o texto da decisão (`partes` ou `texto`), SEM a assinatura (aplicada no envio).
 * `saida` nula = o motor não foi chamado (`nao_textual`, `execucao_interrompida`): status nulo e consumo zerado.
 * `requestId` vazio = sem execução do motor (nada a ligar em `token_audits`/`action_logs`).
 * Telefone do contato: mascarado em TODO texto do conteúdo (nome, mensagem, resposta, ações, fontes, trechos, ferramentas); nas
 * ferramentas também saem as chaves de telefone (ver `services/telefone-no-rastro.ts`).
 */
export function montarRastro(
  d: PayloadProcessar,
  versao: VersaoParaRastro,
  decisao: DecisaoEnvio,
  saida: SaidaParaRastro | null,
  requestId: string,
): RastroMontado {
  const limpar = limpezaDeTelefone(d.contato.telefone);
  const t = limpar.texto;
  const ferramentas = saida?.detalhes?.ferramentas ?? [];
  const trechos = saida?.detalhes?.trechos ?? [];
  const fontes = saida?.fontes ?? [];
  const conteudo: ConteudoRastro = {
    v: 1,
    contato: { nome: t(d.contato.nome), ...(d.contato.telefone?.trim() ? { telefone: d.contato.telefone.trim().slice(0, 64) } : {}) },
    mensagem: { texto: t(d.mensagem.texto), tipo: d.mensagem.tipo },
    resposta: {
      original: saida ? t(saida.resposta) : null,
      enviada: (decisao.partes ?? (decisao.texto ? [decisao.texto] : [])).map(t),
    },
    fontes: fontes.map((f) => ({ tipo: f.tipo, nome: t(f.nome), revisao: f.revisao })),
    trechos: trechos.slice(0, MAX_TRECHOS_RASTRO).map((x) => trechoDoRastro(x, limpar)),
    ferramentas: ferramentas.slice(0, MAX_FERRAMENTAS_RASTRO).map((f) => ferramentaDoRastro(f, limpar)),
    acoes: (saida?.acoes ?? []).map((a) => ({
      acao: a.acao,
      sucesso: a.sucesso,
      simulada: a.simulada,
      detalhe: t(a.detalhe),
      ...(a.despedida ? { despedida: t(a.despedida) } : {}),
    })),
    formatacao: saida?.formatacao
      ? { status: saida.formatacao.status, motivo: saida.formatacao.motivo === null ? null : t(saida.formatacao.motivo) }
      : null,
  };
  return {
    agenteId: d.agenteId,
    versaoId: versao.versaoId,
    versaoNumero: versao.numero,
    canalTipo: d.canalTipo,
    conversaId: d.conversaId,
    mensagemId: d.mensagem.id,
    requestId,
    categoria: decisao.categoria,
    status: saida?.status ?? null,
    codigoFalha: saida?.codigoFalha ?? null,
    encerramento: saida?.encerramento ?? null,
    // Contadores reais (antes do corte de 30), para a lista não precisar decifrar.
    qtdFerramentas: ferramentas.length,
    qtdFontes: fontes.length,
    tokensEntrada: saida?.consumo.tokensEntrada ?? 0,
    tokensSaida: saida?.consumo.tokensSaida ?? 0,
    duracaoMs: saida?.consumo.duracaoMs ?? 0,
    conteudo,
  };
}

/** Linha conta como falha na lista (filtro "Só com falha" e contador). */
export const ehLinhaComFalha = (categoria: string, status: string | null): boolean => categoria === 'falha' || status === 'falha';

const esquemaConteudoV1 = z.object({
  v: z.literal(1),
  contato: z.object({ nome: z.string(), telefone: z.string().max(64).optional() }),
  mensagem: z.object({ texto: z.string(), tipo: z.string() }),
  resposta: z.object({ original: z.string().nullable(), enviada: z.array(z.string()) }),
  fontes: z.array(z.object({ tipo: z.string(), nome: z.string(), revisao: z.number() })),
  trechos: z.array(z.object({ fonte: z.string(), texto: z.string(), cortado: z.literal(true).optional() })),
  ferramentas: z.array(z.object({ nome: z.string(), argumentos: z.unknown(), resultado: z.unknown(), cortado: z.literal(true).optional() })),
  acoes: z.array(
    z.object({ acao: z.string(), sucesso: z.boolean(), simulada: z.boolean(), detalhe: z.string(), despedida: z.string().nullable().optional() }),
  ),
  formatacao: z.object({ status: z.string(), motivo: z.string().nullable() }).nullable(),
});

/**
 * Leitura defensiva do conteúdo decifrado: só a versão 1 é conhecida e a FORMA é conferida campo a campo. Versão desconhecida, JSON
 * ilegível ou forma inválida (ex.: `acoes` ausente): null, e a linha sai como indisponível, sem derrubar a conversa.
 */
export function lerConteudoRastro(json: string): ConteudoRastro | null {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  const r = esquemaConteudoV1.safeParse(v);
  return r.success ? (r.data as ConteudoRastro) : null;
}
