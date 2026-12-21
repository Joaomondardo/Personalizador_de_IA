'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ICONE_TOM, type TomAlerta } from './Alerta';
import { Icone } from './Icone';
import { cx } from './util';

export interface OpcoesToast {
  tom?: TomAlerta;
  titulo?: string;
  mensagem: string;
  /** ms ate sumir. Padrao 5000 (8000 para erro). 0 = fica ate fechar. */
  duracao?: number;
}

interface ItemToast extends OpcoesToast {
  id: number;
}

interface ApiToast {
  mostrar: (o: OpcoesToast) => void;
  sucesso: (mensagem: string, titulo?: string) => void;
  erro: (mensagem: string, titulo?: string) => void;
  aviso: (mensagem: string, titulo?: string) => void;
  info: (mensagem: string, titulo?: string) => void;
}

const Contexto = createContext<ApiToast | null>(null);

export function useToast(): ApiToast {
  const c = useContext(Contexto);
  if (!c) throw new Error('useToast precisa de <ProvedorToast> acima na arvore.');
  return c;
}

function Toast({ item, aoFechar }: { item: ItemToast; aoFechar: (id: number) => void }) {
  const tom = item.tom ?? 'info';
  const [pausado, setPausado] = useState(false);
  const duracao = item.duracao ?? (tom === 'danger' ? 8000 : 5000);

  useEffect(() => {
    if (duracao === 0 || pausado) return;
    const t = window.setTimeout(() => aoFechar(item.id), duracao);
    return () => window.clearTimeout(t);
  }, [duracao, pausado, aoFechar, item.id]);

  return (
    <div
      className={cx('u-alert', 'u-toast', `u-alert--${tom}`)}
      role={tom === 'danger' ? 'alert' : 'status'}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
    >
      <Icone nome={ICONE_TOM[tom]} tamanho={20} />
      <div className="u-alert__corpo">
        {item.titulo && <span className="u-alert__titulo">{item.titulo}</span>}
        {item.mensagem}
      </div>
      <button type="button" className="u-alert__fechar" onClick={() => aoFechar(item.id)} aria-label="Fechar notificação">
        <Icone nome="x" />
      </button>
    </div>
  );
}

/** Monte uma vez no layout raiz. Notificacoes ficam no canto inferior direito, acima de tudo (z-toast). */
export function ProvedorToast({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemToast[]>([]);
  const proximo = useRef(1);

  const fechar = useCallback((id: number) => setItens((l) => l.filter((i) => i.id !== id)), []);
  const mostrar = useCallback((o: OpcoesToast) => {
    const id = proximo.current++;
    setItens((l) => [...l.slice(-3), { ...o, id }]);
  }, []);

  const api = useMemo<ApiToast>(
    () => ({
      mostrar,
      sucesso: (mensagem, titulo) => mostrar({ tom: 'success', mensagem, titulo }),
      erro: (mensagem, titulo) => mostrar({ tom: 'danger', mensagem, titulo }),
      aviso: (mensagem, titulo) => mostrar({ tom: 'warning', mensagem, titulo }),
      info: (mensagem, titulo) => mostrar({ tom: 'info', mensagem, titulo }),
    }),
    [mostrar],
  );

  return (
    <Contexto.Provider value={api}>
      {children}
      <div className="u-toast-host" role="region" aria-label="Notificações">
        {itens.map((i) => (
          <Toast key={i.id} item={i} aoFechar={fechar} />
        ))}
      </div>
    </Contexto.Provider>
  );
}
