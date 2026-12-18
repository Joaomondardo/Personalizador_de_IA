// Exibicao do CNPJ nos dados da empresa (EMP-6, DEV-364). So formata para ler: quem confere os digitos e normaliza e a API
// (EMP-1, `cnpj.ts` do modulo empresas). A tela envia o que a pessoa digitou, com ou sem mascara.

/** CNPJ como a API guarda: 12 caracteres (letras maiusculas ou digitos, IN RFB 2.229/2024) e 2 digitos verificadores. */
const NORMALIZADO = /^[0-9A-Z]{12}[0-9]{2}$/;

/** Poe pontos, barra e traco num CNPJ normalizado. Qualquer outro valor (vazio, incompleto, ja com mascara) volta como veio. */
export function formatarCnpj(valor: string): string {
  if (!NORMALIZADO.test(valor)) return valor;
  return `${valor.slice(0, 2)}.${valor.slice(2, 5)}.${valor.slice(5, 8)}/${valor.slice(8, 12)}-${valor.slice(12)}`;
}
