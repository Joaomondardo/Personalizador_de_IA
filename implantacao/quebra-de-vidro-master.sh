#!/usr/bin/env bash
# QUEBRA DE VIDRO do papel MASTER (docs/operacao.md; Q9, SEC-5, SEC-D2).
# Invólucro de implantacao/quebra-de-vidro-master.sql: roda `psql -1` no contêiner do banco COMO upp_dono, com os valores lidos do TERMINAL.
#
# QUEM RODA: só um OPERADOR HUMANO autorizado da Upp, num terminal interativo (recusa se a entrada ou a saída não for TTY: nunca um agente),
#   OFFLINE e só como intervenção autorizada (N2): aval do cto e autorização do responsável pelo produto conforme a Q9, já registrada.
# QUANDO: nenhum MASTER vigente consegue agir (o único saiu, o do bootstrap estava errado, ou um MASTER comprometido revogou os reais).
#   Sem nenhum MASTER vigente, o caminho é o bootstrap (./bootstrap-master.sh), não este.
# USO:
#   ./quebra-de-vidro-master.sh            ENSAIO (padrão): confere tudo e desfaz (ROLLBACK). Não grava.
#   ./quebra-de-vidro-master.sh aplicar=sim   exige api e motor PARADOS (e nenhuma conexão painel_app/motor_app no banco), confirmação do Q9
#                                          e de APLICAR, faz pg_dump -Fc antes (obrigatório; sem opção de pular) e só então grava (COMMIT).
# VALORES: pedidos no terminal (pessoa_id sem eco e com repetição). Nunca por argumento nem arquivo, nunca impressos. Chegam ao psql por
#   VARIÁVEL DE AMBIENTE do contêiner (\getenv); no SQL só como :'var'/set_config. Não aparecem em `ps`.
# DEPOIS (obrigatório; impresso ao final): rotacionar SEGREDO_ENTRADA_ADMIN SEM guardar o antigo em _ANTERIOR; se a causa é comprometimento,
#   trocar também SESSAO_SEGREDO; subir a API; o MASTER novo chama POST /tenants/<uuid-da-upp>/sessions/revoke e revoga os comprometidos pela tela;
#   registrar em docs/operacao.md (data, operador, quem autorizou, motivo; SEM a pessoa_id).
set -euo pipefail
umask 077
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"

aplicar=nao
for a in "$@"; do
  case "$a" in
    aplicar=sim) aplicar=sim ;;
    -h|--help) sed -n '2,17p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) erro "Argumento desconhecido. Valores nunca vão por argumento: o script os pede no terminal. Uso: ./quebra-de-vidro-master.sh [aplicar=sim]"; exit 2 ;;
  esac
done

exigir_terminal
exigir_env
travar
command -v docker >/dev/null || { erro "Docker não instalado."; exit 1; }
if ! BANCO_EXTERNO_VAL && ! banco_rodando; then erro "O banco não está em execução."; exit 1; fi

limpar() { unset UPP_B_PESSOA UPP_B_ROTULO UPP_B_OPERADOR UPP_B_MOTIVO a b; }
trap limpar EXIT

# Offline: api e motor parados (e nenhuma conexão dos papéis da aplicação no banco: SEC-D2). Obrigatório para gravar; no ensaio, só avisa.
conferir_offline() { # $1 = "estrito" ou "aviso"
  local rodando conexoes problema=""
  rodando="$(servicos_nao_parados api motor)" || { erro "Não consegui consultar o estado dos serviços (docker compose)."; exit 1; }
  [ -z "$rodando" ] || problema="o serviço $rodando não está parado (running, restarting, created ou paused; pare com: docker compose -f implantacao/docker-compose.producao.yml --env-file implantacao/.env stop proxy web api motor)"
  conexoes="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
-- Qualquer papel que não seja o do operador (o upp_dono desta sessão). usename IS NOT NULL só exclui processos internos do servidor (autovacuum etc.).
-- NUNCA filtrar por backend_type, state ou query: para quem não tem privilégio elas vêm NULL e a linha some (SEC-O4).
SELECT count(*) FROM pg_stat_activity
 WHERE datname = current_database() AND pid <> pg_backend_pid() AND usename IS NOT NULL AND usename IS DISTINCT FROM session_user;
SQL
)" || { erro "Não consegui consultar as conexões do banco."; exit 1; }
  [[ "$conexoes" =~ ^[0-9]+$ ]] || { erro "Resposta inesperada ao consultar as conexões do banco."; exit 1; }
  [ "$conexoes" = "0" ] || problema="${problema:+$problema; }há $conexoes conexão(ões) de outros papéis abertas neste banco"
  if [ -n "$problema" ]; then
    if [ "$1" = "estrito" ]; then erro "A quebra de vidro é OFFLINE: $problema. Nada foi gravado."; exit 1; fi
    log "AVISO (ensaio): $problema. O ensaio abaixo vai FALHAR enquanto houver conexão de outro papel (o SQL também exige o banco offline). Pare api e motor e repita."
  fi
}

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

echo "QUEBRA DE VIDRO do papel MASTER. Modo: $([ "$aplicar" = sim ] && echo 'APLICAR (offline, confirmações, backup e gravação)' || echo 'ENSAIO (não grava)')."
conferir_offline "$([ "$aplicar" = sim ] && echo estrito || echo aviso)"
if [ "$aplicar" = "sim" ]; then
  echo "Esta operação só vale com a autorização do responsável pelo produto (Q9) e o aval do cto (N2), já registradas."
  read -r -p 'Digite AUTORIZADO para confirmar que a autorização está registrada: ' resp
  [ "$resp" = "AUTORIZADO" ] || { echo "Cancelado. Nada foi gravado."; exit 1; }
fi
ler_oculto UPP_B_PESSOA "Id do NOVO MASTER no Uppchannel (pessoa_id)"
echo "AVISO: o motivo e o nome ficam gravados PERMANENTEMENTE no livro e na auditoria. Não escreva dado sensível nem motivo pessoal (saúde, disciplina); descreva só o motivo administrativo." >&2
ler_visivel UPP_B_ROTULO "Nome para exibição (pessoa_rotulo, 3 a 80 caracteres)"
ler_visivel UPP_B_OPERADOR "Seu nome, de operador (até 180 caracteres)"
ler_visivel UPP_B_MOTIVO "Motivo (3 a 500 caracteres)"
export UPP_B_PESSOA UPP_B_ROTULO UPP_B_OPERADOR UPP_B_MOTIVO

rodar_sql() { # aplicar=nao|sim ; o SQL sai por stdin; os valores vão por ambiente do contêiner (-e NOME), nunca por argumento
  {
    printf '%s\n' '\getenv pessoa_id UPP_B_PESSOA' '\getenv pessoa_rotulo UPP_B_ROTULO' '\getenv operador UPP_B_OPERADOR' '\getenv motivo UPP_B_MOTIVO'
    cat "$AQUI/quebra-de-vidro-master.sql"
  } | psql_dono -e UPP_B_PESSOA -e UPP_B_ROTULO -e UPP_B_OPERADOR -e UPP_B_MOTIVO -1 -v ON_ERROR_STOP=1 -v "aplicar=$1" -f -
}

log "Ensaio (nada é gravado)."
rodar_sql nao || { erro "O ensaio falhou; nada foi gravado. Corrija a causa e repita."; exit 1; }
if [ "$aplicar" != "sim" ]; then
  log "Ensaio concluído. Para gravar: pare api e motor e rode ./quebra-de-vidro-master.sh aplicar=sim (você digitará os valores de novo)."
  exit 0
fi

read -r -p 'O ensaio passou. Digite APLICAR para conceder o MASTER por quebra de vidro: ' resp
[ "$resp" = "APLICAR" ] || { echo "Cancelado. Nada foi gravado."; exit 1; }
conferir_offline estrito   # confere de novo, logo antes de gravar
log "Backup (pg_dump -Fc) antes de gravar: obrigatório."
"$AQUI/backup.sh" antes-quebra-de-vidro || { erro "Backup falhou; nada foi gravado."; exit 1; }
# SEC-O3: marcador com sha256 dos segredos ATUAIS (nunca os valores), modo 600, ignorado pelo git. Enquanto existir, implantar.sh recusa subir a API
# com o mesmo SEGREDO_ENTRADA_ADMIN, com _ANTERIOR preenchido ou (salvo QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO=sim) com o mesmo SESSAO_SEGREDO.
# Gravado ANTES do COMMIT: se a conexão cair depois dele, o bloqueio já existe. O operador o apaga só depois do sessions/revoke.
PENDENTE="$AQUI/.quebra-de-vidro-pendente"
{
  printf 'admin_sha256=%s\n' "$(printf '%s' "$(valor_env SEGREDO_ENTRADA_ADMIN)" | sha256sum | cut -d' ' -f1)"
  printf 'sessao_sha256=%s\n' "$(printf '%s' "$(valor_env SESSAO_SEGREDO)" | sha256sum | cut -d' ' -f1)"
  printf 'criado_em=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$PENDENTE"
chmod 600 "$PENDENTE"
log "Gravando."
rodar_sql sim || {
  erro "A gravação falhou. Confira o livro (se NADA foi gravado e você não vai rotacionar os segredos, apague $PENDENTE)."
  exit 1
}
cat <<'MSG'

CONCEDIDO. Faltam, nesta ordem (api e motor continuam parados até o passo 3):
  1. Rotacione SEGREDO_ENTRADA_ADMIN no .env. NÃO copie o valor antigo para SEGREDO_ENTRADA_ADMIN_ANTERIOR (os links antigos devem parar de valer).
  2. Se a causa é comprometimento de um MASTER, troque também SESSAO_SEGREDO (derruba as sessões de clientes também).
  3. Suba a API: ./implantar.sh --sem-build --sem-backup. Ele RECUSA enquanto existir implantacao/.quebra-de-vidro-pendente e o segredo de administrador
     for o mesmo, SEGREDO_ENTRADA_ADMIN_ANTERIOR estiver preenchido ou SESSAO_SEGREDO for o mesmo (salvo QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO=sim no .env,
     quando a causa NÃO foi comprometimento).
  4. O MASTER novo entra por link gerado com o segredo novo e chama POST /tenants/<uuid-da-upp>/sessions/revoke; depois revoga os comprometidos pela tela
     e concede os que faltarem (pelo menos dois MASTERs vigentes). SÓ ENTÃO apague implantacao/.quebra-de-vidro-pendente.
  5. Registre em docs/operacao.md: data, operador, quem autorizou e motivo (SEM a pessoa_id).
MSG
