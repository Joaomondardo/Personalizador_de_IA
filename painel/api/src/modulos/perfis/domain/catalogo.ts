// Catálogo de agentes (E1.1). O agente do catálogo é o próprio perfil (`AgentProfile`), com três dados a mais:
// a situação no catálogo, os objetivos permitidos e os campos obrigatórios. Decisões de 18/12 (rodada 6).

export const SITUACOES_CATALOGO = ['RASCUNHO', 'PUBLICADO'] as const;
/** Só `PUBLICADO` aparece ao cliente para escolher. Separada de `ativo`: um modelo em rascunho continua servindo os agentes que já nasceram dele. */
export type SituacaoCatalogo = (typeof SITUACOES_CATALOGO)[number];

export const TIPOS_PERGUNTA = ['texto', 'sim_nao', 'escolha', 'multipla'] as const;
/** Texto curto, sim ou não, escolha de uma opção ou de várias opções (`multipla`, esteira por agente de 20/12), definidas pela Upp. */
export type TipoPergunta = (typeof TIPOS_PERGUNTA)[number];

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
  opcoes?: string[];
  /** Só `multipla`: quantas opções o cliente pode marcar, no máximo (1 a o número de opções). Ausente = todas. */
  maximo?: number;
  /**
   * Obrigatória (esteira por agente, 20/12; PROPOSTA do Ruda): sem resposta, o agente não publica e, na criação, a etapa do objetivo
   * (passo 2 da esteira, G4) não avança. Ausente = opcional (a regra da Frente P).
   */
  obrigatoria?: boolean;
  /**
   * Só pergunta opcional: o risco de deixar sem resposta, mostrado ao cliente no aviso "Estou ciente" (esteira, seção 1.4). Texto da Upp,
   * vai à tela do cliente e nunca ao prompt.
   */
  aviso?: string;
  /** Só `sim_nao`, opcionais: orientação da Upp que vai ao prompt quando a resposta é sim (ou não). Nunca aparece para o cliente. */
  instrucaoSim?: string;
  instrucaoNao?: string;
}

/**
 * A pergunta tem resposta que serve ao tipo dela (vale para a obrigatória): sim ou não respondido (o "Não" conta), texto com conteúdo,
 * escolha entre as opções, ou ao menos uma opção marcada da lista. Resposta de outro tipo (a Upp trocou o tipo da pergunta) não conta.
 */
export function respondida(p: PerguntaObjetivo, valor: unknown): boolean {
  if (p.tipo === 'sim_nao') return typeof valor === 'boolean';
  if (p.tipo === 'multipla') return Array.isArray(valor) && valor.some((v) => typeof v === 'string' && (p.opcoes ?? []).includes(v.trim()));
  if (typeof valor !== 'string' || valor.trim() === '') return false;
  return p.tipo === 'texto' || (p.opcoes ?? []).includes(valor.trim());
}

/** Resposta do cliente: texto (curto ou a opção escolhida), sim/não (true/false) ou as opções marcadas (`multipla`). Sem resposta, sem chave. */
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
}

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
}

/**
 * 3 a 4 cards por agente, de 1 a 3 obrigatórios (respostas, item 53). O mínimo só vale para o modelo publicado que TEM cards: perfil sem
 * cards (os de demonstração "Atendimento geral" e "Pré-vendas") continua publicável, sem base guiada. Decidido pelo João em 18/12.
 */
export const MAXIMO_CARDS = 4;
export const MINIMO_CARDS_PUBLICADO = 3;
export const MAXIMO_CARDS_OBRIGATORIOS = 3;
export const MAXIMO_ORIENTACOES_CARD = 10;

export const MAXIMO_OBJETIVOS = 20;
export const MAXIMO_ITENS_OBJETIVO = 10;
const ID_OBJETIVO = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface ProblemaCatalogo {
  campo: string;
  mensagem: string;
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
  });
  problemas.push(...validarCards(dados.cardsBase, dados.situacaoCatalogo));
  return problemas;
}

/** Cards ausentes no corpo não são conferidos (o PUT preserva os gravados). O mínimo de 3 e o de 1 obrigatório só valem para publicar com cards. */
export function validarCards(cards: CardBase[] | undefined, situacao: SituacaoCatalogo | undefined): ProblemaCatalogo[] {
  if (cards === undefined) return [];
  const problemas: ProblemaCatalogo[] = [];
  if (cards.length > MAXIMO_CARDS) problemas.push({ campo: 'cardsBase', mensagem: `Use no máximo ${MAXIMO_CARDS} cards da base por agente.` });
  const obrigatorios = cards.filter((c) => c.obrigatorio).length;
  if (obrigatorios > MAXIMO_CARDS_OBRIGATORIOS) problemas.push({ campo: 'cardsBase', mensagem: `Marque no máximo ${MAXIMO_CARDS_OBRIGATORIOS} cards como obrigatórios.` });
  if (situacao === 'PUBLICADO' && cards.length > 0 && (cards.length < MINIMO_CARDS_PUBLICADO || obrigatorios < 1)) {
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
    }));
}

const tamanho = (t: string) => Array.from(t).length;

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
    if (!TIPOS_PERGUNTA.includes(p.tipo)) problemas.push({ campo: `${onde}.tipo`, mensagem: 'Use texto, sim_nao, escolha ou multipla.' });
    if (p.tipo === 'texto' && p.limite !== undefined && (!Number.isInteger(p.limite) || p.limite < 1 || p.limite > LIMITE_RESPOSTA_MAXIMO)) {
      problemas.push({ campo: `${onde}.limite`, mensagem: `Use um número inteiro de 1 a ${LIMITE_RESPOSTA_MAXIMO}.` });
    }
    if (p.tipo === 'escolha' || p.tipo === 'multipla') {
      const opcoes = (p.opcoes ?? []).map((o) => o.trim());
      if (opcoes.length < 2 || opcoes.length > MAXIMO_OPCOES_PERGUNTA) problemas.push({ campo: `${onde}.opcoes`, mensagem: `Informe de 2 a ${MAXIMO_OPCOES_PERGUNTA} opções.` });
      else if (opcoes.some((o) => o.length === 0 || tamanho(o) > MAXIMO_TEXTO_OPCAO)) problemas.push({ campo: `${onde}.opcoes`, mensagem: `Cada opção tem de 1 a ${MAXIMO_TEXTO_OPCAO} caracteres.` });
      else if (new Set(opcoes).size !== opcoes.length) problemas.push({ campo: `${onde}.opcoes`, mensagem: 'Não repita opções.' });
      if (p.tipo === 'multipla' && p.maximo !== undefined && (!Number.isInteger(p.maximo) || p.maximo < 1 || p.maximo > opcoes.length)) {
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
 * Pergunta só com o que o tipo usa (limite só no texto, opções só na escolha e na múltipla, máximo só na múltipla, orientações só no sim ou
 * não), com os textos aparados. `obrigatoria` só quando verdadeira; `aviso` só na pergunta opcional e com texto.
 */
export function normalizarPergunta(p: PerguntaObjetivo): PerguntaObjetivo {
  const aviso = p.obrigatoria ? '' : (p.aviso ?? '').trim();
  const base = { id: p.id, texto: p.texto.trim(), tipo: p.tipo, ...(p.obrigatoria ? { obrigatoria: true } : {}), ...(aviso ? { aviso } : {}) };
  if (p.tipo === 'texto') return { ...base, ...(p.limite !== undefined ? { limite: p.limite } : {}) };
  if (p.tipo === 'escolha') return { ...base, opcoes: (p.opcoes ?? []).map((o) => o.trim()) };
  if (p.tipo === 'multipla') return { ...base, opcoes: (p.opcoes ?? []).map((o) => o.trim()), ...(p.maximo !== undefined ? { maximo: p.maximo } : {}) };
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
          ...(Array.isArray(p.opcoes) ? { opcoes: p.opcoes.filter((o): o is string => typeof o === 'string') } : {}),
          ...(typeof p.maximo === 'number' ? { maximo: p.maximo } : {}),
          ...(p.obrigatoria === true ? { obrigatoria: true } : {}),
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
  motivo: 'TIPO_INVALIDO' | 'LIMITE_EXCEDIDO' | 'OPCAO_INVALIDA' | 'OPCOES_DEMAIS' | 'PERGUNTA_DESCONHECIDA';
  limite?: number;
}

/** Máximo de opções que a pergunta de várias opções aceita. */
export const maximoDaPergunta = (p: PerguntaObjetivo): number => p.maximo ?? (p.opcoes ?? []).length;

/**
 * Confere as respostas contra as perguntas do objetivo. Texto curto: texto de até o limite (em caracteres, sem os espaços das pontas);
 * sim ou não: verdadeiro ou falso; escolha: uma das opções; várias opções: lista de opções da pergunta, sem repetir, até o máximo.
 * `null`, texto vazio e lista vazia apagam a resposta (valem como sem resposta).
 */
export function validarRespostas(perguntas: readonly PerguntaObjetivo[], respostas: unknown): ProblemaResposta[] {
  if (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas)) return [{ pergunta: '', motivo: 'TIPO_INVALIDO' }];
  const problemas: ProblemaResposta[] = [];
  for (const [id, valor] of Object.entries(respostas as Record<string, unknown>)) {
    const p = perguntas.find((x) => x.id === id);
    if (!p) {
      problemas.push({ pergunta: id, motivo: 'PERGUNTA_DESCONHECIDA' });
      continue;
    }
    if (valor === null || valor === undefined) continue;
    if (p.tipo === 'sim_nao') {
      if (typeof valor !== 'boolean') problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
    } else if (p.tipo === 'multipla') {
      if (!Array.isArray(valor) || valor.some((v) => typeof v !== 'string')) problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
      else {
        const marcadas = valor.map((v: string) => v.trim()).filter((v) => v !== '');
        if (marcadas.some((v) => !(p.opcoes ?? []).includes(v)) || new Set(marcadas).size !== marcadas.length) problemas.push({ pergunta: id, motivo: 'OPCAO_INVALIDA' });
        else if (marcadas.length > maximoDaPergunta(p)) problemas.push({ pergunta: id, motivo: 'OPCOES_DEMAIS', limite: maximoDaPergunta(p) });
      }
    } else if (typeof valor !== 'string') {
      problemas.push({ pergunta: id, motivo: 'TIPO_INVALIDO' });
    } else if (p.tipo === 'escolha') {
      if (valor.trim() !== '' && !(p.opcoes ?? []).includes(valor.trim())) problemas.push({ pergunta: id, motivo: 'OPCAO_INVALIDA' });
    } else if (tamanho(valor.trim()) > limiteDaPergunta(p)) {
      problemas.push({ pergunta: id, motivo: 'LIMITE_EXCEDIDO', limite: limiteDaPergunta(p) });
    }
  }
  return problemas;
}

/** Respostas como ficam gravadas: textos sem os espaços das pontas; vazio e `null` somem. Com `manter`, só as perguntas dessa lista ficam. */
export function normalizarRespostas(respostas: unknown, manter?: readonly PerguntaObjetivo[]): RespostasObjetivo {
  if (respostas === null || typeof respostas !== 'object' || Array.isArray(respostas)) return {};
  const saida: RespostasObjetivo = {};
  for (const [id, valor] of Object.entries(respostas as Record<string, unknown>)) {
    if (manter && !manter.some((p) => p.id === id)) continue;
    if (typeof valor === 'boolean') saida[id] = valor;
    else if (typeof valor === 'string' && valor.trim() !== '') saida[id] = valor.trim();
    else if (Array.isArray(valor)) {
      const marcadas = [...new Set(valor.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter((v) => v !== ''))];
      if (marcadas.length > 0) saida[id] = marcadas;
    }
  }
  return saida;
}
