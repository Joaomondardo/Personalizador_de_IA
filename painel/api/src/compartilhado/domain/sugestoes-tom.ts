// Sugestões de saudação e encerramento por tom e regra da troca de tom (DEV-362, E2.2, bloco TOM-3).
// Função de domínio, sem rota (docs/especificacoes/dev-362-tom.md, pergunta 3).
//
// PENDENTE: AGUARDANDO APROVAÇÃO DA UPP. Textos do rascunho parte 2, seção 1 (revisão de 18/12),
// docs/rascunhos/textos-para-aprovacao-upp-parte-2.md, copiados sem mudança. Único lugar destes textos no código.
// Também pendente com a Upp: "da {{empresa}}" ou "assistente da {{empresa}}" (mesma seção).

import type { ChaveTom } from './tons';
import { tomOuPadrao } from './tons';

/** Saudação e encerramento de cada tom, com os marcadores `{{nome}}` e `{{empresa}}` (trocados a cada conversa, não aqui). */
const SUGESTOES: Readonly<Record<ChaveTom, { readonly saudacao: string; readonly encerramento: string }>> = {
  profissional: {
    saudacao: 'Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer atender você. Como posso ajudar?',
    encerramento: 'Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!',
  },
  proximo: {
    saudacao: 'Oi! Aqui é {{nome}}, da {{empresa}}. Me conta, como posso te ajudar?',
    encerramento: 'Valeu por falar com a gente! Qualquer coisa, é só chamar.',
  },
  formal: {
    saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?',
    encerramento: 'A {{empresa}} agradece o contato. Até logo.',
  },
  consultivo: {
    saudacao: 'Olá! Eu sou {{nome}}, da {{empresa}}. Me conta o que você precisa, que eu te ajudo a achar a melhor opção.',
    encerramento: 'Agradeço a conversa! Se surgir outra dúvida ou se quiser comparar opções, é só chamar.',
  },
  tecnico: {
    saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Descreva sua dúvida com detalhes e eu explico passo a passo.',
    encerramento: 'Espero ter explicado tudo com clareza. Se algum passo ficar com dúvida, é só chamar.',
  },
  descontraido: {
    saudacao: 'Oi, tudo bem? Aqui é {{nome}}, da {{empresa}}! Pode mandar, como posso te ajudar?',
    encerramento: 'Foi ótimo falar com você! Precisando, é só chamar. Até mais!',
  },
};

export interface SugestoesTom {
  /** Exemplo de resposta do tom (lista única de tons). PENDENTE: `null` até a Upp aprovar os textos. */
  exemplo: string | null;
  saudacao: string;
  encerramento: string;
}

/**
 * Sugestões do tom. Tom desconhecido cai no padrão, como no compilador. `departamento` entra **sem efeito** na 1ª versão: ele não é
 * fixo no catálogo, e por qual campo chega ao painel está a conferir com a E1.1 (dev-362-tom.md, seção 3).
 */
export function sugerir(tom: string, _departamento?: string | null): SugestoesTom {
  const t = tomOuPadrao(tom);
  const s = SUGESTOES[t.chave as ChaveTom];
  return { exemplo: t.exemplo, saudacao: s.saudacao, encerramento: s.encerramento };
}

export type CampoTroca = 'saudacao' | 'encerramento';
/** Resposta do cliente à pergunta da troca de tom (rascunho parte 2, seção 3), por campo editado. */
export type RespostaTroca = Partial<Record<CampoTroca, 'usarSugestao' | 'manter'>>;

export interface EntradaTroca {
  tomAnterior: string;
  tomNovo: string;
  saudacao: string;
  encerramento: string;
  departamento?: string | null;
}

export interface ResultadoTroca {
  saudacao: string;
  encerramento: string;
  /** Campos editados que ainda esperam a resposta do cliente (ficam como estão até lá). */
  perguntar: CampoTroca[];
}

const CAMPOS: readonly CampoTroca[] = ['saudacao', 'encerramento'];

/**
 * Troca de tom (decisão do João, 18/12; respostas, seção 5.2): o texto igual à sugestão do tom anterior (espaços nas pontas não contam)
 * troca sozinho pela do novo tom; o texto editado só troca com a resposta do cliente. Encerramento vazio (opcional desde a rodada 6) não
 * conta como editado: não pergunta e continua vazio.
 */
export function trocarTom(entrada: EntradaTroca, resposta: RespostaTroca = {}): ResultadoTroca {
  const resultado: ResultadoTroca = { saudacao: entrada.saudacao, encerramento: entrada.encerramento, perguntar: [] };
  if (tomOuPadrao(entrada.tomAnterior).chave === tomOuPadrao(entrada.tomNovo).chave) return resultado;
  const antigo = sugerir(entrada.tomAnterior, entrada.departamento);
  const novo = sugerir(entrada.tomNovo, entrada.departamento);
  for (const campo of CAMPOS) {
    const atual = entrada[campo].trim();
    if (atual === '' && campo === 'encerramento') {
      resultado[campo] = '';
    } else if (atual === antigo[campo]) {
      resultado[campo] = novo[campo];
    } else if (resposta[campo] === 'usarSugestao') {
      resultado[campo] = novo[campo];
    } else if (resposta[campo] !== 'manter') {
      resultado.perguntar.push(campo);
    }
  }
  return resultado;
}
