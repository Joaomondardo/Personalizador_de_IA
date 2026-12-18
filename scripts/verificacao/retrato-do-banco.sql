-- Retrato do que protege o banco: papéis, donos, isolamento por empresa (RLS), políticas, gatilhos, funções e privilégios.
-- Serve para comparar dois bancos: rode nos dois e compare as saídas (veja o uso em docs/fundacao.md, seção 6).
-- Só lê catálogos. Ignora a tabela de controle do Prisma.
\pset format unaligned
\pset fieldsep ' | '
\pset tuples_only off
\pset footer off

\echo == PAPEIS (atributos)
SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls, rolconnlimit
FROM pg_roles WHERE rolname IN ('upp_dono', 'painel_app', 'motor_app') ORDER BY 1;

\echo == PAPEIS (participacao em outros papeis)
SELECT r.rolname AS papel, m.rolname AS membro, a.admin_option
FROM pg_auth_members a JOIN pg_roles r ON r.oid = a.roleid JOIN pg_roles m ON m.oid = a.member
WHERE m.rolname IN ('upp_dono', 'painel_app', 'motor_app') OR r.rolname IN ('upp_dono', 'painel_app', 'motor_app') ORDER BY 1, 2;

\echo == PAPEIS (configuracoes por papel, em todo o servidor ou neste banco)
SELECT r.rolname, coalesce(d.datname, '(todos os bancos)') AS banco, s.setconfig
FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole LEFT JOIN pg_database d ON d.oid = s.setdatabase
WHERE r.rolname IN ('upp_dono', 'painel_app', 'motor_app') AND (s.setdatabase = 0 OR d.datname = current_database()) ORDER BY 1, 2;

\echo == ESQUEMAS (dono e privilegios)
SELECT n.nspname, pg_get_userbyid(n.nspowner) AS dono, n.nspacl
FROM pg_namespace n WHERE n.nspname IN ('public', 'motor') ORDER BY 1;

\echo == PRIVILEGIOS PADRAO
SELECT pg_get_userbyid(defaclrole) AS papel, coalesce(n.nspname, '-') AS esquema, defaclobjtype, defaclacl
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace ORDER BY 1, 2, 3;

\echo == TABELAS (dono, RLS ligado, RLS forcado, privilegios)
SELECT n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS dono, c.relrowsecurity AS rls, c.relforcerowsecurity AS rls_forcado,
       (SELECT array_agg(x::text ORDER BY x::text) FROM unnest(c.relacl) x) AS privilegios
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'motor') AND c.relkind IN ('r', 'S', 'v', 'm', 'p') AND c.relname <> '_prisma_migrations'
ORDER BY 1, 2;

\echo == TABELAS SEM RLS (esperado: nenhuma de negocio)
SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity AND c.relname <> '_prisma_migrations' ORDER BY 1, 2;

\echo == PRIVILEGIOS POR COLUNA
SELECT n.nspname, c.relname, a.attname, (SELECT array_agg(x::text ORDER BY x::text) FROM unnest(a.attacl) x) AS privilegios
FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'motor') AND a.attacl IS NOT NULL AND NOT a.attisdropped ORDER BY 1, 2, 3;

\echo == POLITICAS DE ISOLAMENTO (RLS)
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public', 'motor') ORDER BY 1, 2, 3;

\echo == GATILHOS
SELECT n.nspname, c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) AS definicao
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname IN ('public', 'motor') ORDER BY 1, 2, 3;

\echo == FUNCOES (dono, security definer, volatilidade, configuracao, privilegios, corpo)
SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS argumentos, pg_get_userbyid(p.proowner) AS dono,
       p.prosecdef AS security_definer, p.provolatile, p.proleakproof, p.proconfig,
       (SELECT array_agg(x::text ORDER BY x::text) FROM unnest(p.proacl) x) AS privilegios, md5(pg_get_functiondef(p.oid)) AS md5_definicao
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'motor') AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
ORDER BY 1, 2, 3;

\echo == TIPOS (enums e valores)
SELECT t.typname, pg_get_userbyid(t.typowner) AS dono, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS valores
FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' GROUP BY 1, 2 ORDER BY 1;

\echo == COLUNAS
SELECT table_schema, table_name, row_number() OVER (PARTITION BY table_schema, table_name ORDER BY ordinal_position) AS posicao, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length, numeric_precision, numeric_scale
FROM information_schema.columns WHERE table_schema IN ('public', 'motor') AND table_name <> '_prisma_migrations' ORDER BY 1, 2, 3;

\echo == RESTRICOES
SELECT n.nspname, c.relname, k.conname, k.contype, pg_get_constraintdef(k.oid) AS definicao
FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'motor') AND c.relname <> '_prisma_migrations' ORDER BY 1, 2, 3;

\echo == INDICES
SELECT schemaname, tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname IN ('public', 'motor') AND tablename <> '_prisma_migrations' ORDER BY 1, 2, 3;

\echo == EXTENSOES
SELECT e.extname, n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace ORDER BY 1;
