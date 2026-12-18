import type { ReactNode } from 'react';
import { Icone, type NomeIcone } from './Icone';
import { cx } from './util';

export type TomAlerta = 'info' | 'warning' | 'danger' | 'success';
export const ICONE_TOM: Record<TomAlerta, NomeIcone> = { info: 'info', warning: 'alerta', danger: 'erro', success: 'sucesso' };

interface PropsAlerta {
  tom?: TomAlerta;
  titulo?: string;
  /** So em aviso (info e warning): o rotulo amarelo do topo. Padrao "Aviso"; use "Avisos" quando o corpo for uma lista. */
  rotulo?: string;
  children: ReactNode;
  acao?: ReactNode;
  aoFechar?: () => void;
  className?: string;
  /** Para ligar o aviso a um campo por aria-describedby. */
  id?: string;
  /** Bloco visivel sem role (nao interrompe a leitura ao abrir): use junto de aria-describedby. So em aviso (info e warning). */
  semAnuncio?: boolean;
}

/**
 * Aviso dentro do conteudo. Sempre com icone + texto: cor nunca e o unico canal. Erro e aviso usam role="alert".
 * Aviso (info e warning): no topo, icone + "Aviso" em amarelo; embaixo, titulo e texto alinhados a esquerda do icone.
 * Erro e sucesso: icone ao lado do texto.
 */
export function Alerta({ tom = 'info', titulo, rotulo, children, acao, aoFechar, className, id, semAnuncio }: PropsAlerta) {
  const fechar = aoFechar && (
    <button type="button" className="u-alert__fechar" onClick={aoFechar} aria-label="Fechar aviso">
      <Icone nome="x" />
    </button>
  );
  if (tom === 'info' || tom === 'warning') {
    return (
      <div id={id} className={cx('u-alert', `u-alert--${tom}`, 'u-alert--aviso', className)} role={semAnuncio ? undefined : tom === 'warning' ? 'alert' : 'status'}>
        <div className="u-alert__cabeca">
          <Icone nome={ICONE_TOM[tom]} tamanho={20} />
          <span className="u-alert__rotulo">{rotulo ?? 'Aviso'}</span>
          {fechar}
        </div>
        <div className="u-alert__corpo">
          {titulo && <span className="u-alert__titulo">{titulo}</span>}
          {children}
          {acao && <div className="u-alert__acao">{acao}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className={cx('u-alert', `u-alert--${tom}`, className)} role={tom === 'danger' ? 'alert' : 'status'}>
      <Icone nome={ICONE_TOM[tom]} tamanho={20} />
      <div className="u-alert__corpo">
        {titulo && <span className="u-alert__titulo">{titulo}</span>}
        {children}
        {acao && <div className="u-alert__acao">{acao}</div>}
      </div>
      {fechar}
    </div>
  );
}

/** Faixa de largura total, no topo de uma area (ex.: ambiente de demonstracao). */
export function Faixa({ tom = 'info', children, acao }: { tom?: TomAlerta; children: ReactNode; acao?: ReactNode }) {
  return (
    <div className={cx('u-banner', `u-banner--${tom}`)} role={tom === 'danger' ? 'alert' : 'status'}>
      <Icone nome={ICONE_TOM[tom]} tamanho={20} />
      <span>{children}</span>
      {acao}
    </div>
  );
}
