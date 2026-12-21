'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { Icone, type NomeIcone } from './Icone';
import { SeletorTema, TemaCartao } from './tema';

export interface ItemNavegacao {
  rotulo: string;
  href: string;
  icone?: NomeIcone;
}

export function ativoEm(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Popover ancorado ao gatilho: Escape fecha e devolve o foco; clique fora fecha. */
function usePopover() {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAberto(false);
        gatilho.current?.focus();
      }
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);
  return { aberto, setAberto, raiz, gatilho };
}

interface PropsConta {
  nome: string;
  /** Linha de apoio abaixo do nome, ex.: "Conta da empresa" ou "Conta da Upp". */
  detalhe?: string;
  /** Conta (empresa) a que a pessoa pertence, quando o nome acima e o da pessoa. */
  empresa?: string;
  aoSair: () => void;
  saindo?: boolean;
  /** Atalhos extras (ex.: "Catalogo global"). */
  extras?: ItemNavegacao[];
  /** `icone` (padrao): so o avatar, menu abre para baixo. `lateral`: cartao da conta no rodape da barra lateral, com o tema dentro dele; menu abre para cima. */
  variante?: 'icone' | 'lateral';
}

/** Menu de conta da topbar: nome, conta, seletor de tema (Claro | Escuro | Sistema), atalhos extras e sair. */
export function MenuConta({ nome, detalhe, empresa, aoSair, saindo, extras, variante = 'icone' }: PropsConta) {
  const { aberto, setAberto, raiz, gatilho } = usePopover();
  const id = useId();
  // Nome acessivel do gatilho: pessoa + empresa (ou a linha de apoio, ex.: "Conta da empresa"), igual ao que aparece na tela.
  const nomeConta = `Menu da conta de ${nome}${empresa ?? detalhe ? `, ${empresa ?? detalhe}` : ''}`;
  return (
    <div className="u-menu-wrap" ref={raiz}>
      {variante === 'lateral' ? (
        <div className="u-conta-lateral">
          <button ref={gatilho} type="button" className="u-conta-lateral__abrir" aria-haspopup="true" aria-expanded={aberto} aria-controls={`${id}-menu`} data-rotulo={nome} onClick={() => setAberto((v) => !v)}>
            {/* O nome acessível vem do conteúdo (o mesmo texto de antes, também com a barra recolhida). Com `aria-label`, as iniciais visíveis do
                avatar ficavam fora do nome (axe label-content-name-mismatch); o avatar é decorativo, porque o nome já está aqui. */}
            <span className="u-sr-only">{nomeConta}</span>
            <span aria-hidden="true" style={{ display: 'contents' }}>
              <Avatar nome={nome} />
            </span>
            <span className="u-conta-lateral__textos" aria-hidden="true">
              <span className="u-conta-lateral__nome">{nome}</span>
              {(detalhe || empresa) && <span className="u-conta-lateral__sub">{empresa ?? detalhe}</span>}
            </span>
            <span className="u-conta-lateral__seta" aria-hidden="true">
              <Icone nome="chevron-cima" tamanho={16} />
            </span>
          </button>
          <TemaCartao />
        </div>
      ) : (
        <button ref={gatilho} type="button" className="u-btn u-btn--ghost u-btn--icon" aria-haspopup="true" aria-expanded={aberto} aria-controls={`${id}-menu`} aria-label={nomeConta} title={empresa ?? detalhe ?? nome} onClick={() => setAberto((v) => !v)}>
          <Avatar nome={nome} />
        </button>
      )}
      {aberto && (
        <div id={`${id}-menu`} className={variante === 'lateral' ? 'u-menu u-menu--acima' : 'u-menu'} role="group" aria-label="Conta">
          <div className="u-menu__cabeca">
            <Avatar nome={nome} tamanho="lg" />
            <div style={{ minWidth: 0 }}>
              <div className="u-menu__nome">{nome}</div>
              {detalhe && <div className="u-menu__sub">{detalhe}</div>}
              {empresa && <div className="u-menu__sub">{empresa}</div>}
            </div>
          </div>
          {variante !== 'lateral' && (
            <>
              <hr className="u-menu__sep" />
              <div className="u-menu__secao">
                <span className="u-menu__rotulo">Tema</span>
                <SeletorTema />
              </div>
            </>
          )}
          {extras && extras.length > 0 && (
            <>
              <hr className="u-menu__sep" />
              {extras.map((x) => (
                <Link key={x.href} href={x.href} className="u-menu__item" onClick={() => setAberto(false)}>
                  {x.icone && <Icone nome={x.icone} />}
                  {x.rotulo}
                </Link>
              ))}
            </>
          )}
          <hr className="u-menu__sep" />
          <button type="button" className="u-menu__item" onClick={aoSair} disabled={saindo}>
            <Icone nome="sair" />
            {saindo ? 'Saindo...' : 'Sair'}
          </button>
        </div>
      )}
    </div>
  );
}
