'use client';

import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Icone, type NomeIcone } from '@/componentes';

export interface AcaoMenu {
  rotulo: string;
  icone?: NomeIcone;
  href?: string;
  aoClicar?: () => void;
  perigo?: boolean;
  desabilitada?: boolean;
}

interface Props {
  /** Texto do botao para leitor de tela, ex.: "Ações do agente Suporte". */
  rotulo: string;
  acoes: AcaoMenu[];
  /** Mostra o texto "Mais" ao lado do icone (cabecalho do editor). */
  comTexto?: boolean;
}

/** Menu de acoes (popover): Escape fecha e devolve o foco, clique fora fecha, setas movem entre itens. */
export function MenuAcoes({ rotulo, acoes, comTexto }: Props) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties | undefined>(undefined);
  const id = useId();

  // O menu usa posicao fixa: nao e cortado por tabelas com rolagem e abre para cima quando falta espaco embaixo.
  useLayoutEffect(() => {
    if (!aberto) {
      setPos(undefined);
      return;
    }
    const m = menu.current;
    const g = gatilho.current;
    if (!m || !g) return;
    const r = g.getBoundingClientRect();
    const abreAcima = m.offsetHeight + 8 > window.innerHeight - r.bottom && r.top > window.innerHeight - r.bottom;
    setPos({
      position: 'fixed',
      right: Math.max(8, window.innerWidth - r.right),
      left: 'auto',
      // A altura nunca passa do espaco que existe do lado escolhido: o menu rola por dentro em vez de sair da tela.
      maxHeight: Math.max(120, (abreAcima ? r.top : window.innerHeight - r.bottom) - 12),
      ...(abreAcima ? { bottom: window.innerHeight - r.top + 4, top: 'auto' } : { top: r.bottom + 4 }),
    });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const fechar = () => setAberto(false);
    window.addEventListener('resize', fechar);
    return () => {
      window.removeEventListener('resize', fechar);
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    raiz.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAberto(false);
        gatilho.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const itens = Array.from(raiz.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
        if (itens.length === 0) return;
        e.preventDefault();
        const atual = itens.indexOf(document.activeElement as HTMLElement);
        const prox = e.key === 'ArrowDown' ? (atual + 1) % itens.length : (atual - 1 + itens.length) % itens.length;
        itens[prox].focus();
      }
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  if (acoes.length === 0) return null;
  return (
    <div className="u-menu-wrap u-menu-acoes" ref={raiz}>
      {comTexto ? (
        <button ref={gatilho} type="button" className="u-btn u-btn--secondary" aria-haspopup="menu" aria-expanded={aberto} aria-controls={`${id}-menu`} onClick={() => setAberto((v) => !v)}>
          Mais ações
          <Icone nome="chevron-baixo" />
        </button>
      ) : (
        <button ref={gatilho} type="button" className="u-btn u-btn--ghost u-btn--icon u-btn--sm" aria-haspopup="menu" aria-expanded={aberto} aria-controls={`${id}-menu`} aria-label={rotulo} onClick={() => setAberto((v) => !v)}>
          <Icone nome="mais-opcoes" tamanho={20} />
        </button>
      )}
      {aberto && (
        <div id={`${id}-menu`} ref={menu} className="u-menu" role="menu" aria-label={rotulo} style={pos}>
          {acoes.map((a) => {
            const classe = a.perigo ? 'u-menu__item u-menu__item--perigo' : 'u-menu__item';
            const conteudo = (
              <>
                {a.icone && <Icone nome={a.icone} />}
                {a.rotulo}
              </>
            );
            return a.href ? (
              <Link key={a.rotulo} href={a.href} role="menuitem" className={classe} onClick={() => setAberto(false)}>
                {conteudo}
              </Link>
            ) : (
              <button
                key={a.rotulo}
                type="button"
                role="menuitem"
                className={classe}
                disabled={a.desabilitada}
                onClick={() => {
                  setAberto(false);
                  // O item some com o menu: o foco vai antes para o botão do menu, e é para ele que o modal aberto pela ação devolve o foco ao fechar.
                  gatilho.current?.focus();
                  a.aoClicar?.();
                }}
              >
                {conteudo}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
