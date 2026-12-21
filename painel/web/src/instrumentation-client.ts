// Carregado pelo Next no navegador, antes do painel. Só avisa o DestravaNavegacao (src/componentes) de que uma troca de tela começou:
// o App Router não tem outro ponto para saber disso. O aviso vai por evento de janela, que não depende de como o Next separa os arquivos.
import { EVENTO_NAVEGACAO_INICIOU } from './lib/destravaNavegacao';

export function onRouterTransitionStart(): void {
  window.dispatchEvent(new Event(EVENTO_NAVEGACAO_INICIOU));
}
