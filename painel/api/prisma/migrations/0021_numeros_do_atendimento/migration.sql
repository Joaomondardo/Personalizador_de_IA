-- 0021: números do atendimento (PR D4, parte A). Especificação: docs/especificacoes/gestores-leitura-dos-numeros.md, seções 2 a 4.
--
-- Cria três tabelas, vazias, e ensina `expurgar_vencidos` a apagar duas delas. Não toca dado nenhum. Só números agregados: nenhuma coluna guarda
-- contato, telefone, endereço da conversa nem texto de mensagem.
--
-- Diferenças em relação à seção 2 da especificação:
--  - `service_metrics_daily.dia_criacao` (na chave): o Uppchannel só filtra por data de CRIAÇÃO. Uma leitura de 7 dias não vê o atendimento criado
--    há 10 dias e concluído ontem; recalcular o dia de ontem com ela apagaria essa conclusão. Com o dia da criação na linha, cada leitura troca só
--    as linhas dos dias de criação que leu por inteiro. Quem lê soma as linhas do `dia` e ignora `dia_criacao`.
--  - `outros`: atendimentos em situação que o painel não conhece.
--  - Em `service_metrics_collections`: `foto_em`, `periodo_em` e `diaria_dia` (o que a coleta terminou) e `continuacao` (de onde a seguinte continua
--    quando o limite de páginas acaba; só datas, contagens e ids de equipe, atendente e canal).

CREATE TABLE public.service_metrics_daily (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    dia date NOT NULL,
    dia_criacao date NOT NULL,
    department_id text DEFAULT '' NOT NULL,
    user_id text DEFAULT '' NOT NULL,
    channel_id text DEFAULT '' NOT NULL,
    origin text DEFAULT '' NOT NULL,
    type text DEFAULT '' NOT NULL,
    recebidos integer DEFAULT 0 NOT NULL,
    concluidos integer DEFAULT 0 NOT NULL,
    concluidos_so_robo integer DEFAULT 0 NOT NULL,
    outros integer DEFAULT 0 NOT NULL,
    soma_tempo_atendimento_s bigint DEFAULT 0 NOT NULL,
    qtd_tempo_atendimento integer DEFAULT 0 NOT NULL,
    soma_primeira_resposta_s bigint DEFAULT 0 NOT NULL,
    qtd_primeira_resposta integer DEFAULT 0 NOT NULL,
    soma_espera_s bigint DEFAULT 0 NOT NULL,
    qtd_espera integer DEFAULT 0 NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT service_metrics_daily_pkey PRIMARY KEY (id),
    CONSTRAINT service_metrics_daily_dias_ck CHECK (dia_criacao <= dia),
    CONSTRAINT service_metrics_daily_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE UNIQUE INDEX service_metrics_daily_chave_key ON public.service_metrics_daily USING btree (tenant_id, dia, dia_criacao, department_id, user_id, channel_id, origin, type);
CREATE INDEX service_metrics_daily_tenant_id_dia_criacao_idx ON public.service_metrics_daily USING btree (tenant_id, dia_criacao);
CREATE INDEX service_metrics_daily_dia_idx ON public.service_metrics_daily USING btree (dia);

-- A foto da última coleta: trocada inteira, numa transação.
CREATE TABLE public.service_metrics_now (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    coletado_em timestamp with time zone NOT NULL,
    department_id text DEFAULT '' NOT NULL,
    user_id text DEFAULT '' NOT NULL,
    channel_id text DEFAULT '' NOT NULL,
    abertos integer DEFAULT 0 NOT NULL,
    esperando integer DEFAULT 0 NOT NULL,
    parados integer DEFAULT 0 NOT NULL,
    nao_lidas integer DEFAULT 0 NOT NULL,
    janela_perto_de_fechar integer,
    CONSTRAINT service_metrics_now_pkey PRIMARY KEY (id),
    CONSTRAINT service_metrics_now_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE UNIQUE INDEX service_metrics_now_chave_key ON public.service_metrics_now USING btree (tenant_id, department_id, user_id, channel_id);

CREATE TABLE public.service_metrics_collections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    iniciada_em timestamp with time zone NOT NULL,
    terminada_em timestamp with time zone NOT NULL,
    situacao text NOT NULL,
    motivo text,
    chamadas integer DEFAULT 0 NOT NULL,
    paginas integer DEFAULT 0 NOT NULL,
    atendimentos_lidos integer DEFAULT 0 NOT NULL,
    foto_em timestamp with time zone,
    periodo_em timestamp with time zone,
    diaria_dia date,
    continuacao jsonb,
    CONSTRAINT service_metrics_collections_pkey PRIMARY KEY (id),
    CONSTRAINT service_metrics_collections_situacao_ck CHECK (situacao IN ('ok', 'parcial', 'falhou', 'token_invalido')),
    CONSTRAINT service_metrics_collections_motivo_ck CHECK ((situacao = 'ok') = (motivo IS NULL)),
    CONSTRAINT service_metrics_collections_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX service_metrics_collections_tenant_id_iniciada_em_idx ON public.service_metrics_collections USING btree (tenant_id, iniciada_em);
CREATE INDEX service_metrics_collections_iniciada_em_idx ON public.service_metrics_collections USING btree (iniciada_em);

ALTER TABLE public.service_metrics_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_daily TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT,DELETE ON TABLE public.service_metrics_daily TO painel_app;
ALTER TABLE public.service_metrics_now ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_now TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT,DELETE ON TABLE public.service_metrics_now TO painel_app;
ALTER TABLE public.service_metrics_collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_collections TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT ON TABLE public.service_metrics_collections TO painel_app;

-- Mesmo corpo da 0014, com as duas tabelas novas e a coluna de data de cada uma (as antigas seguem por `criado_em`).
CREATE OR REPLACE FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $_$
DECLARE
  piso integer;
  dias integer;
  lote integer;
  apagadas integer;
  coluna text;
BEGIN
  piso := CASE p_tabela
    WHEN 'execution_traces' THEN 7
    WHEN 'test_messages' THEN 7
    WHEN 'token_audits' THEN 90
    WHEN 'vision_usages' THEN 90
    WHEN 'action_logs' THEN 90
    WHEN 'audit_logs' THEN 180
    WHEN 'checagens_conflito' THEN 90
    WHEN 'service_metrics_daily' THEN 62
    WHEN 'service_metrics_collections' THEN 7
    ELSE NULL
  END;
  IF piso IS NULL THEN
    RAISE EXCEPTION 'tabela fora do expurgo: %', p_tabela USING ERRCODE = 'invalid_parameter_value';
  END IF;
  dias := greatest(coalesce(p_dias, piso), piso);
  lote := least(greatest(coalesce(p_lote, 1000), 1), 10000);

  coluna := CASE p_tabela
    WHEN 'service_metrics_daily' THEN 'dia'
    WHEN 'service_metrics_collections' THEN 'iniciada_em'
    ELSE 'criado_em'
  END;

  PERFORM set_config('app.expurgo', 'on', true);
  EXECUTE format(
    'DELETE FROM %I WHERE ctid IN (SELECT ctid FROM %I WHERE %I < now() - make_interval(days => $1) ORDER BY %I LIMIT $2)',
    p_tabela, p_tabela, coluna, coluna)
    USING dias, lote;
  GET DIAGNOSTICS apagadas = ROW_COUNT;
  PERFORM set_config('app.expurgo', '', true);
  RETURN apagadas;
END $_$;
