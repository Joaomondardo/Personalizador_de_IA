#!/usr/bin/env bash
# Constrói AS IMAGENS no seu computador e envia ao servidor (sem registro): docker save | gzip | ssh | docker load.
# Para servidores com menos de 4 GB de RAM (o next build não cabe lá). Roda no SEU computador, na raiz do repositório.
# Uso: implantacao/enviar-imagens.sh <usuario@host> [chave-ssh] [--construir] [--gerar-apenas arquivo.tar.gz]
#   --construir      reconstrói as imagens mesmo que já existam localmente (uma por vez)
#   --gerar-apenas   só cria o arquivo comprimido, sem enviar
# Depois, no servidor:  cd /opt/uppia/implantacao && ./implantar.sh --sem-build
# Nome: REGISTRO (padrão "uppia"), PREFIXO_IMAGEM (padrão vazio) e VERSAO_IMAGEM (padrão "local"): precisam bater com o .env do servidor.
# É o plano B do registro de imagens (docs/implantacao/registro-de-imagens.md).
set -euo pipefail

destino=""; chave=""; construir=false; so_gerar=""
while [ $# -gt 0 ]; do
  case "$1" in
    --construir) construir=true; shift ;;
    --gerar-apenas) so_gerar="${2:?informe o arquivo}"; shift 2 ;;
    -*) echo "Opção desconhecida: $1" >&2; exit 2 ;;
    *) if [ -z "$destino" ]; then destino="$1"; else chave="$1"; fi; shift ;;
  esac
done
if [ -z "$destino" ] && [ -z "$so_gerar" ]; then sed -n '2,10p' "${BASH_SOURCE[0]}" >&2; exit 2; fi

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
reg="${REGISTRO:-uppia}"; pre="${PREFIXO_IMAGEM:-}"; ver="${VERSAO_IMAGEM:-local}"
export DOCKER_BUILDKIT=1

construir_imagem() { # nome contexto [alvo]
  local nome="$1" ctx="$2" alvo="${3:-}" tag="$reg/$pre$1:$ver"
  if ! $construir && docker image inspect "$tag" >/dev/null 2>&1; then echo "Imagem já existe: $tag"; return; fi
  echo "Construindo $tag (uma por vez)..."
  if [ -n "$alvo" ]; then docker build -t "$tag" --target "$alvo" "$raiz/$ctx"; else docker build -t "$tag" "$raiz/$ctx"; fi
}
construir_imagem motor motor
construir_imagem api painel/api final
construir_imagem web painel/web
construir_imagem preparar painel/api preparar
imagens=("$reg/${pre}motor:$ver" "$reg/${pre}api:$ver" "$reg/${pre}web:$ver" "$reg/${pre}preparar:$ver")

if [ -n "$so_gerar" ]; then
  docker save "${imagens[@]}" | gzip -6 > "$so_gerar"
  echo "Arquivo: $so_gerar ($(du -h "$so_gerar" | cut -f1))"; exit 0
fi
ssh_opts=(-o StrictHostKeyChecking=accept-new)
[ -z "$chave" ] || ssh_opts+=(-i "$chave")
echo "Enviando e carregando no servidor (pode levar alguns minutos)..."
docker save "${imagens[@]}" | gzip -6 | ssh "${ssh_opts[@]}" "$destino" 'gunzip | docker load'
echo "Pronto. No servidor: cd /opt/uppia/implantacao && ./implantar.sh --sem-build"
