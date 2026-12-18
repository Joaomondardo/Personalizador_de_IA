'use client';

import { useMemo, useState } from 'react';
import { Botao, Busca, CabecalhoPagina, EstadoVazio, Pagina } from '@/componentes';
import type { ResultadoBusca } from '../_guias/busca';
import { montarGuia, type VisaoGuia } from '../_guias/guia';
import { TEXTOS_GUIA as T } from '../_guias/textos';
import type { PublicoGuia, Tarefa } from '../_guias/tipos';

/** Etapa do editor, so o que o guia precisa: id (filtro e link), nomes e a ordem do fluxo (a ordem da lista). */
export interface EtapaDoGuia {
  id: string;
  titulo: string;
  curto: string;
}

const idTarefa = (t: Tarefa) => `tarefa-${t.id}`;
/** Passo numerado a partir de 1, como a pessoa le. */
const idPasso = (t: Tarefa, indice: number) => `${idTarefa(t)}-passo-${indice + 1}`;
/** "Leva ao passo": com acerto num passo, o link do indice aponta para ele; senao, para o inicio da tarefa. */
const ancora = (r: ResultadoBusca) => (r.passo !== null ? idPasso(r.tarefa, r.passo) : idTarefa(r.tarefa));

interface PropsCartao {
  r: ResultadoBusca;
  nivelTitulo: 'h2' | 'h3';
  etapas: readonly EtapaDoGuia[];
  /** So no editor: leva a etapa do agente aberto. Fora dele, a etapa aparece como texto (Joao, 18/12). */
  aoIrParaEtapa?: (id: string) => void;
  /** Etapas que o agente aberto mostra (o "Ir para" so aparece se a etapa existe nele). */
  etapasDisponiveis?: readonly string[];
}

function CartaoTarefa({ r, nivelTitulo: Titulo, etapas, aoIrParaEtapa, etapasDisponiveis }: PropsCartao) {
  const { tarefa } = r;
  const destino = etapas.find((e) => e.id === tarefa.irParaEtapa);
  const daEtapa = etapas.find((e) => e.id === tarefa.etapa);
  const podeIr = aoIrParaEtapa && destino && (!etapasDisponiveis || etapasDisponiveis.includes(destino.id));
  return (
    <article id={idTarefa(tarefa)} className="u-card u-guia" aria-labelledby={`${idTarefa(tarefa)}-titulo`}>
      <header className="u-card__head">
        <div className="u-break">
          <Titulo id={`${idTarefa(tarefa)}-titulo`} className="u-card__titulo">{tarefa.titulo}</Titulo>
          {!aoIrParaEtapa && daEtapa && <p className="u-card__desc">{T.etapa(daEtapa.titulo)}</p>}
        </div>
      </header>
      <div className="u-card__body u-guia__corpo">
        <ol className="u-guia__lista">
          {tarefa.passos.map((texto, i) => {
            const achado = r.passo === i;
            return (
              <li key={i} id={idPasso(tarefa, i)} className={achado ? 'u-guia__passo u-guia__passo--achado' : 'u-guia__passo'}>
                {texto}
                {achado && <span className="u-sr-only"> ({T.passoAchado})</span>}
              </li>
            );
          })}
        </ol>
        {podeIr && (
          <div>
            <Botao variante="outline-primary" tamanho="sm" iconeFinal="chevron-direita" onClick={() => aoIrParaEtapa(destino.id)}>
              {T.irPara(destino.curto)}
            </Botao>
          </div>
        )}
      </div>
    </article>
  );
}

function NadaEncontrado() {
  return <EstadoVazio nivel="cartao" icone="busca" titulo={T.nadaTitulo} descricao={T.nadaTexto} />;
}

function useGuia(tarefas: readonly Tarefa[], publico: PublicoGuia, etapas: readonly EtapaDoGuia[], etapaAtual?: string) {
  const [termo, setTermo] = useState('');
  const [verTodas, setVerTodas] = useState(false);
  const ordemEtapas = useMemo(() => etapas.map((e) => e.id), [etapas]);
  const visao: VisaoGuia = useMemo(() => montarGuia(tarefas, { termo, publico, ordemEtapas, etapaAtual, verTodas }), [tarefas, termo, publico, ordemEtapas, etapaAtual, verTodas]);
  return { termo, setTermo, visao, verTodas: () => setVerTodas(true) };
}

interface PropsPagina {
  titulo: string;
  descricao: string;
  tarefas: readonly Tarefa[];
  publico: PublicoGuia;
  etapas: readonly EtapaDoGuia[];
}

/** Pagina Guias (cliente ou equipe Upp): indice com busca ao lado e as tarefas. Em tela estreita o indice vem antes. Sem filtro de etapa. */
export function Guias({ titulo, descricao, tarefas, publico, etapas }: PropsPagina) {
  const { termo, setTermo, visao } = useGuia(tarefas, publico, etapas);
  return (
    <Pagina larga>
      <CabecalhoPagina titulo={titulo} descricao={descricao} />
      {visao.vazio ? (
        <EstadoVazio icone="ajuda" titulo={T.vazio} />
      ) : (
        <div className="u-guias">
          <aside className="u-guias__lateral" aria-label={T.indice}>
            <Busca valor={termo} aoMudar={setTermo} rotulo={T.buscarRotulo} placeholder={T.buscarPlaceholder} />
            <nav aria-label={T.indice}>
              <ol className="u-guias__indice">
                {visao.lista.map((r) => (
                  <li key={r.tarefa.id}>
                    <a className="u-guias__link" href={`#${ancora(r)}`}>
                      {r.tarefa.titulo}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>
          <div className="u-guias__corpo">
            {visao.nadaEncontrado && <NadaEncontrado />}
            {visao.lista.map((r) => (
              <CartaoTarefa key={r.tarefa.id} r={r} nivelTitulo="h2" etapas={etapas} />
            ))}
          </div>
        </div>
      )}
    </Pagina>
  );
}

interface PropsRapido {
  tarefas: readonly Tarefa[];
  publico: PublicoGuia;
  etapas: readonly EtapaDoGuia[];
  etapaAtual: string;
  etapasDisponiveis: readonly string[];
  aoIrParaEtapa: (id: string) => void;
}

/** Guia rapido do editor: abre filtrado pela etapa atual (P15, Joao, 18/12), com "Ver todas as tarefas" e "Ir para" a etapa. */
export function GuiaRapido({ tarefas, publico, etapas, etapaAtual, etapasDisponiveis, aoIrParaEtapa }: PropsRapido) {
  const { termo, setTermo, visao, verTodas } = useGuia(tarefas, publico, etapas, etapaAtual);
  if (visao.vazio) return <EstadoVazio nivel="cartao" icone="ajuda" titulo={T.vazio} />;
  const nomeEtapa = etapas.find((e) => e.id === etapaAtual)?.titulo ?? etapaAtual;
  return (
    <div className="u-stack">
      <Busca valor={termo} aoMudar={setTermo} rotulo={T.buscarRotulo} placeholder={T.buscarPlaceholder} />
      {visao.filtrandoEtapa && (
        <div className="u-row u-guia__filtro">
          <p className="u-help">{T.filtroEtapa(nomeEtapa)}</p>
          <Botao variante="ghost" tamanho="sm" onClick={verTodas}>
            {T.verTodas}
          </Botao>
        </div>
      )}
      {visao.nadaEncontrado && <NadaEncontrado />}
      {visao.lista.map((r) => (
        <CartaoTarefa key={r.tarefa.id} r={r} nivelTitulo="h3" etapas={etapas} aoIrParaEtapa={aoIrParaEtapa} etapasDisponiveis={etapasDisponiveis} />
      ))}
    </div>
  );
}
