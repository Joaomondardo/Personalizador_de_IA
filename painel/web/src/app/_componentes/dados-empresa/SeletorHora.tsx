'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Botao } from '@/componentes';
import { horasDe, MINUTOS } from './horario';
import { TEXTOS_HORARIO as T } from './textos';

interface PropsColuna {
  rotulo: string;
  opcoes: readonly string[];
  valor: string;
  /** Opcoes que nao podem ser escolhidas agora (ex.: minutos diferentes de 00 quando a hora e 24). */
  desabilitadas?: readonly string[];
  aoMudar: (valor: string) => void;
  focarAoAbrir?: boolean;
}

/**
 * Uma coluna em rolagem, no estilo de um seletor de relogio: o valor do meio da faixa e o escolhido. Rolar, clicar numa opcao ou usar
 * as setas muda o valor. `role="listbox"` com `aria-activedescendant`, para leitor de tela e teclado.
 */
function Coluna({ rotulo, opcoes, valor, desabilitadas = [], aoMudar, focarAoAbrir }: PropsColuna) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const espera = useRef<number | null>(null);
  const permitidas = opcoes.filter((o) => !desabilitadas.includes(o));

  /** Centraliza a opcao na faixa sem rolar a pagina. */
  function centralizar(alvo: string, suave: boolean) {
    const col = ref.current;
    const el = col?.querySelector<HTMLElement>(`[data-valor="${alvo}"]`);
    if (!col || !el) return;
    col.scrollTo({ top: el.offsetTop - (col.clientHeight - el.offsetHeight) / 2, behavior: suave ? 'smooth' : 'auto' });
  }

  // Ao abrir, sem animacao (e com o foco, na primeira coluna); depois, sempre que o valor muda por fora (ex.: hora 24 zera o minuto).
  const abriu = useRef(false);
  useEffect(() => {
    centralizar(valor, abriu.current);
    if (!abriu.current && focarAoAbrir) ref.current?.focus({ preventScroll: true });
    abriu.current = true;
  }, [valor]);

  useEffect(() => () => {
    if (espera.current !== null) window.clearTimeout(espera.current);
  }, []);

  function escolher(novo: string) {
    if (desabilitadas.includes(novo)) return;
    if (novo !== valor) aoMudar(novo);
    centralizar(novo, true);
  }

  /** Ao parar de rolar, vale a opcao que ficou no meio da faixa. */
  function aoRolar() {
    if (espera.current !== null) window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => {
      const col = ref.current;
      const primeira = col?.querySelector<HTMLElement>('[role="option"]');
      if (!col || !primeira) return;
      const indice = Math.round((col.scrollTop + (col.clientHeight - primeira.offsetHeight) / 2 - primeira.offsetTop) / primeira.offsetHeight);
      const alvo = opcoes[Math.max(0, Math.min(opcoes.length - 1, indice))];
      if (alvo && alvo !== valor && !desabilitadas.includes(alvo)) aoMudar(alvo);
    }, 140);
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const atual = permitidas.indexOf(valor);
    const ir = (i: number) => {
      e.preventDefault();
      const alvo = permitidas[Math.max(0, Math.min(permitidas.length - 1, i))];
      if (alvo) escolher(alvo);
    };
    if (e.key === 'ArrowDown') ir(atual + 1);
    else if (e.key === 'ArrowUp') ir(atual - 1);
    else if (e.key === 'PageDown') ir(atual + 4);
    else if (e.key === 'PageUp') ir(atual - 4);
    else if (e.key === 'Home') ir(0);
    else if (e.key === 'End') ir(permitidas.length - 1);
  }

  return (
    <div className="u-hora__coluna-caixa">
      <span className="u-hora__coluna-rotulo" aria-hidden="true">
        {rotulo}
      </span>
      <div
        ref={ref}
        role="listbox"
        aria-label={rotulo}
        tabIndex={0}
        aria-activedescendant={`${id}-${valor}`}
        className="u-hora__coluna"
        onScroll={aoRolar}
        onKeyDown={aoTeclar}
      >
        {opcoes.map((o) => {
          const desabilitada = desabilitadas.includes(o);
          return (
            <div
              key={o}
              id={`${id}-${o}`}
              data-valor={o}
              role="option"
              aria-selected={o === valor}
              aria-disabled={desabilitada || undefined}
              className="u-hora__opcao"
              onClick={() => escolher(o)}
            >
              {o}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface Props {
  /** "HH:MM" em 24 h. */
  valor: string;
  aoMudar: (valor: string) => void;
  /** O fim aceita 24:00 (aberto ate a meia-noite). */
  tipo: 'inicio' | 'fim';
  /** Nome acessivel, ex.: "Segunda-feira, periodo 1, inicio". */
  rotulo: string;
  invalido?: boolean;
  /** Id do aviso ligado a este seletor (aria-describedby). */
  descritoPor?: string;
}

/** Seletor de hora em rolagem (hora e minuto), formato 24 h, passos de 15 minutos, sem AM/PM. */
export function SeletorHora({ valor, aoMudar, tipo, rotulo, invalido, descritoPor }: Props) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const [hh = '00', mm = '00'] = valor.split(':');

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);

  function fechar() {
    setAberto(false);
    gatilho.current?.focus();
  }

  const mudarHora = (h: string) => aoMudar(`${h}:${h === '24' ? '00' : mm}`);
  const mudarMinuto = (m: string) => aoMudar(`${hh}:${m}`);

  return (
    <div
      ref={caixa}
      className="u-hora"
      onKeyDown={(e) => {
        if (aberto && e.key === 'Escape') {
          e.stopPropagation();
          fechar();
        }
      }}
    >
      <button
        ref={gatilho}
        type="button"
        className="u-hora__gatilho"
        aria-label={`${rotulo}: ${valor}`}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-invalid={invalido || undefined}
        aria-describedby={descritoPor}
        onClick={() => setAberto((a) => !a)}
      >
        {valor}
      </button>
      {aberto && (
        <div role="dialog" aria-label={rotulo} className="u-hora__painel">
          <div className="u-hora__colunas">
            <Coluna rotulo={T.hora} opcoes={horasDe(tipo)} valor={hh} aoMudar={mudarHora} focarAoAbrir />
            <span className="u-hora__separador" aria-hidden="true">
              :
            </span>
            <Coluna rotulo={T.minuto} opcoes={MINUTOS} valor={mm} desabilitadas={hh === '24' ? MINUTOS.filter((m) => m !== '00') : []} aoMudar={mudarMinuto} />
          </div>
          <Botao tamanho="sm" variante="secondary" largura="total" onClick={fechar}>
            {T.pronto}
          </Botao>
        </div>
      )}
    </div>
  );
}
