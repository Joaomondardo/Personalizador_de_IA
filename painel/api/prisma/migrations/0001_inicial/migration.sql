-- 0001_inicial: esquema completo do Personalizador de agentes v2.
--
-- Nasceu do estado final do projeto anterior (43 migrações até a 0044, mais o livro de papéis da conta MASTER,
-- antigas 0047 e 0047a), sem as tabelas de preços e cotação. Foi extraída de um banco montado com aquelas migrações
-- e conferida contra ele: tabelas, índices, funções, gatilhos, políticas de isolamento por empresa (RLS) e privilégios.
--
-- Antes desta migração, os papéis painel_app e motor_app precisam existir (scripts/preparar-banco.mjs os cria).
-- Quem aplica é o dono do esquema, que fica dono de tudo, menos do esquema "motor" (do motor_app).
--
-- Regras de acesso, em resumo:
--   * painel_app: tabelas de negócio, sempre sob RLS. A API informa o escopo da transação (empresa ou global) e as
--     políticas só deixam alcançar as linhas da própria empresa. Registros de auditoria e o livro de papéis são imutáveis.
--   * motor_app: só lê o que precisa para responder e só escreve no esquema "motor" (memória das conversas).
--   * Só pode existir uma conta Upp: índice único tenants_um_master.
--   * Nenhum dado é inserido aqui. Conta Upp, habilidades e configurações padrão vêm de scripts/bootstrap-upp.mjs e scripts/seed.mjs.
--
-- Próximas migrações: numeração em sequência (0002, 0003...). Atualize a main antes de criar; se duas colidirem, quem entrar por último renumera.

-- Funções SQL citam tabelas criadas mais abaixo: a conferência do corpo fica para o primeiro uso.
SET check_function_bodies = false;

-- SCHEMA: motor
CREATE SCHEMA motor AUTHORIZATION motor_app;

-- EXTENSION: vector
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;

-- TYPE: public.ModoExecucao
CREATE TYPE public."ModoExecucao" AS ENUM (
    'TESTE',
    'PRODUCAO'
);

-- TYPE: public.Papel
CREATE TYPE public."Papel" AS ENUM (
    'MASTER',
    'UPP',
    'CLIENTE_GESTOR',
    'CLIENTE_LEITOR'
);

-- TYPE: public.SituacaoCatalogo
CREATE TYPE public."SituacaoCatalogo" AS ENUM (
    'RASCUNHO',
    'PUBLICADO'
);

-- TYPE: public.StatusAgente
CREATE TYPE public."StatusAgente" AS ENUM (
    'RASCUNHO',
    'PUBLICADO',
    'ARQUIVADO'
);

-- TYPE: public.StatusItem
CREATE TYPE public."StatusItem" AS ENUM (
    'PROCESSANDO',
    'PRONTO',
    'ERRO'
);

-- TYPE: public.StatusJob
CREATE TYPE public."StatusJob" AS ENUM (
    'PENDENTE',
    'EXECUTANDO',
    'CONCLUIDO',
    'FALHOU',
    'CANCELADO'
);

-- TYPE: public.StatusUsuario
CREATE TYPE public."StatusUsuario" AS ENUM (
    'CONVIDADO',
    'ATIVO',
    'DESATIVADO'
);

-- TYPE: public.TipoItem
CREATE TYPE public."TipoItem" AS ENUM (
    'DOCUMENTO',
    'LINK',
    'FAQ'
);

-- TYPE: public.TipoToken
CREATE TYPE public."TipoToken" AS ENUM (
    'CONVITE',
    'RECUPERACAO'
);

-- FUNCTION: public.app_escopo()
CREATE FUNCTION public.app_escopo() RETURNS text
    LANGUAGE sql STABLE
    AS $$ SELECT coalesce(current_setting('app.escopo', true), '') $$;

-- FUNCTION: public.app_tenant()
CREATE FUNCTION public.app_tenant() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

-- FUNCTION: public.execution_traces_definir_tx_id()
CREATE FUNCTION public.execution_traces_definir_tx_id() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.tx_id := pg_current_xact_id();
  RETURN NEW;
END $$;

-- FUNCTION: public.execution_traces_resumo_expurgo()
CREATE FUNCTION public.execution_traces_resumo_expurgo() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'expurgo do rastro exige READ COMMITTED' USING ERRCODE = '25000';
  END IF;

  PERFORM 1 FROM public.conversation_trace_summaries r
  WHERE (r.tenant_id, r.agent_id, r.conversa_id, r.canal_tipo) IN (SELECT a.tenant_id, a.agent_id, a.conversa_id, a.canal_tipo FROM apagadas a)
  ORDER BY r.tenant_id, r.agent_id, r.conversa_id, r.canal_tipo
  FOR UPDATE;

  UPDATE public.conversation_trace_summaries r
  SET mensagens = n.mensagens, falhas = n.falhas, primeira_em = n.primeira_em, ultima_em = n.ultima_em,
      ultima_trace_id = n.ultima_trace_id, atualizado_em = now()
  FROM (SELECT DISTINCT tenant_id, agent_id, conversa_id, canal_tipo FROM apagadas) c
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS mensagens,
           count(*) FILTER (WHERE e.categoria = 'falha' OR e.status = 'falha')::int AS falhas,
           min(e.criado_em) AS primeira_em, max(e.criado_em) AS ultima_em,
           (array_agg(e.id ORDER BY e.criado_em DESC, e.id DESC))[1] AS ultima_trace_id
    FROM public.execution_traces e
    WHERE e.tenant_id = c.tenant_id AND e.agent_id = c.agent_id AND e.conversa_id = c.conversa_id AND e.canal_tipo = c.canal_tipo
  ) n
  WHERE r.tenant_id = c.tenant_id AND r.agent_id = c.agent_id AND r.conversa_id = c.conversa_id AND r.canal_tipo = c.canal_tipo
    AND n.mensagens > 0;

  DELETE FROM public.conversation_trace_summaries r
  USING (SELECT DISTINCT tenant_id, agent_id, conversa_id, canal_tipo FROM apagadas) c
  WHERE r.tenant_id = c.tenant_id AND r.agent_id = c.agent_id AND r.conversa_id = c.conversa_id AND r.canal_tipo = c.canal_tipo
    AND NOT EXISTS (SELECT 1 FROM public.execution_traces e
                    WHERE e.tenant_id = c.tenant_id AND e.agent_id = c.agent_id AND e.conversa_id = c.conversa_id AND e.canal_tipo = c.canal_tipo);
  RETURN NULL;
END $$;

-- FUNCTION: public.execution_traces_resumo_inserir()
CREATE FUNCTION public.execution_traces_resumo_inserir() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  INSERT INTO public.conversation_trace_summaries AS r
    (tenant_id, agent_id, conversa_id, canal_tipo, primeira_em, ultima_em, ultima_trace_id, mensagens, falhas, tx_id)
  VALUES (NEW.tenant_id, NEW.agent_id, NEW.conversa_id, NEW.canal_tipo, NEW.criado_em, NEW.criado_em, NEW.id, 1,
          CASE WHEN NEW.categoria = 'falha' OR NEW.status = 'falha' THEN 1 ELSE 0 END, pg_current_xact_id())
  ON CONFLICT (tenant_id, agent_id, conversa_id, canal_tipo) DO UPDATE SET
    mensagens = r.mensagens + 1,
    falhas = r.falhas + excluded.falhas,
    primeira_em = LEAST(r.primeira_em, excluded.primeira_em),
    ultima_em = CASE WHEN (excluded.ultima_em, excluded.ultima_trace_id) > (r.ultima_em, r.ultima_trace_id) THEN excluded.ultima_em ELSE r.ultima_em END,
    ultima_trace_id = CASE WHEN (excluded.ultima_em, excluded.ultima_trace_id) > (r.ultima_em, r.ultima_trace_id) THEN excluded.ultima_trace_id ELSE r.ultima_trace_id END,
    tx_id = pg_current_xact_id(),
    atualizado_em = now();
  RETURN NULL;
END $$;

-- FUNCTION: public.expurgar_vencidos(text, integer, integer)
CREATE FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) RETURNS integer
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

-- FUNCTION: public.recusar_alteracao()
CREATE FUNCTION public.recusar_alteracao() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'registro imutavel: % em %', TG_OP, TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

-- FUNCTION: public.recusar_alteracao_exceto_expurgo()
CREATE FUNCTION public.recusar_alteracao_exceto_expurgo() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP = 'DELETE' AND coalesce(current_setting('app.expurgo', true), '') = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'registro imutavel: % em %', TG_OP, TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

-- FUNCTION: public.upp_aceita_pessoas_ficticias()
CREATE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$ SELECT false $$;

-- FUNCTION: public.upp_masters_vigentes_efetivos()
CREATE FUNCTION public.upp_masters_vigentes_efetivos() RETURNS TABLE(pessoa_id text)
    LANGUAGE sql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
    SELECT u.pessoa_id FROM (
      SELECT DISTINCT ON (g.pessoa_id) g.pessoa_id, g.acao
        FROM public.upp_role_grants g
       ORDER BY g.pessoa_id, g.ordem DESC) u
     WHERE u.acao = 'CONCEDER'
       AND (public.upp_aceita_pessoas_ficticias() OR NOT public.upp_pessoa_reservada(u.pessoa_id)) $$;

-- FUNCTION: public.upp_pessoa_reservada(text)
CREATE FUNCTION public.upp_pessoa_reservada(p text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$
    SELECT lower(p) LIKE 'demo-%' OR lower(p) LIKE 'aceite-%' OR lower(p) LIKE 'e2e-%' $$;

-- FUNCTION: public.upp_role_grants_conferir()
CREATE FUNCTION public.upp_role_grants_conferir() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_ultima text;
  v_operador text;
  v_norm text;
BEGIN
  -- 1. Premissa da trava: READ COMMITTED (cada comando abaixo enxerga o que já foi confirmado).
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'UPP_ROLE_GRANTS_ISOLAMENTO';
  END IF;

  -- 2. Trava global do livro até o fim da transação, em comando próprio (SEC-11): o estado só é lido depois dela.
  PERFORM pg_advisory_xact_lock(hashtextextended('upp_role_grants', 0));

  -- 3. C1: ordem e data atribuídas DEPOIS da trava. O valor vindo do cliente é descartado.
  NEW.ordem     := nextval('public.upp_role_grants_ordem_seq');
  NEW.criado_em := clock_timestamp();

  -- 3b. SEC-D4: prefixos reservados do texto de `responsavel`, comparados sem espaços (qualquer espaço, inclusive NBSP e espaços Unicode) e em minúsculas.
  v_norm := regexp_replace(lower(NEW.responsavel), '[[:space:]\u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', '', 'g');
  IF v_norm LIKE 'quebradevidro:%' THEN
    RAISE EXCEPTION 'RESPONSAVEL_RESERVADO';
  END IF;
  IF v_norm LIKE 'operador:%' AND NEW.responsavel_pessoa_id IS NOT NULL THEN
    RAISE EXCEPTION 'RESPONSAVEL_RESERVADO';
  END IF;

  -- 4. C2 / SEC-2: o responsável é MASTER vigente; sem responsável, só com o livro sem vigentes (bootstrap).
  IF NEW.responsavel_pessoa_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos()) THEN
      -- ===== RAMO DE QUEBRA DE VIDRO (revisão appsec): única exceção a "responsável MASTER vigente" =====
      -- Exige, juntos: (a) marcador explícito na transação; (b) current_user E session_user são o DONO da tabela (painel_app nunca é;
      -- função SECURITY DEFINER do dono chamada por outro login também não, SEC-D5); (c) só CONCEDER.
      IF coalesce(current_setting('upp.quebra_de_vidro', true), '') = 'sim'
         AND NEW.acao = 'CONCEDER'
         AND EXISTS (SELECT 1 FROM pg_catalog.pg_class c
                      WHERE c.oid = 'public.upp_role_grants'::regclass
                        AND pg_catalog.pg_get_userbyid(c.relowner) = current_user
                        AND pg_catalog.pg_get_userbyid(c.relowner) = session_user) THEN
        v_operador := btrim(coalesce(current_setting('upp.quebra_de_vidro_operador', true), ''));
        IF char_length(v_operador) NOT BETWEEN 1 AND 180 OR v_operador ~ '[[:cntrl:]]' THEN
          RAISE EXCEPTION 'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO';
        END IF;
        NEW.responsavel := 'quebra de vidro: ' || v_operador;
      ELSE
        RAISE EXCEPTION 'RESPONSAVEL_NAO_MASTER';
      END IF;
      -- ===== fim do ramo de quebra de vidro =====
    END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos() v
                     WHERE v.pessoa_id = NEW.responsavel_pessoa_id) THEN
    RAISE EXCEPTION 'RESPONSAVEL_NAO_MASTER';
  END IF;

  -- 5. Estado da pessoa.
  SELECT g.acao INTO v_ultima FROM public.upp_role_grants g
   WHERE g.pessoa_id = NEW.pessoa_id ORDER BY g.ordem DESC LIMIT 1;

  IF NEW.acao = 'CONCEDER' AND v_ultima = 'CONCEDER' THEN
    RAISE EXCEPTION 'MASTER_JA_CONCEDIDO';
  ELSIF NEW.acao = 'REVOGAR' AND v_ultima IS DISTINCT FROM 'CONCEDER' THEN
    RAISE EXCEPTION 'MASTER_NAO_CONCEDIDO';
  ELSIF NEW.acao = 'REVOGAR' AND NOT EXISTS (
          SELECT 1 FROM public.upp_masters_vigentes_efetivos() v
           WHERE v.pessoa_id <> NEW.pessoa_id) THEN
    RAISE EXCEPTION 'ULTIMO_MASTER';
  END IF;

  RETURN NEW;
END $$;

-- TABLE: public.access_tokens
CREATE TABLE public.access_tokens (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    tipo public."TipoToken" NOT NULL,
    token_hash text NOT NULL,
    expira_em timestamp with time zone NOT NULL,
    usado_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.action_logs
CREATE TABLE public.action_logs (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    snapshot_id uuid NOT NULL,
    modo public."ModoExecucao" NOT NULL,
    conversa_id text NOT NULL,
    acao text NOT NULL,
    simulada boolean NOT NULL,
    sucesso boolean NOT NULL,
    detalhe text DEFAULT ''::text NOT NULL,
    request_id text DEFAULT ''::text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.agent_knowledge_links
CREATE TABLE public.agent_knowledge_links (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    base_id uuid NOT NULL,
    revisao_id uuid NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.agent_profiles
CREATE TABLE public.agent_profiles (
    id uuid NOT NULL,
    nome text NOT NULL,
    descricao text DEFAULT ''::text NOT NULL,
    funcao text NOT NULL,
    idioma text DEFAULT 'português do Brasil'::text NOT NULL,
    regras_protegidas jsonb NOT NULL,
    padroes jsonb NOT NULL,
    permissoes jsonb NOT NULL,
    habilidades jsonb NOT NULL,
    limites jsonb NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    todas_empresas boolean DEFAULT true NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL,
    metodo text DEFAULT ''::text NOT NULL,
    situacao_catalogo public."SituacaoCatalogo" DEFAULT 'RASCUNHO'::public."SituacaoCatalogo" NOT NULL,
    objetivos jsonb DEFAULT '[]'::jsonb NOT NULL,
    obrigatorios jsonb DEFAULT '[]'::jsonb NOT NULL,
    cards_base jsonb DEFAULT '[]'::jsonb NOT NULL
);

-- TABLE: public.agent_versions
CREATE TABLE public.agent_versions (
    id uuid NOT NULL,
    agent_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    numero integer NOT NULL,
    config jsonb NOT NULL,
    prompt_compilado text NOT NULL,
    execucao jsonb NOT NULL,
    hash text NOT NULL,
    nota text NOT NULL,
    origem text DEFAULT 'PUBLICACAO'::text NOT NULL,
    origem_versao_id uuid,
    autor_id uuid NOT NULL,
    autor_nome text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.agents
CREATE TABLE public.agents (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    nome text NOT NULL,
    status public."StatusAgente" DEFAULT 'RASCUNHO'::public."StatusAgente" NOT NULL,
    rascunho jsonb NOT NULL,
    rascunho_hash text NOT NULL,
    rascunho_atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rascunho_origem_versao_id uuid,
    teste_hash text,
    teste_em timestamp with time zone,
    versao_publicada_id uuid,
    aviso_base text,
    arquivado_em timestamp with time zone,
    criado_por_id uuid NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL,
    canal_ref text,
    canal_tipo text DEFAULT 'uppchannel'::text NOT NULL,
    webhook_id uuid,
    webhook_gerado_em timestamp with time zone
);

-- TABLE: public.audit_logs
CREATE TABLE public.audit_logs (
    id uuid NOT NULL,
    tenant_id uuid,
    autor_id uuid,
    autor_nome text DEFAULT ''::text NOT NULL,
    papel text DEFAULT ''::text NOT NULL,
    tipo text NOT NULL,
    entidade text DEFAULT ''::text NOT NULL,
    entidade_id text DEFAULT ''::text NOT NULL,
    resumo text DEFAULT ''::text NOT NULL,
    mudancas jsonb,
    request_id text DEFAULT ''::text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.conversas_encerradas
CREATE TABLE public.conversas_encerradas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    canal_tipo text NOT NULL,
    conversa_id text NOT NULL,
    motivo text NOT NULL,
    encerrada_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT conversas_encerradas_motivo_check CHECK ((motivo = ANY (ARRAY['transferido'::text, 'concluido'::text])))
);

-- TABLE: public.conversation_trace_summaries
CREATE TABLE public.conversation_trace_summaries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    conversa_id text NOT NULL,
    canal_tipo text NOT NULL,
    primeira_em timestamp with time zone NOT NULL,
    ultima_em timestamp with time zone NOT NULL,
    ultima_trace_id uuid NOT NULL,
    mensagens integer NOT NULL,
    falhas integer NOT NULL,
    tx_id xid8 NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL
)
WITH (autovacuum_vacuum_scale_factor='0.01', autovacuum_analyze_scale_factor='0.02');

-- TABLE: public.crm_card_vinculos
CREATE TABLE public.crm_card_vinculos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    conversa_id text NOT NULL,
    contato_id text,
    card_id text NOT NULL,
    painel_id text NOT NULL,
    simulado boolean DEFAULT false NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.draft_revisions
CREATE TABLE public.draft_revisions (
    id uuid NOT NULL,
    agent_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    config jsonb NOT NULL,
    motivo text NOT NULL,
    restaurada_versao_id uuid,
    autor_id uuid NOT NULL,
    autor_nome text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.empresa_rascunhos
-- Dados da empresa em edição (DEV-364): um por empresa. revisao sobe a cada gravação (quem salva por último com revisão velha é recusado).
CREATE TABLE public.empresa_rascunhos (
    tenant_id uuid NOT NULL,
    razao_social text DEFAULT ''::text NOT NULL,
    nome_fantasia text DEFAULT ''::text NOT NULL,
    cnpj text DEFAULT ''::text NOT NULL,
    setor text DEFAULT ''::text NOT NULL,
    diferenciais text DEFAULT ''::text NOT NULL,
    publico_alvo text DEFAULT ''::text NOT NULL,
    hash text NOT NULL,
    revisao integer DEFAULT 0 NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_por_id uuid,
    atualizado_por_nome text
);

-- TABLE: public.empresa_versoes
-- Versões publicadas dos dados da empresa (DEV-364), no molde de agent_versions: imutáveis (gatilho recusa UPDATE e DELETE).
-- CNPJ dentro de dados, sem índice único: pode repetir entre empresas.
CREATE TABLE public.empresa_versoes (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    numero integer NOT NULL,
    dados jsonb NOT NULL,
    hash text NOT NULL,
    nota text NOT NULL,
    autor_id uuid NOT NULL,
    autor_nome text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.entradas_usadas
CREATE TABLE public.entradas_usadas (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    nonce_hash text NOT NULL,
    expira_em timestamp with time zone NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.equipes
CREATE TABLE public.equipes (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    nome text NOT NULL,
    uppchannel_id text DEFAULT ''::text NOT NULL,
    ativa boolean DEFAULT true NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.execution_traces
CREATE TABLE public.execution_traces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    versao_id uuid NOT NULL,
    versao_numero integer NOT NULL,
    canal_tipo text NOT NULL,
    conversa_id text NOT NULL,
    mensagem_id text NOT NULL,
    request_id text DEFAULT ''::text NOT NULL,
    categoria text NOT NULL,
    status text,
    codigo_falha text,
    encerramento text,
    qtd_ferramentas integer DEFAULT 0 NOT NULL,
    qtd_fontes integer DEFAULT 0 NOT NULL,
    tokens_entrada integer DEFAULT 0 NOT NULL,
    tokens_saida integer DEFAULT 0 NOT NULL,
    duracao_ms integer DEFAULT 0 NOT NULL,
    conteudo_cifrado text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tx_id xid8 DEFAULT pg_current_xact_id() NOT NULL,
    CONSTRAINT execution_traces_categoria_check CHECK ((categoria = ANY (ARRAY['respondido'::text, 'encerrado'::text, 'falha'::text, 'acao_nao_confirmada'::text, 'execucao_interrompida'::text, 'fora_horario'::text, 'nao_textual'::text]))),
    CONSTRAINT execution_traces_status_check CHECK (((status IS NULL) OR (status = ANY (ARRAY['ok'::text, 'falha'::text]))))
);

-- TABLE: public.failed_messages
CREATE TABLE public.failed_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid NOT NULL,
    canal_tipo text NOT NULL,
    conversa_id text NOT NULL,
    mensagem_id text NOT NULL,
    versao_id uuid NOT NULL,
    codigo_falha text NOT NULL,
    payload_cifrado text,
    status text DEFAULT 'PENDENTE'::text NOT NULL,
    tentativas_reprocesso integer DEFAULT 0 NOT NULL,
    reprocessado_em timestamp with time zone,
    reprocessado_por uuid,
    expira_em timestamp with time zone NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT failed_messages_status_check CHECK ((status = ANY (ARRAY['PENDENTE'::text, 'REPROCESSANDO'::text, 'REPROCESSADA'::text, 'DESCARTADA'::text, 'EXPIRADA'::text]))),
    CONSTRAINT failed_messages_tentativas_check CHECK ((tentativas_reprocesso >= 0)),
    CONSTRAINT failed_messages_texto_so_pendente CHECK (((payload_cifrado IS NULL) OR (status = 'PENDENTE'::text)))
);

-- TABLE: public.jobs
CREATE TABLE public.jobs (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    tipo text NOT NULL,
    payload jsonb NOT NULL,
    status public."StatusJob" DEFAULT 'PENDENTE'::public."StatusJob" NOT NULL,
    prioridade integer DEFAULT 5 NOT NULL,
    tentativas integer DEFAULT 0 NOT NULL,
    executar_apos timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    chave_idempotencia text,
    erro text,
    bloqueado_ate timestamp with time zone,
    concluido_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    campos_sensiveis text[] DEFAULT ARRAY[]::text[] NOT NULL,
    agente_id uuid
);

-- TABLE: public.knowledge_bases
CREATE TABLE public.knowledge_bases (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    nome text NOT NULL,
    descricao text DEFAULT ''::text NOT NULL,
    tipo text DEFAULT 'MISTA'::text NOT NULL,
    revisao_atual_id uuid,
    arquivada_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL
);

-- TABLE: public.knowledge_chunks
CREATE TABLE public.knowledge_chunks (
    id uuid NOT NULL,
    item_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    ordem integer NOT NULL,
    texto text NOT NULL,
    embedding public.vector(1536)
);

-- TABLE: public.knowledge_items
CREATE TABLE public.knowledge_items (
    id uuid NOT NULL,
    base_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    item_logico_id uuid NOT NULL,
    tipo public."TipoItem" NOT NULL,
    titulo text NOT NULL,
    origem text DEFAULT ''::text NOT NULL,
    pergunta text DEFAULT ''::text NOT NULL,
    resposta text DEFAULT ''::text NOT NULL,
    conteudo text DEFAULT ''::text NOT NULL,
    status public."StatusItem" DEFAULT 'PROCESSANDO'::public."StatusItem" NOT NULL,
    erro text,
    tamanho_bytes integer DEFAULT 0 NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    card_id text
);

-- TABLE: public.knowledge_revision_items
CREATE TABLE public.knowledge_revision_items (
    revisao_id uuid NOT NULL,
    item_id uuid NOT NULL,
    tenant_id uuid NOT NULL
);

-- TABLE: public.knowledge_revisions
CREATE TABLE public.knowledge_revisions (
    id uuid NOT NULL,
    base_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    numero integer NOT NULL,
    modelo_embedding text NOT NULL,
    resumo text DEFAULT ''::text NOT NULL,
    autor_id uuid NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    autor_nome text
);

-- TABLE: public.profile_tenants
CREATE TABLE public.profile_tenants (
    profile_id uuid NOT NULL,
    tenant_id uuid NOT NULL
);

-- TABLE: public.providers
CREATE TABLE public.providers (
    id uuid NOT NULL,
    nome text NOT NULL,
    tipo text NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    credencial_cifrada text,
    credencial_final text,
    modelos jsonb NOT NULL,
    url_precos text DEFAULT ''::text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL,
    tenant_id uuid
);

-- TABLE: public.settings
CREATE TABLE public.settings (
    chave text NOT NULL,
    valor jsonb NOT NULL,
    atualizado_em timestamp with time zone NOT NULL
);

-- TABLE: public.skills
CREATE TABLE public.skills (
    chave text NOT NULL,
    nome text NOT NULL,
    descricao text NOT NULL,
    tipo text NOT NULL,
    fase integer NOT NULL,
    implementada boolean DEFAULT false NOT NULL,
    habilitada boolean DEFAULT true NOT NULL,
    ordem integer DEFAULT 0 NOT NULL,
    atualizado_em timestamp with time zone NOT NULL
);

-- TABLE: public.tenant_skills
CREATE TABLE public.tenant_skills (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    skill_chave text NOT NULL,
    habilitada boolean DEFAULT true NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.tenants
CREATE TABLE public.tenants (
    id uuid NOT NULL,
    company text NOT NULL,
    nome text NOT NULL,
    master boolean DEFAULT false NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    acesso_habilitado boolean DEFAULT false NOT NULL,
    produtos text DEFAULT ''::text NOT NULL,
    uppchannel_token_cifrado text,
    uppchannel_token_final text,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL,
    sessoes_validas_desde timestamp with time zone DEFAULT '1970-01-01 00:00:00+00'::timestamp with time zone NOT NULL
);

-- TABLE: public.test_messages
CREATE TABLE public.test_messages (
    id uuid NOT NULL,
    seq bigint NOT NULL,
    tenant_id uuid NOT NULL,
    sessao_id uuid NOT NULL,
    papel text NOT NULL,
    texto text NOT NULL,
    status text,
    acoes jsonb,
    fontes jsonb,
    detalhes jsonb,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT test_messages_papel_check CHECK ((papel = ANY (ARRAY['usuario'::text, 'agente'::text, 'sistema'::text])))
);

-- SEQUENCE: public.test_messages_seq_seq
CREATE SEQUENCE public.test_messages_seq_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- SEQUENCE OWNED BY: public.test_messages_seq_seq
ALTER SEQUENCE public.test_messages_seq_seq OWNED BY public.test_messages.seq;

-- TABLE: public.test_sessions
CREATE TABLE public.test_sessions (
    id uuid NOT NULL,
    agent_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    snapshot_id uuid,
    user_id uuid NOT NULL,
    horario_simulado timestamp with time zone,
    contato_nome text DEFAULT 'Contato de teste'::text NOT NULL,
    contato_telefone text DEFAULT '+55 11 90000-0000'::text NOT NULL,
    encerrada_em timestamp with time zone,
    iniciada_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.test_snapshots
CREATE TABLE public.test_snapshots (
    id uuid NOT NULL,
    agent_id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    hash text NOT NULL,
    config jsonb NOT NULL,
    prompt_compilado text NOT NULL,
    execucao jsonb NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.token_audits
CREATE TABLE public.token_audits (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    agent_id uuid,
    snapshot_id uuid,
    modo public."ModoExecucao" NOT NULL,
    modelo text NOT NULL,
    tokens_entrada integer NOT NULL,
    tokens_saida integer NOT NULL,
    chamadas_modelo integer NOT NULL,
    duracao_ms integer NOT NULL,
    status text NOT NULL,
    codigo_falha text,
    demonstracao boolean DEFAULT false NOT NULL,
    request_id text DEFAULT ''::text NOT NULL,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tokens_entrada_cache integer DEFAULT 0 NOT NULL,
    origem text DEFAULT 'agente'::text NOT NULL,
    base_id uuid,
    CONSTRAINT token_audits_agente_da_origem_check CHECK (((origem <> 'agente'::text) OR ((agent_id IS NOT NULL) AND (snapshot_id IS NOT NULL)))),
    CONSTRAINT token_audits_origem_check CHECK ((origem = ANY (ARRAY['agente'::text, 'teste_base'::text])))
);

-- TABLE: public.upp_role_grants
CREATE TABLE public.upp_role_grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ordem bigint NOT NULL,
    pessoa_id text NOT NULL,
    pessoa_rotulo text,
    acao text NOT NULL,
    papel text NOT NULL,
    responsavel_id uuid,
    responsavel_pessoa_id text,
    responsavel text NOT NULL,
    motivo text NOT NULL,
    criado_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT upp_role_grants_acao_ck CHECK ((acao = ANY (ARRAY['CONCEDER'::text, 'REVOGAR'::text]))),
    CONSTRAINT upp_role_grants_motivo_ck CHECK (char_length(motivo) BETWEEN 3 AND 500 AND motivo !~ '[[:cntrl:]]'),
    CONSTRAINT upp_role_grants_papel_ck CHECK ((papel = 'MASTER'::text)),
    CONSTRAINT upp_role_grants_pessoa_id_ck CHECK ((pessoa_id ~ '^[!-{}~]{1,64}$'::text)),
    CONSTRAINT upp_role_grants_pessoa_rotulo_ck CHECK (pessoa_rotulo IS NULL OR (char_length(pessoa_rotulo) BETWEEN 1 AND 80 AND pessoa_rotulo !~ '[[:cntrl:]]')),
    CONSTRAINT upp_role_grants_responsavel_ck CHECK (char_length(responsavel) BETWEEN 3 AND 200 AND responsavel !~ '[[:cntrl:]]'),
    CONSTRAINT upp_role_grants_responsavel_pessoa_id_ck CHECK (((responsavel_pessoa_id IS NULL) OR (responsavel_pessoa_id ~ '^[!-{}~]{1,64}$'::text))),
    CONSTRAINT upp_role_grants_rotulo_na_concessao CHECK (((acao <> 'CONCEDER'::text) OR (pessoa_rotulo IS NOT NULL)))
);

-- SEQUENCE: public.upp_role_grants_ordem_seq
CREATE SEQUENCE public.upp_role_grants_ordem_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- SEQUENCE OWNED BY: public.upp_role_grants_ordem_seq
ALTER SEQUENCE public.upp_role_grants_ordem_seq OWNED BY public.upp_role_grants.ordem;

-- TABLE: public.users
CREATE TABLE public.users (
    id uuid NOT NULL,
    tenant_id uuid NOT NULL,
    email text NOT NULL,
    nome text NOT NULL,
    senha_hash text,
    papel public."Papel" NOT NULL,
    status public."StatusUsuario" DEFAULT 'CONVIDADO'::public."StatusUsuario" NOT NULL,
    ultimo_login timestamp with time zone,
    criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    atualizado_em timestamp with time zone NOT NULL,
    sessoes_validas_desde timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- TABLE: public.vision_usages
CREATE TABLE public.vision_usages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    base_id uuid NOT NULL,
    item_id uuid NOT NULL,
    modelo text NOT NULL,
    midia text NOT NULL,
    tokens_entrada integer NOT NULL,
    tokens_saida integer NOT NULL,
    duracao_ms integer NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL
);

-- DEFAULT: public.test_messages seq
ALTER TABLE ONLY public.test_messages ALTER COLUMN seq SET DEFAULT nextval('public.test_messages_seq_seq'::regclass);

-- DEFAULT: public.upp_role_grants ordem
ALTER TABLE ONLY public.upp_role_grants ALTER COLUMN ordem SET DEFAULT nextval('public.upp_role_grants_ordem_seq'::regclass);

-- CONSTRAINT: public.access_tokens access_tokens_pkey
ALTER TABLE ONLY public.access_tokens
    ADD CONSTRAINT access_tokens_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.action_logs action_logs_pkey
ALTER TABLE ONLY public.action_logs
    ADD CONSTRAINT action_logs_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.agent_knowledge_links agent_knowledge_links_pkey
ALTER TABLE ONLY public.agent_knowledge_links
    ADD CONSTRAINT agent_knowledge_links_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.agent_profiles agent_profiles_pkey
ALTER TABLE ONLY public.agent_profiles
    ADD CONSTRAINT agent_profiles_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.agent_versions agent_versions_pkey
ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.agents agents_pkey
ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.audit_logs audit_logs_pkey
ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.conversas_encerradas conversas_encerradas_pkey
ALTER TABLE ONLY public.conversas_encerradas
    ADD CONSTRAINT conversas_encerradas_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.conversation_trace_summaries conversation_trace_summaries_pkey
ALTER TABLE ONLY public.conversation_trace_summaries
    ADD CONSTRAINT conversation_trace_summaries_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.crm_card_vinculos crm_card_vinculos_pkey
ALTER TABLE ONLY public.crm_card_vinculos
    ADD CONSTRAINT crm_card_vinculos_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.draft_revisions draft_revisions_pkey
ALTER TABLE ONLY public.draft_revisions
    ADD CONSTRAINT draft_revisions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.empresa_rascunhos empresa_rascunhos_pkey
ALTER TABLE ONLY public.empresa_rascunhos
    ADD CONSTRAINT empresa_rascunhos_pkey PRIMARY KEY (tenant_id);

-- CONSTRAINT: public.empresa_versoes empresa_versoes_pkey
ALTER TABLE ONLY public.empresa_versoes
    ADD CONSTRAINT empresa_versoes_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.entradas_usadas entradas_usadas_pkey
ALTER TABLE ONLY public.entradas_usadas
    ADD CONSTRAINT entradas_usadas_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.equipes equipes_pkey
ALTER TABLE ONLY public.equipes
    ADD CONSTRAINT equipes_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.execution_traces execution_traces_pkey
ALTER TABLE ONLY public.execution_traces
    ADD CONSTRAINT execution_traces_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.failed_messages failed_messages_pkey
ALTER TABLE ONLY public.failed_messages
    ADD CONSTRAINT failed_messages_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.jobs jobs_pkey
ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.knowledge_bases knowledge_bases_pkey
ALTER TABLE ONLY public.knowledge_bases
    ADD CONSTRAINT knowledge_bases_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.knowledge_chunks knowledge_chunks_pkey
ALTER TABLE ONLY public.knowledge_chunks
    ADD CONSTRAINT knowledge_chunks_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.knowledge_items knowledge_items_pkey
ALTER TABLE ONLY public.knowledge_items
    ADD CONSTRAINT knowledge_items_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.knowledge_revision_items knowledge_revision_items_pkey
ALTER TABLE ONLY public.knowledge_revision_items
    ADD CONSTRAINT knowledge_revision_items_pkey PRIMARY KEY (revisao_id, item_id);

-- CONSTRAINT: public.knowledge_revisions knowledge_revisions_pkey
ALTER TABLE ONLY public.knowledge_revisions
    ADD CONSTRAINT knowledge_revisions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.profile_tenants profile_tenants_pkey
ALTER TABLE ONLY public.profile_tenants
    ADD CONSTRAINT profile_tenants_pkey PRIMARY KEY (profile_id, tenant_id);

-- CONSTRAINT: public.providers providers_pkey
ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.settings settings_pkey
ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (chave);

-- CONSTRAINT: public.skills skills_pkey
ALTER TABLE ONLY public.skills
    ADD CONSTRAINT skills_pkey PRIMARY KEY (chave);

-- CONSTRAINT: public.tenant_skills tenant_skills_pkey
ALTER TABLE ONLY public.tenant_skills
    ADD CONSTRAINT tenant_skills_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.tenants tenants_pkey
ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.test_messages test_messages_pkey
ALTER TABLE ONLY public.test_messages
    ADD CONSTRAINT test_messages_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.test_sessions test_sessions_pkey
ALTER TABLE ONLY public.test_sessions
    ADD CONSTRAINT test_sessions_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.test_snapshots test_snapshots_pkey
ALTER TABLE ONLY public.test_snapshots
    ADD CONSTRAINT test_snapshots_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.token_audits token_audits_pkey
ALTER TABLE ONLY public.token_audits
    ADD CONSTRAINT token_audits_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.upp_role_grants upp_role_grants_ordem_key
ALTER TABLE ONLY public.upp_role_grants
    ADD CONSTRAINT upp_role_grants_ordem_key UNIQUE (ordem);

-- CONSTRAINT: public.upp_role_grants upp_role_grants_pkey
ALTER TABLE ONLY public.upp_role_grants
    ADD CONSTRAINT upp_role_grants_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.users users_pkey
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

-- CONSTRAINT: public.vision_usages vision_usages_pkey
ALTER TABLE ONLY public.vision_usages
    ADD CONSTRAINT vision_usages_pkey PRIMARY KEY (id);

-- INDEX: public.access_tokens_token_hash_key
CREATE UNIQUE INDEX access_tokens_token_hash_key ON public.access_tokens USING btree (token_hash);

-- INDEX: public.action_logs_criado_em_idx
CREATE INDEX action_logs_criado_em_idx ON public.action_logs USING btree (criado_em);

-- INDEX: public.action_logs_idempotencia
CREATE UNIQUE INDEX action_logs_idempotencia ON public.action_logs USING btree (tenant_id, snapshot_id, conversa_id, acao, request_id) WHERE (acao = ANY (ARRAY['transferir_atendimento'::text, 'concluir_atendimento'::text, 'atualizar_contato'::text, 'criar_card_crm'::text, 'alterar_card_crm'::text, 'anotar_card'::text, 'marcar_resultado_card'::text]));

-- INDEX: public.action_logs_tenant_id_criado_em_idx
CREATE INDEX action_logs_tenant_id_criado_em_idx ON public.action_logs USING btree (tenant_id, criado_em);

-- INDEX: public.agent_knowledge_links_agent_id_base_id_key
CREATE UNIQUE INDEX agent_knowledge_links_agent_id_base_id_key ON public.agent_knowledge_links USING btree (agent_id, base_id);

-- INDEX: public.agent_knowledge_links_base_id_idx
CREATE INDEX agent_knowledge_links_base_id_idx ON public.agent_knowledge_links USING btree (base_id);

-- INDEX: public.agent_knowledge_links_tenant_id_idx
CREATE INDEX agent_knowledge_links_tenant_id_idx ON public.agent_knowledge_links USING btree (tenant_id);

-- INDEX: public.agent_versions_agent_id_numero_key
CREATE UNIQUE INDEX agent_versions_agent_id_numero_key ON public.agent_versions USING btree (agent_id, numero);

-- INDEX: public.agent_versions_tenant_id_idx
CREATE INDEX agent_versions_tenant_id_idx ON public.agent_versions USING btree (tenant_id);

-- INDEX: public.agents_canal_unico
CREATE UNIQUE INDEX agents_canal_unico ON public.agents USING btree (tenant_id, canal_tipo, canal_ref) WHERE ((arquivado_em IS NULL) AND (canal_ref IS NOT NULL));

-- INDEX: public.agents_tenant_id_status_idx
CREATE INDEX agents_tenant_id_status_idx ON public.agents USING btree (tenant_id, status);

-- INDEX: public.agents_versao_publicada_id_key
CREATE UNIQUE INDEX agents_versao_publicada_id_key ON public.agents USING btree (versao_publicada_id);

-- INDEX: public.agents_webhook_id_key
CREATE UNIQUE INDEX agents_webhook_id_key ON public.agents USING btree (webhook_id);

-- INDEX: public.audit_logs_criado_em_idx
CREATE INDEX audit_logs_criado_em_idx ON public.audit_logs USING btree (criado_em);

-- INDEX: public.audit_logs_tenant_id_criado_em_idx
CREATE INDEX audit_logs_tenant_id_criado_em_idx ON public.audit_logs USING btree (tenant_id, criado_em);

-- INDEX: public.audit_logs_tipo_criado_em_idx
CREATE INDEX audit_logs_tipo_criado_em_idx ON public.audit_logs USING btree (tipo, criado_em);

-- INDEX: public.conversas_encerradas_conversa_key
CREATE UNIQUE INDEX conversas_encerradas_conversa_key ON public.conversas_encerradas USING btree (tenant_id, agent_id, canal_tipo, conversa_id);

-- INDEX: public.conversas_encerradas_encerrada_em_idx
CREATE INDEX conversas_encerradas_encerrada_em_idx ON public.conversas_encerradas USING btree (encerrada_em);

-- INDEX: public.conversation_trace_summaries_conversa_key
CREATE UNIQUE INDEX conversation_trace_summaries_conversa_key ON public.conversation_trace_summaries USING btree (tenant_id, agent_id, conversa_id, canal_tipo);

-- INDEX: public.conversation_trace_summaries_falhas_idx
CREATE INDEX conversation_trace_summaries_falhas_idx ON public.conversation_trace_summaries USING btree (tenant_id, agent_id, ultima_em DESC, conversa_id DESC, canal_tipo DESC) WHERE (falhas > 0);

-- INDEX: public.conversation_trace_summaries_lista_idx
CREATE INDEX conversation_trace_summaries_lista_idx ON public.conversation_trace_summaries USING btree (tenant_id, agent_id, ultima_em DESC, conversa_id DESC, canal_tipo DESC);

-- INDEX: public.conversation_trace_summaries_tx_idx
CREATE INDEX conversation_trace_summaries_tx_idx ON public.conversation_trace_summaries USING btree (tenant_id, agent_id, tx_id);

-- INDEX: public.crm_card_vinculos_conversa_key
CREATE UNIQUE INDEX crm_card_vinculos_conversa_key ON public.crm_card_vinculos USING btree (tenant_id, agent_id, conversa_id, simulado);

-- INDEX: public.draft_revisions_agent_id_idx
CREATE INDEX draft_revisions_agent_id_idx ON public.draft_revisions USING btree (agent_id);

-- INDEX: public.empresa_versoes_tenant_id_numero_key
CREATE UNIQUE INDEX empresa_versoes_tenant_id_numero_key ON public.empresa_versoes USING btree (tenant_id, numero);

-- INDEX: public.entradas_usadas_expira_em_idx
CREATE INDEX entradas_usadas_expira_em_idx ON public.entradas_usadas USING btree (expira_em);

-- INDEX: public.entradas_usadas_nonce_hash_key
CREATE UNIQUE INDEX entradas_usadas_nonce_hash_key ON public.entradas_usadas USING btree (nonce_hash);

-- INDEX: public.equipes_tenant_id_idx
CREATE INDEX equipes_tenant_id_idx ON public.equipes USING btree (tenant_id);

-- INDEX: public.execution_traces_agente_idx
CREATE INDEX execution_traces_agente_idx ON public.execution_traces USING btree (tenant_id, agent_id, criado_em DESC);

-- INDEX: public.execution_traces_conversa_idx
CREATE INDEX execution_traces_conversa_idx ON public.execution_traces USING btree (tenant_id, agent_id, conversa_id, criado_em);

-- INDEX: public.execution_traces_criado_em_idx
CREATE INDEX execution_traces_criado_em_idx ON public.execution_traces USING btree (criado_em);

-- INDEX: public.execution_traces_mensagem_key
CREATE UNIQUE INDEX execution_traces_mensagem_key ON public.execution_traces USING btree (tenant_id, agent_id, canal_tipo, mensagem_id, request_id);

-- INDEX: public.failed_messages_expira_idx
CREATE INDEX failed_messages_expira_idx ON public.failed_messages USING btree (expira_em) WHERE (payload_cifrado IS NOT NULL);

-- INDEX: public.failed_messages_lista_idx
CREATE INDEX failed_messages_lista_idx ON public.failed_messages USING btree (tenant_id, criado_em DESC, id DESC);

-- INDEX: public.failed_messages_mensagem_key
CREATE UNIQUE INDEX failed_messages_mensagem_key ON public.failed_messages USING btree (tenant_id, agent_id, canal_tipo, mensagem_id);

-- INDEX: public.jobs_agente_fila_idx
CREATE INDEX jobs_agente_fila_idx ON public.jobs USING btree (tenant_id, agente_id) WHERE ((agente_id IS NOT NULL) AND (status = ANY (ARRAY['PENDENTE'::public."StatusJob", 'EXECUTANDO'::public."StatusJob"])));

-- INDEX: public.jobs_status_executar_apos_prioridade_idx
CREATE INDEX jobs_status_executar_apos_prioridade_idx ON public.jobs USING btree (status, executar_apos, prioridade);

-- INDEX: public.jobs_tenant_id_chave_idempotencia_key
CREATE UNIQUE INDEX jobs_tenant_id_chave_idempotencia_key ON public.jobs USING btree (tenant_id, chave_idempotencia);

-- INDEX: public.jobs_tenant_id_idx
CREATE INDEX jobs_tenant_id_idx ON public.jobs USING btree (tenant_id);

-- INDEX: public.knowledge_bases_tenant_id_idx
CREATE INDEX knowledge_bases_tenant_id_idx ON public.knowledge_bases USING btree (tenant_id);

-- INDEX: public.knowledge_chunks_embedding_idx
CREATE INDEX knowledge_chunks_embedding_idx ON public.knowledge_chunks USING hnsw (embedding public.vector_cosine_ops);

-- INDEX: public.knowledge_chunks_item_id_idx
CREATE INDEX knowledge_chunks_item_id_idx ON public.knowledge_chunks USING btree (item_id);

-- INDEX: public.knowledge_chunks_item_id_ordem_key
CREATE UNIQUE INDEX knowledge_chunks_item_id_ordem_key ON public.knowledge_chunks USING btree (item_id, ordem);

-- INDEX: public.knowledge_chunks_tenant_id_idx
CREATE INDEX knowledge_chunks_tenant_id_idx ON public.knowledge_chunks USING btree (tenant_id);

-- INDEX: public.knowledge_items_base_id_idx
CREATE INDEX knowledge_items_base_id_idx ON public.knowledge_items USING btree (base_id);

-- INDEX: public.knowledge_items_tenant_id_idx
CREATE INDEX knowledge_items_tenant_id_idx ON public.knowledge_items USING btree (tenant_id);

-- INDEX: public.knowledge_revision_items_item_id_idx
CREATE INDEX knowledge_revision_items_item_id_idx ON public.knowledge_revision_items USING btree (item_id);

-- INDEX: public.knowledge_revisions_base_id_numero_key
CREATE UNIQUE INDEX knowledge_revisions_base_id_numero_key ON public.knowledge_revisions USING btree (base_id, numero);

-- INDEX: public.knowledge_revisions_tenant_id_idx
CREATE INDEX knowledge_revisions_tenant_id_idx ON public.knowledge_revisions USING btree (tenant_id);

-- INDEX: public.providers_tenant_id_idx
CREATE INDEX providers_tenant_id_idx ON public.providers USING btree (tenant_id);

-- INDEX: public.tenant_skills_tenant_id_skill_chave_key
CREATE UNIQUE INDEX tenant_skills_tenant_id_skill_chave_key ON public.tenant_skills USING btree (tenant_id, skill_chave);

-- INDEX: public.tenants_company_key
CREATE UNIQUE INDEX tenants_company_key ON public.tenants USING btree (company);

-- INDEX: public.tenants_um_master
CREATE UNIQUE INDEX tenants_um_master ON public.tenants USING btree (master) WHERE master;

-- INDEX: public.test_messages_criado_em_idx
CREATE INDEX test_messages_criado_em_idx ON public.test_messages USING btree (criado_em);

-- INDEX: public.test_messages_sessao_id_seq_idx
CREATE INDEX test_messages_sessao_id_seq_idx ON public.test_messages USING btree (sessao_id, seq);

-- INDEX: public.test_messages_tenant_id_idx
CREATE INDEX test_messages_tenant_id_idx ON public.test_messages USING btree (tenant_id);

-- INDEX: public.test_sessions_agent_id_user_id_idx
CREATE INDEX test_sessions_agent_id_user_id_idx ON public.test_sessions USING btree (agent_id, user_id);

-- INDEX: public.test_snapshots_agent_id_hash_key
CREATE UNIQUE INDEX test_snapshots_agent_id_hash_key ON public.test_snapshots USING btree (agent_id, hash);

-- INDEX: public.test_snapshots_tenant_id_idx
CREATE INDEX test_snapshots_tenant_id_idx ON public.test_snapshots USING btree (tenant_id);

-- INDEX: public.token_audits_criado_em_idx
CREATE INDEX token_audits_criado_em_idx ON public.token_audits USING btree (criado_em);

-- INDEX: public.token_audits_tenant_id_criado_em_idx
CREATE INDEX token_audits_tenant_id_criado_em_idx ON public.token_audits USING btree (tenant_id, criado_em);

-- INDEX: public.upp_role_grants_pessoa_ordem
CREATE INDEX upp_role_grants_pessoa_ordem ON public.upp_role_grants USING btree (pessoa_id, ordem DESC);

-- INDEX: public.users_email_key
CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email);

-- INDEX: public.users_tenant_id_idx
CREATE INDEX users_tenant_id_idx ON public.users USING btree (tenant_id);

-- INDEX: public.vision_usages_criado_em_idx
CREATE INDEX vision_usages_criado_em_idx ON public.vision_usages USING btree (criado_em);

-- INDEX: public.vision_usages_tenant_id_criado_em_idx
CREATE INDEX vision_usages_tenant_id_criado_em_idx ON public.vision_usages USING btree (tenant_id, criado_em);

-- TRIGGER: public.action_logs action_logs_imutavel
CREATE TRIGGER action_logs_imutavel BEFORE DELETE OR UPDATE ON public.action_logs FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.action_logs action_logs_sem_truncate
CREATE TRIGGER action_logs_sem_truncate BEFORE TRUNCATE ON public.action_logs FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.agent_versions agent_versions_imutavel
CREATE TRIGGER agent_versions_imutavel BEFORE DELETE OR UPDATE ON public.agent_versions FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.agent_versions agent_versions_sem_truncate
CREATE TRIGGER agent_versions_sem_truncate BEFORE TRUNCATE ON public.agent_versions FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.audit_logs audit_logs_imutavel
CREATE TRIGGER audit_logs_imutavel BEFORE DELETE OR UPDATE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.audit_logs audit_logs_sem_truncate
CREATE TRIGGER audit_logs_sem_truncate BEFORE TRUNCATE ON public.audit_logs FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.draft_revisions draft_revisions_imutavel
CREATE TRIGGER draft_revisions_imutavel BEFORE DELETE OR UPDATE ON public.draft_revisions FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.draft_revisions draft_revisions_sem_truncate
CREATE TRIGGER draft_revisions_sem_truncate BEFORE TRUNCATE ON public.draft_revisions FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.empresa_versoes empresa_versoes_imutavel
CREATE TRIGGER empresa_versoes_imutavel BEFORE DELETE OR UPDATE ON public.empresa_versoes FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.empresa_versoes empresa_versoes_sem_truncate
CREATE TRIGGER empresa_versoes_sem_truncate BEFORE TRUNCATE ON public.empresa_versoes FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.execution_traces execution_traces_imutavel
CREATE TRIGGER execution_traces_imutavel BEFORE DELETE OR UPDATE ON public.execution_traces FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.execution_traces execution_traces_resumo_expurgo
CREATE TRIGGER execution_traces_resumo_expurgo AFTER DELETE ON public.execution_traces REFERENCING OLD TABLE AS apagadas FOR EACH STATEMENT EXECUTE FUNCTION public.execution_traces_resumo_expurgo();

-- TRIGGER: public.execution_traces execution_traces_resumo_inserir
CREATE TRIGGER execution_traces_resumo_inserir AFTER INSERT ON public.execution_traces FOR EACH ROW EXECUTE FUNCTION public.execution_traces_resumo_inserir();

-- TRIGGER: public.execution_traces execution_traces_sem_truncate
CREATE TRIGGER execution_traces_sem_truncate BEFORE TRUNCATE ON public.execution_traces FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.execution_traces execution_traces_tx_id
CREATE TRIGGER execution_traces_tx_id BEFORE INSERT ON public.execution_traces FOR EACH ROW EXECUTE FUNCTION public.execution_traces_definir_tx_id();

-- TRIGGER: public.knowledge_revision_items knowledge_revision_items_imutavel
CREATE TRIGGER knowledge_revision_items_imutavel BEFORE DELETE OR UPDATE ON public.knowledge_revision_items FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.knowledge_revision_items knowledge_revision_items_sem_truncate
CREATE TRIGGER knowledge_revision_items_sem_truncate BEFORE TRUNCATE ON public.knowledge_revision_items FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.knowledge_revisions knowledge_revisions_imutavel
CREATE TRIGGER knowledge_revisions_imutavel BEFORE DELETE OR UPDATE ON public.knowledge_revisions FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.knowledge_revisions knowledge_revisions_sem_truncate
CREATE TRIGGER knowledge_revisions_sem_truncate BEFORE TRUNCATE ON public.knowledge_revisions FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.test_messages test_messages_imutavel
CREATE TRIGGER test_messages_imutavel BEFORE DELETE OR UPDATE ON public.test_messages FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.test_messages test_messages_sem_truncate
CREATE TRIGGER test_messages_sem_truncate BEFORE TRUNCATE ON public.test_messages FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.test_snapshots test_snapshots_imutavel
CREATE TRIGGER test_snapshots_imutavel BEFORE DELETE OR UPDATE ON public.test_snapshots FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.test_snapshots test_snapshots_sem_truncate
CREATE TRIGGER test_snapshots_sem_truncate BEFORE TRUNCATE ON public.test_snapshots FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.token_audits token_audits_imutavel
CREATE TRIGGER token_audits_imutavel BEFORE DELETE OR UPDATE ON public.token_audits FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.token_audits token_audits_sem_truncate
CREATE TRIGGER token_audits_sem_truncate BEFORE TRUNCATE ON public.token_audits FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.upp_role_grants upp_role_grants_conferir
CREATE TRIGGER upp_role_grants_conferir BEFORE INSERT ON public.upp_role_grants FOR EACH ROW EXECUTE FUNCTION public.upp_role_grants_conferir();

-- TRIGGER: public.upp_role_grants upp_role_grants_imutavel
CREATE TRIGGER upp_role_grants_imutavel BEFORE DELETE OR UPDATE ON public.upp_role_grants FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.upp_role_grants upp_role_grants_sem_truncate
CREATE TRIGGER upp_role_grants_sem_truncate BEFORE TRUNCATE ON public.upp_role_grants FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- TRIGGER: public.vision_usages vision_usages_imutavel
CREATE TRIGGER vision_usages_imutavel BEFORE DELETE OR UPDATE ON public.vision_usages FOR EACH ROW EXECUTE FUNCTION public.recusar_alteracao_exceto_expurgo();

-- TRIGGER: public.vision_usages vision_usages_sem_truncate
CREATE TRIGGER vision_usages_sem_truncate BEFORE TRUNCATE ON public.vision_usages FOR EACH STATEMENT EXECUTE FUNCTION public.recusar_alteracao();

-- FK CONSTRAINT: public.access_tokens access_tokens_user_id_fkey
ALTER TABLE ONLY public.access_tokens
    ADD CONSTRAINT access_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agent_knowledge_links agent_knowledge_links_agent_id_fkey
ALTER TABLE ONLY public.agent_knowledge_links
    ADD CONSTRAINT agent_knowledge_links_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agent_knowledge_links agent_knowledge_links_base_id_fkey
ALTER TABLE ONLY public.agent_knowledge_links
    ADD CONSTRAINT agent_knowledge_links_base_id_fkey FOREIGN KEY (base_id) REFERENCES public.knowledge_bases(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agent_knowledge_links agent_knowledge_links_revisao_id_fkey
ALTER TABLE ONLY public.agent_knowledge_links
    ADD CONSTRAINT agent_knowledge_links_revisao_id_fkey FOREIGN KEY (revisao_id) REFERENCES public.knowledge_revisions(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agent_versions agent_versions_agent_id_fkey
ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agents agents_profile_id_fkey
ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.agent_profiles(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agents agents_tenant_id_fkey
ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.agents agents_versao_publicada_id_fkey
ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_versao_publicada_id_fkey FOREIGN KEY (versao_publicada_id) REFERENCES public.agent_versions(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- FK CONSTRAINT: public.conversas_encerradas conversas_encerradas_tenant_id_fkey
ALTER TABLE ONLY public.conversas_encerradas
    ADD CONSTRAINT conversas_encerradas_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.conversation_trace_summaries conversation_trace_summaries_tenant_id_fkey
ALTER TABLE ONLY public.conversation_trace_summaries
    ADD CONSTRAINT conversation_trace_summaries_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.crm_card_vinculos crm_card_vinculos_tenant_id_fkey
ALTER TABLE ONLY public.crm_card_vinculos
    ADD CONSTRAINT crm_card_vinculos_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.empresa_rascunhos empresa_rascunhos_tenant_id_fkey
ALTER TABLE ONLY public.empresa_rascunhos
    ADD CONSTRAINT empresa_rascunhos_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.empresa_versoes empresa_versoes_tenant_id_fkey
ALTER TABLE ONLY public.empresa_versoes
    ADD CONSTRAINT empresa_versoes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.equipes equipes_tenant_id_fkey
ALTER TABLE ONLY public.equipes
    ADD CONSTRAINT equipes_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.execution_traces execution_traces_tenant_id_fkey
ALTER TABLE ONLY public.execution_traces
    ADD CONSTRAINT execution_traces_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.failed_messages failed_messages_tenant_id_fkey
ALTER TABLE ONLY public.failed_messages
    ADD CONSTRAINT failed_messages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.jobs jobs_tenant_id_fkey
ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_bases knowledge_bases_tenant_id_fkey
ALTER TABLE ONLY public.knowledge_bases
    ADD CONSTRAINT knowledge_bases_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_chunks knowledge_chunks_item_id_fkey
ALTER TABLE ONLY public.knowledge_chunks
    ADD CONSTRAINT knowledge_chunks_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.knowledge_items(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_items knowledge_items_base_id_fkey
ALTER TABLE ONLY public.knowledge_items
    ADD CONSTRAINT knowledge_items_base_id_fkey FOREIGN KEY (base_id) REFERENCES public.knowledge_bases(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_revision_items knowledge_revision_items_item_id_fkey
ALTER TABLE ONLY public.knowledge_revision_items
    ADD CONSTRAINT knowledge_revision_items_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.knowledge_items(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_revision_items knowledge_revision_items_revisao_id_fkey
ALTER TABLE ONLY public.knowledge_revision_items
    ADD CONSTRAINT knowledge_revision_items_revisao_id_fkey FOREIGN KEY (revisao_id) REFERENCES public.knowledge_revisions(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.knowledge_revisions knowledge_revisions_base_id_fkey
ALTER TABLE ONLY public.knowledge_revisions
    ADD CONSTRAINT knowledge_revisions_base_id_fkey FOREIGN KEY (base_id) REFERENCES public.knowledge_bases(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.profile_tenants profile_tenants_profile_id_fkey
ALTER TABLE ONLY public.profile_tenants
    ADD CONSTRAINT profile_tenants_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.agent_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- FK CONSTRAINT: public.profile_tenants profile_tenants_tenant_id_fkey
ALTER TABLE ONLY public.profile_tenants
    ADD CONSTRAINT profile_tenants_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- FK CONSTRAINT: public.providers providers_tenant_id_fkey
ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.tenant_skills tenant_skills_skill_chave_fkey
ALTER TABLE ONLY public.tenant_skills
    ADD CONSTRAINT tenant_skills_skill_chave_fkey FOREIGN KEY (skill_chave) REFERENCES public.skills(chave) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.tenant_skills tenant_skills_tenant_id_fkey
ALTER TABLE ONLY public.tenant_skills
    ADD CONSTRAINT tenant_skills_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.test_messages test_messages_sessao_id_fkey
ALTER TABLE ONLY public.test_messages
    ADD CONSTRAINT test_messages_sessao_id_fkey FOREIGN KEY (sessao_id) REFERENCES public.test_sessions(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.test_messages test_messages_tenant_id_fkey
ALTER TABLE ONLY public.test_messages
    ADD CONSTRAINT test_messages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.users users_tenant_id_fkey
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- FK CONSTRAINT: public.vision_usages vision_usages_tenant_id_fkey
ALTER TABLE ONLY public.vision_usages
    ADD CONSTRAINT vision_usages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- ROW SECURITY: public.access_tokens
ALTER TABLE public.access_tokens ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.action_logs
ALTER TABLE public.action_logs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.agent_knowledge_links
ALTER TABLE public.agent_knowledge_links ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.agent_profiles
ALTER TABLE public.agent_profiles ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.agent_versions
ALTER TABLE public.agent_versions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.agents
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.audit_logs
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.conversas_encerradas
ALTER TABLE public.conversas_encerradas ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.conversation_trace_summaries
ALTER TABLE public.conversation_trace_summaries ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.crm_card_vinculos
ALTER TABLE public.crm_card_vinculos ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.draft_revisions
ALTER TABLE public.draft_revisions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.empresa_rascunhos
ALTER TABLE public.empresa_rascunhos ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.empresa_versoes
ALTER TABLE public.empresa_versoes ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.entradas_usadas
ALTER TABLE public.entradas_usadas ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.equipes
ALTER TABLE public.equipes ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.execution_traces
ALTER TABLE public.execution_traces ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.failed_messages
ALTER TABLE public.failed_messages ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.jobs
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.knowledge_bases
ALTER TABLE public.knowledge_bases ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.knowledge_chunks
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.knowledge_items
ALTER TABLE public.knowledge_items ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.knowledge_revision_items
ALTER TABLE public.knowledge_revision_items ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.knowledge_revisions
ALTER TABLE public.knowledge_revisions ENABLE ROW LEVEL SECURITY;

-- POLICY: public.agent_versions motor_le
CREATE POLICY motor_le ON public.agent_versions FOR SELECT TO motor_app USING (true);

-- POLICY: public.knowledge_chunks motor_le
CREATE POLICY motor_le ON public.knowledge_chunks FOR SELECT TO motor_app USING (true);

-- POLICY: public.knowledge_items motor_le
CREATE POLICY motor_le ON public.knowledge_items FOR SELECT TO motor_app USING (true);

-- POLICY: public.knowledge_revision_items motor_le
CREATE POLICY motor_le ON public.knowledge_revision_items FOR SELECT TO motor_app USING (true);

-- POLICY: public.knowledge_revisions motor_le
CREATE POLICY motor_le ON public.knowledge_revisions FOR SELECT TO motor_app USING (true);

-- POLICY: public.providers motor_le
CREATE POLICY motor_le ON public.providers FOR SELECT TO motor_app USING (true);

-- POLICY: public.test_snapshots motor_le
CREATE POLICY motor_le ON public.test_snapshots FOR SELECT TO motor_app USING (true);

-- POLICY: public.equipes painel_escreve_delete
CREATE POLICY painel_escreve_delete ON public.equipes FOR DELETE TO painel_app USING ((public.app_escopo() = 'global'::text));

-- POLICY: public.profile_tenants painel_escreve_delete
CREATE POLICY painel_escreve_delete ON public.profile_tenants FOR DELETE TO painel_app USING ((public.app_escopo() = 'global'::text));

-- POLICY: public.users painel_escreve_delete
CREATE POLICY painel_escreve_delete ON public.users FOR DELETE TO painel_app USING ((public.app_escopo() = 'global'::text));

-- POLICY: public.agent_profiles painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.agent_profiles FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.equipes painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.equipes FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.profile_tenants painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.profile_tenants FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.providers painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.providers FOR INSERT TO painel_app WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.settings painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.settings FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.skills painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.skills FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.users painel_escreve_insert
CREATE POLICY painel_escreve_insert ON public.users FOR INSERT TO painel_app WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.agent_profiles painel_escreve_update
CREATE POLICY painel_escreve_update ON public.agent_profiles FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.equipes painel_escreve_update
CREATE POLICY painel_escreve_update ON public.equipes FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.profile_tenants painel_escreve_update
CREATE POLICY painel_escreve_update ON public.profile_tenants FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.providers painel_escreve_update
CREATE POLICY painel_escreve_update ON public.providers FOR UPDATE TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.settings painel_escreve_update
CREATE POLICY painel_escreve_update ON public.settings FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.skills painel_escreve_update
CREATE POLICY painel_escreve_update ON public.skills FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.users painel_escreve_update
CREATE POLICY painel_escreve_update ON public.users FOR UPDATE TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.entradas_usadas painel_global
CREATE POLICY painel_global ON public.entradas_usadas TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.tenants painel_global_escrita
CREATE POLICY painel_global_escrita ON public.tenants TO painel_app USING ((public.app_escopo() = 'global'::text)) WITH CHECK ((public.app_escopo() = 'global'::text));

-- POLICY: public.audit_logs painel_insere
CREATE POLICY painel_insere ON public.audit_logs FOR INSERT TO painel_app WITH CHECK (((tenant_id IS NULL) OR (tenant_id = public.app_tenant()) OR (public.app_escopo() = 'global'::text)));

-- POLICY: public.upp_role_grants painel_insere
CREATE POLICY painel_insere ON public.upp_role_grants FOR INSERT TO painel_app WITH CHECK (((public.app_escopo() = 'global'::text) AND (responsavel_pessoa_id IS NOT NULL)));

-- POLICY: public.agent_profiles painel_le
CREATE POLICY painel_le ON public.agent_profiles FOR SELECT TO painel_app USING ((public.app_escopo() = ANY (ARRAY['global'::text, 'tenant'::text])));

-- POLICY: public.audit_logs painel_le
CREATE POLICY painel_le ON public.audit_logs FOR SELECT TO painel_app USING ((public.app_escopo() = 'global'::text));

-- POLICY: public.equipes painel_le
CREATE POLICY painel_le ON public.equipes FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.profile_tenants painel_le
CREATE POLICY painel_le ON public.profile_tenants FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.providers painel_le
CREATE POLICY painel_le ON public.providers FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR ((public.app_escopo() = 'tenant'::text) AND ((tenant_id IS NULL) OR (tenant_id = public.app_tenant())))));

-- POLICY: public.settings painel_le
CREATE POLICY painel_le ON public.settings FOR SELECT TO painel_app USING ((public.app_escopo() = ANY (ARRAY['global'::text, 'tenant'::text])));

-- POLICY: public.skills painel_le
CREATE POLICY painel_le ON public.skills FOR SELECT TO painel_app USING ((public.app_escopo() = ANY (ARRAY['global'::text, 'tenant'::text])));

-- POLICY: public.upp_role_grants painel_le
CREATE POLICY painel_le ON public.upp_role_grants FOR SELECT TO painel_app USING ((public.app_escopo() = 'global'::text));

-- POLICY: public.users painel_le
CREATE POLICY painel_le ON public.users FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.access_tokens painel_tenant
CREATE POLICY painel_tenant ON public.access_tokens TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.action_logs painel_tenant
CREATE POLICY painel_tenant ON public.action_logs TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.agent_knowledge_links painel_tenant
CREATE POLICY painel_tenant ON public.agent_knowledge_links TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.agent_versions painel_tenant
CREATE POLICY painel_tenant ON public.agent_versions TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.agents painel_tenant
CREATE POLICY painel_tenant ON public.agents TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.conversas_encerradas painel_tenant
CREATE POLICY painel_tenant ON public.conversas_encerradas TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.crm_card_vinculos painel_tenant
CREATE POLICY painel_tenant ON public.crm_card_vinculos TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.empresa_rascunhos painel_tenant
CREATE POLICY painel_tenant ON public.empresa_rascunhos TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.empresa_versoes painel_tenant
CREATE POLICY painel_tenant ON public.empresa_versoes TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.draft_revisions painel_tenant
CREATE POLICY painel_tenant ON public.draft_revisions TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.execution_traces painel_tenant
CREATE POLICY painel_tenant ON public.execution_traces TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.failed_messages painel_tenant
CREATE POLICY painel_tenant ON public.failed_messages TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.jobs painel_tenant
CREATE POLICY painel_tenant ON public.jobs TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.knowledge_bases painel_tenant
CREATE POLICY painel_tenant ON public.knowledge_bases TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.knowledge_chunks painel_tenant
CREATE POLICY painel_tenant ON public.knowledge_chunks TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.knowledge_items painel_tenant
CREATE POLICY painel_tenant ON public.knowledge_items TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.knowledge_revision_items painel_tenant
CREATE POLICY painel_tenant ON public.knowledge_revision_items TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.knowledge_revisions painel_tenant
CREATE POLICY painel_tenant ON public.knowledge_revisions TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.tenant_skills painel_tenant
CREATE POLICY painel_tenant ON public.tenant_skills TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.tenants painel_tenant
CREATE POLICY painel_tenant ON public.tenants FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR (id = public.app_tenant())));

-- POLICY: public.test_messages painel_tenant
CREATE POLICY painel_tenant ON public.test_messages TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.test_sessions painel_tenant
CREATE POLICY painel_tenant ON public.test_sessions TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.test_snapshots painel_tenant
CREATE POLICY painel_tenant ON public.test_snapshots TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.token_audits painel_tenant
CREATE POLICY painel_tenant ON public.token_audits TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.vision_usages painel_tenant
CREATE POLICY painel_tenant ON public.vision_usages TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant()))) WITH CHECK (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- POLICY: public.conversation_trace_summaries painel_tenant_leitura
CREATE POLICY painel_tenant_leitura ON public.conversation_trace_summaries FOR SELECT TO painel_app USING (((public.app_escopo() = 'global'::text) OR (tenant_id = public.app_tenant())));

-- ROW SECURITY: public.profile_tenants
ALTER TABLE public.profile_tenants ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.providers
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.settings
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.skills
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.tenant_skills
ALTER TABLE public.tenant_skills ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.tenants
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.test_messages
ALTER TABLE public.test_messages ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.test_sessions
ALTER TABLE public.test_sessions ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.test_snapshots
ALTER TABLE public.test_snapshots ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.token_audits
ALTER TABLE public.token_audits ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.upp_role_grants
ALTER TABLE public.upp_role_grants ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- ROW SECURITY: public.vision_usages
ALTER TABLE public.vision_usages ENABLE ROW LEVEL SECURITY;

-- ACL: SCHEMA public
GRANT USAGE ON SCHEMA public TO painel_app;
GRANT USAGE ON SCHEMA public TO motor_app;

-- ACL: public.FUNCTION execution_traces_resumo_expurgo()
REVOKE ALL ON FUNCTION public.execution_traces_resumo_expurgo() FROM PUBLIC;

-- ACL: public.FUNCTION execution_traces_resumo_inserir()
REVOKE ALL ON FUNCTION public.execution_traces_resumo_inserir() FROM PUBLIC;

-- ACL: public.FUNCTION expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer)
REVOKE ALL ON FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.expurgar_vencidos(p_tabela text, p_dias integer, p_lote integer) TO painel_app;

-- ACL: public.FUNCTION upp_aceita_pessoas_ficticias()
REVOKE ALL ON FUNCTION public.upp_aceita_pessoas_ficticias() FROM PUBLIC;
GRANT ALL ON FUNCTION public.upp_aceita_pessoas_ficticias() TO painel_app;

-- ACL: public.FUNCTION upp_masters_vigentes_efetivos()
REVOKE ALL ON FUNCTION public.upp_masters_vigentes_efetivos() FROM PUBLIC;
GRANT ALL ON FUNCTION public.upp_masters_vigentes_efetivos() TO painel_app;

-- ACL: public.FUNCTION upp_pessoa_reservada(p text)
REVOKE ALL ON FUNCTION public.upp_pessoa_reservada(p text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.upp_pessoa_reservada(p text) TO painel_app;

-- ACL: public.FUNCTION upp_role_grants_conferir()
REVOKE ALL ON FUNCTION public.upp_role_grants_conferir() FROM PUBLIC;

-- ACL: public.TABLE action_logs
GRANT SELECT,INSERT ON TABLE public.action_logs TO painel_app;

-- ACL: public.TABLE agent_knowledge_links
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.agent_knowledge_links TO painel_app;

-- ACL: public.TABLE agent_profiles
GRANT SELECT,INSERT,UPDATE ON TABLE public.agent_profiles TO painel_app;

-- ACL: public.TABLE agent_versions
GRANT SELECT,INSERT ON TABLE public.agent_versions TO painel_app;
GRANT SELECT ON TABLE public.agent_versions TO motor_app;

-- ACL: public.TABLE agents
GRANT SELECT,INSERT,UPDATE ON TABLE public.agents TO painel_app;

-- ACL: public.TABLE audit_logs
GRANT SELECT,INSERT ON TABLE public.audit_logs TO painel_app;

-- ACL: public.TABLE conversas_encerradas
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.conversas_encerradas TO painel_app;

-- ACL: public.TABLE conversation_trace_summaries
GRANT SELECT ON TABLE public.conversation_trace_summaries TO painel_app;

-- ACL: public.TABLE crm_card_vinculos
GRANT SELECT,INSERT ON TABLE public.crm_card_vinculos TO painel_app;

-- ACL: public.TABLE draft_revisions
GRANT SELECT,INSERT ON TABLE public.draft_revisions TO painel_app;

-- ACL: public.TABLE empresa_rascunhos
GRANT SELECT,INSERT,UPDATE ON TABLE public.empresa_rascunhos TO painel_app;

-- ACL: public.TABLE empresa_versoes
GRANT SELECT,INSERT ON TABLE public.empresa_versoes TO painel_app;

-- ACL: public.TABLE entradas_usadas
GRANT SELECT,INSERT,DELETE ON TABLE public.entradas_usadas TO painel_app;

-- ACL: public.TABLE equipes
GRANT SELECT,INSERT,UPDATE ON TABLE public.equipes TO painel_app;

-- ACL: public.TABLE execution_traces
GRANT SELECT,INSERT ON TABLE public.execution_traces TO painel_app;

-- ACL: public.TABLE failed_messages
GRANT SELECT,INSERT,UPDATE ON TABLE public.failed_messages TO painel_app;

-- ACL: public.TABLE jobs
GRANT SELECT,INSERT,UPDATE ON TABLE public.jobs TO painel_app;

-- ACL: public.TABLE knowledge_bases
GRANT SELECT,INSERT,UPDATE ON TABLE public.knowledge_bases TO painel_app;

-- ACL: public.TABLE knowledge_chunks
GRANT SELECT,INSERT,UPDATE ON TABLE public.knowledge_chunks TO painel_app;
GRANT SELECT ON TABLE public.knowledge_chunks TO motor_app;

-- ACL: public.TABLE knowledge_items
GRANT SELECT,INSERT,UPDATE ON TABLE public.knowledge_items TO painel_app;
GRANT SELECT ON TABLE public.knowledge_items TO motor_app;

-- ACL: public.TABLE knowledge_revision_items
GRANT SELECT,INSERT ON TABLE public.knowledge_revision_items TO painel_app;
GRANT SELECT ON TABLE public.knowledge_revision_items TO motor_app;

-- ACL: public.TABLE knowledge_revisions
GRANT SELECT,INSERT ON TABLE public.knowledge_revisions TO painel_app;
GRANT SELECT ON TABLE public.knowledge_revisions TO motor_app;

-- ACL: public.TABLE profile_tenants
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.profile_tenants TO painel_app;

-- ACL: public.TABLE providers
GRANT SELECT,INSERT,UPDATE ON TABLE public.providers TO painel_app;
GRANT SELECT ON TABLE public.providers TO motor_app;

-- ACL: public.TABLE settings
GRANT SELECT,INSERT,UPDATE ON TABLE public.settings TO painel_app;

-- ACL: public.TABLE skills
GRANT SELECT,INSERT,UPDATE ON TABLE public.skills TO painel_app;

-- ACL: public.TABLE tenant_skills
GRANT SELECT,INSERT,UPDATE ON TABLE public.tenant_skills TO painel_app;

-- ACL: public.TABLE tenants
GRANT SELECT,INSERT,UPDATE ON TABLE public.tenants TO painel_app;

-- ACL: public.TABLE test_messages
GRANT SELECT,INSERT ON TABLE public.test_messages TO painel_app;

-- ACL: public.SEQUENCE test_messages_seq_seq
GRANT SELECT,USAGE ON SEQUENCE public.test_messages_seq_seq TO painel_app;

-- ACL: public.TABLE test_sessions
GRANT SELECT,INSERT,UPDATE ON TABLE public.test_sessions TO painel_app;

-- ACL: public.TABLE test_snapshots
GRANT SELECT,INSERT ON TABLE public.test_snapshots TO painel_app;
GRANT SELECT ON TABLE public.test_snapshots TO motor_app;

-- ACL: public.TABLE token_audits
GRANT SELECT,INSERT ON TABLE public.token_audits TO painel_app;

-- ACL: public.TABLE upp_role_grants
GRANT SELECT,INSERT ON TABLE public.upp_role_grants TO painel_app;

-- ACL: public.SEQUENCE upp_role_grants_ordem_seq
GRANT USAGE ON SEQUENCE public.upp_role_grants_ordem_seq TO painel_app;

-- ACL: public.TABLE vision_usages
GRANT SELECT,INSERT ON TABLE public.vision_usages TO painel_app;

-- Tabelas dormentes do login próprio (não há mais login): nem o painel nem o motor têm acesso a elas.
REVOKE ALL ON TABLE public.users FROM painel_app, motor_app;
REVOKE ALL ON TABLE public.access_tokens FROM painel_app, motor_app;

RESET check_function_bodies;
