// Contrato de acesso (docs/arquitetura-visao-cliente.md, secoes 4 e 8). Nao ha login proprio: a sessao e de uma
// CONTA (a da Upp ou a de uma empresa cliente), aberta por link assinado pelo Uppchannel. Erros chegam como ErroApi.

/**
 * Papel interno devolvido pela API (GET /auth/sessao). Conta Upp: MASTER (administrador), UPP (equipe, sem as rotas exclusivas do
 * MASTER), os dois concedidos em "Administradores da Upp", ou UPP_SEM_ACESSO (entrada sem concessao ou sem assinatura: so a propria
 * sessao). Conta cliente: CLIENTE_GESTOR.
 * Nunca decide tela sozinho, e valor que o web nao conhece vale como "sem acesso" (ver permissoes.ts).
 */
export type Papel = 'MASTER' | 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR';

export type TipoConta = 'UPP' | 'CLIENTE';

export interface ContaSessao {
  /** uuid da conta no Uppchannel (o `company`). */
  id: string;
  nome: string;
  tipo: TipoConta;
}

/** Pessoa informada pelo Uppchannel, so para rotulo e auditoria. Texto nao confiavel: so exibir. */
export interface PessoaSessao {
  id?: string;
  nome?: string;
}

/** GET /auth/sessao (401 sem sessao). */
export interface Sessao {
  conta: ContaSessao;
  pessoa: PessoaSessao | null;
  papel: Papel;
  /** Entrada com assinatura verificada. So a sessao assinada traz `pessoa.id`; sem assinatura a web nao mostra identificador. */
  assinada: boolean;
}

/** POST /auth/entrar (200). */
export interface RespostaEntrada {
  conta: ContaSessao;
  pessoa: PessoaSessao | null;
}

/** Corpo de POST /auth/entrar. Em demonstracao basta `company`. Os campos seguem exatamente como chegaram no link. */
export interface CorpoEntrada {
  company: string;
  exp?: number;
  nonce?: string;
  sig?: string;
  pessoaId?: string;
  pessoaNome?: string;
}

export function ehContaUpp(sessao: Pick<Sessao, 'conta'>): boolean {
  return sessao.conta.tipo === 'UPP';
}

/** Rota inicial depois de entrar: conta cliente vai para os agentes, conta Upp para as empresas. */
export function rotaInicial(tipo: TipoConta): string {
  return tipo === 'UPP' ? '/upp/empresas' : '/agentes';
}

/** Rotulo exibivel da pessoa (ou da conta, quando o Uppchannel nao informou a pessoa). */
export function nomeExibido(sessao: Pick<Sessao, 'conta' | 'pessoa'>): string {
  return sessao.pessoa?.nome?.trim() || sessao.conta.nome;
}
