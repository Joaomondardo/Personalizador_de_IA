// Regra da troca de tom (TOM-3), a mesma de `trocarTom` na API (painel/api/src/compartilhado/domain/sugestoes-tom.ts), aplicada
// sobre as sugestões que a API manda em `catalogoTons`: o texto igual à sugestão do tom anterior (espaços das pontas não contam)
// troca sozinho pela do novo tom; o texto editado só troca com a resposta do cliente; encerramento vazio continua vazio, sem pergunta.
// Sugestão igual nos dois tons (Gestores): não há o que trocar nem o que perguntar.
// Os testes de tela (e2e/tom-identidade.spec.ts) cobrem os casos com nenhum, um e os dois textos editados.
import type { TomCatalogo } from '../../../../_api/agentes';

export type CampoTroca = 'saudacao' | 'encerramento';

/** Limites fixos, iguais para todos os agentes: saudação e encerramento (SAU-2), 150 cada; detalhes do objetivo (DEV-364), 300. */
export const LIMITE_FIXO_TEXTO: Record<string, number> = { 'identidade.saudacao': 150, 'identidade.encerramento': 150 };

/** Como a API conta: sem os espaços das pontas, em caracteres (code points), com os marcadores como escritos. */
export const tamanhoComoAApi = (texto: string): number => Array.from(texto.trim()).length;

export interface ResultadoTroca {
  saudacao: string;
  encerramento: string;
  /** Campos editados que esperam a resposta do cliente (ficam como estão até lá). */
  perguntar: CampoTroca[];
  /** Campos trocados sozinhos pela sugestão do novo tom. */
  trocados: CampoTroca[];
}

const CAMPOS: readonly CampoTroca[] = ['saudacao', 'encerramento'];

export function trocarTom(catalogo: TomCatalogo[], tomAnterior: string, tomNovo: string, textos: Record<CampoTroca, string>): ResultadoTroca {
  const resultado: ResultadoTroca = { ...textos, perguntar: [], trocados: [] };
  const antigo = catalogo.find((t) => t.chave === tomAnterior);
  const novo = catalogo.find((t) => t.chave === tomNovo);
  if (!novo || tomAnterior === tomNovo) return resultado;
  for (const campo of CAMPOS) {
    if (antigo && antigo[campo] === novo[campo]) continue;
    const atual = textos[campo].trim();
    if (atual === '' && campo === 'encerramento') {
      resultado[campo] = '';
    } else if (antigo && atual === antigo[campo]) {
      resultado[campo] = novo[campo];
      resultado.trocados.push(campo);
    } else {
      resultado.perguntar.push(campo);
    }
  }
  return resultado;
}
