#!/usr/bin/env bash
# Gera o .env de produção NO SERVIDOR, com segredos aleatórios (openssl). Nunca imprime valores, nunca sobrescreve.
# Uso: ./gerar-env.sh [--dominio app.exemplo.com] [--ip 203.0.113.10] [--aceito-http] [--perfil auto|2gb|4gb] [--arquivo caminho/.env]
#   com --dominio: WEB_URL=https://<dominio> e HTTPS automático.
#   sem --dominio: modo HOMOLOGAÇÃO, WEB_URL=http://<ip> (use --ip; sem ele tenta o IP principal da máquina).
#                  HTTP puro só com consentimento: --aceito-http grava HOMOLOGACAO_HTTP=sim (sem ele o implantar.sh recusa).
#   --perfil: limites de memória (auto = pela RAM da máquina: menos de 3,5 GB usa o perfil de 2 GB).
set -euo pipefail
umask 077

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
modelo="$aqui/env.producao.exemplo"
destino="$aqui/.env"
dominio=""
ip=""
aceito_http="nao"
perfil="auto"

while [ $# -gt 0 ]; do
  case "$1" in
    --dominio) dominio="${2:-}"; shift 2 ;;
    --ip) ip="${2:-}"; shift 2 ;;
    --aceito-http) aceito_http="sim"; shift ;;
    --perfil) perfil="${2:-}"; shift 2 ;;
    --arquivo) destino="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,9p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "Argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done

command -v openssl >/dev/null || { echo "openssl não encontrado." >&2; exit 1; }
[ -f "$modelo" ] || { echo "Modelo não encontrado: $modelo" >&2; exit 1; }
if [ -e "$destino" ]; then
  echo "O arquivo $destino já existe. Nada foi alterado." >&2
  exit 1
fi

if [ -n "$dominio" ]; then
  [[ "$dominio" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || { echo "Domínio inválido." >&2; exit 2; }
  web_url="https://$dominio"
else
  if [ -z "$ip" ]; then ip="$(hostname -I 2>/dev/null | awk '{print $1}')"; fi
  [[ "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Informe o IP do droplet com --ip." >&2; exit 2; }
  web_url="http://$ip"
  echo "Modo HOMOLOGAÇÃO sem domínio: acesso por $web_url (HTTP puro). Confira se esse é o IP público do droplet." >&2
  if [ "$aceito_http" != "sim" ]; then
    echo "O implantar.sh vai RECUSAR HTTP puro até você aceitar: rode de novo com --aceito-http (ou edite HOMOLOGACAO_HTTP=sim)." >&2
    echo "HTTP é só para homologação: sem dado real de cliente e sem chave real de provedor sem teto de gasto." >&2
  fi
fi

case "$perfil" in
  auto)
    ram_mb="$(awk '/^MemTotal:/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 4096)"
    if [ "${ram_mb:-4096}" -lt 3500 ]; then perfil="2gb"; else perfil="4gb"; fi
    echo "Perfil de memória escolhido pela RAM (${ram_mb} MB): $perfil." >&2 ;;
  2gb|4gb) ;;
  *) echo "--perfil inválido (auto, 2gb ou 4gb)." >&2; exit 2 ;;
esac

hex() { openssl rand -hex "$1"; }
declare -A v=(
  [BANCO_SENHA_DONO]="$(hex 24)"
  [BANCO_SENHA_PAINEL]="$(hex 24)"
  [BANCO_SENHA_MOTOR]="$(hex 24)"
  [SESSAO_SEGREDO]="$(hex 32)"
  [CHAVE_CREDENCIAIS]="$(openssl rand -base64 32)"
  [MOTOR_TOKEN_SERVICO]="$(hex 32)"
  [GATEWAY_TOKEN_SERVICO]="$(hex 32)"
  [UPPCHANNEL_SEGREDO_ENTRADA]="$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')"
  [SEGREDO_ENTRADA_ADMIN]="$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')"
  [DOMINIO]="$dominio"
  [WEB_URL]="$web_url"
  [HOMOLOGACAO_HTTP]="$aceito_http"
)
if [ "$perfil" = "2gb" ]; then
  v[MEM_BANCO]=384m; v[PG_SHARED_BUFFERS]=96MB; v[PG_CACHE_EFETIVO]=384MB; v[PG_MANUTENCAO]=32MB; v[PG_MAX_CONNECTIONS]=60
  v[MEM_MOTOR]=320m; v[MEM_API]=384m; v[HEAP_API]=288; v[MEM_WEB]=256m; v[HEAP_WEB]=192; v[MEM_PROXY]=64m; v[MEM_PREPARAR]=384m
fi

tmp="$(mktemp "${destino}.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
while IFS= read -r linha || [ -n "$linha" ]; do
  nome="${linha%%=*}"
  if [[ "$linha" =~ ^[A-Z_]+= ]] && [ -n "${v[$nome]+x}" ]; then
    linha="$nome=${v[$nome]}"
  fi
  linha="${linha//<BANCO_SENHA_DONO>/${v[BANCO_SENHA_DONO]}}"
  linha="${linha//<BANCO_SENHA_PAINEL>/${v[BANCO_SENHA_PAINEL]}}"
  linha="${linha//<BANCO_SENHA_MOTOR>/${v[BANCO_SENHA_MOTOR]}}"
  printf '%s\n' "$linha"
done < "$modelo" > "$tmp"

chmod 600 "$tmp"
mv "$tmp" "$destino"
trap - EXIT
echo "Criado $destino (permissão 600). Valores NÃO exibidos."
echo "Próximos passos: combine o UPPCHANNEL_SEGREDO_ENTRADA definitivo com o Uppchannel e rode ./implantar.sh."
