-- Reconstrói `conversation_trace_summaries` a partir de `execution_traces` (docs/operacao.md). Só com a API PARADA.
-- Uso (upp_dono): psql -v ON_ERROR_STOP=1 -v tenant=<uuid|todos> -v agente=<uuid|todos> < implantacao/reconstruir-resumo-conversas.sql
-- Uma transação, só contagens na saída. Grava o xid desta transação, nunca max(tx_id).
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('resumo.tenant', :'tenant', true), set_config('resumo.agente', :'agente', true) \g /dev/null

DO $$
DECLARE
  t uuid := nullif(current_setting('resumo.tenant'), 'todos')::uuid;
  a uuid := nullif(current_setting('resumo.agente'), 'todos')::uuid;
  apagados bigint;
  inseridos bigint;
BEGIN
  IF to_regclass('public.conversation_trace_summaries') IS NULL THEN
    RAISE EXCEPTION 'reconstruir-resumo: banco sem a tabela do resumo (migração inicial); nada foi feito';
  END IF;
  IF a IS NOT NULL AND t IS NULL THEN
    RAISE EXCEPTION 'reconstruir-resumo: informe a empresa junto com o agente';
  END IF;
  LOCK TABLE public.execution_traces IN SHARE ROW EXCLUSIVE MODE;

  DELETE FROM public.conversation_trace_summaries r WHERE (t IS NULL OR r.tenant_id = t) AND (a IS NULL OR r.agent_id = a);
  GET DIAGNOSTICS apagados = ROW_COUNT;

  INSERT INTO public.conversation_trace_summaries
    (tenant_id, agent_id, conversa_id, canal_tipo, primeira_em, ultima_em, ultima_trace_id, mensagens, falhas, tx_id)
  SELECT e.tenant_id, e.agent_id, e.conversa_id, e.canal_tipo, min(e.criado_em), max(e.criado_em),
         (array_agg(e.id ORDER BY e.criado_em DESC, e.id DESC))[1],
         count(*)::int AS mensagens,
           count(*) FILTER (WHERE e.categoria = 'falha' OR e.status = 'falha')::int AS falhas,
         pg_current_xact_id()
  FROM public.execution_traces e
  WHERE (t IS NULL OR e.tenant_id = t) AND (a IS NULL OR e.agent_id = a)
  GROUP BY e.tenant_id, e.agent_id, e.conversa_id, e.canal_tipo;
  GET DIAGNOSTICS inseridos = ROW_COUNT;

  RAISE NOTICE 'reconstruir-resumo: OK (empresa %, agente %): % apagado(s), % inserido(s)',
    current_setting('resumo.tenant'), current_setting('resumo.agente'), apagados, inseridos;
END $$;
COMMIT;
