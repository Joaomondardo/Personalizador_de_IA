'use client';

import type { ReactNode } from 'react';
import { EstruturaUpp } from './EstruturaUpp';
import { ProvedorSessao } from './ProvedorSessao';

/** Shell da conta Upp: chrome proprio (sem a topbar do cliente), navegacao em pilulas. So a conta Upp; a conta cliente ve "Sem permissao". */
export function CascaUpp({ children }: { children: ReactNode }) {
  return <ProvedorSessao area="upp">{() => <EstruturaUpp>{children}</EstruturaUpp>}</ProvedorSessao>;
}
