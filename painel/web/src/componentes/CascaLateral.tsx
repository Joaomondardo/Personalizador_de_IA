'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CHAVE_BARRA } from './barra-script';
import { Icone } from './Icone';
import { MenuConta, ativoEm, type ItemNavegacao } from './MenuConta';
import { LogotipoUpp, SimboloUppAI } from './SimboloUppAI';
import { cx } from './util';

/**
 * Escolha da pessoa sobre a barra lateral em telas largas. Sem escolha: aberta a partir de 1280px, so icones entre 960 e 1279px.
 * Fica em localStorage e no atributo `data-barra` do <html> ("aberta" | "recolhida"), que o CSS le (`html[data-barra=...] .u-shell`).
 * O script que aplica o atributo antes da primeira pintura mora em barra-script.ts (SCRIPT_BARRA, mesma CHAVE_BARRA) e roda no <head> de app/layout.tsx: sem salto de layout.
 */
type Escolha = 'aberta' | 'recolhida';
const CHAVE_ESCOLHA = CHAVE_BARRA;
const MQ_MEDIA = '(min-width: 960px) and (max-width: 1279.98px)';
const MQ_FIXA = '(min-width: 960px)';

function gravarEscolha(v: Escolha): void {
  document.documentElement.setAttribute('data-barra', v);
  try {
    window.localStorage.setItem(CHAVE_ESCOLHA, v);
  } catch {
    // Sem armazenamento (modo privado, politica do navegador): a escolha vale so ate recarregar.
  }
}

export interface ContaCasca {
  nome: string;
  detalhe?: string;
  empresa?: string;
  aoSair: () => void;
  saindo?: boolean;
  extras?: ItemNavegacao[];
}

interface Props {
  /** Destinos da navegacao principal, na ordem do menu. */
  itens: ItemNavegacao[];
  /** Destino do logo. */
  inicio: string;
  /** Linha pequena acima de "Personalizador", ex.: "Área da Upp" (como era na casca da Upp). */
  eyebrow?: string;
  /** Mostra o logo ao lado do nome (padrao). A casca da Upp nao tinha logo. */
  logo?: boolean;
  conta: ContaCasca;
  children: ReactNode;
}

/**
 * Shell autenticado com barra lateral (cliente e Upp). E o unico controle de navegacao principal.
 * - A partir de 960px: barra fixa a esquerda, aberta (256px) ou so com icones (72px).
 * - Abaixo de 960px: barra superior com o botao Menu, que abre a mesma barra como gaveta.
 * O conteudo rola sozinho e e um container de tamanho (`conteudo`), para as telas se adaptarem a largura que sobra.
 */
export function CascaLateral({ itens, inicio, eyebrow, logo = true, conta, children }: Props) {
  const pathname = usePathname();
  const idBarra = useId();
  const [aberta, setAberta] = useState(false);
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const barra = useRef<HTMLElement>(null);
  const devolverFoco = useRef(false);
  const [dicaFechada, setDicaFechada] = useState(false);

  useEffect(() => setAberta(false), [pathname]);

  // Gaveta so existe abaixo de 960px: ao alargar a janela ela fecha (senao o conteudo ficaria inerte com a barra fixa).
  useEffect(() => {
    const mq = window.matchMedia(MQ_FIXA);
    const aoMudar = () => {
      if (mq.matches) setAberta(false);
    };
    mq.addEventListener('change', aoMudar);
    return () => mq.removeEventListener('change', aoMudar);
  }, []);

  const fechar = useCallback(() => {
    devolverFoco.current = true;
    setAberta(false);
  }, []);

  // Gaveta aberta: topbar e conteudo ficam `inert` (foco preso na gaveta, leitor de tela nao sai dela). O foco volta ao
  // botao Menu so depois que o `inert` sai, por isso o foco e devolvido neste efeito e nao dentro de `fechar`.
  useEffect(() => {
    if (aberta || !devolverFoco.current) return;
    devolverFoco.current = false;
    botaoMenu.current?.focus();
  }, [aberta]);

  useEffect(() => {
    if (!aberta) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
    };
    document.addEventListener('keydown', tecla);
    // Foco inicial: item ativo; sem ele, primeiro item da navegacao (nunca o logo).
    const nav = barra.current?.querySelector('nav');
    const alvo = nav?.querySelector<HTMLElement>('a[aria-current="page"]') ?? nav?.querySelector<HTMLElement>('a');
    // Com prefers-reduced-motion o Chrome ainda trata o item como `visibility: hidden` neste primeiro commit (o foco caia no
    // <body>): se o foco nao pegou, tenta de novo nos proximos quadros (no maximo 10, cancelado ao fechar).
    let quadro = 0;
    let tentativas = 0;
    const focar = () => {
      alvo?.focus();
      if (alvo && document.activeElement !== alvo && ++tentativas < 10) quadro = requestAnimationFrame(focar);
    };
    focar();
    return () => {
      cancelAnimationFrame(quadro);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberta, fechar]);

  // WCAG 1.4.13: a dica flutuante do trilho some com Esc e volta quando o foco ou o ponteiro vao para outro controle.
  useEffect(() => {
    const el = barra.current;
    if (!el) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDicaFechada(true);
    };
    const reabrir = () => setDicaFechada(false);
    document.addEventListener('keydown', tecla);
    el.addEventListener('focusin', reabrir);
    el.addEventListener('mouseover', reabrir);
    return () => {
      document.removeEventListener('keydown', tecla);
      el.removeEventListener('focusin', reabrir);
      el.removeEventListener('mouseover', reabrir);
    };
  }, []);

  // Estado atual lido do DOM no clique (atributo do <html> + media query): sem estado React para a escolha, sem divergencia com o CSS.
  const alternarRecolhida = () => {
    const atual = document.documentElement.getAttribute('data-barra');
    const recolhidaAgora = atual === 'recolhida' || (atual !== 'aberta' && window.matchMedia(MQ_MEDIA).matches);
    gravarEscolha(recolhidaAgora ? 'aberta' : 'recolhida');
  };

  const marca = (extra?: string) => (
    // aria-label: no trilho e na barra do celular o logotipo e o nome do produto ficam ocultos, e o link ficaria sem nome.
    <Link href={inicio} aria-label={`upp, Personalizador de Agentes${eyebrow ? `, ${eyebrow}` : ''}`} className={cx('u-sidebar__marca', !logo && 'u-sidebar__marca--sem-logo', extra)}>
      <span className="u-sidebar__marca-linha">
        {logo && (
          <span className="u-sidebar__logo" aria-hidden="true">
            <SimboloUppAI tamanho={32} />
          </span>
        )}
        <span className="u-sidebar__logotipo">
          <LogotipoUpp />
          <span className="u-sr-only">upp</span>
        </span>
      </span>
      <span className="u-sidebar__marca-textos">
        <span className="u-sidebar__produto">Personalizador de Agentes</span>
        {eyebrow && <span className="u-sidebar__area">{eyebrow}</span>}
      </span>
    </Link>
  );

  return (
    <div className={cx('u-shell', aberta && 'u-shell--menu-aberto')} data-dica-fechada={dicaFechada ? '' : undefined}>
      <header className="u-topbar-movel" data-theme="dark" inert={aberta}>
        <button
          ref={botaoMenu}
          type="button"
          className="u-btn u-btn--ghost u-btn--icon"
          aria-expanded={aberta}
          aria-controls={idBarra}
          aria-label="Abrir menu"
          onClick={() => setAberta(true)}
        >
          <Icone nome="menu" tamanho={20} />
        </button>
        {marca('u-topbar-movel__marca')}
        <div className="u-topbar-movel__fim">
          <MenuConta {...conta} />
        </div>
      </header>

      <div className="u-sidebar-veu" aria-hidden="true" onClick={fechar} />

      <aside id={idBarra} ref={barra} className="u-sidebar" data-theme="dark" aria-label="Menu principal">
        <div className="u-sidebar__topo">
          {marca()}
          <button type="button" className="u-sidebar__recolher" onClick={alternarRecolhida} data-rotulo="Expandir menu">
            <Icone nome="chevron-esquerda" tamanho={20} />
            <span className="u-sr-only u-sidebar__rotulo-aberta">Recolher menu</span>
            <span className="u-sr-only u-sidebar__rotulo-trilho">Expandir menu</span>
          </button>
          <button type="button" className="u-sidebar__fechar" aria-label="Fechar menu" onClick={fechar}>
            <Icone nome="x" tamanho={20} />
          </button>
        </div>

        <nav className="u-sidebar__nav" aria-label="Principal">
          <ul>
            {itens.map((i) => {
              const ativo = ativoEm(pathname, i.href);
              return (
                <li key={i.href}>
                  <Link href={i.href} className="u-sidebar__item" aria-current={ativo ? 'page' : undefined} data-rotulo={i.rotulo}>
                    {i.icone && <Icone nome={i.icone} tamanho={20} />}
                    <span className="u-sidebar__rotulo">{i.rotulo}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="u-sidebar__rodape">
          <MenuConta {...conta} variante="lateral" />
        </div>
      </aside>

      <main id="conteudo" className="u-shell__corpo" tabIndex={-1} inert={aberta}>
        {children}
      </main>
    </div>
  );
}
