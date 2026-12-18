import type { ReactNode } from 'react';
import { CascaUpp } from '../_sessao/CascaUpp';

// As rotas ficam em app/(upp)/upp/*: o grupo de rotas nao entra na URL, e /guias ja e do cliente.
export default function LayoutUpp({ children }: { children: ReactNode }) {
  return <CascaUpp>{children}</CascaUpp>;
}
