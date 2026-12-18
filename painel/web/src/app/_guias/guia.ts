// Regras da tela do guia por tarefa (DEV-368, GUI-2): o que a lista mostra. Funcao pura, testada sem tela.
import { buscarTarefas, type ResultadoBusca } from './busca';
import type { PublicoGuia, Tarefa } from './tipos';

export interface EstadoGuia {
  termo: string;
  publico: PublicoGuia;
  ordemEtapas?: readonly string[];
  /** Etapa em que o editor esta (guia rapido). Fora do editor, sem etapa: o guia abre sem filtro. */
  etapaAtual?: string;
  /** "Ver todas as tarefas": tira o filtro da etapa atual. */
  verTodas?: boolean;
}

export interface VisaoGuia {
  /** O que a tela lista. Sem resultado na busca, a lista de tarefas (do filtro atual) sem destaque, em vez de tela vazia. */
  lista: ResultadoBusca[];
  /** A lista esta filtrada pela etapa atual (a tela mostra "Ver todas as tarefas"). */
  filtrandoEtapa: boolean;
  /** Havia termo e nada combinou: a tela avisa antes da lista. */
  nadaEncontrado: boolean;
  /** O publico nao tem nenhuma tarefa no guia. */
  vazio: boolean;
}

/**
 * Aberto no editor, o guia chega filtrado pela etapa atual (P15, Joao, 18/12); se a etapa nao tem tarefa, abre com todas, sem filtro.
 * Busca dentro do que estiver visivel. Sem resultado, devolve a lista sem termo do mesmo recorte.
 */
export function montarGuia(tarefas: readonly Tarefa[], estado: EstadoGuia): VisaoGuia {
  const doPublico = tarefas.filter((t) => t.publico === estado.publico);
  if (doPublico.length === 0) return { lista: [], filtrandoEtapa: false, nadaEncontrado: false, vazio: true };

  const etapa = estado.etapaAtual;
  const filtrandoEtapa = etapa !== undefined && !estado.verTodas && doPublico.some((t) => t.etapa === etapa);
  const filtro = { publico: estado.publico, ordemEtapas: estado.ordemEtapas, etapa: filtrandoEtapa ? etapa : undefined };

  const lista = buscarTarefas(doPublico, { ...filtro, termo: estado.termo });
  if (lista.length > 0 || !estado.termo.trim()) return { lista, filtrandoEtapa, nadaEncontrado: false, vazio: false };
  return { lista: buscarTarefas(doPublico, { ...filtro, termo: '' }), filtrandoEtapa, nadaEncontrado: true, vazio: false };
}
