-- MODELO da QUEBRA DE VIDRO do papel MASTER (ADR docs/arquitetura/sessao-administrativa-e-papel-master.md, Q9/SEC-5; parecer do cto de 17/12/2026).
-- ESTE ARQUIVO NÃO TEM NENHUM VALOR REAL: tudo é informado na hora, por -v.
--
-- Quando: NENHUM MASTER consegue agir (o único saiu da empresa, a pessoa do bootstrap estava errada, ou um MASTER comprometido revogou os reais).
-- Quem roda: OPERADOR HUMANO autorizado da Upp, OFFLINE, como `upp_dono`, só com intervenção autorizada (N2): aval do cto e do responsável pelo
-- produto e registro em docs/operacao.md. NUNCA um agente. É a escrita (9) de `upp_dono` fora de migração.
-- O que faz: UMA concessão de MASTER SEM responsável, MESMO havendo MASTER vigente, passando pelo gatilho SEM desligá-lo. O gatilho só aceita se,
-- na mesma transação, o marcador `upp.quebra_de_vidro = 'sim'` está ligado E `current_user` e `session_user` são o dono da tabela (painel_app nunca é; função SECURITY DEFINER chamada por outro login também não). Ele grava
-- `responsavel = 'quebra de vidro: <operador>'` (prefixo reservado; a linha é auditável por ele). Só CONCEDER; não revoga (a revogação do MASTER
-- comprometido é feita pela tela, pelo MASTER novo). Grava também `audit_logs` (papel SISTEMA, origem quebra_de_vidro).
-- OFFLINE: aborta se houver conexão de painel_app ou motor_app neste banco (pare a API e o motor antes).
-- Depois: rotacionar SESSAO_SEGREDO (OBRIGATÓRIO quando a causa é comprometimento) e SEGREDO_ENTRADA_ADMIN e encerrar as sessões da conta Upp (POST /tenants/<uuid-da-upp>/sessions/revoke).
--
-- Uso (uma transação, `psql -1`; ENSAIO é o PADRÃO e não grava):
--   psql -1 -v ON_ERROR_STOP=1 -v pessoa_id='<id do novo MASTER>' -v pessoa_rotulo='<nome>' -v operador='<nome do operador>' \
--        -v motivo='<justificativa>' -f quebra-de-vidro-master.sql        (depois, o MESMO comando com -v aplicar=sim)
-- Saída: nunca imprime a pessoa_id. Variáveis só por :'var' e set_config. O aviso "there is no transaction in progress" no fim é esperado (psql -1).
-- ABORTA sem gravar quando: fora de psql -1; falta variável; 0047 ausente; não é o dono; formato ou prefixo reservado da pessoa; o livro tem linha
-- de prefixo reservado; NÃO há MASTER vigente efetivo (nesse caso use bootstrap-master.sql); a pessoa já é MASTER vigente.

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
\if :{?operador}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v operador=... (nome do operador)'; END $$;
\endif
\if :{?motivo}
\else
  DO $$ BEGIN RAISE EXCEPTION 'Informe -v motivo=...'; END $$;
\endif

-- O psql não troca variáveis dentro de $$...$$: os valores passam por configurações locais da transação.
-- (\gset com nomes descartáveis: a saída nunca mostra os valores.)
SELECT set_config('upp.b_pessoa', :'pessoa_id', true) AS _c1,
       set_config('upp.b_rotulo', :'pessoa_rotulo', true) AS _c2,
       set_config('upp.b_operador', btrim(:'operador'), true) AS _c3,
       set_config('upp.b_motivo', :'motivo', true) AS _c4 \gset

-- ---------- Conferências (todas com mensagem fixa: nenhuma imprime valor) ----------
-- Primeiro, só a existência (um bloco próprio: o plano do bloco seguinte referencia a tabela e falharia com mensagem técnica se ela não existisse).
DO $$
BEGIN
  IF to_regclass('public.upp_role_grants') IS NULL OR to_regprocedure('public.upp_masters_vigentes_efetivos()') IS NULL THEN
    RAISE EXCEPTION 'A 0047 não está aplicada. Nada foi gravado.';
  END IF;
END $$;
-- OFFLINE (SEC-D2): com a API ou o motor conectados ao banco a quebra de vidro não roda (uma sessão de MASTER comprometido ainda estaria viva).
-- Só conta conexão deste banco, de outro processo, de QUALQUER papel diferente do desta sessão (session_user = o dono): não depende dos nomes dos papéis da
-- aplicação (banco externo). usename IS NOT NULL só exclui processos internos do servidor. NUNCA filtrar por backend_type, state ou query (vêm NULL sem privilégio).
-- Mensagem fixa, sem valores.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_stat_activity
              WHERE datname = current_database() AND pid <> pg_backend_pid() AND usename IS NOT NULL AND usename IS DISTINCT FROM session_user) THEN
    RAISE EXCEPTION 'Pare a API e o motor antes da quebra de vidro (há conexão de outro papel neste banco). Nada foi gravado.';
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
  IF NOT EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos()) THEN
    RAISE EXCEPTION 'Não há MASTER vigente: use bootstrap-master.sql (a quebra de vidro é só para quando já há MASTER e nenhum consegue agir).';
  END IF;
  IF EXISTS (SELECT 1 FROM public.upp_masters_vigentes_efetivos() v WHERE v.pessoa_id = p) THEN
    RAISE EXCEPTION 'A pessoa já é MASTER vigente.';
  END IF;
  -- SEC-B10: prefixos reservados do gatilho (0047a, SEC-D4), com a MESMA normalização: sem espaços e em minúsculas. A API também os recusa.
  IF regexp_replace(lower(rot), '[[:space:]\u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', '', 'g') ~ '^(operador|quebradevidro):' THEN
    RAISE EXCEPTION 'pessoa_rotulo fora das regras (não pode começar por operador: nem quebra de vidro:).';
  END IF;
  IF char_length(btrim(rot)) < 3 OR char_length(rot) > 80 OR rot ~ '[[:cntrl:]]' OR rot ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'pessoa_rotulo fora das regras (3 a 80 caracteres sem contar espaços das pontas; sem controle nem formatação invisível ou bidirecional).';
  END IF;
  IF char_length(op) NOT BETWEEN 1 AND 180 OR op ~ '[[:cntrl:]]' OR op ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'operador fora das regras (1 a 180 caracteres, sem controle).';
  END IF;
  IF char_length(mot) NOT BETWEEN 3 AND 500 OR mot ~ '[[:cntrl:]]' OR mot ~ '[\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]' THEN
    RAISE EXCEPTION 'motivo fora das regras (3 a 500 caracteres, sem controle nem formatação invisível ou bidirecional).';
  END IF;
  IF (SELECT count(*) FROM public.tenants WHERE master) <> 1 THEN RAISE EXCEPTION 'A conta Upp (master) não existe ou não é única.'; END IF;
END $$;

-- ---------- Escrita (a única): passa pelo gatilho, que confere de novo sob a trava ----------
-- Marcador local da transação (some no fim dela). O gatilho confere também que current_user é o dono da tabela.
SELECT set_config('upp.quebra_de_vidro', 'sim', true) AS _c5,
       set_config('upp.quebra_de_vidro_operador', current_setting('upp.b_operador'), true) AS _c6 \gset
-- O texto de `responsavel` abaixo é um marcador: o gatilho o sobrescreve por 'quebra de vidro: <operador>' (o prefixo é reservado ao gatilho).
INSERT INTO public.upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_id, responsavel_pessoa_id, responsavel, motivo)
VALUES (current_setting('upp.b_pessoa'), current_setting('upp.b_rotulo'), 'CONCEDER', 'MASTER', NULL, NULL,
        'marcador do gatilho', current_setting('upp.b_motivo'));

INSERT INTO public.audit_logs (id, tenant_id, autor_id, autor_nome, papel, tipo, entidade, entidade_id, resumo, mudancas)
SELECT gen_random_uuid(), t.id, NULL, 'quebra de vidro: ' || current_setting('upp.b_operador'), 'SISTEMA', 'acesso.master_concedido', 'administrador_upp', current_setting('upp.b_pessoa'),
       'MASTER concedido por quebra de vidro (operador, offline)',
       jsonb_build_object('antes', jsonb_build_object('papel', NULL), 'depois', jsonb_build_object('papel', 'MASTER'), 'resultado', 'sucesso',
                          'pessoaId', current_setting('upp.b_pessoa'), 'pessoaRotulo', current_setting('upp.b_rotulo'),
                          'motivo', current_setting('upp.b_motivo'), 'origem', 'quebra_de_vidro')
  FROM public.tenants t WHERE t.master;

-- ---------- Fim: ensaio (padrão) desfaz; `-v aplicar=sim` grava ----------
\if :{?aplicar}
\else
  \set aplicar nao
\endif
SELECT (:'aplicar' = 'sim') AS gravar \gset
\if :gravar
COMMIT;
\echo 'APLICADO: MASTER concedido por quebra de vidro (COMMIT). Agora: rotacione SEGREDO_ENTRADA_ADMIN, encerre as sessões da conta Upp e registre em docs/operacao.md (sem a pessoa_id).'
\else
ROLLBACK;
\echo 'ENSAIO: nada gravado (ROLLBACK). Para gravar, repita o mesmo comando com -v aplicar=sim.'
\endif
