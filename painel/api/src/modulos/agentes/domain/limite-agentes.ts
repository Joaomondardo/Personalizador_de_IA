export type ResultadoVaga =
  | { ok: true; disponiveis: number }
  | { ok: false; motivo: 'ACESSO_NAO_HABILITADO' | 'LIMITE_ATINGIDO'; disponiveis: number };

/**
 * LimiteAgentes (arquitetura, seção 4): sem acesso liberado nada cria; com acesso, só há vaga enquanto
 * os agentes não arquivados forem menos que o limite. Reduzir o limite abaixo do existente não apaga
 * nada: `disponiveis` nunca fica negativo e novas vagas só voltam quando `usados < limite`.
 * A contagem e a escrita acontecem na mesma transação, sob `pg_advisory_xact_lock` (repositório).
 */
export function avaliarVaga(d: { acessoHabilitado: boolean; limite: number; usados: number }): ResultadoVaga {
  const disponiveis = Math.max(0, d.limite - d.usados);
  if (!d.acessoHabilitado) return { ok: false, motivo: 'ACESSO_NAO_HABILITADO', disponiveis };
  if (disponiveis === 0) return { ok: false, motivo: 'LIMITE_ATINGIDO', disponiveis };
  return { ok: true, disponiveis };
}
