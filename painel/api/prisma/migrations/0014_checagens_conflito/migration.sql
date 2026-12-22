-- 0014: checagem de conflito entre regras na publicação (DEV-364, Frente T, 21/12/2026). Especificação: docs/especificacoes/dev-364-checagem-conflito.md.
-- A 0012 e a 0013 ficam para outras frentes (a 0013 é a leitura de imagens, na nuvem).
--
-- Cria a tabela `checagens_conflito` (uma linha por checagem que rodou ou tentou rodar; a dispensada não grava) e seus dois tipos. RLS por empresa,
-- como as demais tabelas da empresa. Não é imutável como `agent_versions`: a confirmação de quem publicou mesmo assim e o `versao_id` são gravados
-- depois; nenhuma coluna de entrada é alterada. Sem DELETE para o painel: quem apaga é `expurgar_vencidos`, com 90 dias de prazo mínimo.
-- A função `expurgar_vencidos` passa a conhecer a tabela nova (o corpo é o da 0001 mais uma linha; nada mais muda nela).
-- Não toca dado nenhum: a v2 começa a tabela do zero.

CREATE TYPE "SituacaoChecagem" AS ENUM ('SEM_CONFLITO', 'COM_CONFLITO', 'NAO_RODOU');
CREATE TYPE "ModoChecagem" AS ENUM ('REAL', 'DEMONSTRACAO');

CREATE TABLE public.checagens_conflito (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    assinatura text NOT NULL,
    rascunho_hash text NOT NULL,
    situacao "SituacaoChecagem" NOT NULL,
    motivo_nao_rodou text,
    modo "ModoChecagem" NOT NULL,
    modelo text NOT NULL,
    versao_instrucao integer NOT NULL,
    resultado jsonb,
    tokens_entrada integer DEFAULT 0 NOT NULL,
    tokens_saida integer DEFAULT 0 NOT NULL,
    duracao_ms integer DEFAULT 0 NOT NULL,
    provedor_id uuid,
    confirmado_por_id uuid,
    confirmado_por_nome text,
    confirmado_por_papel text,
    confirmado_em timestamp with time zone,
    versao_id uuid,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT checagens_conflito_pkey PRIMARY KEY (id),
    CONSTRAINT checagens_conflito_motivo_ck CHECK ((situacao = 'NAO_RODOU') = (motivo_nao_rodou IS NOT NULL)),
    CONSTRAINT checagens_conflito_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT checagens_conflito_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT checagens_conflito_versao_id_fkey FOREIGN KEY (versao_id) REFERENCES public.agent_versions(id) ON UPDATE CASCADE ON DELETE SET NULL
);

-- Reuso e anti-duplicata: no máximo uma checagem que rodou por agente e assinatura. A que não rodou nunca é reaproveitada.
CREATE UNIQUE INDEX checagens_conflito_agente_assinatura_key ON public.checagens_conflito USING btree (agent_id, assinatura) WHERE (situacao <> 'NAO_RODOU'::"SituacaoChecagem");
CREATE INDEX checagens_conflito_tenant_id_criado_em_idx ON public.checagens_conflito USING btree (tenant_id, criado_em);
CREATE INDEX checagens_conflito_criado_em_idx ON public.checagens_conflito USING btree (criado_em);
CREATE INDEX checagens_conflito_agent_id_idx ON public.checagens_conflito USING btree (agent_id);

ALTER TABLE public.checagens_conflito ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.checagens_conflito TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT,UPDATE ON TABLE public.checagens_conflito TO painel_app;

CREATE OR REPLACE FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $_$
DECLARE
  piso integer;
  dias integer;
  lote integer;
  apagadas integer;
BEGIN
  piso := CASE p_tabela
    WHEN 'execution_traces' THEN 7
    WHEN 'test_messages' THEN 7
    WHEN 'token_audits' THEN 90
    WHEN 'vision_usages' THEN 90
    WHEN 'action_logs' THEN 90
    WHEN 'audit_logs' THEN 180
    WHEN 'checagens_conflito' THEN 90
    ELSE NULL
  END;
  IF piso IS NULL THEN
    RAISE EXCEPTION 'tabela fora do expurgo: %', p_tabela USING ERRCODE = 'invalid_parameter_value';
  END IF;
  dias := greatest(coalesce(p_dias, piso), piso);
  lote := least(greatest(coalesce(p_lote, 1000), 1), 10000);

  PERFORM set_config('app.expurgo', 'on', true);
  EXECUTE format(
    'DELETE FROM %I WHERE ctid IN (SELECT ctid FROM %I WHERE criado_em < now() - make_interval(days => $1) ORDER BY criado_em LIMIT $2)',
    p_tabela, p_tabela)
    USING dias, lote;
  GET DIAGNOSTICS apagadas = ROW_COUNT;
  PERFORM set_config('app.expurgo', '', true);
  RETURN apagadas;
END $_$;
