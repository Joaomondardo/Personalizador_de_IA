'use client';

import { useEffect, useState } from 'react';
import { ESPERAS_DESTRAVA_MS, EVENTO_NAVEGACAO_INICIOU } from '@/lib/destravaNavegacao';

/**
 * Contorno de um defeito do React que vem DENTRO do Next 15.5 (o Next usa a sua própria cópia, 19.2 canary, e não a do package.json).
 *
 * O defeito: na primeira ida a uma tela, o React fica à espera do arquivo JavaScript dela. Se o arquivo termina de carregar numa
 * janela de poucos milissegundos (entre o React desistir da tentativa e registrar quem avisar), o aviso de "carregou" chega no meio
 * da montagem e é descartado. A troca de tela fica estacionada: o endereço não muda e nada acontece até outra atualização qualquer
 * (um segundo clique, um aviso que some). No QA de 19/12 foi "criei o agente pelo catálogo e ele não abriu no editor"; nos testes,
 * o clique que não navegava em 1 a 3% das vezes.
 *
 * O contorno: depois de cada troca de tela iniciada, este componente muda um número seu algumas vezes (ESPERAS_DESTRAVA_MS). Qualquer
 * atualização faz o React conferir de novo o que estava estacionado; se o arquivo já chegou, a tela troca. Quando não há nada preso,
 * a cutucada não muda nada na tela (o componente não desenha nada).
 *
 * Quando tirar: ao atualizar para um Next que traga o React 19.3 ou mais novo (Next 16). Saem juntos este arquivo, o
 * src/lib/destravaNavegacao.ts, o src/instrumentation-client.ts e o e2e/navegacao-nao-trava.spec.ts.
 *
 * Monte uma vez no layout raiz.
 */
export function DestravaNavegacao() {
  const [, cutucar] = useState(0);

  useEffect(() => {
    let relogio: number | undefined;
    const aoIniciar = () => {
      window.clearTimeout(relogio);
      let proxima = 0;
      const conferir = () => {
        // Tem de ser um valor novo: com o mesmo valor o React não agenda nada e o que está estacionado continua lá.
        cutucar((n) => n + 1);
        proxima++;
        if (proxima < ESPERAS_DESTRAVA_MS.length) relogio = window.setTimeout(conferir, ESPERAS_DESTRAVA_MS[proxima]);
      };
      relogio = window.setTimeout(conferir, ESPERAS_DESTRAVA_MS[0]);
    };
    window.addEventListener(EVENTO_NAVEGACAO_INICIOU, aoIniciar);
    return () => {
      window.removeEventListener(EVENTO_NAVEGACAO_INICIOU, aoIniciar);
      window.clearTimeout(relogio);
    };
  }, []);

  return null;
}
