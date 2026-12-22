import type { ReactNode } from 'react';
import '../../../../../componentes/agentes.css';

/** As telas de agentes do cliente aparecem aqui dentro (DEV-361): elas precisam do estilo que, no cliente, vem do layout de `/agentes`. */
export default function LayoutEmpresaDaUpp({ children }: { children: ReactNode }) {
  return children;
}
