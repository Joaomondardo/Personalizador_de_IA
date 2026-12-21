import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import '../estilos/tokens.css';
import '../estilos/globals.css';
import '../estilos/primitivos.css';
import '../componentes/personalizador.css';
import { AplicaTema, DestravaNavegacao, ProvedorToast, SCRIPT_BARRA, SCRIPT_TEMA } from '@/componentes';

export const metadata: Metadata = {
  title: { default: 'Personalizador de agentes', template: '%s · Personalizador' },
  description: 'Personalize os agentes da sua empresa.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
};

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    // data-theme="light" e o valor de servidor; o script bloqueante do <head> o troca antes da primeira pintura.
    <html lang="pt-BR" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_BARRA }} />
      </head>
      <body>
        <a href="#conteudo" className="u-skip-link">
          Ir para o conteúdo
        </a>
        <AplicaTema />
        <DestravaNavegacao />
        <ProvedorToast>{children}</ProvedorToast>
      </body>
    </html>
  );
}
