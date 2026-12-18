#!/usr/bin/env bash
# Bootstrap do PRIMEIRO MASTER da conta Upp (docs/operacao.md; C9, SEC-12).
# Invólucro de implantacao/bootstrap-master.sql: roda `psql -1` no contêiner do banco COMO upp_dono, com os valores lidos do TERMINAL.
#
# QUEM RODA: só um OPERADOR HUMANO autorizado da Upp, num terminal interativo (recusa se a entrada ou a saída não for TTY: nunca um agente,
#   nunca um pipe ou cron). Só com a identidade fornecida pelo responsável pelo produto (Q3). Nunca invente nem reutilize um id.
# QUANDO: entre as duas fases do implantar.sh (depois de ./implantar.sh --ate-migracoes, antes de ./implantar.sh).
# USO:
#   ./bootstrap-master.sh                  ENSAIO (padrão): confere tudo e desfaz (ROLLBACK). Não grava.
#   ./bootstrap-master.sh aplicar=sim      ensaio + confirmação digitada + backup (pg_dump -Fc) + gravação (COMMIT).
#   --sem-backup                           pula o backup do modo aplicar=sim (só se acabou de fazer um, na fase 1).
# VALORES: pedidos no terminal (pessoa_id sem eco e com repetição). Nunca por argumento nem arquivo, nunca impressos. Chegam ao psql por
#   VARIÁVEL DE AMBIENTE do contêiner (\getenv) e são usados no SQL só como :'var'/set_config. Não aparecem em `ps`.
# O SQL aborta sem gravar se: livro de administradores ausente (migração inicial); id fora do formato ou com prefixo reservado (demo-, aceite-, e2e-); livro com linha reservada; já há MASTER.
# REGISTRO: docs/operacao.md recebe a data, o operador e que houve um bootstrap. SEM a pessoa_id.
set -euo pipefail
umask 077
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"

aplicar=nao; sem_backup=false
for a in "$@"; do
  case "$a" in
    aplicar=sim) aplicar=sim ;;
    --sem-backup) sem_backup=true ;;
    -h|--help) sed -n '2,17p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) erro "Argumento desconhecido. Valores nunca vão por argumento: o script os pede no terminal. Uso: ./bootstrap-master.sh [aplicar=sim] [--sem-backup]"; exit 2 ;;
  esac
done

exigir_terminal
exigir_env
travar
command -v docker >/dev/null || { erro "Docker não instalado."; exit 1; }
if ! BANCO_EXTERNO_VAL && ! banco_rodando; then erro "O banco não está em execução (rode ./implantar.sh --ate-migracoes antes)."; exit 1; fi

limpar() { unset UPP_B_PESSOA UPP_B_ROTULO UPP_B_RESPONSAVEL UPP_B_MOTIVO a b; }
trap limpar EXIT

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

echo "Bootstrap do primeiro MASTER da conta Upp. Modo: $([ "$aplicar" = sim ] && echo 'APLICAR (ensaio, confirmação, backup e gravação)' || echo 'ENSAIO (não grava)')."
echo "Use só a identidade fornecida pelo responsável pelo produto. Homologação: id fictício SEM prefixo reservado."
ler_oculto UPP_B_PESSOA "Id da pessoa no Uppchannel (pessoa_id)"
echo "AVISO: o motivo e o nome ficam gravados PERMANENTEMENTE no livro e na auditoria. Não escreva dado sensível nem motivo pessoal (saúde, disciplina); descreva só o motivo administrativo." >&2
ler_visivel UPP_B_ROTULO "Nome para exibição (pessoa_rotulo, 3 a 80 caracteres)"
ler_visivel UPP_B_RESPONSAVEL "Seu nome, de operador (responsavel)"
ler_visivel UPP_B_MOTIVO "Motivo (3 a 500 caracteres)"
export UPP_B_PESSOA UPP_B_ROTULO UPP_B_RESPONSAVEL UPP_B_MOTIVO

rodar_sql() { # aplicar=nao|sim ; o SQL sai por stdin; os valores vão por ambiente do contêiner (-e NOME), nunca por argumento
  {
    printf '%s\n' '\getenv pessoa_id UPP_B_PESSOA' '\getenv pessoa_rotulo UPP_B_ROTULO' '\getenv responsavel UPP_B_RESPONSAVEL' '\getenv motivo UPP_B_MOTIVO'
    cat "$AQUI/bootstrap-master.sql"
  } | psql_dono -e UPP_B_PESSOA -e UPP_B_ROTULO -e UPP_B_RESPONSAVEL -e UPP_B_MOTIVO -1 -v ON_ERROR_STOP=1 -v "aplicar=$1" -f -
}

log "Ensaio (nada é gravado)."
rodar_sql nao || { erro "O ensaio falhou; nada foi gravado. Corrija a causa e repita."; exit 1; }
if [ "$aplicar" != "sim" ]; then
  log "Ensaio concluído. Para gravar: ./bootstrap-master.sh aplicar=sim (você digitará os valores de novo)."
  exit 0
fi

read -r -p 'O ensaio passou. Digite APLICAR para gravar o primeiro MASTER: ' resp
[ "$resp" = "APLICAR" ] || { echo "Cancelado. Nada foi gravado."; exit 1; }
if $sem_backup; then log "AVISO: --sem-backup: sem pg_dump antes da gravação."; else
  log "Backup antes de gravar."
  "$AQUI/backup.sh" antes-bootstrap-master || { erro "Backup falhou; nada foi gravado."; exit 1; }
fi
log "Gravando."
rodar_sql sim || { erro "A gravação falhou (transação revertida); confira se o livro mudou antes de repetir."; exit 1; }
log "Concluído. Registre em docs/operacao.md: data, operador e que houve um bootstrap (SEM a pessoa_id)."
log "Próximos passos: ./implantar.sh (fase 2, com as travas); depois o primeiro MASTER entra por link assinado e concede o segundo pela tela."
