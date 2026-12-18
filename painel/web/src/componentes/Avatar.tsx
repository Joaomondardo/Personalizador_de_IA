import { cx } from './util';

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const a = partes[0][0] ?? '';
  const b = partes.length > 1 ? (partes[partes.length - 1][0] ?? '') : '';
  return (a + b).toUpperCase();
}

interface Props {
  nome: string;
  tamanho?: 'md' | 'lg' | 'xl';
}

/** Iniciais sobre fundo neutro. O nome vai em aria-label; decorativo quando o nome aparece ao lado. */
export function Avatar({ nome, tamanho = 'md' }: Props) {
  return (
    <span className={cx('u-avatar', tamanho === 'lg' && 'u-avatar--lg', tamanho === 'xl' && 'u-avatar--xl')} role="img" aria-label={nome}>
      {iniciais(nome)}
    </span>
  );
}
