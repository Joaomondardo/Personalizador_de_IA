#!/usr/bin/env bash
# Lista e retira os acessos de EQUIPE da Upp, no servidor (docs/operacao.md, "Voltar a API"; DEV-361, P13).
# Invólucro de implantacao/acessos-de-equipe.sql: roda `psql -1` no contêiner do banco COMO upp_dono, com os valores lidos do TERMINAL.
#
# QUEM RODA: só um OPERADOR HUMANO autorizado da Upp, num terminal interativo (recusa se a entrada ou a saída não for TTY).
# QUANDO: antes de voltar a API para uma versão sem a migração 0018 (retirar=todos: a versão anterior trataria a equipe como administradora),
#   ou quando a tela "Administradores da Upp" não estiver disponível. Nunca mexe em administrador.
# USO:
#   ./acessos-de-equipe.sh                             LISTA quem tem acesso de equipe hoje. Não grava.
#   ./acessos-de-equipe.sh retirar=todos               ENSAIO (padrão): confere tudo e desfaz (ROLLBACK). Não grava.
#   ./acessos-de-equipe.sh retirar=um                  o mesmo ensaio, para uma pessoa só (o identificador é pedido no terminal).
#   ./acessos-de-equipe.sh retirar=todos aplicar=sim   ensaio + confirmação digitada + backup (pg_dump -Fc) + gravação (COMMIT).
#   --sem-backup                                       pula o backup do modo aplicar=sim (só se acabou de fazer um).
# VALORES: pedidos no terminal (identificadores sem eco e com repetição). Nunca por argumento nem arquivo. Chegam ao psql por VARIÁVEL DE AMBIENTE
#   do contêiner (\getenv) e são usados no SQL só como :'var'/set_config. Não aparecem em `ps`.
# Pode rodar com a API no ar: quem perde o acesso sai em até 15 segundos.
set -euo pipefail
umask 077
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"

quem=""; aplicar=nao; sem_backup=false
uso="Uso: ./acessos-de-equipe.sh [retirar=todos|retirar=um] [aplicar=sim] [--sem-backup]"
for a in "$@"; do
  case "$a" in
    retirar=todos) quem=todos ;;
    retirar=um) quem=um ;;
    aplicar=sim) aplicar=sim ;;
    --sem-backup) sem_backup=true ;;
    -h|--help) sed -n '2,18p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) erro "Argumento desconhecido. Identificadores nunca vão por argumento: o script os pede no terminal. $uso"; exit 2 ;;
  esac
done
[ -n "$quem" ] || [ "$aplicar" = nao ] || { erro "aplicar=sim só vale com retirar=todos ou retirar=um. $uso"; exit 2; }

exigir_terminal
exigir_env
travar
command -v docker >/dev/null || { erro "Docker não instalado."; exit 1; }
if ! BANCO_EXTERNO_VAL && ! banco_rodando; then erro "O banco não está em execução."; exit 1; fi

limpar() { unset UPP_E_PESSOA UPP_E_AUTORIZA UPP_E_OPERADOR UPP_E_MOTIVO a b; }
trap limpar EXIT

listar() { psql_dono -1 -v ON_ERROR_STOP=1 -v modo=listar -f - < "$AQUI/acessos-de-equipe.sql"; }

lista="$(listar)" || { erro "Não consegui ler os acessos."; exit 1; }
printf '%s\n' "$lista"
[ -n "$quem" ] || exit 0
if [[ "$lista" == *"Acessos de equipe vigentes: 0" ]]; then log "Não há nada a retirar."; exit 0; fi

ler_oculto() { # variável, texto do pedido: sem eco, com repetição
  local a b
  read -r -s -p "$2 (sem eco): " a; echo >&2
  read -r -s -p "Repita para conferir: " b; echo >&2
  [ -n "$a" ] && [ "$a" = "$b" ] || { erro "Valor vazio ou diferente na repetição. Nada foi gravado."; exit 1; }
  printf -v "$1" '%s' "$a"
}
ler_visivel() { # variável, texto do pedido
  local a
  read -r -p "$2: " a
  [ -n "$a" ] || { erro "Valor vazio. Nada foi gravado."; exit 1; }
  printf -v "$1" '%s' "$a"
}

echo "Retirar acesso de equipe: $quem. Modo: $([ "$aplicar" = sim ] && echo 'APLICAR (ensaio, confirmação, backup e gravação)' || echo 'ENSAIO (não grava)')."
UPP_E_PESSOA=""
[ "$quem" = todos ] || ler_oculto UPP_E_PESSOA "Identificador de quem perde o acesso (pessoa_id)"
ler_oculto UPP_E_AUTORIZA "Identificador do administrador que autoriza (pessoa_id)"
echo "AVISO: o seu nome e o motivo ficam gravados PERMANENTEMENTE no livro e na auditoria. Não escreva dado sensível nem motivo pessoal (saúde, disciplina); descreva só o motivo administrativo." >&2
ler_visivel UPP_E_OPERADOR "Seu nome, de operador (até 180 caracteres)"
ler_visivel UPP_E_MOTIVO "Motivo (3 a 500 caracteres)"
export UPP_E_PESSOA UPP_E_AUTORIZA UPP_E_OPERADOR UPP_E_MOTIVO

rodar_sql() { # aplicar=nao|sim ; o SQL sai por stdin; os valores vão por ambiente do contêiner (-e NOME), nunca por argumento
  {
    printf '%s\n' '\getenv pessoa_id UPP_E_PESSOA' '\getenv autoriza UPP_E_AUTORIZA' '\getenv operador UPP_E_OPERADOR' '\getenv motivo UPP_E_MOTIVO'
    cat "$AQUI/acessos-de-equipe.sql"
  } | psql_dono -e UPP_E_PESSOA -e UPP_E_AUTORIZA -e UPP_E_OPERADOR -e UPP_E_MOTIVO -1 -v ON_ERROR_STOP=1 -v modo=retirar -v "quem=$quem" -v "aplicar=$1" -f -
}

log "Ensaio (nada é gravado)."
rodar_sql nao || { erro "O ensaio falhou; nada foi gravado. Corrija a causa e repita."; exit 1; }
if [ "$aplicar" != "sim" ]; then
  log "Ensaio concluído. Para gravar: ./acessos-de-equipe.sh retirar=$quem aplicar=sim (você digitará os valores de novo)."
  exit 0
fi

read -r -p 'O ensaio passou. Digite RETIRAR para gravar: ' resp
[ "$resp" = "RETIRAR" ] || { echo "Cancelado. Nada foi gravado."; exit 1; }
if $sem_backup; then log "AVISO: --sem-backup: sem pg_dump antes da gravação."; else
  log "Backup antes de gravar."
  "$AQUI/backup.sh" antes-retirar-equipe || { erro "Backup falhou; nada foi gravado."; exit 1; }
fi
log "Gravando."
rodar_sql sim || { erro "A gravação falhou (transação revertida); liste os acessos antes de repetir."; exit 1; }
log "Concluído. Registre em docs/operacao.md, seção 7: data, operador, quem autorizou e motivo (SEM a pessoa_id)."
