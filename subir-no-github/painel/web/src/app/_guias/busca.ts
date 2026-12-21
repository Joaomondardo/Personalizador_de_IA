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

/**
 * Tarefas do publico (e da etapa, se informada) em que o termo aparece: primeiro acertos no titulo, depois em sinonimo, depois no
 * conteudo; dentro do mesmo nivel, a ordem do guia. Sem termo, devolve todas, na ordem do guia. Nao altera a lista recebida.
 */
export function buscarTarefas(tarefas: readonly Tarefa[], filtro: FiltroBusca): ResultadoBusca[] {
  const termo = dobrar(filtro.termo.trim());
  const achados: Array<ResultadoBusca & { original: number }> = [];
  tarefas.forEach((tarefa, original) => {
    if (tarefa.publico !== filtro.publico) return;
    if (filtro.etapa !== undefined && !daEtapa(tarefa, filtro.etapa)) return;
    if (!termo) {
      achados.push({ tarefa, nivel: null, trecho: null, original });
      return;
    }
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

  const peso = (r: ResultadoBusca) => (r.nivel ? PESO[r.nivel] : 0);
  return achados.sort((a, b) => peso(a) - peso(b) || a.original - b.original).map(({ tarefa, nivel, trecho }) => ({ tarefa, nivel, trecho }));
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
