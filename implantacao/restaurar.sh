#!/usr/bin/env bash
# Restaura um dump (-Fc) feito pelo backup.sh. DESTRUTIVO: substitui os dados do banco inteiro pelo horário do dump.
# Uso: ./restaurar.sh /opt/uppia/backups/uppia-AAAAMMDD-HHMMSS-auto.dump [--sim]
# Antes de restaurar, faz um backup de segurança do estado atual e PARA proxy, web, api e motor
# (o motor também é parado). Só para banco interno (banco gerenciado: use o painel do provedor ou pg_restore manual).
# O .env não faz parte do dump: a CHAVE_CREDENCIAIS do .env precisa ser a mesma da época do dump.
# Só aceita dump da MESMA versão de schema (última migração em _prisma_migrations) do banco já migrado: o pg_restore --clean só apaga
# objetos que existem no dump, então um dump de schema mais antigo deixaria objetos órfãos (função execution_traces_definir_tx_id,
# tabela execution_traces com FK em tenants) e quebraria o restauro. Para dump antigo, ver docs/operacao.md.
# Papéis da conta Upp (migração inicial, SEC-D1): o dump traz o corpo da função
# upp_aceita_pessoas_ficticias() do ambiente de origem (um dump de desenvolvimento a traz como TRUE). Por isso, DEPOIS do pg_restore, este script a
# recria como FALSE (corpo idêntico ao da migração inicial). Com NODE_ENV=production, recusa dump/banco com linha de prefixo reservado (demo-, aceite-, e2e-)
# no livro upp_role_grants: restaure um backup limpo (o livro nunca se apaga). Nenhuma mensagem mostra pessoa_id.
set -euo pipefail
umask 077
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"

dump="${1:-}"; confirmado="${2:-}"
[ -n "$dump" ] && [ -f "$dump" ] || { erro "Informe o arquivo de dump existente."; exit 2; }
exigir_env
travar
if BANCO_EXTERNO_VAL; then erro "BANCO_EXTERNO=true: restaure pelo provedor ou com pg_restore manual."; exit 1; fi

echo "ATENÇÃO: isto substitui TODO o banco 'personalizador' pelo conteúdo de $(basename "$dump")."
echo "Tudo gravado depois do horário do dump será perdido (agentes, versões, auditoria, testes)."
if [ "$confirmado" != "--sim" ]; then
  read -r -p 'Digite RESTAURAR para continuar: ' resp
  [ "$resp" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }
fi

log "Subindo o banco."
dc up -d --wait banco

# Última migração registrada DENTRO do dump (lê só a tabela _prisma_migrations; nada é alterado no banco).
# No COPY do pg_restore, migration_name é a 4a coluna (id, checksum, finished_at, migration_name, ...).
versao_dump="$(dc exec -T banco pg_restore -a -t _prisma_migrations -f - < "$dump" \
  | awk -F'\t' '/^COPY .*_prisma_migrations /{d=1;next} /^\\\.$/{d=0} d{print $4}' | LC_ALL=C sort | tail -n 1)" \
  || { erro "Não consegui ler o dump (não é um arquivo -Fc válido?)."; exit 1; }
[ -n "$versao_dump" ] || { erro "O dump não tem migrações registradas em _prisma_migrations; recuso restaurar."; exit 1; }

# Produção: um dump com pessoa fictícia (prefixo reservado) no livro de MASTERs é recusado ANTES de qualquer mudança (só lê o dump; imprime só contagem).
versao_ge() { [ "$(printf '%s\n%s\n' "$1" "$2" | LC_ALL=C sort | head -n1)" = "$2" ]; }   # $1 >= $2, comparação de bytes (como o resto do script)
em_producao=false; [ "$(valor_env NODE_ENV)" = "production" ] && em_producao=true
if $em_producao; then
  toc_dump="$(dc exec -T banco pg_restore -l < "$dump")" || { erro "Não consegui listar o dump."; exit 1; }
  if grep -q 'TABLE DATA public upp_role_grants ' <<<"$toc_dump"; then
    reservadas_dump="$(dc exec -T banco pg_restore -a -t upp_role_grants -f - < "$dump" | awk -F'\t' '
      /^COPY .*upp_role_grants \(/ { l=$0; sub(/^[^(]*\(/, "", l); sub(/\).*$/, "", l); n=split(l, c, ", "); col=0
        for (i=1;i<=n;i++) { g=c[i]; gsub(/"/, "", g); if (g=="pessoa_id") col=i }
        d=1; next }
      /^\\\.$/ { d=0 }
      d && col { p=tolower($col); if (p ~ /^(demo-|aceite-|e2e-)/) k++ }
      END { print k+0 }')" || { erro "Não consegui ler o livro de administradores do dump."; exit 1; }
    [[ "$reservadas_dump" =~ ^[0-9]+$ ]] || { erro "Leitura do livro de administradores do dump deu resultado inesperado; recuso restaurar."; exit 1; }
    if [ "$reservadas_dump" -gt 0 ]; then
      erro "O dump tem $reservadas_dump linha(s) de pessoa fictícia (prefixo reservado) no livro de administradores da Upp. Recuso restaurar em produção."
      erro "Use um backup limpo (de produção ou homologação). O livro de concessões não se apaga."
      exit 1
    fi
  elif versao_ge "$versao_dump" "0001_inicial"; then
    # Fail closed: todo dump do v2 tem o livro desde a migração inicial; se o sumário não lista a tabela (formato inesperado ou dump adulterado),
    # não dá para conferir o livro.
    erro "O dump não lista a tabela do livro de administradores no sumário; não consigo conferir. Recuso restaurar."
    exit 1
  fi
fi

if ! "$AQUI/backup.sh" antes-restaurar; then erro "Backup de segurança falhou; abortando."; exit 1; fi

log "Parando proxy, web, api e motor."
dc stop proxy web api motor >/dev/null || { erro "Falha ao parar os serviços; abortando antes de tocar no banco."; exit 1; }
ativos="$(servicos_nao_parados api motor)" || { erro "Não consegui consultar o estado dos serviços; recuso restaurar."; exit 1; }
if [ -n "$ativos" ]; then
  erro "O serviço $ativos não está parado (inclui reiniciando); recuso restaurar (cursores abertos e o passo de tx_id exigem API e motor parados). Pare e rode de novo."
  exit 1
fi

log "Garantindo papéis e migrações (preparar --sem-seed)."
dc --profile preparar run --rm preparar node scripts/preparar-banco.mjs --sem-seed

versao_banco="$(dc exec -T banco psql -U upp_dono -d personalizador -tAc \
  "SELECT max(migration_name) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL" | tr -d '[:space:]')"
if [ "$versao_dump" != "$versao_banco" ]; then
  erro "Versão de schema diferente: dump=$versao_dump, banco migrado=$versao_banco. Recuso restaurar (o --clean deixaria objetos órfãos)."
  erro "Nada foi restaurado; proxy, web, api e motor seguem PARADOS. Use um dump da mesma versão, ou rode ./implantar.sh --sem-backup --sem-build para subir de novo (docs/operacao.md)."
  exit 1
fi

# SEC-D1/SEC-O5: o --clean recriou upp_aceita_pessoas_ficticias() com o corpo do dump. Recria como FALSE (corpo idêntico ao da migração inicial) como upp_dono.
# Tolera banco/dump sem a função: só age se ela existir. Idempotente. Também roda por trap se o pg_restore falhar no meio (as funções vêm no
# pré-dados e já podem ter sido recriadas com o corpo do dump): nunca deixar o sinal verdadeiro depois de um restauro que falhou.
recriar_sinal_falso() {
  local tem sinal
  tem="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT to_regprocedure('public.upp_aceita_pessoas_ficticias()') IS NOT NULL;
SQL
)" || { erro "Não consegui consultar o sinal de ambiente após o restauro. Serviços seguem PARADOS; NÃO suba a API com 'docker compose up': rode ./implantar.sh."; return 1; }
  [ "$tem" = "t" ] || { log "Sem a função do sinal (banco sem a migração inicial): nada a recriar."; return 0; }
  psql_dono -v ON_ERROR_STOP=1 -qAX >/dev/null <<'SQL' || { erro "Falha ao recriar o sinal de ambiente. Serviços seguem PARADOS; NÃO suba a API antes de corrigir."; return 1; }
CREATE OR REPLACE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean
  LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$ SELECT false $$;
SQL
  sinal="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT public.upp_aceita_pessoas_ficticias();
SQL
)" || return 1
  [ "$sinal" = "f" ] || { erro "O sinal de ambiente não ficou falso após recriar. Serviços seguem PARADOS."; return 1; }
}
sair_do_restauro() { local rc=$?; trap - EXIT; if [ "$rc" -ne 0 ]; then recriar_sinal_falso || true; fi; exit "$rc"; }

log "Restaurando."
trap sair_do_restauro EXIT   # se o pg_restore falhar no meio, recria o sinal como falso antes de sair (SEC-O5)
dc exec -T banco pg_restore -U upp_dono -d personalizador --clean --if-exists --no-owner --exit-on-error < "$dump"

log "Recriando o sinal de ambiente das pessoas fictícias como falso."
recriar_sinal_falso || exit 1
trap - EXIT
# Em produção, o livro restaurado não pode ter linha de prefixo reservado (confere de novo no banco; mensagem sem pessoa_id). Só se o livro existe.
if $em_producao && [ "$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT to_regclass('public.upp_role_grants') IS NOT NULL AND to_regprocedure('public.upp_pessoa_reservada(text)') IS NOT NULL;
SQL
)" = "t" ]; then
  reservadas="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT count(*) FROM public.upp_role_grants g WHERE public.upp_pessoa_reservada(g.pessoa_id);
SQL
)" || { erro "Não consegui conferir o livro de administradores. Serviços seguem PARADOS."; exit 1; }
  [[ "$reservadas" =~ ^[0-9]+$ ]] || { erro "Conferência do livro de administradores deu resultado inesperado. Serviços seguem PARADOS."; exit 1; }
  if [ "$reservadas" -gt 0 ]; then
    erro "O livro de administradores restaurado tem $reservadas linha(s) de pessoa fictícia (prefixo reservado). Em produção isso não é aceito."
    erro "Serviços seguem PARADOS. Restaure um backup limpo (o livro não se apaga) antes de subir a API."
    exit 1
  fi
fi

log "Normalizando tx_id do rastro (a lista de conversas depende dele; ver docs/operacao.md)."
norm_rc=0
saida_norm="$(dc exec -T banco psql -U upp_dono -d personalizador -v ON_ERROR_STOP=1 < "$AQUI/normalizar-tx-id.sql" 2>&1)" || norm_rc=$?
printf '%s\n' "$saida_norm"
if [ "$norm_rc" -ne 0 ]; then
  erro "A normalização de tx_id FALHOU (transação revertida; o gatilho de imutabilidade segue habilitado). Depois do implantar.sh, reexecute: psql -U upp_dono -d personalizador -v ON_ERROR_STOP=1 -f implantacao/normalizar-tx-id.sql (com a API parada)."
elif printf '%s' "$saida_norm" | grep -q 'normalizar-tx-id: PULADO'; then
  log "Normalização de tx_id PULADA: o dump não tem execution_traces.tx_id; nada a normalizar."
fi

log "Restauração concluída. Rode ./implantar.sh --sem-backup --sem-build para reaplicar migrações pendentes e subir tudo."
echo "Obs.: o dump pode ter devolvido _prisma_migrations a um estado anterior (as migrações são idempotentes; ver docs/operacao.md)."
[ "$norm_rc" -eq 0 ] || exit 1
