import type { DetalhesUpp, FonteTeste } from '../teste';

const ROTULO_TIPO: Record<string, string> = { documento: 'Documento', link: 'Link', faq: 'FAQ' };
const TAMANHO_TRECHO = 300;

export interface FonteOrigem {
  tipo: string;
  nome: string;
  revisao: number;
}

/**
 * `trecho` só é preenchido para a Upp (vem de `detalhes.trechos`, que o cliente não vê).
 * `baseNome` leva o tipo da fonte: o motor não informa o nome da base.
 */
export function montarFontes(fontes: readonly FonteOrigem[], trechos: DetalhesUpp['trechos'] | null): FonteTeste[] {
  return fontes.map((f) => {
    const achado = trechos?.find((t) => t.fonte === f.nome);
    return {
      baseNome: ROTULO_TIPO[f.tipo] ?? 'Base de conhecimento',
      titulo: f.nome,
      trecho: achado ? achado.texto.slice(0, TAMANHO_TRECHO) : '',
    };
  });
}
