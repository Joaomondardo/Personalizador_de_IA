// Conferência do CNPJ dos dados da empresa (docs/especificacoes/dev-364-dados-empresa.md, seção 3; 4ª rodada do Luciano,
// resposta 7; decisões do João, 18/12). O CNPJ pode repetir entre empresas: aqui não há conferência de unicidade.
// - Formato: 14 caracteres. Além do CNPJ só de dígitos, aceita o alfanumérico da Receita (IN RFB 2.229/2024, em vigor
//   desde julho de 2026): os 12 primeiros podem ser letras (A–Z) ou dígitos; os 2 últimos (verificadores) são sempre
//   dígitos. Na conta dos verificadores cada caractere vale o código ASCII menos 48 (dígitos ficam iguais; A=17, B=18...),
//   com os mesmos pesos do CNPJ numérico.
// - Máscara aceita: a entrada pode vir com pontos, barra e traço. normalizarCnpj tira pontos, barra, traço e espaços nas
//   pontas e passa letras para maiúsculas; o valor guardado é sempre o normalizado (14 caracteres, sem máscara).
//   Qualquer outro caractere = inválido.
// - CNPJ com os 14 caracteres iguais é recusado.
// Ainda sem uso: a ligação com o esquema de entrada e as rotas é de outro bloco.

const FORMATO_NORMALIZADO = /^[A-Z0-9]{12}\d{2}$/;
const MASCARA = /[./-]/g;
const PESOS_PRIMEIRO = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const PESOS_SEGUNDO = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

function digitoVerificador(valores: readonly number[], pesos: readonly number[]): number {
  const soma = pesos.reduce((total, peso, i) => total + peso * (valores[i] ?? 0), 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Tira pontos, barra, traço e espaços nas pontas, e passa letras para maiúsculas. Não confere nada. */
export function normalizarCnpj(entrada: string): string {
  return entrada.trim().replace(MASCARA, '').toUpperCase();
}

/**
 * `true` quando o valor já normalizado tem 14 caracteres no formato do CNPJ (numérico ou alfanumérico),
 * não tem os 14 caracteres iguais e os dois verificadores conferem.
 */
export function cnpjValido(cnpj: string): boolean {
  if (!FORMATO_NORMALIZADO.test(cnpj)) return false;
  if ([...cnpj].every((caractere) => caractere === cnpj[0])) return false;
  const valores = [...cnpj].map((caractere) => caractere.charCodeAt(0) - 48);
  const primeiro = digitoVerificador(valores, PESOS_PRIMEIRO);
  if (primeiro !== valores[12]) return false;
  return digitoVerificador(valores, PESOS_SEGUNDO) === valores[13];
}

/** Normaliza e confere: devolve o valor a guardar (normalizado) ou `null` quando o CNPJ é inválido. */
export function conferirCnpj(entrada: string): string | null {
  const normalizado = normalizarCnpj(entrada);
  return cnpjValido(normalizado) ? normalizado : null;
}
