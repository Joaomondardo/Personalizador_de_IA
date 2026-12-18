// Validacao do contato de teste do chat de teste.

/** Mesma regra da API: nome 1 a 80 sem quebra de linha; telefone 5 a 30 com digitos, espaco, + ( ) . -. */
export function validarContato(nome: string, telefone: string): { nome?: string; telefone?: string } {
  const erros: { nome?: string; telefone?: string } = {};
  const n = nome.trim();
  const t = telefone.trim();
  if (n.length < 1) erros.nome = 'Informe o nome do contato.';
  else if (n.length > 80) erros.nome = 'Use no máximo 80 caracteres.';
  if (t.length < 5) erros.telefone = 'Informe o telefone com pelo menos 5 caracteres.';
  else if (t.length > 30) erros.telefone = 'Use no máximo 30 caracteres.';
  else if (!/^[+\d\s().-]+$/.test(t)) erros.telefone = 'Use só números, espaço, + ( ) . e -.';
  return erros;
}
