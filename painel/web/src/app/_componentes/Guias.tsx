'use client';

import { createContext, Fragment, useContext, useMemo, useState, type ReactNode } from 'react';
import { Botao, Busca, CabecalhoPagina, EstadoVazio, Pagina } from '@/componentes';
import { idTrechoBloco, idTrechoItem, LINK_TAREFA, type ResultadoBusca } from '../_guias/busca';
import { montarGuia, type VisaoGuia } from '../_guias/guia';
import { IMAGENS_GUIA } from '../_guias/imagens';
import { TEXTOS_GUIA as T } from '../_guias/textos';
import type { BlocoGuia, PublicoGuia, Tarefa } from '../_guias/tipos';

/** Etapa do editor, so o que o guia precisa: id (filtro e link) e nomes. */
export interface EtapaDoGuia {
  id: string;
  titulo: string;
  curto: string;
}

const idTarefa = (t: Tarefa) => `tarefa-${t.id}`;
/** Ancora de um trecho (bloco ou item): `tarefa-<id>-b2` ou `tarefa-<id>-b2-i3`. */
const idTrecho = (t: Tarefa, trecho: string) => `${idTarefa(t)}-${trecho}`;
/** "Leva ao trecho": com acerto no conteudo, o link do indice aponta para ele; senao, para o inicio da tarefa. */
const ancora = (r: ResultadoBusca) => (r.trecho !== null ? idTrecho(r.tarefa, r.trecho) : idTarefa(r.tarefa));

/** Tarefas que a tela mostra agora: link para outra tarefa (sumario e texto) so quando ela esta na tela. */
const Visiveis = createContext<ReadonlySet<string>>(new Set());

function Negrito({ texto }: { texto: string }) {
  return (
    <>
      {texto.split('**').map((p, i) => (i % 2 === 1 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

/** `**assim**` vira negrito e `[tarefa 3](criar-agente)` vira link para a tarefa (texto simples se ela nao esta na tela). */
function Rico({ texto }: { texto: string }) {
  const visiveis = useContext(Visiveis);
  const partes: ReactNode[] = [];
  let resto = 0;
  for (const m of texto.matchAll(LINK_TAREFA)) {
    const inicio = m.index ?? 0;
    partes.push(<Negrito key={`t${inicio}`} texto={texto.slice(resto, inicio)} />);
    partes.push(
      visiveis.has(m[2]) ? (
        <a key={`l${inicio}`} href={`#tarefa-${m[2]}`}>
          {m[1]}
        </a>
      ) : (
        <Fragment key={`l${inicio}`}>{m[1]}</Fragment>
      ),
    );
    resto = inicio + m[0].length;
  }
  partes.push(<Negrito key="fim" texto={texto.slice(resto)} />);
  return <>{partes}</>;
}

const Achado = () => <span className="u-sr-only"> ({T.passoAchado})</span>;

interface PropsBloco {
  bloco: BlocoGuia;
  indice: number;
  tarefa: Tarefa;
  /** Trecho em que a busca achou o termo (para destacar). */
  achado: string | null;
  Sub: 'h3' | 'h4';
}

function Bloco({ bloco, indice, tarefa, achado, Sub }: PropsBloco) {
  const visiveis = useContext(Visiveis);
  const idBloco = idTrechoBloco(indice);
  const blocoAchado = achado === idBloco;
  const classeBloco = (base: string) => (blocoAchado ? `${base} u-guia__achado` : base);
  const item = (j: number) => {
    const id = idTrechoItem(indice, j);
    return { id: idTrecho(tarefa, id), achado: achado === id };
  };
  const lista = (passos: string[], classe = 'u-guia__lista') => (
    <ol className={classe}>
      {passos.map((texto, j) => {
        const it = item(j);
        return (
          <li key={j} id={it.id} className={it.achado ? 'u-guia__passo u-guia__passo--achado' : 'u-guia__passo'}>
            <Rico texto={texto} />
            {it.achado && <Achado />}
          </li>
        );
      })}
    </ol>
  );

  switch (bloco.tipo) {
    case 'subtitulo':
      return (
        <Sub id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__sub')}>
          {bloco.texto}
        </Sub>
      );
    case 'texto':
      return (
        <p id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__texto')}>
          <Rico texto={bloco.texto} />
          {blocoAchado && <Achado />}
        </p>
      );
    case 'imagem': {
      const img = IMAGENS_GUIA[bloco.arquivo];
      if (!img) return null;
      return (
        <figure id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__figura')}>
          {/* Captura pequena e ja otimizada: sem o otimizador de imagens do Next (a imagem Docker nao instala o sharp). */}
          <img src={img.src} width={img.width} height={img.height} alt={bloco.descricao} loading="lazy" decoding="async" />
          {bloco.legenda && (
            <figcaption>
              <Rico texto={bloco.legenda} />
              {blocoAchado && <Achado />}
            </figcaption>
          )}
        </figure>
      );
    }
    case 'passos':
      return (
        <section id={bloco.titulo ? undefined : idTrecho(tarefa, idBloco)} className="u-guia__secao">
          {bloco.titulo && (
            <Sub id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__sub')}>
              {bloco.titulo}
            </Sub>
          )}
          {lista(bloco.passos)}
        </section>
      );
    case 'tabela':
    case 'sumario': {
      const linhas: Array<[ReactNode, ReactNode]> =
        bloco.tipo === 'tabela'
          ? bloco.linhas.map(([a, b]) => [<Rico key="a" texto={a} />, <Rico key="b" texto={b} />])
          : bloco.itens.map((x) => [
              visiveis.has(x.tarefa) ? (
                <a key="a" href={`#tarefa-${x.tarefa}`}>
                  {x.quero}
                </a>
              ) : (
                x.quero
              ),
              <Rico key="b" texto={x.onde} />,
            ]);
      return (
        <section id={bloco.titulo ? undefined : idTrecho(tarefa, idBloco)} className="u-guia__secao">
          {bloco.titulo && (
            <Sub id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__sub')}>
              {bloco.titulo}
            </Sub>
          )}
          {bloco.tipo === 'sumario' && bloco.texto && (
            <p className="u-guia__texto">
              <Rico texto={bloco.texto} />
            </p>
          )}
          <div className={bloco.tipo === 'sumario' ? 'u-table-wrap u-guia__tabela u-guia__tabela--sumario' : 'u-table-wrap u-guia__tabela'}>
            <table className="u-table">
              <thead>
                <tr>
                  <th scope="col">{bloco.colunas[0]}</th>
                  <th scope="col">{bloco.colunas[1]}</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(([a, b], j) => {
                  const it = item(j);
                  return (
                    <tr key={j} id={it.id} className={it.achado ? 'u-guia__linha--achada' : undefined}>
                      <th scope="row" data-rotulo={bloco.colunas[0]}>
                        {a}
                      </th>
                      <td data-rotulo={bloco.colunas[1]}>
                        {b}
                        {it.achado && <Achado />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      );
    }
    case 'destaque':
      return (
        <aside id={idTrecho(tarefa, idBloco)} className={classeBloco('u-guia__destaque')} aria-label={bloco.titulo}>
          <p className="u-guia__destaque-titulo">{bloco.titulo}</p>
          {bloco.texto && (
            <p>
              <Rico texto={bloco.texto} />
              {blocoAchado && <Achado />}
            </p>
          )}
          {bloco.passos && lista(bloco.passos)}
        </aside>
      );
  }
}

interface PropsCartao {
  r: ResultadoBusca;
  /** Numero da tarefa no guia (ordem do documento), fixo mesmo com busca ou filtro. */
  numero: number;
  /** Tarefa que tem o sumario: cada outra tarefa termina com "Voltar ao sumario" (rodape do documento). */
  sumario: string | null;
  nivelTitulo: 'h2' | 'h3';
  etapas: readonly EtapaDoGuia[];
  /** So no editor: leva a etapa do agente aberto. Fora dele, a etapa aparece como texto (Joao, 18/12). */
  aoIrParaEtapa?: (id: string) => void;
  /** Etapas que o agente aberto mostra (o "Ir para" so aparece se a etapa existe nele). */
  etapasDisponiveis?: readonly string[];
}

function CartaoTarefa({ r, numero, sumario, nivelTitulo: Titulo, etapas, aoIrParaEtapa, etapasDisponiveis }: PropsCartao) {
  const { tarefa } = r;
  const visiveis = useContext(Visiveis);
  const voltar = sumario && sumario !== tarefa.id && visiveis.has(sumario) ? sumario : null;
  const destino = etapas.find((e) => e.id === tarefa.irParaEtapa);
  const nomesEtapas = tarefa.etapa
    ? [tarefa.etapa, ...(tarefa.etapasRelacionadas ?? [])].map((id) => etapas.find((e) => e.id === id)?.titulo).filter((n): n is string => !!n)
    : [];
  const podeIr = aoIrParaEtapa && destino && (!etapasDisponiveis || etapasDisponiveis.includes(destino.id));
  const Sub = Titulo === 'h2' ? 'h3' : 'h4';
  return (
    <article id={idTarefa(tarefa)} className="u-card u-guia" aria-labelledby={`${idTarefa(tarefa)}-titulo`}>
      <header className="u-card__head">
        <div className="u-break">
          {tarefa.capitulo && (
            <p className="u-guia__capitulo">
              {T.numeroTarefa(numero)} · {tarefa.capitulo}
            </p>
          )}
          <Titulo id={`${idTarefa(tarefa)}-titulo`} className="u-card__titulo">
            {tarefa.titulo}
          </Titulo>
          {!aoIrParaEtapa && nomesEtapas.length > 0 && <p className="u-card__desc">{T.etapa(nomesEtapas)}</p>}
        </div>
      </header>
      <div className="u-card__body u-guia__corpo">
        {tarefa.blocos.map((b, i) => (
          <Bloco key={i} bloco={b} indice={i} tarefa={tarefa} achado={r.trecho} Sub={Sub} />
        ))}
        {(podeIr || voltar) && (
          <div className="u-row u-guia__rodape">
            {podeIr && (
              <Botao variante="outline-primary" tamanho="sm" iconeFinal="chevron-direita" onClick={() => aoIrParaEtapa(destino.id)}>
                {T.irPara(destino.curto)}
              </Botao>
            )}
            {voltar && (
              <a className="u-guia__voltar" href={`#tarefa-${voltar}`}>
                {T.voltarSumario}
              </a>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function NadaEncontrado() {
  return <EstadoVazio nivel="cartao" icone="busca" titulo={T.nadaTitulo} descricao={T.nadaTexto} />;
}

function useGuia(tarefas: readonly Tarefa[], publico: PublicoGuia, etapaAtual?: string) {
  const [termo, setTermo] = useState('');
  const [verTodas, setVerTodas] = useState(false);
  const visao: VisaoGuia = useMemo(() => montarGuia(tarefas, { termo, publico, etapaAtual, verTodas }), [tarefas, termo, publico, etapaAtual, verTodas]);
  const visiveis = useMemo(() => new Set(visao.lista.map((r) => r.tarefa.id)), [visao]);
  const { numeros, sumario } = useMemo(() => {
    const doPublico = tarefas.filter((t) => t.publico === publico);
    return {
      numeros: new Map(doPublico.map((t, i) => [t.id, i + 1])),
      sumario: doPublico.find((t) => t.blocos.some((b) => b.tipo === 'sumario'))?.id ?? null,
    };
  }, [tarefas, publico]);
  const cartao = (r: ResultadoBusca) => ({ r, numero: numeros.get(r.tarefa.id) ?? 0, sumario });
  return { termo, setTermo, visao, visiveis, cartao, verTodas: () => setVerTodas(true) };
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
  const { termo, setTermo, visao, visiveis, cartao } = useGuia(tarefas, publico);
  return (
    <Visiveis.Provider value={visiveis}>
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
              <CartaoTarefa key={r.tarefa.id} {...cartao(r)} nivelTitulo="h2" etapas={etapas} />
            ))}
          </div>
        </div>
      )}
    </Pagina>
    </Visiveis.Provider>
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
  const { termo, setTermo, visao, visiveis, cartao, verTodas } = useGuia(tarefas, publico, etapaAtual);
  if (visao.vazio) return <EstadoVazio nivel="cartao" icone="ajuda" titulo={T.vazio} />;
  const nomeEtapa = etapas.find((e) => e.id === etapaAtual)?.titulo ?? etapaAtual;
  return (
    <Visiveis.Provider value={visiveis}>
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
        <CartaoTarefa key={r.tarefa.id} {...cartao(r)} nivelTitulo="h3" etapas={etapas} aoIrParaEtapa={aoIrParaEtapa} etapasDisponiveis={etapasDisponiveis} />
      ))}
    </div>
    </Visiveis.Provider>
  );
}
