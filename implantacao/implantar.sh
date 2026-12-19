#!/usr/bin/env bash
# Implantação: backup -> imagens (uma por vez) -> migrações -> travas -> motor -> api -> web -> proxy -> saúde.
# Idempotente: pode rodar de novo a qualquer momento (também para trocar DOMINIO/WEB_URL).
# Uso: ./implantar.sh [--ate-migracoes] [--sem-build | --pull] [--sem-backup] [--aceito-http] [--forcar-build]
#   --sem-build    usa as imagens JÁ presentes no servidor (enviadas por enviar-imagens.sh: docker load)
#   --pull         baixa as imagens prontas do registro do .env (REGISTRO, PREFIXO_IMAGEM, VERSAO_IMAGEM): docs/implantacao/registro-de-imagens.md
#   --ate-migracoes FASE 1 (docs/operacao.md): faz tudo até as migrações e o bootstrap da conta Upp (preparar) e PARA.
#                  Motor, API, web e proxy não são tocados (os antigos seguem no ar). Entre as fases, o operador humano roda o bootstrap
#                  do primeiro MASTER (bootstrap-master.sh). Depois, FASE 2: sem a opção.
#   (sem --ate-migracoes) FASE 2: repete os passos idempotentes, roda as TRAVAS de pré-API (só leitura, como upp_dono) e só então sobe motor, api, web e proxy.
#   --sem-backup   pula o pg_dump (a primeira implantação não tem banco ainda: é pulado sozinho)
#   --aceito-http  consentimento para HTTP puro sem domínio (equivale a HOMOLOGACAO_HTTP=sim no .env)
#   --forcar-build constrói no servidor mesmo com menos de 4 GB de RAM (arriscado: next build pode estourar a memória)
# Sem --sem-build/--pull, constrói no servidor (uma imagem por vez), o que exige >= 4 GB de RAM.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/_comum.sh"

pull=false; backup=true; semBuild=false; aceitoHttp=false; forcarBuild=false; ateMigracoes=false
for a in "$@"; do
  case "$a" in
    --pull) pull=true ;;
    --sem-build) semBuild=true ;;
    --sem-backup) backup=false ;;
    --aceito-http) aceitoHttp=true ;;
    --forcar-build) forcarBuild=true ;;
    --ate-migracoes) ateMigracoes=true ;;
    *) erro "Argumento desconhecido: $a"; exit 2 ;;
  esac
done
$pull && $semBuild && { erro "Use --pull ou --sem-build, não os dois."; exit 2; }

command -v docker >/dev/null || { erro "Docker não instalado (rode instalar-servidor.sh)."; exit 1; }
exigir_env
travar

# --- SEC-O7: variável conferida NÃO pode estar definida no shell. Na interpolação do Compose o valor do shell vence o --env-file: as conferências abaixo
# (que leem só o .env) passariam e os contêineres receberiam outro valor. Recusa pelo NOME; nunca imprime valor.
for n in NODE_ENV MOTOR_MODO MODO_DEMONSTRACAO WEB_URL SESSAO_SEGREDO CHAVE_CREDENCIAIS MOTOR_TOKEN_SERVICO GATEWAY_TOKEN_SERVICO \
         UPPCHANNEL_SEGREDO_ENTRADA UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR SEGREDO_ENTRADA_ADMIN SEGREDO_ENTRADA_ADMIN_ANTERIOR \
         ENTRADA_SEM_ASSINATURA ENTRADA_SEM_ASSINATURA_ACEITO \
         DATABASE_URL DATABASE_URL_DONO MOTOR_DATABASE_URL DOMINIO QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO \
         REGISTRO PREFIXO_IMAGEM VERSAO_IMAGEM; do
  [ -z "${!n+x}" ] || { erro "A variável $n está definida no shell; o Compose a usaria no lugar do .env. Rode: unset $n"; exit 1; }
done

# --pull só com o endereço de um registro (ghcr.io/...): "uppia" sozinho faria o Docker buscar no Docker Hub, numa conta que não é nossa.
if $pull; then
  case "$(valor_env REGISTRO)" in
    *.*/*) ;;
    *) erro "--pull exige REGISTRO com o endereço do registro (ex.: ghcr.io/joaomondardo) no .env. Veja docs/implantacao/registro-de-imagens.md. Nada foi tocado."; exit 1 ;;
  esac
fi

# --- confere variáveis essenciais (sem imprimir valores)
for n in NODE_ENV MOTOR_MODO MODO_DEMONSTRACAO WEB_URL SESSAO_SEGREDO CHAVE_CREDENCIAIS MOTOR_TOKEN_SERVICO GATEWAY_TOKEN_SERVICO UPPCHANNEL_SEGREDO_ENTRADA SEGREDO_ENTRADA_ADMIN DATABASE_URL DATABASE_URL_DONO MOTOR_DATABASE_URL; do
  [ -n "$(valor_env "$n")" ] || { erro "Variável $n vazia no .env."; exit 1; }
done
[ "$(valor_env NODE_ENV)" = "production" ] || { erro "NODE_ENV precisa ser production."; exit 1; }
[ "$(valor_env MODO_DEMONSTRACAO)" = "false" ] || { erro "MODO_DEMONSTRACAO precisa ser false."; exit 1; }
[ "$(valor_env MOTOR_MODO)" = "producao" ] || { erro "MOTOR_MODO precisa ser producao."; exit 1; }
# Entrada sem assinatura (só contas cliente): vazio ou false = desligada; true exige o aceite explícito. A API confere o mesmo ao subir.
sem_ass="$(valor_env ENTRADA_SEM_ASSINATURA)"
case "$sem_ass" in
  ""|false) ;;
  true) [ "$(valor_env ENTRADA_SEM_ASSINATURA_ACEITO)" = "sim" ] || { erro "ENTRADA_SEM_ASSINATURA=true exige ENTRADA_SEM_ASSINATURA_ACEITO=sim (quem souber o id de uma empresa entra nela). Nada foi tocado."; exit 1; }
        log "AVISO: ENTRADA_SEM_ASSINATURA está ligada: contas cliente entram só com o id da empresa. A conta Upp continua exigindo link assinado." ;;
  *) erro "ENTRADA_SEM_ASSINATURA precisa ser true ou false."; exit 1 ;;
esac
# Segredo de administrador (conta Upp): mínimo de 32 caracteres e diferente do segredo do Uppchannel (a API confere de novo no boot). Nada é impresso.
seg_admin="$(valor_env SEGREDO_ENTRADA_ADMIN)"
[ "${#seg_admin}" -ge 32 ] || { erro "SEGREDO_ENTRADA_ADMIN precisa ter pelo menos 32 caracteres."; exit 1; }
seg_ant="$(valor_env SEGREDO_ENTRADA_ADMIN_ANTERIOR)"; uc_atual="$(valor_env UPPCHANNEL_SEGREDO_ENTRADA)"; uc_ant="$(valor_env UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR)"
[ "$seg_admin" != "$uc_atual" ] || { erro "SEGREDO_ENTRADA_ADMIN precisa ser diferente de UPPCHANNEL_SEGREDO_ENTRADA."; exit 1; }
[ -z "$uc_ant" ] || [ "$seg_admin" != "$uc_ant" ] || { erro "SEGREDO_ENTRADA_ADMIN precisa ser diferente de UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR."; exit 1; }
if [ -n "$seg_ant" ]; then   # rotação em curso (a API confere as mesmas regras no boot)
  [ "${#seg_ant}" -ge 32 ] || { erro "SEGREDO_ENTRADA_ADMIN_ANTERIOR precisa ter pelo menos 32 caracteres (ou ficar vazio)."; exit 1; }
  [ "$seg_ant" != "$seg_admin" ] || { erro "SEGREDO_ENTRADA_ADMIN_ANTERIOR não pode ser igual ao atual (a rotação não teria efeito)."; exit 1; }
  [ "$seg_ant" != "$uc_atual" ] && { [ -z "$uc_ant" ] || [ "$seg_ant" != "$uc_ant" ]; } \
    || { erro "SEGREDO_ENTRADA_ADMIN_ANTERIOR precisa ser diferente de UPPCHANNEL_SEGREDO_ENTRADA e de UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR."; exit 1; }
fi
# SEC-O3: depois de uma quebra de vidro, o marcador implantacao/.quebra-de-vidro-pendente (sha256 dos segredos de então) bloqueia a subida da API
# até os segredos serem rotacionados. O operador o apaga depois do sessions/revoke do MASTER novo (docs/operacao.md).
pendente="$AQUI/.quebra-de-vidro-pendente"
if [ -e "$pendente" ]; then
  h_adm_antigo="$(sed -n 's/^admin_sha256=//p' "$pendente" | head -n1)"; h_ses_antigo="$(sed -n 's/^sessao_sha256=//p' "$pendente" | head -n1)"
  h_adm_atual="$(printf '%s' "$seg_admin" | sha256sum | cut -d' ' -f1)"
  h_ses_atual="$(printf '%s' "$(valor_env SESSAO_SEGREDO)" | sha256sum | cut -d' ' -f1)"
  [ -n "$h_adm_antigo" ] && [ -n "$h_ses_antigo" ] || { erro "Marcador $pendente ilegível; recuso implantar. Confira-o (ou apague-o só se tiver certeza de que a quebra de vidro foi concluída)."; exit 1; }
  [ "$h_adm_atual" != "$h_adm_antigo" ] || { erro "QUEBRA DE VIDRO pendente: rotacione SEGREDO_ENTRADA_ADMIN (o valor é o mesmo da quebra). Nada foi tocado."; exit 1; }
  [ -z "$seg_ant" ] || { erro "QUEBRA DE VIDRO pendente: SEGREDO_ENTRADA_ADMIN_ANTERIOR precisa ficar VAZIO (os links antigos devem parar de valer). Nada foi tocado."; exit 1; }
  if [ "$h_ses_atual" = "$h_ses_antigo" ] && [ "$(valor_env QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO)" != "sim" ]; then
    erro "QUEBRA DE VIDRO pendente: SESSAO_SEGREDO é o mesmo da quebra. Troque-o (comprometimento) ou, se a causa NÃO foi comprometimento, registre QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO=sim no .env. Nada foi tocado."
    exit 1
  fi
  log "AVISO: quebra de vidro pendente e segredos rotacionados. Depois do sessions/revoke do MASTER novo, apague $pendente."
fi
unset seg_admin seg_ant uc_atual uc_ant
dominio="$(valor_env DOMINIO)"; web_url="$(valor_env WEB_URL)"
if [ -n "$dominio" ] && [ "$web_url" != "https://$dominio" ]; then erro "Com DOMINIO, WEB_URL precisa ser https://$dominio."; exit 1; fi
if [ -z "$dominio" ]; then
  [[ "$web_url" == http://* ]] || { erro "Sem DOMINIO, WEB_URL precisa ser http://<IP> (homologação)."; exit 1; }
  if [ "$(valor_env HOMOLOGACAO_HTTP)" != "sim" ] && ! $aceitoHttp; then
    cat >&2 <<'MSG'
RECUSADO: DOMINIO está vazio, então o painel seria servido em HTTP puro.
HTTP é SÓ para homologação. Nele o cookie de sessão não é Secure e o caminho do webhook (que é uma credencial)
trafega em texto claro. Portanto: nenhum dado real de cliente, e nenhuma chave real de provedor sem teto de gasto.
Para aceitar, ponha HOMOLOGACAO_HTTP=sim no .env ou rode com --aceito-http.
Ao migrar para um domínio: troque DOMINIO e WEB_URL, TROQUE SESSAO_SEGREDO e gere webhooks novos para os agentes
(os antigos circularam em texto claro).
MSG
    exit 1
  fi
  log "AVISO: modo SEM DOMÍNIO (HTTP puro) aceito: só homologação."
fi

dc config -q
log "Configuração do Compose válida."

# --- escolha de como obter as imagens
if ! $pull && ! $semBuild; then
  ram="$(ram_mb)"
  if [ "$ram" -gt 0 ] && [ "$ram" -lt 3800 ] && ! $forcarBuild; then
    erro "Esta máquina tem ${ram} MB de RAM: construir as imagens aqui (next build/nest build) pode estourar a memória."
    erro "Construa fora e envie: no seu computador rode implantacao/enviar-imagens.sh usuario@host, e aqui ./implantar.sh --sem-build."
    erro "(ou --pull com um registro, ou --forcar-build por sua conta e risco)."
    exit 1
  fi
fi
if $semBuild; then
  for s in motor api web preparar; do
    docker image inspect "$(imagem "$s")" >/dev/null 2>&1 || { erro "Imagem $(imagem "$s") não encontrada. Envie com enviar-imagens.sh (docker load)."; exit 1; }
  done
  log "Usando as imagens já carregadas no servidor."
fi

# --- backup antes de qualquer mudança (somente se o banco já existe)
if $backup && { banco_rodando || BANCO_EXTERNO_VAL; }; then
  log "Backup antes da implantação."
  "$AQUI/backup.sh" antes-deploy
else
  log "Sem banco em execução (primeira implantação) ou --sem-backup: backup pulado."
fi

# --- imagens, UMA POR VEZ
if $pull; then
  for s in motor api web preparar; do log "Baixando imagem: $s"; dc --profile preparar pull "$s"; done
elif ! $semBuild; then
  export DOCKER_BUILDKIT=1
  for s in motor api web preparar; do log "Construindo imagem: $s"; dc --profile preparar build "$s"; done
fi
docker image prune -f >/dev/null

# --- banco, migrações e bootstrap
if ! BANCO_EXTERNO_VAL; then log "Subindo o banco."; dc up -d --wait banco; fi
log "Aplicando migrações e bootstrap da conta Upp (preparar)."
dc --profile preparar run --rm preparar

# --- FASE 1 termina aqui: nada de serviço é tocado
if $ateMigracoes; then
  log "FASE 1 concluída (--ate-migracoes): migrações e bootstrap da conta Upp aplicados. Motor, API, web e proxy NÃO foram tocados."
  log "Entre as fases (operador humano, como upp_dono, com a API antiga no ar): ./bootstrap-master.sh (ensaio e depois aplicar=sim)."
  log "  Em seguida rode ./implantar.sh (fase 2; as travas conferem tudo antes da API nova)."
  exit 0
fi

# --- TRAVAS de pré-API (FASE 2): só leitura como upp_dono, entre o preparar e o laço de serviços. Rodam também com --sem-build e --pull.
# Recusa = saída diferente de 0, mensagem sem pessoa_id e NENHUM serviço tocado (a API/web antigas seguem no ar).
conferir_travas_pre_api() {
  local existe res sinal reservadas vigentes
  log "Travas de pré-API (só leitura): sinal de pessoas fictícias, livro de administradores e MASTER vigente."
  existe="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT (to_regclass('public.upp_role_grants') IS NOT NULL
        AND to_regprocedure('public.upp_masters_vigentes_efetivos()') IS NOT NULL
        AND to_regprocedure('public.upp_aceita_pessoas_ficticias()') IS NOT NULL
        AND to_regprocedure('public.upp_pessoa_reservada(text)') IS NOT NULL);
SQL
)" || { erro "Não consegui consultar o banco como upp_dono para as travas. Nenhum serviço foi tocado."; exit 1; }
  if [ "$existe" = "t" ]; then
    res="$(psql_dono -v ON_ERROR_STOP=1 -tAX <<'SQL' | tr -d '[:space:]'
SELECT public.upp_aceita_pessoas_ficticias()::text || '|'
    || (SELECT count(*) FROM public.upp_role_grants g WHERE public.upp_pessoa_reservada(g.pessoa_id))::text || '|'
    || (SELECT count(*) FROM public.upp_masters_vigentes_efetivos())::text;
SQL
)" || { erro "Não consegui ler o livro de administradores. Nenhum serviço foi tocado."; exit 1; }
    IFS='|' read -r sinal reservadas vigentes <<<"$res"
    [[ "$reservadas" =~ ^[0-9]+$ && "$vigentes" =~ ^[0-9]+$ && ( "$sinal" = "true" || "$sinal" = "false" ) ]] \
      || { erro "Resposta inesperada do banco nas travas de MASTER. Nenhum serviço foi tocado."; exit 1; }
    [ "$sinal" = "false" ] || { erro "TRAVA: o sinal de pessoas fictícias do banco está verdadeiro (banco/dump de desenvolvimento). Nenhum serviço foi tocado. Recrie como falso (preparar --sem-seed) ou restaure um backup limpo."; exit 1; }
    [ "$reservadas" -eq 0 ] || { erro "TRAVA: o livro de administradores tem $reservadas linha(s) de pessoa fictícia (prefixo reservado). Restaure um backup limpo (o livro não se apaga). Nenhum serviço foi tocado."; exit 1; }
    [ "$vigentes" -ge 1 ] || { erro "TRAVA: não há nenhum MASTER vigente. Rode ./bootstrap-master.sh (ensaio e depois aplicar=sim) e repita. API e web novas NÃO sobem; o estado fica 'banco migrado + versão anterior'."; exit 1; }
    log "OK   MASTER: sinal falso, livro sem linha reservada e $vigentes MASTER(s) vigente(s) (recomendado: pelo menos 2 desde o primeiro dia)."
  else
    # No v2 as funções do livro nascem na migração inicial: se faltam, o banco não está migrado. Recusa (nunca sobe sem conferir o MASTER).
    erro "TRAVA: o banco não tem o livro de administradores (migração inicial não aplicada?). Nenhum serviço foi tocado."
    exit 1
  fi
}
conferir_travas_pre_api

# --- serviços em ordem de dependência: motor -> api -> web -> proxy
for s in motor api web proxy; do
  log "Subindo: $s"
  dc up -d --wait --no-build --no-deps "$s"
done

# --- verificação pela borda
if [ -n "$dominio" ]; then base="https://$dominio"; extra=(-k --resolve "$dominio:443:127.0.0.1"); else base="${UPPIA_BASE_URL:-http://127.0.0.1}"; extra=(); fi
falhou=0
checar() { # descrição, esperado ("200" ou "!200"), caminho, método
  local codigo
  codigo="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 --path-as-is "${extra[@]}" -X "${4:-GET}" "$base$3" 2>/dev/null || echo 000)"
  if [ "$2" = "!200" ]; then
    if [[ "$codigo" =~ ^(4|5)[0-9][0-9]$ ]]; then log "OK   $1 ($codigo)"; else log "FALHA $1: devolveu $codigo (nunca 2xx/3xx)"; falhou=1; fi
  elif [ "$codigo" = "$2" ]; then log "OK   $1 ($codigo)"; else log "FALHA $1: esperado $2, veio $codigo"; falhou=1; fi
}
checar "API e banco via proxy" 200 /api/saude
checar "painel (web)" 200 /link-invalido
for c in /internal/acoes /INTERNAL/acoes //internal/acoes /api/internal/acoes /api//internal/acoes /api/./internal/acoes /%69nternal/acoes /api/%69nternal/acoes /api/webhooks/agent/x /API/WEBHOOKS/agent/x; do
  checar "bloqueio POST $c" "!200" "$c" POST
  checar "bloqueio GET  $c" "!200" "$c" GET
done
dc ps
if [ "$falhou" -ne 0 ]; then
  [ -z "$dominio" ] || erro "Com domínio, o certificado leva alguns minutos e exige o DNS apontando para este IP e as portas 80/443 abertas; confira: docker compose logs proxy."
  exit 1
fi
log "Implantação concluída em $web_url"
