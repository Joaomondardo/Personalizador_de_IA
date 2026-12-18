#!/usr/bin/env bash
# Backup do banco: pg_dump em formato custom (-Fc, já comprimido, restaurável com pg_restore) com rotação por rótulo.
# Uso: ./backup.sh [rotulo]   (padrão "auto"; o implantar.sh usa "antes-deploy", o restaurar.sh "antes-restaurar")
# Variáveis do .env: BACKUP_DIR (padrão /opt/uppia/backups), BACKUP_RETENCAO (rótulo "auto", padrão 14) e
# BACKUP_RETENCAO_ANTES (demais rótulos, padrão 5). Cada rótulo é rotacionado separado: deploys repetidos
# não apagam os backups diários.
# IMPORTANTE: o backup é só do banco. O .env (segredos, CHAVE_CREDENCIAIS!) NÃO entra aqui e precisa de cópia
# guardada FORA do servidor; sem a CHAVE_CREDENCIAIS as credenciais cifradas do banco não são recuperáveis.
set -euo pipefail
umask 077
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"
exigir_env
travar

dir="$(valor_env BACKUP_DIR)"; dir="${dir:-/opt/uppia/backups}"
reter_auto="$(valor_env BACKUP_RETENCAO)"; reter_auto="${reter_auto:-14}"
reter_outros="$(valor_env BACKUP_RETENCAO_ANTES)"; reter_outros="${reter_outros:-5}"
rotulo="${1:-auto}"
[[ "$rotulo" =~ ^[A-Za-z0-9_-]+$ ]] || { erro "Rótulo inválido (use letras, números, - e _)."; exit 2; }
for n in "$reter_auto" "$reter_outros"; do [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] || { erro "Retenção inválida no .env."; exit 2; }; done

mkdir -p "$dir"; chmod 700 "$dir"
arquivo="$dir/uppia-$(date +%Y%m%d-%H%M%S)-$rotulo.dump"
tmp="$arquivo.parcial"
trap 'rm -f "$tmp"' EXIT

if BANCO_EXTERNO_VAL; then
  # Banco gerenciado: pg_dump de um container temporário. A URL (SEM a senha) e a senha passam por variáveis de ambiente: argumento de
  # contêiner é visível em ps do host, variável de ambiente não (SEC-O1).
  separar_url_banco "$(valor_env DATABASE_URL_DONO)"
  DB_URL_BACKUP="$DB_URL_SEM_SENHA" PGPASSWORD="$DB_SENHA" docker run --rm -e DB_URL_BACKUP -e PGPASSWORD pgvector/pgvector:pg16 sh -c 'pg_dump -Fc "$DB_URL_BACKUP"' > "$tmp"
  unset DB_URL_SEM_SENHA DB_SENHA
else
  dc exec -T banco pg_dump -U upp_dono -d personalizador -Fc > "$tmp"
fi

[ -s "$tmp" ] || { erro "Backup vazio; nada foi gravado."; exit 1; }
mv "$tmp" "$arquivo"; trap - EXIT
chmod 600 "$arquivo"
log "Backup gravado: $arquivo ($(du -h "$arquivo" | cut -f1))"

# Rotação por rótulo (só depois de um backup bem-sucedido).
rotular() { # rótulo máximo
  local f
  mapfile -t antigos < <(ls -1t "$dir"/uppia-*-"$1".dump 2>/dev/null | tail -n +"$(($2 + 1))")
  for f in "${antigos[@]}"; do rm -f -- "$f"; log "Removido por rotação ($1): $(basename "$f")"; done
}
rotular "$rotulo" "$([ "$rotulo" = auto ] && echo "$reter_auto" || echo "$reter_outros")"

echo "LEMBRETE: este backup NÃO inclui o .env. Guarde uma cópia do .env fora do servidor (gerenciador de senhas ou cofre)."
