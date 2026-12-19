#!/usr/bin/env bash
# Funções comuns (usado por implantar.sh, backup.sh, restaurar.sh e gerar-link.sh). Não execute direto.
# Nunca imprime o conteúdo do .env.
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARQUIVO_ENV="${ARQUIVO_ENV:-$AQUI/.env}"
COMPOSE_ARQ="$AQUI/docker-compose.producao.yml"

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
erro() { printf 'ERRO: %s\n' "$*" >&2; }

# Lê UMA variável do .env sem executar o arquivo (sem source) e sem imprimir.
valor_env() {
  local nome="$1" linha
  linha="$(grep -E "^${nome}=" "$ARQUIVO_ENV" | tail -n1 || true)"
  printf '%s' "${linha#*=}"
}

exigir_env() {
  [ -f "$ARQUIVO_ENV" ] || { erro "Arquivo $ARQUIVO_ENV não existe. Rode ./gerar-env.sh primeiro."; exit 1; }
  local modo
  modo="$(stat -c '%a' "$ARQUIVO_ENV" 2>/dev/null || echo '?')"
  if [ "$modo" != "600" ] && [ "$modo" != "400" ]; then
    erro "Permissão do .env é $modo; use chmod 600 $ARQUIVO_ENV."; exit 1
  fi
}

# Trava simples: implantar, backup e restaurar não rodam ao mesmo tempo. Quem chama outro script nosso
# (implantar -> backup) já segura a trava: UPPIA_TRAVA=1 é herdado pelo filho.
travar() {
  [ -n "${UPPIA_TRAVA:-}" ] && return 0
  if ! command -v flock >/dev/null 2>&1; then log "AVISO: flock ausente; sem trava entre operações."; return 0; fi
  exec 9>"${UPPIA_TRAVA_ARQ:-/tmp/uppia-operacao.lock}"
  flock -n 9 || { erro "Outra operação (implantar, backup ou restaurar) está em andamento. Tente depois."; exit 1; }
  export UPPIA_TRAVA=1
}

BANCO_EXTERNO_VAL() { [ "$(valor_env BANCO_EXTERNO)" = "true" ]; }

# docker compose com o .env de produção e o profile do banco interno (quando não é externo).
dc() {
  local perfis=()
  if ! BANCO_EXTERNO_VAL; then perfis=(--profile banco-interno); fi
  docker compose -f "$COMPOSE_ARQ" --env-file "$ARQUIVO_ENV" "${perfis[@]}" "$@"
}

banco_rodando() {
  ! BANCO_EXTERNO_VAL && [ -n "$(dc ps --status running -q banco 2>/dev/null || true)" ]
}

ram_mb() { awk '/^MemTotal:/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0; }

# Nome completo de uma imagem, igual ao do Compose: REGISTRO/PREFIXO_IMAGEM<nome>:VERSAO_IMAGEM.
# Sem registro: uppia/motor:local. Com o GitHub: ghcr.io/joaomondardo/uppia-motor:<SHA curto>.
imagem() {
  local r p v; r="$(valor_env REGISTRO)"; p="$(valor_env PREFIXO_IMAGEM)"; v="$(valor_env VERSAO_IMAGEM)"
  printf '%s/%s%s:%s' "${r:-uppia}" "$p" "$1" "${v:-local}"
}

# psql como upp_dono (dono das migrações). O SQL vem pela entrada padrão; os argumentos extras vão ao psql.
# Para passar valores sem pô-los na linha de comando (visível em ps), use `-e NOME` ANTES dos argumentos do psql: o valor vem do
# ambiente deste processo (export NOME antes), nunca da linha de comando. Funciona com banco interno (docker exec no contêiner do
# banco) e com banco externo (contêiner efêmero do cliente psql, URL por variável de ambiente).
psql_dono() {
  local envs=()
  while [ "${1:-}" = "-e" ]; do envs+=(-e "$2"); shift 2; done
  # -X: nunca lê ~/.psqlrc nem PSQLRC (um \set ECHO queries imprimiria os valores interpolados; SEC-O2).
  if BANCO_EXTERNO_VAL; then
    # A senha vai por PGPASSWORD e a URL segue SEM senha: argumento de contêiner é visível em ps/proc do host (SEC-O1).
    separar_url_banco "$(valor_env DATABASE_URL_DONO)"
    DB_URL_DONO="$DB_URL_SEM_SENHA" PGPASSWORD="$DB_SENHA" docker run --rm -i -e DB_URL_DONO -e PGPASSWORD "${envs[@]}" pgvector/pgvector:pg16 \
      sh -c 'exec psql -X "$DB_URL_DONO" "$@"' psql_dono "$@"
    local rc=$?; unset DB_URL_SEM_SENHA DB_SENHA; return "$rc"
  else
    local cid; cid="$(dc ps -q banco 2>/dev/null || true)"
    [ -n "$cid" ] || { erro "O contêiner do banco não está em execução."; return 1; }
    docker exec -i "${envs[@]}" "$cid" psql -X -U upp_dono -d personalizador "$@"
  fi
}

# Separa a senha de uma URL postgresql://usuario:senha@host:porta/banco[?opções]. Define DB_URL_SEM_SENHA (sem a senha) e DB_SENHA (decodificada,
# pronta para PGPASSWORD). A senha precisa estar em URL-encode no .env (docs/operacao.md). Nada é impresso. O chamador faz unset das duas.
separar_url_banco() {
  local url="$1" esq resto info s
  esq="${url%%://*}://"; resto="${url#*://}"
  DB_SENHA=""; DB_URL_SEM_SENHA="$url"
  case "$resto" in *@*) ;; *) return 0 ;; esac
  info="${resto%@*}"
  case "$info" in
    *:*) s="${info#*:}"
         s="${s//\\/\\\\}"             # barras invertidas literais não podem virar escape no printf %b
         printf -v DB_SENHA '%b' "${s//%/\\x}"   # %40 -> \x40 -> @
         DB_URL_SEM_SENHA="${esq}${info%%:*}@${resto##*@}" ;;
  esac
}

# Serviços (nomes) entre os informados cujo estado NÃO é exited/dead (running, restarting, created, paused...). Vazio = todos parados ou ausentes.
# Usa `ps -a` porque `--status running` não enxerga contêiner em laço de reinício (SEC-O4a).
servicos_nao_parados() {
  local saida s st
  saida="$(dc ps -a --format '{{.Service}} {{.State}}' "$@")" || return 2
  while read -r s st; do
    [ -n "$s" ] || continue
    case "$st" in exited|dead) ;; *) printf '%s ' "$s" ;; esac
  done <<<"$saida"
}

# Termina com erro se o operador não está num terminal (scripts de escrita manual: só operador humano, nunca agente nem pipe).
exigir_terminal() {
  if [ ! -t 0 ] || [ ! -t 1 ]; then
    erro "Este script só roda num terminal interativo, por um operador humano (a entrada e a saída precisam ser TTY)."
    exit 1
  fi
}
