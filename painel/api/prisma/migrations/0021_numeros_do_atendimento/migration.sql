-- 0021: números do atendimento copiados do Uppchannel (Gestores, PR D4). Especificação: docs/especificacoes/gestores-leitura-dos-numeros.md, seções 2 a 4.
--
-- Três tabelas por empresa, com RLS como as demais. Só números agregados: nenhuma coluna guarda contato, telefone, prévia, texto de mensagem nem o
-- id do atendimento. Vazio em equipe, atendente ou canal = o atendimento não tem.
--   service_metrics_daily: por dia. `criado_dia` é o dia em que os atendimentos da linha foram criados: a leitura é por data de criação, e trocar
--     um dia de criação inteiro não apaga a conclusão de um atendimento mais antigo.
--   service_metrics_now: a foto dos não concluídos; cada leitura completa troca a da empresa.
--   service_metrics_collections: uma linha por coleta tentada, com o ponto em que a próxima continua.
-- `soma_espera_s`, `qtd_espera` e `janela_perto_de_fechar` ficam nulas: o Uppchannel ainda não confirmou o dado (seção 10).
-- O painel troca linhas (SELECT, INSERT, DELETE) e não edita. A coleta não é apagada pelo painel, só pela limpeza.
-- No fim, os dados da habilidade "Ler os números do atendimento" no catálogo e nos dois Gestores.
-- `expurgar_vencidos` passa a conhecer as duas tabelas com prazo, cada uma pela sua coluna de data; nas outras tabelas nada muda.

CREATE TABLE public.service_metrics_daily (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    dia date NOT NULL,
    criado_dia date NOT NULL,
    department_id text DEFAULT '' NOT NULL,
    user_id text DEFAULT '' NOT NULL,
    channel_id text DEFAULT '' NOT NULL,
    origin text DEFAULT '' NOT NULL,
    type text DEFAULT '' NOT NULL,
    recebidos integer DEFAULT 0 NOT NULL,
    recebidos_status_outros integer DEFAULT 0 NOT NULL,
    concluidos integer DEFAULT 0 NOT NULL,
    concluidos_so_robo integer DEFAULT 0 NOT NULL,
    soma_tempo_atendimento_s bigint DEFAULT 0 NOT NULL,
    qtd_tempo_atendimento integer DEFAULT 0 NOT NULL,
    soma_primeira_resposta_s bigint DEFAULT 0 NOT NULL,
    qtd_primeira_resposta integer DEFAULT 0 NOT NULL,
    soma_espera_s bigint,
    qtd_espera integer,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT service_metrics_daily_pkey PRIMARY KEY (id),
    CONSTRAINT service_metrics_daily_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX service_metrics_daily_chave_key ON public.service_metrics_daily USING btree (tenant_id, dia, criado_dia, department_id, user_id, channel_id, origin, type);
CREATE INDEX service_metrics_daily_tenant_id_criado_dia_idx ON public.service_metrics_daily USING btree (tenant_id, criado_dia);
CREATE INDEX service_metrics_daily_dia_idx ON public.service_metrics_daily USING btree (dia);
ALTER TABLE public.service_metrics_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_daily TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT,DELETE ON TABLE public.service_metrics_daily TO painel_app;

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
    CONSTRAINT service_metrics_now_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE UNIQUE INDEX service_metrics_now_chave_key ON public.service_metrics_now USING btree (tenant_id, department_id, user_id, channel_id);
ALTER TABLE public.service_metrics_now ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_now TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT,DELETE ON TABLE public.service_metrics_now TO painel_app;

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
    recentes_em timestamp with time zone,
    recentes_continua_de date,
    releitura_continua_de date,
    releitura_concluida_em date,
    CONSTRAINT service_metrics_collections_situacao_ck CHECK (situacao IN ('ok', 'parcial', 'falhou', 'token_invalido')),
    CONSTRAINT service_metrics_collections_motivo_ck CHECK ((situacao = 'ok') = (motivo IS NULL)),
    CONSTRAINT service_metrics_collections_pkey PRIMARY KEY (id),
    CONSTRAINT service_metrics_collections_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX service_metrics_collections_tenant_id_iniciada_em_idx ON public.service_metrics_collections USING btree (tenant_id, iniciada_em);
CREATE INDEX service_metrics_collections_iniciada_em_idx ON public.service_metrics_collections USING btree (iniciada_em);
ALTER TABLE public.service_metrics_collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY painel_tenant ON public.service_metrics_collections TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));
GRANT SELECT,INSERT ON TABLE public.service_metrics_collections TO painel_app;

CREATE OR REPLACE FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $_$
DECLARE
  piso integer;
  coluna text;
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
    WHEN 'service_metrics_daily' THEN 62
    WHEN 'service_metrics_collections' THEN 7
    ELSE NULL
  END;
  IF piso IS NULL THEN
    RAISE EXCEPTION 'tabela fora do expurgo: %', p_tabela USING ERRCODE = 'invalid_parameter_value';
  END IF;
  coluna := CASE p_tabela
    WHEN 'service_metrics_daily' THEN 'dia'
    WHEN 'service_metrics_collections' THEN 'iniciada_em'
    ELSE 'criado_em'
  END;
  dias := greatest(coalesce(p_dias, piso), piso);
  lote := least(greatest(coalesce(p_lote, 1000), 1), 10000);

  PERFORM set_config('app.expurgo', 'on', true);
  EXECUTE format(
    'DELETE FROM %I WHERE ctid IN (SELECT ctid FROM %I WHERE %I < now() - make_interval(days => $1) ORDER BY %I LIMIT $2)',
    p_tabela, p_tabela, coluna, coluna)
    USING dias, lote;
  GET DIAGNOSTICS apagadas = ROW_COUNT;
  PERFORM set_config('app.expurgo', '', true);
  RETURN apagadas;
END $_$;

-- ---------- dados ----------
-- O bootstrap e o seed não alteram perfil que já existe: sem isto a habilidade só chegaria a instalação nova.
-- Nos dois Gestores ela entra travada (`leitura`: o cliente vê e não mexe). No de Atendimento já vem ligada para agente novo; no de Relatórios quem
-- liga é o objetivo. NÃO toca `agents`, `agent_versions`, `test_snapshots` nem `draft_revisions`: agente que já existe continua sem a habilidade até o
-- objetivo ser trocado (Relatórios) ou a Upp a ligar. Esta parte pode rodar de novo sem mudar nada, nem `atualizado_em`.

INSERT INTO public.skills (chave, nome, descricao, tipo, fase, implementada, habilitada, ordem, atualizado_em)
VALUES (
  'ler_numeros_atendimento',
  'Ler os números do atendimento',
  'Lê os números do atendimento que o painel copia do Uppchannel de tempos em tempos: abertos, esperando, parados, volume, concluídos e tempos, por equipe e canal.',
  'leitura', 1, true, true, 18, now()
)
ON CONFLICT (chave) DO NOTHING;

-- Gestor de Atendimento (idFixo('perfil:catalogo-gestor')).
UPDATE public.agent_profiles
   SET habilidades = habilidades || '{"ler_numeros_atendimento":"leitura"}'::jsonb,
       padroes = CASE
         WHEN jsonb_typeof(padroes #> '{habilidades,ativas}') = 'array' AND NOT padroes #> '{habilidades,ativas}' ? 'ler_numeros_atendimento'
           THEN jsonb_set(padroes, '{habilidades,ativas}', (padroes #> '{habilidades,ativas}') || '["ler_numeros_atendimento"]'::jsonb)
         ELSE padroes
       END,
       atualizado_em = now()
 WHERE id = 'c2d93413-8f27-50e7-bf08-902a06a1669b'
   AND jsonb_typeof(habilidades) = 'object' AND NOT habilidades ? 'ler_numeros_atendimento';

-- Gestor de Relatórios (idFixo('perfil:catalogo-gestor-relatorios')).
UPDATE public.agent_profiles
   SET habilidades = habilidades || '{"ler_numeros_atendimento":"leitura"}'::jsonb,
       atualizado_em = now()
 WHERE id = '721c7a30-fac1-5c70-a642-43d80b00cc8c'
   AND jsonb_typeof(habilidades) = 'object' AND NOT habilidades ? 'ler_numeros_atendimento';
