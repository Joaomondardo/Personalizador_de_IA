/**
 * "Quando usar" de cada habilidade, por agente do catálogo (E4.8; João, 22/12/2026): `{ chaveDaHabilidade: texto }`. A Upp escreve, o cliente lê
 * na etapa Habilidades e o texto vai às instruções na próxima publicação. Texto vazio = a Upp apagou: vale a instrução padrão da habilidade.
 */
export type QuandoUsar = Record<string, string>;

/** Teto do texto de cada habilidade, em caracteres (os aprovados têm até 160). */
export const MAXIMO_QUANDO_USAR = 500;
const CHAVE_HABILIDADE = /^[a-z0-9_]{1,60}$/;

export function lerQuandoUsar(json: unknown): QuandoUsar {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return {};
  return Object.fromEntries(Object.entries(json).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

/** O texto vira uma linha das instruções: quebras e espaços repetidos viram um espaço só. */
export function normalizarQuandoUsar(textos: QuandoUsar): QuandoUsar {
  return Object.fromEntries(Object.entries(textos).map(([chave, texto]) => [chave, texto.replace(/\s+/g, ' ').trim()]));
}

export function validarQuandoUsar(textos: QuandoUsar): Array<{ campo: string; mensagem: string }> {
  return Object.entries(textos).flatMap(([chave, texto]) => {
    const campo = `quandoUsar.${chave}`;
    if (!CHAVE_HABILIDADE.test(chave)) return [{ campo, mensagem: 'Chave de habilidade inválida.' }];
    return Array.from(texto.trim()).length > MAXIMO_QUANDO_USAR ? [{ campo, mensagem: `Use no máximo ${MAXIMO_QUANDO_USAR} caracteres.` }] : [];
  });
}

/** Só os textos preenchidos das habilidades aceitas por `visivel`: é o que a tela do agente mostra. */
export function quandoUsarVisivel(textos: QuandoUsar, visivel: (chave: string) => boolean): QuandoUsar {
  return Object.fromEntries(Object.entries(textos).filter(([chave, texto]) => texto !== '' && visivel(chave)));
}
