import type { ReactNode } from 'react';
import { cx } from './util';

export type StatusSelo = 'ativo' | 'inativo' | 'concluido' | 'rascunho' | 'pendente' | 'erro' | 'atrasado' | 'info';

// Padrao normativo de status (README secao 7 e 9): capitalizado, nunca em caixa alta.
const STATUS: Record<StatusSelo, { rotulo: string; classe: string }> = {
  ativo: { rotulo: 'Ativo', classe: 'u-badge--success' },
  inativo: { rotulo: 'Inativo', classe: 'u-badge--neutral' },
  concluido: { rotulo: 'Concluído', classe: 'u-badge--success' },
  rascunho: { rotulo: 'Rascunho', classe: 'u-badge--warning' },
  pendente: { rotulo: 'Pendente', classe: 'u-badge--warning' },
  erro: { rotulo: 'Erro', classe: 'u-badge--danger' },
  atrasado: { rotulo: 'Atrasado', classe: 'u-badge--danger' },
  info: { rotulo: 'Informação', classe: 'u-badge--info' },
};

interface Props {
  /** Familia 1 (status do sistema). Sem `status`, o selo e da familia 2 (perfil e metadado, sempre neutro). */
  status?: StatusSelo;
  /** Texto. Em status e opcional (usa o rotulo padrao), mas o texto nunca some: cor nao e o unico canal. */
  children?: ReactNode;
}

export function Selo({ status, children }: Props) {
  if (!status) return <span className="u-badge u-badge--neutral">{children}</span>;
  const def = STATUS[status];
  return <span className={cx('u-badge', def.classe)}>{children ?? def.rotulo}</span>;
}

/** Familia 4: contador. `alerta` (vermelho) = nao lido/requer acao. `neutro` (escuro) = so quantidade. */
export function Contador({ valor, tom = 'neutro', rotulo }: { valor: number; tom?: 'alerta' | 'neutro'; rotulo?: string }) {
  return (
    <span className={cx('u-counter-badge', tom === 'alerta' ? 'u-counter-badge--danger' : 'u-counter-badge--neutral')} aria-label={rotulo}>
      {valor}
    </span>
  );
}
