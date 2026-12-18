// Conferência do CNPJ dos dados da empresa (docs/especificacoes/dev-364-dados-empresa.md, seção 3; 4ª rodada do Luciano, resposta 7):
// 14 dígitos e os dois dígitos verificadores certos. O CNPJ pode repetir entre empresas: aqui não há conferência de unicidade.
// PENDENTE: aceitar ou não a máscara (pontos, barra e traço) na entrada. Por ora só 14 dígitos, sem nenhum outro caractere.
// Ainda sem uso: a ligação com o esquema de entrada e as rotas é de outro bloco.

const SO_14_DIGITOS = /^\d{14}$/;
const PESOS_PRIMEIRO = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const PESOS_SEGUNDO = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

function digitoVerificador(digitos: readonly number[], pesos: readonly number[]): number {
  const soma = pesos.reduce((total, peso, i) => total + peso * (digitos[i] ?? 0), 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** `true` quando o texto tem exatamente 14 dígitos e os dois dígitos verificadores conferem. */
export function cnpjValido(cnpj: string): boolean {
  if (!SO_14_DIGITOS.test(cnpj)) return false;
  const digitos = [...cnpj].map(Number);
  const primeiro = digitoVerificador(digitos, PESOS_PRIMEIRO);
  if (primeiro !== digitos[12]) return false;
  return digitoVerificador(digitos, PESOS_SEGUNDO) === digitos[13];
}
