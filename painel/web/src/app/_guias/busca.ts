// Busca do guia por tarefa (DEV-368, GUI-1). Funcoes puras: sem tela, sem servidor e sem IA.
import type { BlocoGuia, PublicoGuia, Tarefa } from './tipos';

/** Tira acento e caixa, para a busca nao depender deles. */
export function dobrar(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Link para outra tarefa no texto: `[texto](id-da-tarefa)`. */
export const LINK_TAREFA = /\[([^\]]+)\]\(([a-z0-9-]+)\)/g;

/** Texto sem a marcacao (negrito e link), como a pessoa le. */
export const semMarcacao = (t: string) => t.replace(/\*\*/g, '').replace(LINK_TAREFA, '$1');

/** Ids das tarefas citadas em links no texto. */
export const linksDoTexto = (t: string) => [...t.matchAll(LINK_TAREFA)].map((m) => m[2]);

export type NivelDoAcerto = 'titulo' | 'sinonimo' | 'conteudo';

/**
 * Pedaco da tarefa que a busca compara e a tela destaca: um bloco inteiro (`b2`) ou um item dele (`b2-i3`: passo, linha da tabela ou
 * linha do sumario). Os indices contam do zero.
 */
export interface Trecho {
  id: string;
  texto: string;
}

export interface ResultadoBusca {
  tarefa: Tarefa;
  /** Onde o termo apareceu. `null` quando nao ha termo (lista inteira). */
  nivel: NivelDoAcerto | null;
  /** Id do primeiro trecho em que o termo apareceu; `null` se o acerto foi no titulo ou no sinonimo. */
  trecho: string | null;
}

export interface FiltroBusca {
  termo: string;
  /** Obrigatorio: a busca de um publico nunca devolve tarefa do outro. */
  publico: PublicoGuia;
  /** So as tarefas desta etapa (guia aberto no editor), contando as etapas relacionadas. */
  etapa?: string;
}

const PESO: Record<NivelDoAcerto, number> = { titulo: 0, sinonimo: 1, conteudo: 2 };

export const idTrechoBloco = (bloco: number) => `b${bloco}`;
export const idTrechoItem = (bloco: number, item: number) => `b${bloco}-i${item}`;

/** Os trechos de um bloco, na ordem em que a pessoa le. */
function trechosDoBloco(b: BlocoGuia, i: number): Trecho[] {
  const bloco = (texto: string): Trecho => ({ id: idTrechoBloco(i), texto });
  const itens = (lista: string[]) => lista.map((texto, j) => ({ id: idTrechoItem(i, j), texto }));
  switch (b.tipo) {
    case 'subtitulo':
    case 'texto':
      return [bloco(b.texto)];
    case 'imagem':
      return [bloco([b.legenda ?? '', b.descricao].join(' '))];
    case 'passos':
      return [bloco(b.titulo ?? ''), ...itens(b.passos)];
    case 'tabela':
      return [bloco([b.titulo ?? '', ...b.colunas].join(' ')), ...itens(b.linhas.map((l) => l.join(' ')))];
    case 'destaque':
      return [bloco([b.titulo, b.texto ?? ''].join(' ')), ...itens(b.passos ?? [])];
    case 'sumario':
      return [bloco([b.titulo, b.texto ?? '', ...b.colunas].join(' ')), ...itens(b.itens.map((x) => `${x.quero} ${x.onde}`))];
  }
}

/** Todos os trechos da tarefa, na ordem da pagina. */
export function trechosDaTarefa(t: Tarefa): Trecho[] {
  return t.blocos.flatMap((b, i) => trechosDoBloco(b, i)).map((x) => ({ ...x, texto: semMarcacao(x.texto) }));
}

/** A tarefa pertence a etapa (a principal ou uma das relacionadas). */
export const daEtapa = (t: Tarefa, etapa: string) => t.etapa === etapa || (t.etapasRelacionadas ?? []).includes(etapa);

/** Palavras que nao dizem o assunto: saem do termo antes de procurar palavra por palavra. */
const SEM_ASSUNTO = new Set(
  ('a ao aos as com como consigo da das de do dos e em essa esse esta estao estar este eu faco fazer faz isso ja la mais me meu meus minha minhas na nao nas no nos o ' +
    'onde os ou para pelo pela por posso pra preciso qual quais quando que quero se ser seu seus sua suas tem ter um uma umas uns vai voce').split(' '),
);

/** Terminacoes do portugues, da maior para a menor. Tira uma so, e a raiz fica com 3 letras ou mais. */
const TERMINACOES = [
  'imentos', 'amentos', 'imento', 'amento', 'acao', 'icao', 'ando', 'endo', 'indo', 'aram', 'eram', 'iram', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida',
  'ar', 'er', 'ir', 'ou', 'am', 'em', 'as', 'es', 'os', 'a', 'e', 'o', 's',
];

function raiz(palavra: string): string {
  const p = palavra.replace(/oes$/, 'ao').replace(/ns$/, 'm');
  const fim = TERMINACOES.find((t) => p.endsWith(t) && p.length - t.length >= 3);
  return fim ? p.slice(0, -fim.length) : p;
}

/** Palavras que o cliente usa uma pela outra. Cada linha e um assunto so para a busca. */
const PARECIDAS = [
  'mudar trocar alterar editar ajustar modificar atualizar corrigir',
  'adicionar incluir enviar subir colocar inserir anexar cadastrar',
  'transferir encaminhar repassar',
  'humano atendente pessoa equipe',
  'apagar excluir deletar arquivar desativar desligar parar pausar',
  'saudacao boas vindas abertura cumprimento',
  'encerramento despedida',
  'voltar restaurar desfazer recuperar',
  'testar teste simular previa experimentar',
  'ligar conectar conexao integracao integrar',
  'whatsapp zap uppchannel',
  'preco valor',
];
const GRUPO = new Map(PARECIDAS.flatMap((linha, i) => linha.split(' ').map((p) => [raiz(p), `#${i}`] as const)));

interface Palavra {
  inteira: string;
  chave: string;
}

function palavrasDe(texto: string): Palavra[] {
  return dobrar(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 1 && !SEM_ASSUNTO.has(p))
    .map((p) => ({ inteira: p, chave: GRUPO.get(raiz(p)) ?? raiz(p) }));
}

/** A mesma palavra, uma variacao dela, uma parecida ou o comeco dela (quem ainda esta digitando). */
const combina = (busca: Palavra, texto: Palavra) => busca.chave === texto.chave || (busca.inteira.length >= 4 && texto.inteira.startsWith(busca.inteira));

const PONTOS: Record<NivelDoAcerto, number> = { titulo: 4, sinonimo: 3, conteudo: 1 };
/** Mais que isto deixa de ajudar: a pessoa volta a procurar numa lista. */
const MAXIMO_POR_PALAVRAS = 5;

interface TarefaLida {
  titulo: Palavra[];
  sinonimos: Palavra[];
  trechos: Array<{ id: string; palavras: Palavra[] }>;
}

/** As palavras de cada tarefa, lidas uma vez so: a busca roda a cada letra digitada. */
const LIDAS = new WeakMap<Tarefa, TarefaLida>();

function lerTarefa(t: Tarefa): TarefaLida {
  const pronta = LIDAS.get(t);
  if (pronta) return pronta;
  const lida: TarefaLida = {
    titulo: palavrasDe(t.titulo),
    sinonimos: palavrasDe(t.sinonimos.join(' ')),
    trechos: trechosDaTarefa(t).map((x) => ({ id: x.id, palavras: palavrasDe(x.texto) })),
  };
  LIDAS.set(t, lida);
  return lida;
}

/**
 * Busca palavra por palavra, para perguntas como "como mudar o tom". Palavra que aparece em quase todas as tarefas ("agente") vale pouco;
 * a que aparece em poucas decide. Ordem: mais pontos primeiro; empate, a ordem do guia.
 */
function buscarPorPalavras(tarefas: readonly Tarefa[], termo: string): ResultadoBusca[] {
  const procuradas = palavrasDe(termo).filter((p, i, l) => l.findIndex((x) => x.chave === p.chave) === i);
  if (!procuradas.length) return [];
  const lidas = tarefas.map((tarefa) => ({ tarefa, ...lerTarefa(tarefa) }));
  const nivelDe = (l: TarefaLida, p: Palavra): NivelDoAcerto | null => {
    const tem = (lista: Palavra[]) => lista.some((x) => combina(p, x));
    if (tem(l.titulo)) return 'titulo';
    if (tem(l.sinonimos)) return 'sinonimo';
    return l.trechos.some((x) => tem(x.palavras)) ? 'conteudo' : null;
  };
  const niveis = lidas.map((l) => procuradas.map((p) => nivelDe(l, p)));
  const raridade = procuradas.map((_, i) => {
    const quantas = niveis.filter((n) => n[i] !== null).length;
    return quantas ? Math.log((tarefas.length + 1) / quantas) : 0;
  });

  return lidas
    .map((l, original) => {
      const n = niveis[original];
      const pontos = n.reduce((soma, nivel, i) => soma + (nivel ? PONTOS[nivel] * raridade[i] : 0), 0);
      const melhor = (['titulo', 'sinonimo', 'conteudo'] as const).find((x) => n.includes(x)) ?? null;
      // Acerto so no conteudo: leva ao trecho com mais palavras da pergunta.
      let trecho: string | null = null;
      if (melhor === 'conteudo') {
        let mais = 0;
        for (const x of l.trechos) {
          const quantas = procuradas.filter((p) => x.palavras.some((y) => combina(p, y))).length;
          if (quantas > mais) [mais, trecho] = [quantas, x.id];
        }
      }
      return { tarefa: l.tarefa, nivel: melhor, trecho, pontos, original };
    })
    .filter((r) => r.nivel !== null)
    .sort((a, b) => b.pontos - a.pontos || a.original - b.original)
    // Quem tem bem menos em comum que a primeira so atrapalha.
    .filter((r, _, l) => r.pontos >= l[0].pontos / 3)
    .slice(0, MAXIMO_POR_PALAVRAS)
    .map(({ tarefa, nivel, trecho }) => ({ tarefa, nivel, trecho }));
}

/**
 * Tarefas do publico (e da etapa, se informada) em que o termo aparece como foi escrito: primeiro acertos no titulo, depois em sinonimo,
 * depois no conteudo; dentro do mesmo nivel, a ordem do guia. Se a frase nao aparece em nenhuma, procura palavra por palavra
 * (`buscarPorPalavras`). Sem termo, devolve todas, na ordem do guia. Nao altera a lista recebida.
 */
export function buscarTarefas(tarefas: readonly Tarefa[], filtro: FiltroBusca): ResultadoBusca[] {
  const termo = dobrar(filtro.termo.trim());
  const visiveis = tarefas.filter((t) => t.publico === filtro.publico && (filtro.etapa === undefined || daEtapa(t, filtro.etapa)));
  if (!termo) return visiveis.map((tarefa) => ({ tarefa, nivel: null, trecho: null }));

  const achados: Array<ResultadoBusca & { nivel: NivelDoAcerto; original: number }> = [];
  visiveis.forEach((tarefa, original) => {
    if (dobrar(tarefa.titulo).includes(termo)) {
      achados.push({ tarefa, nivel: 'titulo', trecho: null, original });
      return;
    }
    if (tarefa.sinonimos.some((s) => dobrar(s).includes(termo))) {
      achados.push({ tarefa, nivel: 'sinonimo', trecho: null, original });
      return;
    }
    const trecho = trechosDaTarefa(tarefa).find((x) => dobrar(x.texto).includes(termo));
    if (trecho) achados.push({ tarefa, nivel: 'conteudo', trecho: trecho.id, original });
  });
  if (!achados.length) return buscarPorPalavras(visiveis, termo);

  return achados.sort((a, b) => PESO[a.nivel] - PESO[b.nivel] || a.original - b.original).map(({ tarefa, nivel, trecho }) => ({ tarefa, nivel, trecho }));
}

export const PASSOS_MINIMO = 1;
export const PASSOS_MAXIMO = 6;

export interface ProblemaTarefa {
  id: string;
  campo: 'blocos' | 'passos' | 'tabela' | 'sumario' | 'link' | 'imagem' | 'etapa' | 'irParaEtapa' | 'publico' | 'id';
}

/** Todo o texto escrito de um bloco (para conferir os links). */
function textosDoBloco(b: BlocoGuia): string[] {
  switch (b.tipo) {
    case 'subtitulo':
    case 'texto':
      return [b.texto];
    case 'imagem':
      return [b.legenda ?? ''];
    case 'passos':
      return b.passos;
    case 'tabela':
      return b.linhas.flat();
    case 'destaque':
      return [b.texto ?? '', ...(b.passos ?? [])];
    case 'sumario':
      return [b.texto ?? '', ...b.itens.map((x) => x.onde)];
  }
}

/**
 * Conferencia dos dados do guia. Lista vazia = tudo certo. Confere: id unico, pelo menos um bloco, blocos de passos (e destaques com
 * passos) de 1 a 6 itens, tabelas com linhas, sumario e links que apontam para tarefas do mesmo publico, capturas que existem (quando a
 * lista de capturas e informada), etapas que existem e publico valido.
 */
export function conferirTarefas(tarefas: readonly Tarefa[], etapas: readonly string[], imagens?: readonly string[]): ProblemaTarefa[] {
  const problemas: ProblemaTarefa[] = [];
  const vistos = new Set<string>();
  const passosForaDoLimite = (n: number) => n < PASSOS_MINIMO || n > PASSOS_MAXIMO;
  for (const t of tarefas) {
    if (vistos.has(t.id)) problemas.push({ id: t.id, campo: 'id' });
    vistos.add(t.id);
    if (t.blocos.length === 0) problemas.push({ id: t.id, campo: 'blocos' });
    for (const b of t.blocos) {
      if (b.tipo === 'passos' && passosForaDoLimite(b.passos.length)) problemas.push({ id: t.id, campo: 'passos' });
      if (b.tipo === 'destaque' && b.passos && passosForaDoLimite(b.passos.length)) problemas.push({ id: t.id, campo: 'passos' });
      if (b.tipo === 'tabela' && b.linhas.length === 0) problemas.push({ id: t.id, campo: 'tabela' });
      const existe = (id: string) => tarefas.some((o) => o.id === id && o.publico === t.publico);
      if (b.tipo === 'sumario' && b.itens.some((x) => !existe(x.tarefa))) problemas.push({ id: t.id, campo: 'sumario' });
      if (textosDoBloco(b).flatMap(linksDoTexto).some((id) => !existe(id))) problemas.push({ id: t.id, campo: 'link' });
      if (b.tipo === 'imagem' && imagens && !imagens.includes(b.arquivo)) problemas.push({ id: t.id, campo: 'imagem' });
    }
    if (t.etapa !== undefined && !etapas.includes(t.etapa)) problemas.push({ id: t.id, campo: 'etapa' });
    if ((t.etapasRelacionadas ?? []).some((e) => !etapas.includes(e))) problemas.push({ id: t.id, campo: 'etapa' });
    if (t.irParaEtapa !== undefined && !etapas.includes(t.irParaEtapa)) problemas.push({ id: t.id, campo: 'irParaEtapa' });
    if (t.publico !== 'cliente' && t.publico !== 'upp') problemas.push({ id: t.id, campo: 'publico' });
  }
  return problemas;
}
