// Partes comuns do "destrava navegação" (ver src/componentes/DestravaNavegacao.tsx para o porquê).
// Ficam aqui, fora do componente, porque o src/instrumentation-client.ts também as usa e não deve carregar a biblioteca de componentes.

/** Evento de janela disparado quando o Next começa uma troca de tela (clique em link, router.push/replace, voltar/avançar). */
export const EVENTO_NAVEGACAO_INICIOU = 'painel:navegacao-iniciou';

/**
 * Intervalos, em ms, entre uma cutucada e a seguinte depois de a troca de tela começar: 0,25 s; 0,6 s; 1,2 s; 2,4 s; 4,8 s; 9,8 s;
 * 19,8 s e 29,8 s. Começa curto (a troca presa aparece logo depois de o arquivo da tela chegar) e vai espaçando, para uma tela
 * lenta de verdade não ser refeita a toda hora.
 */
export const ESPERAS_DESTRAVA_MS = [250, 350, 600, 1200, 2400, 5000, 10_000, 10_000] as const;
