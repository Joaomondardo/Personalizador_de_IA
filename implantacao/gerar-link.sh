#!/usr/bin/env bash
# Gera um link de entrada assinado (faz o papel do Uppchannel em testes) NO SERVIDOR.
# Uso: ./gerar-link.sh <uuid-da-conta> [--pessoa-id ID | --pessoa-id-terminal] [--pessoa-nome "Nome" | --pessoa-nome-terminal] [--validade-s 120]
# A conta Upp exige a pessoa. PARA A CONTA UPP USE --pessoa-id-terminal: o id é lido no terminal SEM ECO e passado ao contêiner por variável de ambiente
# (LINK_PESSOA_ID), fora da linha de comando (ps do host, docker inspect e histórico do shell). --pessoa-id ID continua aceito, com aviso (SEC-O8). Roda scripts/gerar-link-entrada.mjs num container efêmero (sem rede, rootfs somente
# leitura) que recebe SÓ UPPCHANNEL_SEGREDO_ENTRADA, SEGREDO_ENTRADA_ADMIN (conta Upp) e WEB_URL. Imprime apenas a URL, nunca o segredo.
# --pessoa-nome-terminal lê o nome no terminal (com eco) e o passa por LINK_PESSOA_NOME, também fora da linha de comando (nome de pessoa é dado pessoal).
# O link vale poucos segundos e é de uso único: não o guarde nem o cole em chat ou ticket.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"
[ $# -ge 1 ] || { sed -n '2,8p' "${BASH_SOURCE[0]}" >&2; exit 2; }
args=(); pedir=false; pedir_nome=false; extra=()
for a in "$@"; do
  case "$a" in
    --pessoa-id-terminal) pedir=true ;;
    --pessoa-nome-terminal) pedir_nome=true ;;
    --pessoa-id) log "AVISO: --pessoa-id com valor fica visível em ps e no histórico do shell; para a conta Upp use --pessoa-id-terminal." >&2; args+=("$a") ;;
    *) args+=("$a") ;;
  esac
done
if $pedir; then
  [ -t 0 ] || { erro "--pessoa-id-terminal exige um terminal interativo."; exit 1; }
  read -r -s -p "Id da pessoa (sem eco): " LINK_PESSOA_ID; echo >&2
  [ -n "$LINK_PESSOA_ID" ] || { erro "Id vazio."; exit 1; }
  export LINK_PESSOA_ID; extra=(-e LINK_PESSOA_ID)
fi
if $pedir_nome; then
  [ -t 0 ] || { erro "--pessoa-nome-terminal exige um terminal interativo."; exit 1; }
  read -r -p "Nome da pessoa: " LINK_PESSOA_NOME
  [ -n "$LINK_PESSOA_NOME" ] || { erro "Nome vazio."; exit 1; }
  export LINK_PESSOA_NOME; extra+=(-e LINK_PESSOA_NOME)
fi
exigir_env
img="$(imagem preparar)"
docker image inspect "$img" >/dev/null 2>&1 || { erro "Imagem $img não encontrada (rode implantar.sh ou enviar-imagens.sh)."; exit 1; }
# Variáveis passadas por nome (-e NOME): o valor vem do ambiente deste processo, não da linha de comando.
UPPCHANNEL_SEGREDO_ENTRADA="$(valor_env UPPCHANNEL_SEGREDO_ENTRADA)"
SEGREDO_ENTRADA_ADMIN="$(valor_env SEGREDO_ENTRADA_ADMIN)"   # só a conta Upp usa; o script escolhe o segredo pelo tipo da conta
WEB_URL="$(valor_env WEB_URL)"
export UPPCHANNEL_SEGREDO_ENTRADA SEGREDO_ENTRADA_ADMIN WEB_URL
exec docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  -e UPPCHANNEL_SEGREDO_ENTRADA -e SEGREDO_ENTRADA_ADMIN -e WEB_URL ${extra[@]+"${extra[@]}"} \
  "$img" node scripts/gerar-link-entrada.mjs "${args[@]}"
