-- DEV-361, P13 (João, 21/12/2026: SIM): acesso de EQUIPE da Upp, separado do de administrador.
-- O livro `upp_role_grants` passa a aceitar o papel UPP. Nenhuma linha é criada nem alterada: quem é administrador continua sendo.
-- Até aqui toda concessão era de MASTER, e o livro olhava só a ação. Os três pontos que decidem "é administrador" passam a olhar o papel:
-- a função dos administradores vigentes, o gatilho e (na API) a leitura do estado da pessoa. Teste: migracao-0018.integracao.spec.ts.
-- ATENÇÃO ao voltar a versão da API: a anterior a esta migração não lê o papel e trataria a equipe como administradora. Antes de voltar,
-- tire todos os acessos de equipe na tela "Administradores da Upp".

ALTER TABLE public.upp_role_grants DROP CONSTRAINT upp_role_grants_papel_ck;
ALTER TABLE public.upp_role_grants ADD CONSTRAINT upp_role_grants_papel_ck CHECK (papel = ANY (ARRAY['MASTER'::text, 'UPP'::text]));

-- Quem tem acesso hoje, e qual. A última linha da pessoa decide.
CREATE FUNCTION public.upp_acessos_vigentes_efetivos() RETURNS TABLE(pessoa_id text, papel text)
    LANGUAGE sql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
    SELECT u.pessoa_id, u.papel FROM (
      SELECT DISTINCT ON (g.pessoa_id) g.pessoa_id, g.acao, g.papel
        FROM public.upp_role_grants g
       ORDER BY g.pessoa_id, g.ordem DESC) u
     WHERE u.acao = 'CONCEDER'
       AND (public.upp_aceita_pessoas_ficticias() OR NOT public.upp_pessoa_reservada(u.pessoa_id)) $$;
REVOKE ALL ON FUNCTION public.upp_acessos_vigentes_efetivos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upp_acessos_vigentes_efetivos() TO painel_app;

-- Só administradores. CREATE OR REPLACE mantém os privilégios. Usada pelo gatilho, pela instalação e pela implantação.
CREATE OR REPLACE FUNCTION public.upp_masters_vigentes_efetivos() RETURNS TABLE(pessoa_id text)
    LANGUAGE sql
    SET search_path TO 'pg_catalog', 'public'
    AS $$ SELECT a.pessoa_id FROM public.upp_acessos_vigentes_efetivos() a WHERE a.papel = 'MASTER' $$;

CREATE OR REPLACE FUNCTION public.upp_role_grants_conferir() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_vigente text;  -- acesso que a pessoa tem hoje: 'MASTER', 'UPP' ou nulo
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
    -- O acesso de equipe nunca nasce sem responsável: a instalação e a quebra de vidro só mexem no de administrador.
    IF NEW.papel = 'UPP' THEN
      RAISE EXCEPTION 'RESPONSAVEL_NAO_MASTER';
    END IF;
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

  -- 5. Estado da pessoa. Um acesso só por pessoa: trocar de um para o outro exige tirar o que ela tem (e tirar encerra a sessão dela).
  SELECT CASE WHEN g.acao = 'CONCEDER' THEN g.papel END INTO v_vigente FROM public.upp_role_grants g
   WHERE g.pessoa_id = NEW.pessoa_id ORDER BY g.ordem DESC LIMIT 1;

  IF NEW.acao = 'CONCEDER' THEN
    IF v_vigente = 'MASTER' THEN
      RAISE EXCEPTION 'MASTER_JA_CONCEDIDO';
    -- Exceção: sem responsável (quebra de vidro) a pessoa da equipe vira administradora direto. Na emergência não há administrador
    -- que tire o acesso dela antes.
    ELSIF v_vigente = 'UPP' AND NEW.responsavel_pessoa_id IS NOT NULL THEN
      RAISE EXCEPTION 'EQUIPE_JA_CONCEDIDA';
    END IF;
  ELSIF NEW.acao = 'REVOGAR' AND v_vigente IS DISTINCT FROM NEW.papel THEN
    IF NEW.papel = 'MASTER' THEN
      RAISE EXCEPTION 'MASTER_NAO_CONCEDIDO';
    END IF;
    RAISE EXCEPTION 'EQUIPE_NAO_CONCEDIDA';
  ELSIF NEW.acao = 'REVOGAR' AND NEW.papel = 'MASTER' AND NOT EXISTS (
          SELECT 1 FROM public.upp_masters_vigentes_efetivos() v
           WHERE v.pessoa_id <> NEW.pessoa_id) THEN
    RAISE EXCEPTION 'ULTIMO_MASTER';
  END IF;

  RETURN NEW;
END $$;
