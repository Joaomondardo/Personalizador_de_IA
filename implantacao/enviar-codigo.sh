#!/usr/bin/env bash
# Envia o código do projeto (commit atual, HEAD) para o servidor SEM credencial do GitHub no servidor:
# gera o tar com `git archive`, copia por scp e extrai em /opt/uppia. Roda no SEU computador, na raiz do repositório.
# Uso: implantacao/enviar-codigo.sh <usuario@host> [chave-ssh] [--gerar-apenas arquivo.tar.gz]
#   --gerar-apenas   só cria o tar (para conferir o conteúdo), sem enviar.
# O tar vem do HEAD do git: arquivos não versionados (.env, backups/, var/) NÃO vão. Sem repositório git, usa tar com
# exclusões equivalentes. No servidor, as pastas de código (painel, motor, contrato, scripts, docs, implantacao
# exceto .env) são substituídas; .env, backups e volumes ficam intactos.
# Alternativa com git no servidor: `git clone`/`git pull` exige no servidor uma deploy key ou token SÓ DE LEITURA
# do repositório privado.
set -euo pipefail

destino=""; chave=""; so_gerar=""
while [ $# -gt 0 ]; do
  case "$1" in
    --gerar-apenas) so_gerar="${2:?informe o arquivo}"; shift 2 ;;
    -*) echo "Opção desconhecida: $1" >&2; exit 2 ;;
    *) if [ -z "$destino" ]; then destino="$1"; else chave="$1"; fi; shift ;;
  esac
done
if [ -z "$destino" ] && [ -z "$so_gerar" ]; then sed -n '2,10p' "${BASH_SOURCE[0]}" >&2; exit 2; fi

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$raiz"
tar_local="${so_gerar:-$(mktemp "${TMPDIR:-/tmp}/uppia-codigo.XXXXXX.tar.gz")}"
[ -n "$so_gerar" ] || trap 'rm -f "$tar_local"' EXIT

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if [ -n "$(git status --porcelain)" ]; then echo "AVISO: há alterações não commitadas; só o HEAD é enviado." >&2; fi
  git archive --format=tar.gz -o "$tar_local" HEAD
else
  echo "AVISO: sem repositório git; empacotando a pasta com exclusões." >&2
  tar -czf "$tar_local" --exclude='.env' --exclude='.env.*' --exclude='backups' --exclude='var' --exclude='*.dump' \
    --exclude='node_modules' --exclude='.venv' --exclude='dist' --exclude='.next' --exclude='__pycache__' --exclude='.git' .
fi
# Garantia extra: nenhum segredo no pacote.
ruim="$(tar -tzf "$tar_local" | grep -E '(^|/)\.env($|\.)|(^|/)backups/|\.dump$' | grep -v '\.env\.example$' || true)"
[ -z "$ruim" ] || { echo "ERRO: o pacote contém .env, backups ou dumps. Abortando." >&2; exit 1; }
echo "Pacote: $tar_local ($(du -h "$tar_local" | cut -f1))"
[ -z "$so_gerar" ] || exit 0

ssh_opts=(-o StrictHostKeyChecking=accept-new)
[ -z "$chave" ] || ssh_opts+=(-i "$chave")
remoto="/tmp/uppia-codigo-$$.tar.gz"
scp "${ssh_opts[@]}" "$tar_local" "$destino:$remoto"
ssh "${ssh_opts[@]}" "$destino" "set -e; mkdir -p /opt/uppia; cd /opt/uppia; rm -rf painel motor contrato scripts docs; tar -xzf '$remoto'; rm -f '$remoto'; chmod +x implantacao/*.sh; echo 'Código extraído em /opt/uppia'"
