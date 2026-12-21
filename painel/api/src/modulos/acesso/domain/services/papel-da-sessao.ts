import { TOLERANCIA_RELOGIO_S } from './link-entrada';

/** Acessos que o livro `upp_role_grants` concede: administrador (`MASTER`) e equipe (`UPP`, DEV-361, P13). Uma pessoa tem um só. */
export type PapelConcedido = 'MASTER' | 'UPP';

/** Estado de uma pessoa no livro `upp_role_grants`: o que a validação de sessão precisa saber. */
export interface ConcessaoDaPessoa {
  /** Acesso vigente (a última linha da pessoa é `CONCEDER`), ou `null`. */
  papel: PapelConcedido | null;
  /** Instante (ms) da última revogação da pessoa, ou `null` se nunca foi revogada. */
  ultimaRevogacaoEmMs: number | null;
  /** Rótulo da última concessão (nome do autor na auditoria; nunca vem do link). */
  rotulo: string | null;
}

export interface EntradaPapelDaSessao {
  /** A conta da sessão é a conta Upp (`tenants.master`). */
  contaMaster: boolean;
  /** Entrada com assinatura verificada (claim `ass`). */
  assinada: boolean;
  pessoaId?: string | null | undefined;
  /** `null` quando o livro não foi consultado (entrada sem assinatura ou sem `pessoaId`). */
  concessao: ConcessaoDaPessoa | null;
  /** Instante de emissão do cookie (ms). */
  emitidaEmMs: number;
  /** Pessoas fictícias valem só em development/test com loopback (`aceitaPessoasFicticias`). */
  aceitaFicticios: boolean;
}

/** Papéis que a regra pode devolver. `null` = sessão inválida (401). */
export type PapelResolvido = PapelConcedido | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR';

const PREFIXOS_RESERVADOS = ['demo-', 'aceite-', 'e2e-'] as const;

/** Mesma regra de `upp_pessoa_reservada(text)` no banco: prefixo reservado, em qualquer caixa. */
export function pessoaReservada(pessoaId: string): boolean {
  const minusculas = pessoaId.toLowerCase();
  return PREFIXOS_RESERVADOS.some((p) => minusculas.startsWith(p));
}

/** Ordem de leitura do rótulo: sem espaços e em minúsculas (como o gatilho da 0047a), para a recusa de prefixo reservado. */
// eslint-disable-next-line no-misleading-character-class
const ESPACOS = /[\s\u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+/g;

/**
 * `pessoaRotulo` que viraria `responsavel` de operações futuras (o nome do responsável vem do livro): o gatilho recusa
 * `quebra de vidro:` e `operador:` em `responsavel` de linha com responsável (0047a). A API recusa antes, com a mesma normalização.
 */
export function rotuloReservado(rotulo: string): boolean {
  const normalizado = rotulo.toLowerCase().replace(ESPACOS, '');
  return normalizado.startsWith('quebradevidro:') || normalizado.startsWith('operador:');
}

/**
 * Regra do papel da conta Upp (ADR sessao-administrativa-e-papel-master §5.1). Pura e total.
 * Conta cliente: `CLIENTE_GESTOR`. Conta master: o papel concedido no livro, só com assinatura, `pessoaId` e concessão vigente; senão
 * `UPP_SEM_ACESSO`. Lista positiva: valor que a regra não conhece nunca vira acesso.
 */
export function papelDaSessao(e: EntradaPapelDaSessao): PapelResolvido | null {
  if (!e.contaMaster) return 'CLIENTE_GESTOR';
  const pessoaId = e.pessoaId ?? undefined;
  if (e.assinada && pessoaId && e.concessao && e.concessao.ultimaRevogacaoEmMs !== null) {
    // Cookie anterior (com a folga do relógio) à última revogação da pessoa não vale, mesmo que ela tenha sido reconcedida depois.
    if (e.emitidaEmMs < e.concessao.ultimaRevogacaoEmMs + TOLERANCIA_RELOGIO_S * 1000) return null;
  }
  if (pessoaId && pessoaReservada(pessoaId) && !e.aceitaFicticios) return 'UPP_SEM_ACESSO';
  if (e.assinada && pessoaId && (e.concessao?.papel === 'MASTER' || e.concessao?.papel === 'UPP')) return e.concessao.papel;
  return 'UPP_SEM_ACESSO';
}
