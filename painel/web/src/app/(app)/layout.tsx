import type { ReactNode } from 'react';
import { CascaCliente } from '../_sessao/CascaCliente';

export default function LayoutApp({ children }: { children: ReactNode }) {
  return <CascaCliente>{children}</CascaCliente>;
}
