// Sem 'use client': o layout raiz (componente de servidor) le esta string.
export const CHAVE_TEMA = 'up.theme.preference';

/**
 * Script inline BLOQUEANTE do <head>: escreve data-theme antes da primeira pintura (sem ele a tela pisca
 * clara por um frame). A preferencia (claro | escuro | sistema) e por dispositivo, em localStorage.
 */
export const SCRIPT_TEMA = `(function(){try{var p=localStorage.getItem('${CHAVE_TEMA}');var e=p==='escuro'||(p!=='claro'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',e?'dark':'light')}catch(x){document.documentElement.setAttribute('data-theme','light')}})();`;
