// Sem 'use client': o layout raiz (componente de servidor) le esta string, e CascaLateral.tsx le a mesma chave.
export const CHAVE_BARRA = 'up-barra-lateral';

/**
 * Script inline do <head>: aplica a escolha da barra lateral (recolher/expandir) em `html[data-barra]` antes da primeira
 * pintura; o CSS le esse atributo. Sem ele a barra nascia no tamanho padrao e depois saltava.
 */
export const SCRIPT_BARRA = `(function(){try{var v=localStorage.getItem('${CHAVE_BARRA}');if(v==='aberta'||v==='recolhida')document.documentElement.setAttribute('data-barra',v)}catch(e){}})();`;
