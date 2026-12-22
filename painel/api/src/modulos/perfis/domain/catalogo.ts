// Catálogo de agentes (E1.1). O agente do catálogo é o próprio perfil (`AgentProfile`), com três dados a mais:
// a situação no catálogo, os objetivos permitidos e os campos obrigatórios. Decisões de 18/12 (rodada 6).

export const SITUACOES_CATALOGO = ['RASCUNHO', 'PUBLICADO'] as const;
/** Só `PUBLICADO` aparece ao cliente para escolher. Separada de `ativo`: um modelo em rascunho continua servindo os agentes que já nasceram dele. */
export type SituacaoCatalogo = (typeof SITUACOES_CATALOGO)[number];

import { linkHttpValido } from '../../../compartilhado/domain/link';

export const TIPOS_PERGUNTA = ['texto', 'sim_nao', 'escolha', 'multipla', 'link'] as const;
/**
 * Texto curto, sim ou não, escolha de uma opção ou de várias opções (`multipla`, esteira por agente de 20/12), definidas pela Upp, ou
 * link (`link`, 21/12: só endereço que começa com http:// ou https://).
 */
export type TipoPergunta = (typeof TIPOS_PERGUNTA)[number];

/**
 * Opção de pergunta de escolha ou de várias opções (João, 21/12). A resposta do agente guarda o `id`, que não muda quando a Upp troca o
 * `texto`. Opção gravada antes disto (só o texto) é lida com o id pela posição (`op-1`, `op-2`...), o mesmo que a migração grava.
 */
export interface OpcaoPergunta {
  /** Mesmo formato do id de objetivo. Estável. */
  id: string;
  texto: string;
}

/**
 * Condição simples do "obrigatório se" (PR T2; G13, opção (a) do Ruda, 21/12): ou uma pergunta do objetivo escolhido tem certa resposta
 * (`resposta` é o id da opção na escolha e na várias opções; `true` ou `false` no sim ou não), ou o objetivo escolhido é um dos da lista.
 * Sem E/OU: uma condição só.
 */
export type CondicaoObrigatorio = { pergunta: string; resposta: string | boolean } | { objetivos: string[] };

/**
 * Pergunta de um objetivo (Frente P, decisão do João em 20/12/2026). Cada pergunta vira um campo da etapa do objetivo (passo 2 da esteira); ninguém é
 * obrigado a responder. A Upp define o texto, o tipo e, conforme o tipo, o limite do texto curto ou as opções.
 */
export interface PerguntaObjetivo {
  /** Mesmo formato do id de objetivo. Estável: a resposta do agente guarda este id. O mesmo id em objetivos diferentes é a mesma pergunta (a resposta acompanha a troca de objetivo). */
  id: string;
  texto: string;
  tipo: TipoPergunta;
  /** Só `texto`: máximo de caracteres da resposta. Ausente = `LIMITE_RESPOSTA_PADRAO`. */
  limite?: number;
  /** Só `escolha` e `multipla`: as opções que a Upp definiu (2 a `MAXIMO_OPCOES_PERGUNTA`). */
  opcoes?: OpcaoPergunta[];
  /** Só `multipla`: quantas opções o cliente pode marcar, no máximo (1 a o número de opções; o "Outro" conta). Ausente = todas. */
  maximo?: number;
  /**
   * Só `multipla`: o cliente pode marcar "Outro" e escrever um texto de até `LIMITE_OUTRO` caracteres (esteira: "Outro (texto, até 60)").
   * O "Outro" conta para o máximo de marcações. Ausente = não pode.
   */
  permiteOutro?: boolean;
  /**
   * Obrigatória (esteira por agente, 20/12; regra aprovada pelo João em 21/12): sem resposta, o agente não publica e, na criação, a etapa do objetivo
   * (passo 2 da esteira, G4) não avança. Ausente = opcional (a regra da Frente P).
   */
  obrigatoria?: boolean;
  /**
   * Obrigatória se (PR T2, G13): a pergunta passa a ser obrigatória quando a condição vale (outra pergunta do mesmo objetivo tem certa
   * resposta). Condição falsa: volta ao nível que tinha (`obrigatoria`). Só o texto de uma condição simples; sem E/OU.
   */
  obrigatoriaSe?: CondicaoObrigatorio;
  /**
   * Só pergunta opcional: o risco de deixar sem resposta, mostrado ao cliente no aviso "Estou ciente" (esteira, seção 1.4). Texto da Upp,
   * vai à tela do cliente e nunca ao prompt.
   */
  aviso?: string;
  /** Só `sim_nao`, opcionais: orientação da Upp que vai ao prompt quando a resposta é sim (ou não). Nunca aparece para o cliente. */
  instrucaoSim?: string;
  instrucaoNao?: string;
}

/** O "Outro" de uma pergunta de várias opções vai na lista de marcadas como `outro:<texto>` (o id de opção nunca tem dois-pontos). */
export const PREFIXO_OUTRO = 'outro:';
export const LIMITE_OUTRO = 60;
export const LIMITE_LINK = 300;

const umaLinhaSo = (t: string) => t.trim().replace(/\s+/g, ' ');
export const ehOutro = (valor: string): boolean => valor.trimStart().startsWith(PREFIXO_OUTRO);
/** O texto digitado no "Outro", numa linha só e sem os espaços das pontas (`''` = marcado e vazio). */
export const textoDoOutro = (valor: string): string => umaLinhaSo(valor.trimStart().slice(PREFIXO_OUTRO.length));

/**
 * O id da opção de hoje para o valor guardado: o próprio id ou, no formato antigo, o texto da opção. `null` = não é opção desta pergunta
 * (a opção saiu do catálogo, ou o texto antigo não bate com nenhuma).
 */
export function idDaOpcao(p: Pick<PerguntaObjetivo, 'opcoes'>, valor: string): string | null {
  const v = valor.trim();
  const opcoes = p.opcoes ?? [];
  return (opcoes.find((o) => o.id === v) ?? opcoes.find((o) => o.texto === v))?.id ?? null;
}

/** O texto de hoje da opção guardada (pelo id ou, no formato antigo, pelo texto). `null` = a opção não existe mais. */
export function textoDaOpcao(p: Pick<PerguntaObjetivo, 'opcoes'>, valor: string): string | null {
  const id = idDaOpcao(p, valor);
  return id === null ? null : ((p.opcoes ?? []).find((o) => o.id === id)?.texto ?? null);
}

/**
 * O que vale, hoje, de uma resposta de várias opções: os ids das opções que ainda existem (na ordem em que foram marcadas, sem repetir)
 * e o texto do "Outro" (só quando a pergunta permite e há texto).
 */
export function marcadasDaResposta(p: PerguntaObjetivo, valor: unknown): { ids: string[]; outro: string | null } {
  const ids: string[] = [];
  let outro: string | null = null;
  for (const v of Array.isArray(valor) ? valor : []) {
    if (typeof v !== 'string') continue;
    if (ehOutro(v)) {
      const t = textoDoOutro(v);
      if (p.permiteOutro === true && t !== '' && tamanho(t) <= LIMITE_OUTRO && outro === null) outro = t;
      continue;
    }
    const id = idDaOpcao(p, v);
    if (id !== null && !ids.includes(id)) ids.push(id);
  }
  return { ids, outro };
}

/**
 * A pergunta tem resposta que serve ao tipo dela (vale para a obrigatória): sim ou não respondido (o "Não" conta), texto com conteúdo,
 * link válido, escolha entre as opções de hoje, ou ao menos uma opção de hoje marcada (ou o "Outro" com texto). Resposta de outro tipo (a
 * Upp trocou o tipo da pergunta) e opção que saiu do catálogo não contam.
 */
export function respondida(p: PerguntaObjetivo, valor: unknown): boolean {
  if (p.tipo === 'sim_nao') return typeof valor === 'boolean';
  if (p.tipo === 'multipla') {
    const { ids, outro } = marcadasDaResposta(p, valor);
    return ids.length > 0 || outro !== null;
  }
  if (typeof valor !== 'string' || valor.trim() === '') return false;
  if (p.tipo === 'link') return tamanho(valor.trim()) <= LIMITE_LINK && linkHttpValido(valor);
  return p.tipo === 'texto' || idDaOpcao(p, valor) !== null;
}

/**
 * Resposta do cliente: texto curto, link, o id da opção escolhida, sim/não (true/false) ou a lista dos ids das opções marcadas
 * (`multipla`, com o "Outro" como `outro:<texto>`). Sem resposta, sem chave. Resposta gravada antes de 21/12 traz o texto da opção no
 * lugar do id: é lida do mesmo jeito e vira id na próxima gravação (e na migração).
 */
export type RespostaObjetivo = string | boolean | string[];
export type RespostasObjetivo = Record<string, RespostaObjetivo>;

export const LIMITE_RESPOSTA_PADRAO = 300;
export const LIMITE_RESPOSTA_MAXIMO = 1000;
export const MAXIMO_PERGUNTAS_OBJETIVO = 10;
export const MAXIMO_OPCOES_PERGUNTA = 10;
export const MAXIMO_TEXTO_PERGUNTA = 300;
export const MAXIMO_TEXTO_OPCAO = 80;
export const MAXIMO_INSTRUCAO_PERGUNTA = 500;

/** Objetivo que o cliente pode escolher para o agente (C1, `objetivosPermitidos`). A lista é definida pela Upp em cada agente do catálogo. */
export interface ObjetivoCatalogo {
  /** Letras minúsculas, números e hífen (até 40). Estável: o agente guarda o id escolhido. */
  id: string;
  titulo: string;
  descricao: string;
  /** Perguntas que o cliente responde depois de escolher o objetivo (antes eram só dicas, `perguntasGuia`). */
  perguntas: PerguntaObjetivo[];
  exemplos: string[];
  /**
   * O que este objetivo exige do agente para publicar (PR T2): base de conhecimento, site da empresa ou uma habilidade ligada. Cada
   * exigência pode ter a sua condição (uma resposta do próprio objetivo). Sem `exige`, nada além do que o perfil já pede.
   */
  exige?: ExigenciaDoObjetivo[];
}

/** Campo que um objetivo pode exigir: a base, o site da empresa ou `habilidade:<chave>`. */
export interface ExigenciaDoObjetivo {
  campo: string;
  /** Só vale quando a pergunta do objetivo tem esta resposta. Ausente = vale sempre que o objetivo é o escolhido. */
  se?: { pergunta: string; resposta: string | boolean };
}
export const CAMPOS_EXIGIVEIS = ['conhecimento.bases', 'empresa.site'] as const;
const campoExigivelValido = (campo: string): boolean => (CAMPOS_EXIGIVEIS as readonly string[]).includes(campo) || /^habilidade:[a-z0-9_]{1,40}$/.test(campo);

/**
 * Ids da lista C2 (`docs/contratos/c2-lista-de-ids.md`) que podem ser marcados como obrigatórios num agente do catálogo.
 * Ficam fora os que saem (`tom.exemplo`, `tom.formato`, `tom.notas`, `comportamento.descricao`) e as respostas às perguntas do objetivo (`objetivo.respostas`: a obrigatoriedade é de cada pergunta, `obrigatoria`, conferida na validação de publicação; o obrigatório do perfil é a escolha, `objetivo.id`, DEV-364), os derivados e os dados
 * da empresa (que são pedidos uma vez, em "Sobre a empresa", e não por agente). Alguns ainda não existem na configuração
 * (`identidade.saudacao`, `identidade.encerramento`, `horarios.*`): a pendência de publicação deles é da E4/E5.
 * Id novo entra pela C2 (dono: João) antes de entrar aqui.
 */
export const IDS_OBRIGAVEIS: readonly string[] = [
  'identidade.nome',
  'identidade.saudacao',
  'identidade.encerramento',
  'objetivo.id',
  'horarios.faixas',
  'horarios.mensagemFora',
  'regras.conduta',
  'regras.cliente',
  'habilidades.ativas',
  'formatacao.modelo',
  'ia.provedorId',
  'ia.modelo',
  'conhecimento.bases',
];

/** Obrigatórios em todo agente (18/12): nome, saudação e horário. O encerramento é opcional e não entra aqui. */
export const OBRIGATORIOS_FIXOS: readonly string[] = ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'];

/**
 * Card da base de conhecimento (E3, DEV-363; versão enxuta aprovada pelo João em 18/12, respostas item 53): o que o agente precisa
 * saber, guiado. O card é dado do agente do catálogo, não código por agente. O conteúdo entra como itens da base (texto, pergunta e
 * resposta, PDF, imagem e link), cada um marcado com o `id` do card. Arquivo nunca é obrigatório.
 */
export interface CardBase {
  /** Mesmo formato do id de objetivo. Estável: o item da base guarda o id do card. */
  id: string;
  titulo: string;
  /** "Para que serve": o que o agente faz com esse conhecimento. */
  paraQueServe: string;
  /** Exemplo de conteúdo (inventado, nunca dado real de cliente). */
  exemplo: string;
  /** O que preencher no card: os "campos principais", um por linha. */
  orientacoes: string[];
  /** Obrigatório bloqueia a publicação do agente enquanto não houver item pronto no card; recomendado não bloqueia. */
  obrigatorio: boolean;
  /** Obrigatório se (PR T2): com a condição verdadeira o card é obrigatório; falsa, volta ao nível de `obrigatorio`. */
  obrigatorioSe?: CondicaoObrigatorio;
}

/**
 * 3 a 4 cards por agente, de 1 a 3 obrigatórios (respostas, item 53). O mínimo só vale para o modelo publicado que TEM cards: perfil sem
 * cards (os de demonstração "Atendimento geral" e "Pré-vendas") continua publicável, sem base guiada. Decidido pelo João em 18/12.
 */
export const MAXIMO_CARDS = 4;
export const MINIMO_CARDS_PUBLICADO = 3;
export const MAXIMO_CARDS_OBRIGATORIOS = 3;
export const MAXIMO_ORIENTACOES_CARD = 10;

/**
 * Selos do cartão do catálogo (esteira por agente, seção 3). Limites aprovados pelo João em 21/12: a esteira traz de 1 a 2 selos de até 28 caracteres;
 * o teto de 3 selos de 40 caracteres deixa folga para a Upp ajustar sem estourar o cartão.
 */
export const MAXIMO_SELOS = 3;
export const MAXIMO_TEXTO_SELO = 40;

export const MAXIMO_OBJETIVOS = 20;
export const MAXIMO_ITENS_OBJETIVO = 10;
const ID_OBJETIVO = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface ProblemaCatalogo {
  campo: string;
  mensagem: string;
}

/** Selos do cartão: até MAXIMO_SELOS, cada um de 1 a MAXIMO_TEXTO_SELO caracteres em uma linha só, sem repetir (ignora caixa e espaços das pontas). */
export function validarSelos(selos: readonly string[]): ProblemaCatalogo[] {
  const problemas: ProblemaCatalogo[] = [];
  if (selos.length > MAXIMO_SELOS) problemas.push({ campo: 'selos', mensagem: `Use no máximo ${MAXIMO_SELOS} selos.` });
  const vistos = new Set<string>();
  selos.forEach((s, i) => {
    const texto = s.trim();
    if (!texto) problemas.push({ campo: `selos.${i}`, mensagem: 'O selo não pode ficar vazio.' });
    else if (/[\r\n]/.test(texto)) problemas.push({ campo: `selos.${i}`, mensagem: 'O selo cabe em uma linha só.' });
    else if (texto.length > MAXIMO_TEXTO_SELO) problemas.push({ campo: `selos.${i}`, mensagem: `Use até ${MAXIMO_TEXTO_SELO} caracteres no selo.` });
    else if (vistos.has(texto.toLowerCase())) problemas.push({ campo: `selos.${i}`, mensagem: 'Este selo já está na lista.' });
    vistos.add(texto.toLowerCase());
  });
  return problemas;
}

/** Lê os selos gravados (JSON), descartando o que não é texto ou está vazio. */
export function lerSelos(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim());
}

/** Os obrigatórios fixos sempre presentes, sem repetição, na ordem da lista C2. */
export function normalizarObrigatorios(obrigatorios: readonly string[]): string[] {
  const marcados = new Set([...OBRIGATORIOS_FIXOS, ...obrigatorios]);
  return IDS_OBRIGAVEIS.filter((id) => marcados.has(id));
}

export function validarCatalogo(dados: { objetivos?: ObjetivoCatalogo[]; obrigatorios?: string[]; cardsBase?: CardBase[]; situacaoCatalogo?: SituacaoCatalogo }): ProblemaCatalogo[] {
  const problemas: ProblemaCatalogo[] = [];
  for (const id of dados.obrigatorios ?? []) {
    if (!IDS_OBRIGAVEIS.includes(id)) problemas.push({ campo: 'obrigatorios', mensagem: `Campo "${id}" não está na lista C2 de campos obrigáveis.` });
  }
  const objetivos = dados.objetivos ?? [];
  if (objetivos.length > MAXIMO_OBJETIVOS) problemas.push({ campo: 'objetivos', mensagem: `Use no máximo ${MAXIMO_OBJETIVOS} objetivos.` });
  const vistos = new Set<string>();
  objetivos.forEach((o, i) => {
    if (!ID_OBJETIVO.test(o.id)) problemas.push({ campo: `objetivos.${i}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(o.id)) problemas.push({ campo: `objetivos.${i}.id`, mensagem: 'Já existe um objetivo com este id.' });
    vistos.add(o.id);
    problemas.push(...validarPerguntas(o.perguntas, `objetivos.${i}.perguntas`));
    (o.perguntas ?? []).forEach((p, j) => {
      if (!p.obrigatoriaSe) return;
      const onde = `objetivos.${i}.perguntas.${j}.obrigatoriaSe`;
      // A pergunta só depende de outra do MESMO objetivo, nunca de si mesma.
      if ('pergunta' in p.obrigatoriaSe && p.obrigatoriaSe.pergunta === p.id) problemas.push({ campo: onde, mensagem: 'A pergunta não pode depender da própria resposta.' });
      else if ('objetivos' in p.obrigatoriaSe) problemas.push({ campo: onde, mensagem: 'Na pergunta, a condição é a resposta de outra pergunta do mesmo objetivo.' });
      else problemas.push(...validarCondicao(p.obrigatoriaSe, onde, [o]));
    });
    (o.exige ?? []).forEach((e, j) => {
      const onde = `objetivos.${i}.exige.${j}`;
      if (!campoExigivelValido(e.campo)) problemas.push({ campo: `${onde}.campo`, mensagem: 'Use conhecimento.bases, empresa.site ou habilidade:<chave>.' });
      if (e.se) problemas.push(...validarCondicao(e.se, `${onde}.se`, [o]));
    });
  });
  (dados.cardsBase ?? []).forEach((c, i) => {
    if (c.obrigatorioSe) problemas.push(...validarCondicao(c.obrigatorioSe, `cardsBase.${i}.obrigatorioSe`, objetivos));
  });
  problemas.push(...validarCards(dados.cardsBase, dados.situacaoCatalogo));
  return problemas;
}

/** Confere uma condição contra os objetivos: a pergunta existe e a resposta é do tipo dela; os objetivos existem. */
export function validarCondicao(c: CondicaoObrigatorio, onde: string, objetivos: readonly ObjetivoCatalogo[]): ProblemaCatalogo[] {
  if ('objetivos' in c) {
    if (c.objetivos.length === 0) return [{ campo: onde, mensagem: 'Escolha ao menos um objetivo.' }];
    return c.objetivos.some((id) => !objetivos.some((o) => o.id === id)) ? [{ campo: onde, mensagem: 'Um dos objetivos da condição não existe neste agente.' }] : [];
  }
  const p = objetivos.flatMap((o) => o.perguntas ?? []).find((x) => x.id === c.pergunta);
  if (!p) return [{ campo: onde, mensagem: 'A pergunta da condição não existe neste agente.' }];
  if (p.tipo === 'sim_nao') return typeof c.resposta === 'boolean' ? [] : [{ campo: onde, mensagem: 'Nesta pergunta a resposta da condição é Sim ou Não.' }];
  if (p.tipo === 'escolha' || p.tipo === 'multipla') {
    return typeof c.resposta === 'string' && (p.opcoes ?? []).some((o) => o.id === c.resposta) ? [] : [{ campo: onde, mensagem: 'A resposta da condição precisa ser uma das opções da pergunta.' }];
  }
  return [{ campo: onde, mensagem: 'Use uma pergunta de sim ou não, de escolha ou de várias opções.' }];
}

/** O objetivo escolhido e as respostas do agente, como a condição os lê. */
export interface EscolhaDoAgente {
  id?: string | null;
  respostas?: Readonly<Record<string, unknown>>;
}

/** A condição vale hoje? Sem objetivo escolhido, ou com pergunta que o objetivo escolhido não tem, não vale. */
export function condicaoVale(c: CondicaoObrigatorio, objetivos: readonly ObjetivoCatalogo[], escolha: EscolhaDoAgente | undefined): boolean {
  if (!escolha?.id) return false;
  if ('objetivos' in c) return c.objetivos.includes(escolha.id);
  const p = objetivos.find((o) => o.id === escolha.id)?.perguntas?.find((x) => x.id === c.pergunta);
  if (!p) return false;
  const valor = escolha.respostas?.[p.id];
  if (p.tipo === 'sim_nao') return typeof c.resposta === 'boolean' && valor === c.resposta;
  if (typeof c.resposta !== 'string') return false;
  if (p.tipo === 'multipla') return marcadasDaResposta(p, valor).ids.includes(c.resposta);
  return typeof valor === 'string' && idDaOpcao(p, valor) === c.resposta;
}

/**
 * Por que a condição vale, para a mensagem da pendência (texto aprovado pelo João em 21/12, PR T2): "a resposta de "<pergunta>" é "<resposta>"" ou "o
 * objetivo escolhido é "<título>"". Condição que não vale: sem motivo.
 */
export function motivoDaCondicao(c: CondicaoObrigatorio, objetivos: readonly ObjetivoCatalogo[], escolha: EscolhaDoAgente | undefined): string | undefined {
  if (!condicaoVale(c, objetivos, escolha)) return undefined;
  if ('objetivos' in c) return `o objetivo escolhido é "${objetivos.find((o) => o.id === escolha?.id)?.titulo ?? escolha?.id}"`;
  const p = objetivos.find((o) => o.id === escolha?.id)?.perguntas?.find((x) => x.id === c.pergunta);
  if (!p) return undefined;
  if (p.tipo === 'sim_nao') return `a resposta de "${p.texto}" é "${c.resposta === true ? 'Sim' : 'Não'}"`;
  const texto = (p.opcoes ?? []).find((o) => o.id === c.resposta)?.texto ?? String(c.resposta);
  return `a resposta de "${p.texto}" ${p.tipo === 'multipla' ? 'inclui' : 'é'} "${texto}"`;
}

/** O nível de hoje do card: obrigatório de base, ou obrigatório porque a condição vale (PR T2). */
export function cardObrigatorioAgora(card: Pick<CardBase, 'obrigatorio' | 'obrigatorioSe'>, objetivos: readonly ObjetivoCatalogo[], escolha: EscolhaDoAgente | undefined): boolean {
  return card.obrigatorio || (card.obrigatorioSe !== undefined && condicaoVale(card.obrigatorioSe, objetivos, escolha));
}

/** A pergunta é obrigatória hoje: de base, ou porque a condição vale (PR T2). */
export function perguntaObrigatoriaAgora(p: Pick<PerguntaObjetivo, 'obrigatoria' | 'obrigatoriaSe'>, objetivos: readonly ObjetivoCatalogo[], escolha: EscolhaDoAgente | undefined): boolean {
  return p.obrigatoria === true || (p.obrigatoriaSe !== undefined && condicaoVale(p.obrigatoriaSe, objetivos, escolha));
}

/** O que o agente já tem, para conferir as exigências do objetivo. */
export interface FatosDeExigencia {
  /** Site da empresa (rascunho de "Sobre a empresa"). */
  site: string;
  /** Chaves das habilidades ligadas no rascunho. */
  habilidades: readonly string[];
  totalVinculos: number;
}

/** As exigências do objetivo escolhido que valem agora e que o agente ainda não atende. */
export function exigenciasNaoAtendidas(objetivos: readonly ObjetivoCatalogo[], escolha: EscolhaDoAgente | undefined, fatos: FatosDeExigencia): ExigenciaDoObjetivo[] {
  if (!escolha?.id) return [];
  const exige = objetivos.find((o) => o.id === escolha.id)?.exige ?? [];
  return exige.filter((e) => {
    if (e.se && !condicaoVale(e.se, objetivos, escolha)) return false;
    if (e.campo === 'conhecimento.bases') return fatos.totalVinculos === 0;
    if (e.campo === 'empresa.site') return fatos.site.trim() === '';
    return e.campo.startsWith('habilidade:') && !fatos.habilidades.includes(e.campo.slice('habilidade:'.length));
  });
}

/** Cards ausentes no corpo não são conferidos (o PUT preserva os gravados). O mínimo de 3 e o de 1 obrigatório só valem para publicar com cards. */
export function validarCards(cards: CardBase[] | undefined, situacao: SituacaoCatalogo | undefined): ProblemaCatalogo[] {
  if (cards === undefined) return [];
  const problemas: ProblemaCatalogo[] = [];
  if (cards.length > MAXIMO_CARDS) problemas.push({ campo: 'cardsBase', mensagem: `Use no máximo ${MAXIMO_CARDS} cards da base por agente.` });
  const obrigatorios = cards.filter((c) => c.obrigatorio).length;
  if (obrigatorios > MAXIMO_CARDS_OBRIGATORIOS) problemas.push({ campo: 'cardsBase', mensagem: `Marque no máximo ${MAXIMO_CARDS_OBRIGATORIOS} cards como obrigatórios.` });
  if (situacao === 'PUBLICADO' && cards.length > 0 && (cards.length < MINIMO_CARDS_PUBLICADO || obrigatorios + cards.filter((c) => !c.obrigatorio && c.obrigatorioSe).length < 1)) {
    problemas.push({ campo: 'cardsBase', mensagem: `Para publicar no catálogo, o agente precisa de ${MINIMO_CARDS_PUBLICADO} a ${MAXIMO_CARDS} cards da base, com pelo menos 1 obrigatório.` });
  }
  const vistos = new Set<string>();
  cards.forEach((c, i) => {
    if (!ID_OBJETIVO.test(c.id)) problemas.push({ campo: `cardsBase.${i}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(c.id)) problemas.push({ campo: `cardsBase.${i}.id`, mensagem: 'Já existe um card com este id.' });
    vistos.add(c.id);
  });
  return problemas;
}

/** Lê os cards gravados (JSON), descartando o que não tem o formato esperado. */
export function lerCards(valor: unknown): CardBase[] {
  if (!Array.isArray(valor)) return [];
  const texto = (v: unknown) => (typeof v === 'string' ? v : '');
  return valor
    .filter((c): c is Record<string, unknown> => c !== null && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string')
    .map((c) => ({
      id: texto(c.id),
      titulo: texto(c.titulo),
      paraQueServe: texto(c.paraQueServe),
      exemplo: texto(c.exemplo),
      orientacoes: Array.isArray(c.orientacoes) ? c.orientacoes.filter((o): o is string => typeof o === 'string') : [],
      obrigatorio: c.obrigatorio === true,
      ...(lerCondicao(c.obrigatorioSe) ? { obrigatorioSe: lerCondicao(c.obrigatorioSe)! } : {}),
    }));
}

/** Lê as exigências gravadas no objetivo (JSON); descarta o que não tem o formato esperado. */
export function lerExigencias(valor: unknown): ExigenciaDoObjetivo[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((e): ExigenciaDoObjetivo[] => {
    if (e === null || typeof e !== 'object' || typeof (e as Record<string, unknown>).campo !== 'string') return [];
    const se = lerCondicao((e as Record<string, unknown>).se);
    return [{ campo: (e as { campo: string }).campo, ...(se && 'pergunta' in se ? { se } : {}) }];
  });
}

/** Lê a condição gravada (JSON); `undefined` se não tem o formato de uma condição simples. */
export function lerCondicao(v: unknown): CondicaoObrigatorio | undefined {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.objetivos)) {
    const lista = o.objetivos.filter((x): x is string => typeof x === 'string');
    return lista.length > 0 ? { objetivos: lista } : undefined;
  }
  if (typeof o.pergunta === 'string' && (typeof o.resposta === 'string' || typeof o.resposta === 'boolean')) return { pergunta: o.pergunta, resposta: o.resposta };
  return undefined;
}

function tamanho(t: string): number {
  return Array.from(t).length;
}

/**
 * Lê as opções de uma pergunta, no formato de hoje (`{ id, texto }`) ou no antigo (só o texto). Opção sem id recebe o próximo `op-N` livre
 * (o maior N já usado mais 1): numa lista só de textos isso dá `op-1`, `op-2`... pela posição, como a migração grava no banco.
 */
export function lerOpcoes(valor: unknown): OpcaoPergunta[] {
  if (!Array.isArray(valor)) return [];
  const itens = valor
    .map((o): { id?: string; texto: string } | null => {
      if (typeof o === 'string') return { texto: o };
      if (o !== null && typeof o === 'object' && typeof (o as Record<string, unknown>).texto === 'string') {
        const r = o as Record<string, unknown>;
        return { ...(typeof r.id === 'string' && r.id.trim() !== '' ? { id: r.id.trim() } : {}), texto: r.texto as string };
      }
      return null;
    })
    .filter((o): o is { id?: string; texto: string } => o !== null);
  let proximo = Math.max(0, ...itens.map((o) => Number(/^op-(\d+)$/.exec(o.id ?? '')?.[1] ?? 0))) + 1;
  return itens.map((o) => ({ id: o.id ?? `op-${proximo++}`, texto: o.texto.trim() }));
}

/** Conferência da definição das perguntas de um objetivo (o que a Upp grava no catálogo). */
export function validarPerguntas(perguntas: PerguntaObjetivo[] | undefined, base: string): ProblemaCatalogo[] {
  if (perguntas === undefined) return [];
  const problemas: ProblemaCatalogo[] = [];
  if (perguntas.length > MAXIMO_PERGUNTAS_OBJETIVO) problemas.push({ campo: base, mensagem: `Use no máximo ${MAXIMO_PERGUNTAS_OBJETIVO} perguntas por objetivo.` });
  const vistos = new Set<string>();
  perguntas.forEach((p, i) => {
    const onde = `${base}.${i}`;
    if (!ID_OBJETIVO.test(p.id)) problemas.push({ campo: `${onde}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(p.id)) problemas.push({ campo: `${onde}.id`, mensagem: 'Já existe uma pergunta com este id neste objetivo.' });
    vistos.add(p.id);
    if (p.texto.trim().length === 0 || tamanho(p.texto) > MAXIMO_TEXTO_PERGUNTA) problemas.push({ campo: `${onde}.texto`, mensagem: `Use de 1 a ${MAXIMO_TEXTO_PERGUNTA} caracteres.` });
    if (!TIPOS_PERGUNTA.includes(p.tipo)) problemas.push({ campo: `${onde}.tipo`, mensagem: 'Use texto, sim_nao, escolha, multipla ou link.' });
    if (p.permiteOutro === true && p.tipo !== 'multipla') problemas.push({ campo: `${onde}.permiteOutro`, mensagem: 'Só a pergunta de várias opções pode ter a opção "Outro".' });
    if (p.tipo === 'texto' && p.limite !== undefined && (!Number.isInteger(p.limite) || p.limite < 1 || p.limite > LIMITE_RESPOSTA_MAXIMO)) {
      problemas.push({ campo: `${onde}.limite`, mensagem: `Use um número inteiro de 1 a ${LIMITE_RESPOSTA_MAXIMO}.` });
    }
    if (p.tipo === 'escolha' || p.tipo === 'multipla') {
      const lista = p.opcoes ?? [];
      const opcoes = lista.map((o) => o.texto.trim());
      const ids = lista.map((o) => o.id);
      if (opcoes.length < 2 || opcoes.length > MAXIMO_OPCOES_PERGUNTA) problemas.push({ campo: `${onde}.opcoes`, mensagem: `Informe de 2 a ${MAXIMO_OPCOES_PERGUNTA} opções.` });
      else if (opcoes.some((o) => o.length === 0 || tamanho(o) > MAXIMO_TEXTO_OPCAO)) problemas.push({ campo: `${onde}.opcoes`, mensagem: `Cada opção tem de 1 a ${MAXIMO_TEXTO_OPCAO} caracteres.` });
      else if (new Set(opcoes).size !== opcoes.length) problemas.push({ campo: `${onde}.opcoes`, mensagem: 'Não repita opções.' });
      else if (ids.some((id) => !ID_OBJETIVO.test(id)) || new Set(ids).size !== ids.length) problemas.push({ campo: `${onde}.opcoes`, mensagem: 'Cada opção precisa de um id próprio, com letras minúsculas, números e hífen (até 40).' });
      const marcaveis = opcoes.length + (p.tipo === 'multipla' && p.permiteOutro === true ? 1 : 0);
      if (p.tipo === 'multipla' && p.maximo !== undefined && (!Number.isInteger(p.maximo) || p.maximo < 1 || p.maximo > marcaveis)) {
        problemas.push({ campo: `${onde}.maximo`, mensagem: 'Use um número inteiro de 1 até o número de opções.' });
      }
    }
    if (p.aviso !== undefined && tamanho(p.aviso) > MAXIMO_TEXTO_PERGUNTA) problemas.push({ campo: `${onde}.aviso`, mensagem: `Use no máximo ${MAXIMO_TEXTO_PERGUNTA} caracteres.` });
    for (const chave of ['instrucaoSim', 'instrucaoNao'] as const) {
      const t = p[chave];
      if (t !== undefined && tamanho(t) > MAXIMO_INSTRUCAO_PERGUNTA) problemas.push({ campo: `${onde}.${chave}`, mensagem: `Use no máximo ${MAXIMO_INSTRUCAO_PERGUNTA} caracteres.` });
    }
  });
  return problemas;
}

/** Limite de caracteres da resposta de texto curto. */
export const limiteDaPergunta = (p: PerguntaObjetivo): number => p.limite ?? LIMITE_RESPOSTA_PADRAO;

/**
 * Pergunta só com o que o tipo usa (limite só no texto, opções só na escolha e na múltipla, máximo e "Outro" só na múltipla, orientações
 * só no sim ou não; o link não tem nada além do texto), com os textos aparados. `obrigatoria` só quando verdadeira; `aviso` só na pergunta
 * opcional e com texto.
 */
export function normalizarPergunta(p: PerguntaObjetivo): PerguntaObjetivo {
  const aviso = p.obrigatoria ? '' : (p.aviso ?? '').trim();
  const condicao = p.obrigatoriaSe ? lerCondicao(p.obrigatoriaSe) : undefined;
  const base = { id: p.id, texto: p.texto.trim(), tipo: p.tipo, ...(p.obrigatoria ? { obrigatoria: true } : {}), ...(condicao ? { obrigatoriaSe: condicao } : {}), ...(aviso ? { aviso } : {}) };
  if (p.tipo === 'texto') return { ...base, ...(p.limite !== undefined ? { limite: p.limite } : {}) };
  if (p.tipo === 'link') return base;
  const opcoes = (p.opcoes ?? []).map((o) => ({ id: o.id, texto: o.texto.trim() }));
  if (p.tipo === 'escolha') return { ...base, opcoes };
  if (p.tipo === 'multipla') return { ...base, opcoes, ...(p.maximo !== undefined ? { maximo: p.maximo } : {}), ...(p.permiteOutro === true ? { permiteOutro: true } : {}) };
  const sim = p.instrucaoSim?.trim();
  const nao = p.instrucaoNao?.trim();
  return { ...base, ...(sim ? { instrucaoSim: sim } : {}), ...(nao ? { instrucaoNao: nao } : {}) };
}

/**
 * Lê as perguntas gravadas (JSON). Objetivo gravado antes da Frente P traz `perguntasGuia` (lista de textos): cada uma vira pergunta de
 * texto curto com o limite padrão, id `pergunta-N`. A migração 0005 faz o mesmo no banco; isto cobre o que ainda não migrou.
 */
export function lerPerguntas(valor: unknown, legado?: unknown): PerguntaObjetivo[] {
  const registro = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
  const texto = (v: unknown) => (typeof v === 'string' ? v : '');
  if (Array.isArray(valor)) {
    return valor
      .filter((p): p is Record<string, unknown> => registro(p) && typeof p.id === 'string' && TIPOS_PERGUNTA.includes(p.tipo as TipoPergunta))
      .map((p) =>
        normalizarPergunta({
          id: texto(p.id),
          texto: texto(p.texto),
          tipo: p.tipo as TipoPergunta,
          ...(typeof p.limite === 'number' ? { limite: p.limite } : {}),
          ...(Array.isArray(p.opcoes) ? { opcoes: lerOpcoes(p.opcoes) } : {}),
          ...(typeof p.maximo === 'number' ? { maximo: p.maximo } : {}),
          ...(p.permiteOutro === true ? { permiteOutro: true } : {}),
          ...(p.obrigatoria === true ? { obrigatoria: true } : {}),
          ...(lerCondicao(p.obrigatoriaSe) ? { obrigatoriaSe: lerCondicao(p.obrigatoriaSe)! } : {}),
          ...(typeof p.aviso === 'string' ? { aviso: p.aviso } : {}),
          ...(typeof p.instrucaoSim === 'string' ? { instrucaoSim: p.instrucaoSim } : {}),
          ...(typeof p.instrucaoNao === 'string' ? { instrucaoNao: p.instrucaoNao } : {}),
        }),
      );
  }
  if (Array.isArray(legado)) {
    return legado.filter((t): t is string => typeof t === 'string').map((t, i) => ({ id: `pergunta-${i + 1}`, texto: t, tipo: 'texto' as const }));
  }
  return [];
}

export interface ProblemaResposta {
  /** Id da pergunta (ou `''` quando o problema é do conjunto). */
  pergunta: string;
  motivo: 'TIPO_INVALIDO' | 'LIMITE_EXCEDIDO' | 'OPCAO_INVALIDA' | 'OPCOES_DEMAIS' | 'LINK_INVALIDO' | 'PERGUNTA_DESCONHECIDA';
  limite?: number;
}

/** Máximo de marcações que a pergunta de várias opções aceita (o "Outro" conta como uma). */
export const maximoDaPergunta = (p: PerguntaObjetivo): number => p.maximo ?? (p.opcoes ?? []).length + (p.permiteOutro === true ? 1 : 0);

const mesmaResposta = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Confere as respostas contra as perguntas do objetivo. Texto curto: texto de até o limite (em caracteres, sem os espaços das pontas);
 * sim ou não: verdadeiro ou falso; link: endereço http(s) de até `LIMITE_LINK`; escolha: o id de uma das opções; várias opções: lista de
 * ids das opções da pergunta, sem repetir, até o máximo, com o "Outro" (`outro:<texto>`, até `LIMITE_OUTRO`) quando a pergunta permite.
 * No lugar do id vale também o texto da opção (formato antigo). `null`, texto vazio e lista vazia apagam a resposta (valem como sem
 * resposta). Com `atuais` (o que o rascunho já guarda), a resposta que não mudou não é conferida de novo: a que deixou de servir quando a
 * Upp mudou a pergunta (um texto antigo que não é link, por exemplo) fica como está, sem contar, até o cliente trocar.
 */
export function validarRespostas(perguntas: readonly PerguntaObjetivo[], respostas: unknown, atuais?: Readonly<Record<string, unknown>>): ProblemaResposta[] {
  if (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas)) return [{ pergunta: '', motivo: 'TIPO_INVALIDO' }];
  const problemas: ProblemaResposta[] = [];
  for (const [id, valor] of Object.entries(respostas as Record<string, unknown>)) {
    const p = perguntas.find((x) => x.id === id);
    if (!p) {
      problemas.push({ pergunta: id, motivo: 'PERGUNTA_DESCONHECIDA' });
      continue;
    }
    if (valor === null || valor === undefined) continue;
    if (atuais && Object.prototype.hasOwnProperty.call(atuais, id) && mesmaResposta(atuais[id], valor)) continue;
    if (p.tipo === 'sim_nao') {
      if (typeof valor !== 'boolean') problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
    } else if (p.tipo === 'multipla') {
      if (!Array.isArray(valor) || valor.some((v) => typeof v !== 'string')) problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
      else {
        const marcadas = valor.map((v: string) => v.trim()).filter((v) => v !== '');
        const outros = marcadas.filter(ehOutro).map(textoDoOutro);
        const ids = marcadas.filter((v) => !ehOutro(v)).map((v) => idDaOpcao(p, v));
        if (ids.some((x) => x === null) || new Set(ids).size !== ids.length) problemas.push({ pergunta: id, motivo: 'OPCAO_INVALIDA' });
        else if (outros.length > 0 && (p.permiteOutro !== true || outros.length > 1 || outros[0] === '')) problemas.push({ pergunta: id, motivo: 'OPCAO_INVALIDA' });
        else if (outros.length === 1 && tamanho(outros[0]!) > LIMITE_OUTRO) problemas.push({ pergunta: id, motivo: 'LIMITE_EXCEDIDO', limite: LIMITE_OUTRO });
        else if (marcadas.length > maximoDaPergunta(p)) problemas.push({ pergunta: id, motivo: 'OPCOES_DEMAIS', limite: maximoDaPergunta(p) });
      }
    } else if (typeof valor !== 'string') {
      problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
    } else if (p.tipo === 'escolha') {
      if (valor.trim() !== '' && idDaOpcao(p, valor) === null) problemas.push({ pergunta: id, motivo: 'OPCAO_INVALIDA' });
    } else if (p.tipo === 'link') {
      if (tamanho(valor.trim()) > LIMITE_LINK) problemas.push({ pergunta: id, motivo: 'LIMITE_EXCEDIDO', limite: LIMITE_LINK });
      else if (valor.trim() !== '' && !linkHttpValido(valor)) problemas.push({ pergunta: id, motivo: 'LINK_INVALIDO' });
    } else if (tamanho(valor.trim()) > limiteDaPergunta(p)) {
      problemas.push({ pergunta: id, motivo: 'LIMITE_EXCEDIDO', limite: limiteDaPergunta(p) });
    }
  }
  return problemas;
}

/**
 * Respostas como ficam gravadas: textos sem os espaços das pontas; vazio e `null` somem. Com `manter`, só as perguntas dessa lista ficam
 * e a opção guardada pelo texto (formato antigo) passa a ser guardada pelo id; o que não bate com nenhuma opção de hoje fica como está
 * (não conta como resposta). O "Outro" fica como `outro:<texto numa linha só>`; marcado e vazio some.
 */
export function normalizarRespostas(respostas: unknown, manter?: readonly PerguntaObjetivo[]): RespostasObjetivo {
  if (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas)) return {};
  const saida: RespostasObjetivo = {};
  for (const [id, valor] of Object.entries(respostas as Record<string, unknown>)) {
    const p = manter?.find((x) => x.id === id);
    if (manter && !p) continue;
    const comOpcoes = p && (p.tipo === 'escolha' || p.tipo === 'multipla') ? p : undefined;
    const item = (v: string): string => {
      if (comOpcoes?.tipo === 'multipla' && ehOutro(v)) return textoDoOutro(v) === '' ? '' : `${PREFIXO_OUTRO}${textoDoOutro(v)}`;
      return (comOpcoes && idDaOpcao(comOpcoes, v)) ?? v.trim();
    };
    if (typeof valor === 'boolean') saida[id] = valor;
    else if (typeof valor === 'string' && valor.trim() !== '') saida[id] = item(valor);
    else if (Array.isArray(valor)) {
      const marcadas = [...new Set(valor.filter((v): v is string => typeof v === 'string').map(item).filter((v) => v !== ''))];
      if (marcadas.length > 0) saida[id] = marcadas;
    }
  }
  return saida;
}

/**
 * As respostas de um rascunho com as opções guardadas pelo id: usada quando uma configuração gravada antes de 21/12 (a de uma versão
 * antiga, por exemplo) volta para o rascunho. Só troca o texto da opção pelo id quando o texto bate com uma opção de hoje do objetivo
 * escolhido; resposta de pergunta que não existe mais e texto que não bate ficam como estão.
 */
export function respostasPeloId(objetivos: readonly ObjetivoCatalogo[] | undefined, objetivo: { id?: string | null; respostas?: unknown } | undefined): RespostasObjetivo {
  const respostas = objetivo?.respostas;
  if (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas)) return {};
  const perguntas = (objetivos ?? []).find((o) => o.id === objetivo?.id)?.perguntas ?? [];
  return { ...(respostas as RespostasObjetivo), ...normalizarRespostas(respostas, perguntas) };
}
