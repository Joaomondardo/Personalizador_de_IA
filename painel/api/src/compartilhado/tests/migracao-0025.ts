import pg from 'pg';

/**
 * As migrações 0024 e 0025 (jobs.agente_id, status CANCELADO, failed_messages) podem não estar aplicadas no banco em que os testes
 * rodam. Os testes que dependem delas usam isto com `describe.skipIf(!(await migracao0025Aplicada()))`: sem a migração ficam
 * PULADOS (nunca aprovados em silêncio).
 */
export async function migracao0025Aplicada(): Promise<boolean> {
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  try {
    await cliente.connect();
    const r = await cliente.query<{ ok: boolean }>(`
      SELECT (
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'jobs' AND column_name = 'agente_id')
        AND EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'StatusJob' AND e.enumlabel = 'CANCELADO')
        AND to_regclass('public.failed_messages') IS NOT NULL
      ) AS ok`);
    return r.rows[0]?.ok === true;
  } catch {
    return false;
  } finally {
    await cliente.end().catch(() => undefined);
  }
}
