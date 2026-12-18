-- MODELO do bootstrap do PRIMEIRO MASTER da conta Upp (ADR docs/arquitetura/sessao-administrativa-e-papel-master.md §7; C9, SEC-12; P9).
-- ESTE ARQUIVO NÃO TEM NENHUM VALOR REAL: a pessoa, o rótulo, o responsável e o motivo são informados na hora, por -v.
--
-- Quem roda: OPERADOR HUMANO autorizado da Upp (N1). NUNCA um agente. NUNCA sem a identidade fornecida pelo responsável pelo produto (Q3).
-- Roda como dono das migrações (`upp_dono`), DEPOIS da migração 0047 e ANTES da API nova. É escrita de `upp_dono` fora de migração (item 7 da
-- lista da §6 da arquitetura). Só INSERT: uma linha em `upp_role_grants` e uma em `audit_logs`. NÃO revoga (revogar é só pela tela, por um MASTER).
-- Passa pelo gatilho `upp_role_grants_conferir` sem desligá-lo: com responsável nulo ele só aceita o livro SEM MASTER vigente efetivo.
--
-- Uso (uma transação, `psql -1`; ENSAIO é o PADRÃO e não grava):
--   psql -1 -v ON_ERROR_STOP=1 -v pessoa_id='<id do usuário no Uppchannel>' -v pessoa_rotulo='<nome para exibição>' \
--        -v responsavel='<nome do operador>' -v motivo='<justificativa>' -f bootstrap-master.sql
--   Confira a prévia; repita o MESMO comando com `-v aplicar=sim` para gravar. Pelo menos DOIS MASTERs desde o primeiro dia (Q3): o segundo
--   é concedido pelo primeiro, pela tela.
--   Com `psql -1`, o psql ainda envia um COMMIT depois do COMMIT/ROLLBACK do script; o aviso "there is no transaction in progress" é esperado.
--   Homologação (NODE_ENV=production): use um id fictício SEM prefixo reservado (demo-, aceite-, e2e-). Nunca o id de uma pessoa real sem a lista.
--
-- Saída: nunca imprime a `pessoa_id` (nem em erro: VERBOSITY terse e mensagens fixas). Os valores entram só por `:'variavel'` (com aspas) e
-- `set_config`; nunca `:variavel` sem aspas e nunca dentro de $$...$$.
-- ABORTA sem gravar quando: não está em `psql -1`; faltou variável; a 0047 não está aplicada; não roda como o dono; o formato da pessoa foge de
-- ^[!-{}~]{1,64}$; a pessoa tem prefixo reservado (qualquer caixa); o livro tem QUALQUER linha de prefixo reservado; já existe MASTER vigente
-- efetivo; rótulo, responsável ou motivo fora das regras; a conta Upp não existe.
-- Registro: docs/operacao.md recebe a data, o operador e que houve um bootstrap, SEM a pessoa_id.

\set ON_ERROR_STOP on
\set VERBOSITY terse

-- Guarda: uma transação só (sem ela, uma falha entre os dois INSERT deixaria o livro sem a linha de auditoria). Nada foi alterado até aqui.
SELECT pg_current_xact_id()::text AS xa \gset
SELECT pg_current_xact_id()::text AS xb \gset
SELECT (:'xa' = :'xb') AS transacao_unica \gset
\if :transacao_unica
\else
  DO $$ BEGIN RAISE EXCEPTION 'Rode com psql -1 (uma transação só). Nada foi alterado.'; END $$;
\endif

\if :{?pessoa_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v pessoa_id=...'; END $$;
\endif
\if :{?pessoa_rotulo}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v pessoa_rotulo=...'; END $$;
\endif
\if :{?responsavel}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v responsavel=... (nome do operador)'; END $$;
\endif
\if :{?motivo}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v motivo=...'; END $$;
\endif

-- O psql não troca variáveis dentro de $$...$$: os valores passam por configurações locais da transação.
-- (\gset com nomes descartáveis: a saída nunca mostra os valores.)
SELECT set_config('upp.b_pessoa', :'pessoa_id', true) AS _c1,
       set_config('upp.b_rotulo', :'pessoa_rotulo', true) AS _c2,
       set_config('upp.b_operador', 'operador: ' || btrim(:'responsavel'), true) AS _c3,
       set_config('upp.b_motivo', :'motivo', true) AS _c4 \gset

-- ---------- Conferências (todas com mensagem fixa: nenhuma imprime valor) ----------
-- Primeiro, só a existência (um bloco próprio: o plano do bloco seguinte referencia a tabela e falharia com mensagem técnica se ela não existisse).
DO $$
BEGIN
  IF to_regclass('public.upp_role_grants') IS NULL OR to_regprocedure('public.upp_masters_vigentes_efetivos()') IS NULL THEN
    RAISE EXCEPTION 'A 0047 não está aplicada. Nada foi gravado.';
  END IF;
END $$;
DO $$
DECLARE p text := current_setting('upp.b_pessoa'); rot text := current_setting('upp.b_rotulo');
        op text := current_setting('upp.b_operador'); mot text := current_setting('upp.b_motivo');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.upp_role_grants'::regclass AND tgname = 'upp_role_grants_conferir' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'A 0047 não está aplicada (ou o gatilho do livro está desligado). Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.upp_role_grants'::regclass AND pg_get_userbyid(relowner) = current_user) THEN
    RAISE EXCEPTION 'Rode como o dono das migrações (upp_dono), não como painel_app nem motor_app.';
  END IF;
  IF p !~ '^[!-{}~]{1,64}$' THEN RAISE EXCEPTION 'pessoa_id fora do formato (ASCII imprimível, sem espaço nem |, de 1 a 64 caracteres).'; END IF;
  IF public.upp_pessoa_reservada(p) THEN RAISE EXCEPTION 'pessoa_id com prefixo reservado (demo-, aceite-, e2e-): ids fictícios de desenvolvimento nunca entram por aqui.'; END IF;
  IF EXISTS (SELECT 1 FROM public.upp_role_grants g WHERE public.upp_pessoa_reservada(g.pessoa_id)) THEN
    RAISE EXCEPTION 'O livro tem linha de pessoa fictícia (prefixo reservado). Não é um banco para bootstrap: restaure um backup limpo.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos()) THEN
    RAISE EXCEPTION 'Já existe MASTER vigente: o bootstrap só vale com o livro sem MASTER. Novos MASTERs são concedidos pela tela, por um MASTER.';
  END IF;
  -- SEC-B10: prefixos reservados do gatilho (0047a, SEC-D4), com a MESMA normalização: sem espaços e em minúsculas. A API também os recusa.
  IF regexp_replace(lower(rot), '[[:space:]\u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', '', 'g') ~ '^(operador|quebradevidro):' THEN
    RAISE EXCEPTION 'pessoa_rotulo fora das regras (não pode começar por operador: nem quebra de vidro:).';
  END IF;
  IF char_length(btrim(rot)) < 3 OR char_length(rot) > 80 OR rot ~ '[[:cntrl:]]' OR rot ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'pessoa_rotulo fora das regras (3 a 80 caracteres sem contar espaços das pontas; sem controle nem formatação invisível ou bidirecional).';
  END IF;
  IF char_length(btrim(substr(op, 11))) < 1 OR char_length(op) > 200 OR op ~ '[[:cntrl:]]' OR op ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'responsavel fora das regras (informe o nome do operador; até 190 caracteres, sem controle).';
  END IF;
  IF char_length(mot) NOT BETWEEN 3 AND 500 OR mot ~ '[[:cntrl:]]' OR mot ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'motivo fora das regras (3 a 500 caracteres, sem controle nem formatação invisível ou bidirecional).';
  END IF;
  IF (SELECT count(*) FROM public.tenants WHERE master) <> 1 THEN RAISE EXCEPTION 'A conta Upp (master) não existe ou não é única.'; END IF;
END $$;

-- ---------- Escrita (a única): passa pelo gatilho, que confere de novo sob a trava ----------
INSERT INTO public.upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_id, responsavel_pessoa_id, responsavel, motivo)
VALUES (current_setting('upp.b_pessoa'), current_setting('upp.b_rotulo'), 'CONCEDER', 'MASTER', NULL, NULL,
        current_setting('upp.b_operador'), current_setting('upp.b_motivo'));

INSERT INTO public.audit_logs (id, tenant_id, autor_id, autor_nome, papel, tipo, entidade, entidade_id, resumo, mudancas)
SELECT gen_random_uuid(), t.id, NULL, current_setting('upp.b_operador'), 'SISTEMA', 'acesso.master_concedido', 'administrador_upp', current_setting('upp.b_pessoa'),
       'Primeiro MASTER concedido por bootstrap do operador',
       jsonb_build_object('antes', jsonb_build_object('papel', NULL), 'depois', jsonb_build_object('papel', 'MASTER'), 'resultado', 'sucesso',
                          'pessoaId', current_setting('upp.b_pessoa'), 'pessoaRotulo', current_setting('upp.b_rotulo'),
                          'motivo', current_setting('upp.b_motivo'), 'origem', 'bootstrap')
  FROM public.tenants t WHERE t.master;

-- ---------- Fim: ensaio (padrão) desfaz; `-v aplicar=sim` grava ----------
\if :{?aplicar}
\else
  \set aplicar nao
\endif
SELECT (:'aplicar' = 'sim') AS gravar \gset
\if :gravar
COMMIT;
\echo 'APLICADO: primeiro MASTER gravado no livro e na auditoria (COMMIT). Registre em docs/operacao.md (data e operador, sem a pessoa_id).'
\else
ROLLBACK;
\echo 'ENSAIO: nada gravado (ROLLBACK). Para gravar, repita o mesmo comando com -v aplicar=sim.'
\endif
