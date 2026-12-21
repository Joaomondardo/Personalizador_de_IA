// Busca do guia por tarefa (DEV-368, GUI-1). Funcoes puras: sem tela, sem servidor e sem IA.
import { ETAPA_GERAL, type PublicoGuia, type Tarefa } from './tipos';

/** Tira acento e caixa, para a busca nao depender deles. */
export function dobrar(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export type NivelDoAcerto = 'titulo' | 'sinonimo' | 'passo';

export interface ResultadoBusca {
  tarefa: Tarefa;
  /** Onde o termo apareceu. `null` quando nao ha termo (lista inteira). */
  nivel: NivelDoAcerto | null;
  /** Indice (a partir de 0) do primeiro passo em que o termo apareceu; `null` se o acerto foi no titulo ou no sinonimo. */
  passo: number | null;
}

export interface FiltroBusca {
  termo: string;
  /** Obrigatorio: a busca de um publico nunca devolve tarefa do outro. */
  publico: PublicoGuia;
  /** So as tarefas desta etapa (guia aberto no editor). */
  etapa?: string;
  /** Ids das etapas na ordem do fluxo: desempata tarefas do mesmo nivel. Etapa fora da lista vai para o fim. */
  ordemEtapas?: readonly string[];
}

const PESO: Record<NivelDoAcerto, number> = { titulo: 0, sinonimo: 1, passo: 2 };

/**
 * Tarefas do publico (e da etapa, se informada) em que o termo aparece: primeiro acertos no titulo, depois em sinonimo, depois em passo;
 * dentro do mesmo nivel, a ordem do fluxo. Sem termo, devolve todas, na ordem do fluxo. Nao altera a lista recebida.
 */
export function buscarTarefas(tarefas: readonly Tarefa[], filtro: FiltroBusca): ResultadoBusca[] {
  const termo = dobrar(filtro.termo.trim());
  const ordem = filtro.ordemEtapas ?? [];
  const posicao = (t: Tarefa) => {
    const i = ordem.indexOf(t.etapa);
    return i < 0 ? ordem.length : i;
  };

  const achados: Array<ResultadoBusca & { original: number }> = [];
  tarefas.forEach((tarefa, original) => {
    if (tarefa.publico !== filtro.publico) return;
    if (filtro.etapa !== undefined && tarefa.etapa !== filtro.etapa) return;
    if (!termo) {
      achados.push({ tarefa, nivel: null, passo: null, original });
      return;
    }
    if (dobrar(tarefa.titulo).includes(termo)) {
      achados.push({ tarefa, nivel: 'titulo', passo: null, original });
      return;
    }
    if (tarefa.sinonimos.some((s) => dobrar(s).includes(termo))) {
      achados.push({ tarefa, nivel: 'sinonimo', passo: null, original });
      return;
    }
    const passo = tarefa.passos.findIndex((p) => dobrar(p).includes(termo));
    if (passo >= 0) achados.push({ tarefa, nivel: 'passo', passo, original });
  });

  const peso = (r: ResultadoBusca) => (r.nivel ? PESO[r.nivel] : 0);
  return achados
    .sort((a, b) => peso(a) - peso(b) || posicao(a.tarefa) - posicao(b.tarefa) || a.original - b.original)
    .map(({ tarefa, nivel, passo }) => ({ tarefa, nivel, passo }));
}

export const PASSOS_MINIMO = 3;
export const PASSOS_MAXIMO = 6;

export interface ProblemaTarefa {
  id: string;
  campo: 'passos' | 'etapa' | 'irParaEtapa' | 'publico';
}

/** Conferencia dos dados do guia: toda tarefa tem de 3 a 6 passos, etapas que existem (ou `ETAPA_GERAL`, so no guia da Upp) e publico valido. Lista vazia = tudo certo. */
export function conferirTarefas(tarefas: readonly Tarefa[], etapas: readonly string[]): ProblemaTarefa[] {
  const problemas: ProblemaTarefa[] = [];
  for (const t of tarefas) {
    const existe = (etapa: string) => etapas.includes(etapa) || (t.publico === 'upp' && etapa === ETAPA_GERAL);
    if (t.passos.length < PASSOS_MINIMO || t.passos.length > PASSOS_MAXIMO) problemas.push({ id: t.id, campo: 'passos' });
    if (!existe(t.etapa)) problemas.push({ id: t.id, campo: 'etapa' });
    if (!existe(t.irParaEtapa)) problemas.push({ id: t.id, campo: 'irParaEtapa' });
    if (t.publico !== 'cliente' && t.publico !== 'upp') problemas.push({ id: t.id, campo: 'publico' });
  }
  return problemas;
}
