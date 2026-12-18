import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Icone, type NomeIcone } from './Icone';
import { cx } from './util';

export type VarianteBotao = 'primary' | 'secondary' | 'outline-primary' | 'ghost' | 'destructive';
export type TamanhoBotao = 'sm' | 'md' | 'lg';

interface ComunsBotao {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  /** Mostra o spinner, desabilita e marca aria-busy. O rotulo permanece (ou use `textoCarregando`). */
  carregando?: boolean;
  textoCarregando?: string;
  icone?: NomeIcone;
  iconeFinal?: NomeIcone;
  largura?: 'auto' | 'total';
}

/** Com texto: `children` obrigatorio. So icone: `soIcone` + `aria-label` obrigatorios. */
type ConteudoBotao =
  | { soIcone?: false; children: ReactNode }
  | { soIcone: true; icone: NomeIcone; 'aria-label': string; children?: never };

/** `ref` chega como prop (React 19) e vai para o `<button>`, para levar o foco ao botao. */
export type PropsBotao = ComunsBotao & ConteudoBotao & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { ref?: Ref<HTMLButtonElement> };

function classes(p: ComunsBotao & { soIcone?: boolean }, extra?: string) {
  return cx('u-btn', `u-btn--${p.variante ?? 'primary'}`, p.tamanho && p.tamanho !== 'md' && `u-btn--${p.tamanho}`, p.soIcone && 'u-btn--icon', p.largura === 'total' && 'u-btn--block', extra);
}

function Miolo({ p, children }: { p: ComunsBotao & { soIcone?: boolean }; children?: ReactNode }) {
  const tam = 16;
  if (p.carregando) {
    return (
      <>
        <span className="u-spinner" aria-hidden="true" />
        {!p.soIcone && (p.textoCarregando ?? children)}
      </>
    );
  }
  return (
    <>
      {p.icone && <Icone nome={p.icone} tamanho={tam} />}
      {!p.soIcone && children}
      {p.iconeFinal && !p.soIcone && <Icone nome={p.iconeFinal} tamanho={tam} />}
    </>
  );
}

export function Botao(props: PropsBotao) {
  const { variante, tamanho, carregando, textoCarregando, icone, iconeFinal, largura, soIcone, children, className, disabled, type = 'button', ...resto } = props as PropsBotao & { className?: string };
  const comuns = { variante, tamanho, carregando, textoCarregando, icone, iconeFinal, largura, soIcone };
  return (
    <button {...resto} type={type} className={classes(comuns, className)} disabled={disabled || carregando} aria-busy={carregando || undefined}>
      <Miolo p={comuns}>{children}</Miolo>
    </button>
  );
}

export type PropsBotaoLink = ComunsBotao &
  ConteudoBotao &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'href'> & { href: string; desabilitado?: boolean };

/** Botao que e link (navegacao). Sem sublinhado e sem quebra de linha, como a primitiva exige. */
export function BotaoLink(props: PropsBotaoLink) {
  const { variante, tamanho, carregando, textoCarregando, icone, iconeFinal, largura, soIcone, children, className, href, desabilitado, ...resto } = props as PropsBotaoLink & { className?: string };
  const comuns = { variante, tamanho, carregando, textoCarregando, icone, iconeFinal, largura, soIcone };
  return (
    <Link {...resto} href={href} className={classes(comuns, className)} aria-disabled={desabilitado || undefined} tabIndex={desabilitado ? -1 : undefined}>
      <Miolo p={comuns}>{children}</Miolo>
    </Link>
  );
}

/** Link de texto dentro de frase (nao e botao). */
export function LinkTexto({ href, children, ...resto }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string }) {
  return (
    <Link href={href} className="u-link" {...resto}>
      {children}
    </Link>
  );
}
