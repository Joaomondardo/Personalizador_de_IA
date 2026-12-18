#!/usr/bin/env bash
# Gera um link de entrada assinado (faz o papel do Uppchannel em testes) NO SERVIDOR.
# Uso: ./gerar-link.sh <uuid-da-conta | upp> [--pessoa-id ID | --pessoa-id-terminal] [--pessoa-nome "Nome" | --pessoa-nome-terminal] [--validade-s 120]
# A conta Upp assina com outro segredo. O script pergunta ao banco qual é a conta Upp: "upp" no lugar do uuid, ou o uuid dela, bastam. --conta-upp
# só é preciso quando o banco não pode ser consultado (banco parado): aí o script avisa. A conta Upp exige a pessoa. PARA A CONTA UPP USE --pessoa-id-terminal: o id é lido no terminal SEM ECO e passado ao contêiner por variável de ambiente
# (LINK_PESSOA_ID), fora da linha de comando (ps do host, docker inspect e histórico do shell). --pessoa-id ID continua aceito, com aviso (SEC-O8). Roda scripts/gerar-link-entrada.mjs num container efêmero (sem rede, rootfs somente
# leitura) que recebe SÓ UPPCHANNEL_SEGREDO_ENTRADA, SEGREDO_ENTRADA_ADMIN (conta Upp) e WEB_URL. Imprime apenas a URL, nunca o segredo.
# --pessoa-nome-terminal lê o nome no terminal (com eco) e o passa por LINK_PESSOA_NOME, também fora da linha de comando (nome de pessoa é dado pessoal).
# O link vale poucos segundos e é de uso único: não o guarde nem o cole em chat ou ticket.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"
[ $# -ge 1 ] || { sed -n '2,9p' "${BASH_SOURCE[0]}" >&2; exit 2; }
args=(); pedir=false; pedir_nome=false; extra=(); disse_upp=false
for a in "$@"; do
  case "$a" in
    --pessoa-id-terminal) pedir=true ;;
    --pessoa-nome-terminal) pedir_nome=true ;;
    --conta-upp) disse_upp=true; args+=("$a") ;;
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

# Id da conta Upp (a única com `master`), lido do banco como dono do esquema. Falha (sem imprimir nada) se o banco não responde ou não há conta Upp.
id_da_conta_upp() {
  local saida
  saida="$(printf '%s\n' 'SELECT id FROM tenants WHERE master;' | psql_dono -At -v ON_ERROR_STOP=1 2>/dev/null)" || return 1
  saida="$(printf '%s' "$saida" | tr -d '[:space:]' | tr 'A-F' 'a-f')"
  [[ "$saida" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || return 1
  printf '%s' "$saida"
}
# O contêiner que assina o link não tem rede nem acesso ao banco: é AQUI que se descobre se a conta pedida é a conta Upp (segredo de administrador).
# Antes, sem --conta-upp, o link da conta Upp saía assinado com o segredo do Uppchannel e a API o recusava.
[ ${#args[@]} -ge 1 ] || { erro "Informe o uuid da conta (ou upp)."; exit 2; }
conta="$(printf '%s' "${args[0]}" | tr 'A-Z' 'a-z')"
if [ "$conta" = "upp" ] || ! $disse_upp; then
  id_upp="$(id_da_conta_upp || true)"
  if [ "$conta" = "upp" ]; then
    [ -n "$id_upp" ] || { erro "Não foi possível ler a conta Upp no banco (banco parado ou migrações não aplicadas). Informe o uuid da conta Upp com --conta-upp."; exit 1; }
    args[0]="$id_upp"
    $disse_upp || args+=(--conta-upp)
  elif [ -z "$id_upp" ]; then
    log "AVISO: não foi possível consultar o banco para saber se esta é a conta Upp; o link sai assinado como conta cliente. Se for a conta Upp, repita com --conta-upp." >&2
  elif [ "$conta" = "$id_upp" ]; then
    args+=(--conta-upp)
  fi
fi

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
