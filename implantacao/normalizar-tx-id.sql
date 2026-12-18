-- Normaliza `execution_traces.tx_id` depois de restaurar um dump (pg_restore) em outro cluster. Roda como dono das tabelas (upp_dono).
--
-- Por que existe: `tx_id` (migração 0036) é o id da transação que gravou a linha e o gatilho que o preenche só dispara em INSERT. O
-- pg_restore recria os gatilhos DEPOIS dos dados, então as linhas voltam com o `tx_id` do cluster de origem. Num cluster novo, com o
-- contador de transações menor, esse valor fica no "futuro" do contador atual e `pg_visible_in_snapshot` o trata como invisível: a
-- lista de conversas esconderia o histórico (o detalhe da conversa continuaria mostrando). A consulta da lista já aceita `tx_id` >= xmax
-- atual como defesa, mas este passo é o definitivo.
--
-- Valor adotado: xid8 '3' (FirstNormalTransactionId, o menor xid normal). Qualquer snapshot de um cluster em uso tem xmin > 3, então a
-- linha fica visível para TODO snapshot, inclusive o de um cursor de lista aberto antes deste passo (com `pg_current_xact_id()` um
-- snapshot anterior ainda a trataria como invisível). Isto só vale para linhas restauradas (tx_id >= xmax atual, impossível numa linha
-- gravada neste cluster); linhas novas continuam recebendo o xid real pelo gatilho.
--
-- Tolerante a dump antigo: sem a tabela (anterior à 0035) ou sem a coluna `tx_id` (anterior à 0036) só emite um NOTICE
-- "normalizar-tx-id: PULADO ..." e sai com sucesso, sem tocar em gatilho algum. O DISABLE/ENABLE do gatilho de imutabilidade fica dentro
-- do bloco condicional, na mesma transação: se qualquer coisa falhar (inclusive lock_timeout de 5s), tudo volta e o gatilho segue
-- habilitado ('O'). É idempotente e não mexe em nenhuma outra coluna. `painel_app` não tem permissão para nada disto.
--
-- Rode com a API parada (o restaurar.sh recusa se ela estiver no ar).
--
-- Uso: docker compose exec -T banco psql -U upp_dono -d personalizador -v ON_ERROR_STOP=1 < implantacao/normalizar-tx-id.sql
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, public;

DO $$
DECLARE
  n bigint;
  tem_gatilho boolean;
BEGIN
  IF to_regclass('public."execution_traces"') IS NULL THEN
    RAISE NOTICE 'normalizar-tx-id: PULADO (tabela execution_traces não existe; dump anterior à migração 0035)';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public."execution_traces"'::regclass AND attname = 'tx_id' AND attnum > 0 AND NOT attisdropped
  ) THEN
    RAISE NOTICE 'normalizar-tx-id: PULADO (coluna tx_id não existe; dump anterior à migração 0036)';
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public."execution_traces"'::regclass AND tgname = 'execution_traces_imutavel' AND NOT tgisinternal
  ) INTO tem_gatilho;

  IF tem_gatilho THEN
    ALTER TABLE public."execution_traces" DISABLE TRIGGER "execution_traces_imutavel";
  END IF;

  UPDATE public."execution_traces" SET "tx_id" = '3'::xid8
  WHERE "tx_id" >= pg_snapshot_xmax(pg_current_snapshot());
  GET DIAGNOSTICS n = ROW_COUNT;

  IF tem_gatilho THEN
    ALTER TABLE public."execution_traces" ENABLE TRIGGER "execution_traces_imutavel";
  END IF;

  RAISE NOTICE 'normalizar-tx-id: OK, execution_traces: % linha(s) com tx_id normalizado', n;

  -- Resumo por conversa (migração 0042, ADR resumo-de-conversas §5): o `tx_id` dele também volta com o do cluster de origem. A
  -- tabela não é imutável (não há gatilho a desligar) e dump anterior à 0042 não a tem: só avisa e segue.
  IF to_regclass('public."conversation_trace_summaries"') IS NULL THEN
    RAISE NOTICE 'normalizar-tx-id: PULADO o resumo (tabela conversation_trace_summaries não existe; dump anterior à migração 0042)';
  ELSE
    UPDATE public."conversation_trace_summaries" SET "tx_id" = '3'::xid8
    WHERE "tx_id" >= pg_snapshot_xmax(pg_current_snapshot());
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE 'normalizar-tx-id: OK, conversation_trace_summaries: % linha(s) com tx_id normalizado', n;
  END IF;
END $$;

COMMIT;
