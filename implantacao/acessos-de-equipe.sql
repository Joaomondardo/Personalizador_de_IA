-- Lista e retira, no servidor, os acessos de EQUIPE da Upp (papel UPP do livro `upp_role_grants`; DEV-361, P13). Uso normal: a tela
-- "Administradores da Upp". Este arquivo é para quando a tela não serve, e para a VOLTA DE VERSÃO: a API anterior à migração 0018 não lê o
-- papel do livro e trataria a equipe como administradora (docs/operacao.md, "Voltar a API").
--
-- Quem roda: OPERADOR HUMANO autorizado, pelo acessos-de-equipe.sh, como `upp_dono`. Só mexe em acesso de equipe: nunca em administrador.
-- Só INSERT (o livro não aceita outra coisa): uma linha REVOGAR no livro e uma em `audit_logs` por pessoa, como faz a tela. Passa pelo gatilho
-- `upp_role_grants_conferir` sem desligá-lo: por isso pede a pessoa_id de um administrador vigente, que é quem autoriza.
--
-- Uso (uma transação, `psql -1`; na retirada, ENSAIO é o PADRÃO e não grava):
--   psql -1 -v ON_ERROR_STOP=1 -v modo=listar -f acessos-de-equipe.sql
--   psql -1 -v ON_ERROR_STOP=1 -v modo=retirar -v quem=todos -v autoriza='<pessoa_id do administrador>' -v operador='<nome>' \
--        -v motivo='<justificativa>' [-v aplicar=sim] -f acessos-de-equipe.sql
--   Uma pessoa só: -v quem=um -v pessoa_id='<id>'.
--
-- Saída: a lista mostra a pessoa_id, como a tela. A retirada nunca imprime a pessoa_id, nem em erro (VERBOSITY terse e mensagens fixas).

\set ON_ERROR_STOP on
\set VERBOSITY terse

-- Guarda: uma transação só (sem ela, uma falha no meio deixaria o livro sem a linha de auditoria). Nada foi alterado até aqui.
SELECT pg_current_xact_id()::text AS xa \gset
SELECT pg_current_xact_id()::text AS xb \gset
SELECT (:'xa' = :'xb') AS transacao_unica \gset
\if :transacao_unica
\else
  DO $$ BEGIN RAISE EXCEPTION 'Rode com psql -1 (uma transação só). Nada foi alterado.'; END $$;
\endif

\if :{?modo}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v modo=listar ou -v modo=retirar'; END $$;
\endif
SELECT (:'modo' = 'listar') AS listar, (:'modo' IN ('listar', 'retirar')) AS modo_ok \gset
\if :modo_ok
\else
  DO $$ BEGIN RAISE EXCEPTION 'Use modo=listar ou modo=retirar. Nada foi alterado.'; END $$;
\endif
DO $$
BEGIN
  IF to_regclass('public.upp_role_grants') IS NULL OR to_regprocedure('public.upp_acessos_vigentes_efetivos()') IS NULL THEN
    RAISE EXCEPTION 'A 0018 não está aplicada: este banco não tem acesso de equipe para listar nem retirar.';
  END IF;
END $$;

\if :listar
-- ---------- Lista ----------
SELECT g.pessoa_rotulo AS "Nome", g.pessoa_id AS "Identificador",
       to_char(g.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS "Desde (Brasília)", g.responsavel AS "Quem concedeu"
  FROM public.upp_acessos_vigentes_efetivos() v
  CROSS JOIN LATERAL (SELECT u.* FROM public.upp_role_grants u WHERE u.pessoa_id = v.pessoa_id ORDER BY u.ordem DESC LIMIT 1) g
 WHERE v.papel = 'UPP'
 ORDER BY g.pessoa_rotulo, g.pessoa_id;
SELECT count(*) AS vigentes FROM public.upp_acessos_vigentes_efetivos() WHERE papel = 'UPP' \gset
\echo 'Acessos de equipe vigentes:' :vigentes
\else
-- ---------- Retirada ----------
\if :{?quem}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v quem=todos ou -v quem=um'; END $$;
\endif
SELECT (:'quem' = 'todos') AS todos, (:'quem' IN ('todos', 'um')) AS quem_ok \gset
\if :quem_ok
\else
  DO $$ BEGIN RAISE EXCEPTION 'Use quem=todos ou quem=um. Nada foi gravado.'; END $$;
\endif
\if :todos
  \set pessoa_id ''
\endif
\if :{?pessoa_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v pessoa_id=... (de quem perde o acesso)'; END $$;
\endif
\if :{?autoriza}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v autoriza=... (pessoa_id do administrador que autoriza)'; END $$;
\endif
\if :{?operador}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v operador=... (nome do operador)'; END $$;
\endif
\if :{?motivo}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v motivo=...'; END $$;
\endif

-- O psql não troca variáveis dentro de $$...$$: os valores passam por configurações locais da transação.
SELECT set_config('upp.e_quem', :'quem', true) AS _c1,
       set_config('upp.e_pessoa', :'pessoa_id', true) AS _c2,
       set_config('upp.e_autoriza', :'autoriza', true) AS _c3,
       set_config('upp.e_operador', btrim(:'operador'), true) AS _c4,
       set_config('upp.e_motivo', :'motivo', true) AS _c5 \gset

-- A mesma trava do gatilho, em comando próprio e ANTES de ler o livro: uma concessão em andamento na tela termina primeiro e entra na conta.
SELECT pg_advisory_xact_lock(hashtextextended('upp_role_grants', 0)) AS _trava \gset

DO $$
DECLARE op text := current_setting('upp.e_operador'); mot text := current_setting('upp.e_motivo');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.upp_role_grants'::regclass AND tgname = 'upp_role_grants_conferir' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'O gatilho do livro está desligado. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.upp_role_grants'::regclass AND pg_get_userbyid(relowner) = current_user) THEN
    RAISE EXCEPTION 'Rode como o dono das migrações (upp_dono), não como painel_app nem motor_app.';
  END IF;
  -- Prefixos reservados do gatilho (SEC-D4), com a MESMA normalização: sem espaços e em minúsculas.
  IF char_length(op) NOT BETWEEN 1 AND 180 OR op ~ '[[:cntrl:]]' OR op ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]'
     OR regexp_replace(lower(op), '[[:space:]\u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', '', 'g') ~ '^(operador|quebradevidro):' THEN
    RAISE EXCEPTION 'operador fora das regras (1 a 180 caracteres, sem controle; não pode começar por operador: nem quebra de vidro:). Nada foi gravado.';
  END IF;
  IF char_length(mot) NOT BETWEEN 3 AND 500 OR mot ~ '[[:cntrl:]]' OR mot ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'motivo fora das regras (3 a 500 caracteres, sem controle nem formatação invisível ou bidirecional). Nada foi gravado.';
  END IF;
  IF (SELECT count(*) FROM public.tenants WHERE master) <> 1 THEN RAISE EXCEPTION 'A conta Upp (master) não existe ou não é única.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos() v WHERE v.pessoa_id = current_setting('upp.e_autoriza')) THEN
    RAISE EXCEPTION 'O identificador de quem autoriza não é administrador vigente. Nada foi gravado.';
  END IF;
  IF current_setting('upp.e_quem') = 'um' AND NOT EXISTS (
       SELECT 1 FROM public.upp_acessos_vigentes_efetivos() v WHERE v.papel = 'UPP' AND v.pessoa_id = current_setting('upp.e_pessoa')) THEN
    RAISE EXCEPTION 'A pessoa informada não tem acesso de equipe. Nada foi gravado.';
  END IF;
END $$;

-- ---------- Escrita (a única): passa pelo gatilho, que confere de novo ----------
WITH retirados AS (
  INSERT INTO public.upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_id, responsavel_pessoa_id, responsavel, motivo)
  SELECT v.pessoa_id, NULL, 'REVOGAR', 'UPP', NULL, current_setting('upp.e_autoriza'), current_setting('upp.e_operador') || ' (pelo servidor)', current_setting('upp.e_motivo')
    FROM public.upp_acessos_vigentes_efetivos() v
   WHERE v.papel = 'UPP' AND (current_setting('upp.e_quem') = 'todos' OR v.pessoa_id = current_setting('upp.e_pessoa'))
   ORDER BY v.pessoa_id
  RETURNING pessoa_id, responsavel, motivo, responsavel_pessoa_id
), trilha AS (
  INSERT INTO public.audit_logs (id, tenant_id, autor_id, autor_nome, papel, tipo, entidade, entidade_id, resumo, mudancas)
  SELECT gen_random_uuid(), t.id, NULL, r.responsavel, 'SISTEMA', 'acesso.equipe_revogada', 'administrador_upp', r.pessoa_id,
         'Acesso de equipe revogado de uma pessoa da Upp, pelo servidor.',
         jsonb_build_object('pessoaId', r.pessoa_id, 'motivo', r.motivo, 'autorPessoaId', r.responsavel_pessoa_id, 'antes', jsonb_build_object('papel', 'UPP'),
                            'depois', jsonb_build_object('papel', NULL), 'resultado', 'sucesso', 'origem', 'servidor')
    FROM retirados r CROSS JOIN public.tenants t WHERE t.master
  RETURNING 1
)
SELECT count(*) AS retirados FROM trilha \gset
SELECT count(*) AS vigentes FROM public.upp_acessos_vigentes_efetivos() WHERE papel = 'UPP' \gset
\echo 'Acessos a retirar:' :retirados

-- ---------- Fim: ensaio (padrão) desfaz; `-v aplicar=sim` grava ----------
\if :{?aplicar}
\else
  \set aplicar nao
\endif
SELECT (:'aplicar' = 'sim') AS gravar \gset
\if :gravar
COMMIT;
\echo 'APLICADO: retirada gravada no livro e na auditoria (COMMIT). Acessos de equipe vigentes:' :vigentes
\else
ROLLBACK;
\echo 'ENSAIO: nada gravado (ROLLBACK).'
\endif
\endif
