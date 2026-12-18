'use client';

import { EstadoErro, Pagina } from '@/componentes';

/** Falha inesperada ao desenhar uma tela. Nao mostra detalhe tecnico. */
export default function ErroDaTela({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="conteudo" tabIndex={-1}>
      <Pagina>
        <EstadoErro titulo="Algo deu errado nesta tela" mensagem="Não foi possível mostrar esta página. Tente de novo; se continuar, recarregue o navegador." aoTentarDeNovo={reset} />
      </Pagina>
    </main>
  );
}
