'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useCampo } from './Campo';
import { Icone } from './Icone';
import { cx } from './util';

export interface OpcaoSelect<V extends string = string> {
  valor: V;
  rotulo: string;
  /** Segunda linha da opcao. */
  descricao?: string;
  desabilitada?: boolean;
}

export interface PropsSelect<V extends string = string> {
  opcoes: ReadonlyArray<OpcaoSelect<V>>;
  /** Valor selecionado; '' ou null = nada selecionado. */
  valor: V | '' | null;
  aoMudar: (valor: V | '') => void;
  placeholder?: string;
  /** Rotulo da opcao que limpa a selecao (ex.: "Todos os perfis"). Nunca use valor '' nas opcoes reais. */
  opcaoVazia?: string;
  desabilitado?: boolean;
  invalido?: boolean;
  carregando?: boolean;
  /** Erro ao carregar as opcoes: mostra a mensagem e "Tentar de novo" dentro do painel. */
  erroCarregar?: string | null;
  aoTentarDeNovo?: () => void;
  /** Texto quando nao ha opcoes. */
  textoVazio?: string;
  /** Mostra busca dentro do painel. Padrao: automatico acima de 8 opcoes. */
  buscavel?: boolean;
  id?: string;
  'aria-label'?: string;
  className?: string;
}

function normalizar(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Listbox acessivel proprio (nunca o select nativo do navegador). Teclado: Enter, Espaco, Seta baixo/cima abrem;
 * dentro: setas, Home, End, digitar para saltar, Enter/Espaco escolhe, Escape fecha e devolve o foco.
 * O painel e renderizado em portal com position fixed, entao nao e cortado por modal nem tabela.
 */
export function Select<V extends string = string>({
  opcoes,
  valor,
  aoMudar,
  placeholder = 'Selecione',
  opcaoVazia,
  desabilitado,
  invalido,
  carregando,
  erroCarregar,
  aoTentarDeNovo,
  textoVazio = 'Nenhuma opção disponível.',
  buscavel,
  id,
  className,
  ...aria
}: PropsSelect<V>) {
  const campo = useCampo();
  const uid = useId();
  const listaId = `${uid}-lista`;
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const busca = useRef<HTMLInputElement>(null);
  const digitado = useRef({ texto: '', t: 0 });
  const [aberto, setAberto] = useState(false);
  const [posicao, setPosicao] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const [termo, setTermo] = useState('');
  const [ativo, setAtivo] = useState(0);

  const comBusca = buscavel ?? opcoes.length > 8;

  const itens = useMemo(() => {
    const base: Array<OpcaoSelect<V> | { valor: ''; rotulo: string; vazia: true }> = [];
    if (opcaoVazia) base.push({ valor: '', rotulo: opcaoVazia, vazia: true });
    const filtradas = termo ? opcoes.filter((o) => normalizar(o.rotulo).includes(normalizar(termo))) : opcoes;
    return [...base, ...filtradas];
  }, [opcoes, opcaoVazia, termo]);

  const selecionada = opcoes.find((o) => o.valor === valor);
  const estaInvalido = invalido ?? campo?.invalido ?? false;
  const ehEstadoMensagem = Boolean(carregando) || Boolean(erroCarregar) || opcoes.length === 0;

  const fechar = useCallback((devolverFoco: boolean) => {
    setAberto(false);
    setTermo('');
    if (devolverFoco) gatilho.current?.focus();
  }, []);

  const abrir = useCallback(() => {
    if (desabilitado) return;
    const el = gatilho.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const abaixo = window.innerHeight - r.bottom - 8;
    const acima = r.top - 8;
    const paraCima = abaixo < 200 && acima > abaixo;
    const maxHeight = Math.max(160, Math.min(320, paraCima ? acima : abaixo));
    setPosicao(
      paraCima
        ? { left: r.left, bottom: window.innerHeight - r.top + 4, width: r.width, maxHeight }
        : { left: r.left, top: r.bottom + 4, width: r.width, maxHeight },
    );
    const idx = Math.max(0, itens.findIndex((i) => i.valor === (valor ?? '')));
    setAtivo(idx);
    setAberto(true);
  }, [desabilitado, itens, valor]);

  // Foco ao abrir: busca (se houver) ou a propria lista.
  useEffect(() => {
    if (!aberto) return;
    (comBusca && !ehEstadoMensagem ? busca.current : lista.current)?.focus();
  }, [aberto, comBusca, ehEstadoMensagem]);

  // Fecha ao clicar fora, rolar a pagina ou redimensionar.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (painel.current?.contains(alvo) || gatilho.current?.contains(alvo)) return;
      fechar(false);
    };
    const rolagem = (e: Event) => {
      if (painel.current?.contains(e.target as Node)) return;
      fechar(false);
    };
    document.addEventListener('mousedown', fora);
    window.addEventListener('scroll', rolagem, true);
    window.addEventListener('resize', rolagem);
    return () => {
      document.removeEventListener('mousedown', fora);
      window.removeEventListener('scroll', rolagem, true);
      window.removeEventListener('resize', rolagem);
    };
  }, [aberto, fechar]);

  // Mantem a opcao ativa visivel.
  useLayoutEffect(() => {
    if (!aberto) return;
    // Rolagem manual da lista: scrollIntoView tambem rola a pagina, e rolar a pagina fecha o painel.
    const l = lista.current;
    const li = l?.querySelector<HTMLElement>(`[data-indice="${ativo}"]`);
    if (!l || !li) return;
    if (li.offsetTop < l.scrollTop) l.scrollTop = li.offsetTop;
    else if (li.offsetTop + li.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = li.offsetTop + li.offsetHeight - l.clientHeight;
  }, [ativo, aberto]);

  function escolher(indice: number) {
    const item = itens[indice];
    if (!item || ('desabilitada' in item && item.desabilitada)) return;
    aoMudar(item.valor as V | '');
    fechar(true);
  }

  function mover(delta: number) {
    if (itens.length === 0) return;
    let i = ativo;
    for (let n = 0; n < itens.length; n++) {
      i = (i + delta + itens.length) % itens.length;
      const it = itens[i];
      if (!('desabilitada' in it && it.desabilitada)) break;
    }
    setAtivo(i);
  }

  function tecladoPainel(e: KeyboardEvent<HTMLDivElement>) {
    // O painel esta em portal: sem isto o evento sobe pela arvore React ate o Modal (Escape fecharia o modal).
    e.stopPropagation();
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); mover(1); break;
      case 'ArrowUp': e.preventDefault(); mover(-1); break;
      case 'Home': if (!comBusca) { e.preventDefault(); setAtivo(0); } break;
      case 'End': if (!comBusca) { e.preventDefault(); setAtivo(Math.max(0, itens.length - 1)); } break;
      case 'Enter': e.preventDefault(); escolher(ativo); break;
      case ' ': if (!comBusca) { e.preventDefault(); escolher(ativo); } break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); fechar(true); break;
      case 'Tab': e.preventDefault(); fechar(true); break;
      default:
        if (!comBusca && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const agora = Date.now();
          const estado = digitado.current;
          estado.texto = agora - estado.t > 600 ? e.key : estado.texto + e.key;
          estado.t = agora;
          const achou = itens.findIndex((i) => normalizar(i.rotulo).startsWith(normalizar(estado.texto)));
          if (achou >= 0) setAtivo(achou);
        }
    }
  }

  function tecladoGatilho(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Escape' && aberto) {
      e.preventDefault();
      e.stopPropagation();
      fechar(true);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir();
    }
  }

  const rotuloGatilho = selecionada?.rotulo ?? (valor === '' || valor === null ? opcaoVazia : undefined);

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        id={id ?? campo?.id}
        className={cx('u-select', className)}
        disabled={desabilitado}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? listaId : undefined}
        aria-invalid={estaInvalido || undefined}
        aria-label={aria['aria-label']}
        aria-labelledby={aria['aria-label'] ? undefined : campo?.rotuloId}
        aria-describedby={campo?.descricaoIds}
        aria-busy={carregando || undefined}
        onClick={() => (aberto ? fechar(false) : abrir())}
        onKeyDown={tecladoGatilho}
      >
        <span className={cx('u-select__valor', !rotuloGatilho && 'u-select__valor--vazio')}>{rotuloGatilho ?? placeholder}</span>
        {carregando ? <span className="u-spinner" aria-hidden="true" /> : <Icone nome="chevron-baixo" />}
      </button>
      {aberto &&
        posicao &&
        createPortal(
          <div
            ref={painel}
            className="u-select__painel"
            style={{ left: posicao.left, top: posicao.top, bottom: posicao.bottom, width: posicao.width, maxHeight: posicao.maxHeight }}
            onKeyDown={tecladoPainel}
          >
            {comBusca && !ehEstadoMensagem && (
              <div className="u-select__busca">
                <input
                  ref={busca}
                  className="u-input"
                  type="search"
                  value={termo}
                  onChange={(e) => {
                    setTermo(e.target.value);
                    setAtivo(0);
                  }}
                  placeholder="Buscar"
                  aria-label="Buscar nas opções"
                  role="searchbox"
                  aria-controls={listaId}
                  aria-activedescendant={itens[ativo] ? `${uid}-op-${ativo}` : undefined}
                  autoComplete="off"
                />
              </div>
            )}
            {carregando ? (
              <div className="u-select__estado" role="status">
                Carregando opções...
              </div>
            ) : erroCarregar ? (
              <div className="u-select__estado" role="alert">
                <p>{erroCarregar}</p>
                {aoTentarDeNovo && (
                  <button type="button" className="u-link" onClick={aoTentarDeNovo}>
                    Tentar de novo
                  </button>
                )}
              </div>
            ) : opcoes.length === 0 ? (
              <div className="u-select__estado">{textoVazio}</div>
            ) : (
              <div
                ref={lista}
                id={listaId}
                role="listbox"
                tabIndex={-1}
                aria-label={aria['aria-label']}
                aria-labelledby={aria['aria-label'] ? undefined : campo?.rotuloId}
                aria-activedescendant={itens[ativo] ? `${uid}-op-${ativo}` : undefined}
                className="u-select__lista"
              >
                {itens.map((item, i) => {
                  const desab = 'desabilitada' in item && item.desabilitada;
                  const desc = 'descricao' in item ? item.descricao : undefined;
                  const marcado = item.valor === (valor ?? '');
                  return (
                    <div
                      key={`${item.valor}-${i}`}
                      id={`${uid}-op-${i}`}
                      data-indice={i}
                      role="option"
                      aria-selected={marcado}
                      aria-disabled={desab || undefined}
                      className={cx('u-select__opcao', i === ativo && 'u-select__opcao--ativa')}
                      onMouseMove={() => i !== ativo && !desab && setAtivo(i)}
                      onClick={() => escolher(i)}
                    >
                      <span className="u-select__opcao-texto">
                        {item.rotulo}
                        {desc && <span className="u-select__opcao-desc">{desc}</span>}
                      </span>
                      {marcado && <Icone nome="check" />}
                    </div>
                  );
                })}
                {termo && itens.every((i) => 'vazia' in i) && <div className="u-select__estado">Nada encontrado.</div>}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
