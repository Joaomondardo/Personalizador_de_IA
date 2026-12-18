#!/usr/bin/env bash
# Prepara um droplet Ubuntu 22.04, 24.04 ou 26.04 limpo: Docker, ufw, fail2ban, atualizações automáticas, swap de 2 GB
# e bloqueio do endereço de metadados (169.254.169.254) para os containers. Rodar como root, UMA vez (idempotente).
# Uso: ./instalar-servidor.sh [--swap-gb 2] [--criar-deploy [usuario]] [--endurecer-ssh]
#   --criar-deploy     (opcional) cria um usuário de operação "deploy" no grupo docker. Sem a flag, o operador é o root.
#   --endurecer-ssh    (opcional) desliga login por senha e root por senha. RECUSA se /root/.ssh/authorized_keys estiver
#                      vazio (você ficaria trancado fora). Sem a flag, só mostra o estado atual e a recomendação.
#
# Como levar o código ao servidor (docs/operacao.md):
#   - SEM credencial do GitHub no servidor: no seu computador, implantacao/enviar-codigo.sh root@IP  (git archive + scp).
#   - Com git no servidor: `git clone`/`git pull` de repositório privado exige uma deploy key ou token SÓ DE LEITURA.
# Memória < 4 GB: não construa imagens aqui; use implantacao/enviar-imagens.sh no seu computador e `implantar.sh --sem-build`.
set -euo pipefail

SWAP_GB=2
CRIAR_DEPLOY=""
ENDURECER_SSH=false
while [ $# -gt 0 ]; do
  case "$1" in
    --swap-gb) SWAP_GB="${2:?}"; shift 2 ;;
    --criar-deploy) if [ $# -ge 2 ] && [[ "$2" != --* ]]; then CRIAR_DEPLOY="$2"; shift 2; else CRIAR_DEPLOY="deploy"; shift; fi ;;
    --endurecer-ssh) ENDURECER_SSH=true; shift ;;
    *) echo "Argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done
[[ "$SWAP_GB" =~ ^[0-9]+$ ]] || { echo "--swap-gb inválido." >&2; exit 2; }
[ -z "$CRIAR_DEPLOY" ] || [[ "$CRIAR_DEPLOY" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo "Nome de usuário inválido." >&2; exit 2; }
[ "$(id -u)" -eq 0 ] || { echo "Rode como root (sudo)." >&2; exit 1; }

. /etc/os-release
case "${VERSION_ID:-}" in
  22.04|24.04|26.04) ;;
  *) echo "AVISO: testado para Ubuntu 22.04, 24.04 e 26.04; encontrado ${PRETTY_NAME:-desconhecido}." >&2 ;;
esac
[ "${ID:-}" = "ubuntu" ] || { echo "Este script é para Ubuntu." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

# Antes de mexer no firewall e no ssh: a chave do root, se existir, é preciso para --endurecer-ssh.
if $ENDURECER_SSH && ! grep -qE '^(ssh-|ecdsa-|sk-)' /root/.ssh/authorized_keys 2>/dev/null; then
  echo "RECUSADO: --endurecer-ssh com /root/.ssh/authorized_keys vazio ou ausente deixaria você sem acesso." >&2
  echo "Instale sua chave pública em /root/.ssh/authorized_keys, teste o login por chave em OUTRA sessão e rode de novo." >&2
  exit 1
fi

echo "== Pacotes básicos"
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl gnupg ufw openssl fail2ban unattended-upgrades iptables

echo "== Docker"
docker_ok() { command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; }
if ! docker_ok; then
  codinome="${UBUNTU_CODENAME:-${VERSION_CODENAME:-}}"
  instalado=false
  # 1) Repositório oficial do Docker, se ele já publica o codinome desta versão do Ubuntu.
  if [ -n "$codinome" ] && curl -fs -o /dev/null "https://download.docker.com/linux/ubuntu/dists/${codinome}/Release" 2>/dev/null; then
    install -m 0755 -d /etc/apt/keyrings
    [ -s /etc/apt/keyrings/docker.gpg ] || { curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg; chmod a+r /etc/apt/keyrings/docker.gpg; }
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${codinome} stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -y
    if apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin; then instalado=true; fi
  else
    echo "O repositório oficial do Docker não publica '${codinome}' ainda; usando os pacotes da própria distribuição."
  fi
  # 2) Fallback: pacotes do Ubuntu.
  if ! $instalado || ! docker_ok; then
    rm -f /etc/apt/sources.list.d/docker.list
    apt-get update -y
    apt-get install -y docker.io docker-compose-v2 || true
  fi
  if ! docker_ok; then
    echo "ERRO: não consegui instalar Docker + Compose v2 (nem pelo repositório oficial, nem por docker.io + docker-compose-v2)." >&2
    echo "Verifique a rede e o apt (apt-get update) ou instale manualmente: https://docs.docker.com/engine/install/ubuntu/" >&2
    exit 1
  fi
fi
# Rotação dos logs dos containers (só cria se não existir; não sobrescreve configuração própria).
if [ ! -f /etc/docker/daemon.json ]; then
  install -d -m 0755 /etc/docker
  printf '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "10m", "max-file": "3" }\n}\n' > /etc/docker/daemon.json
  systemctl restart docker || true
fi
systemctl enable --now docker
docker --version; docker compose version

echo "== Pastas de operação (/opt/uppia)"
install -d -m 0755 /opt/uppia
install -d -m 0700 /opt/uppia/backups

if [ -n "$CRIAR_DEPLOY" ]; then
  echo "== Usuário opcional: $CRIAR_DEPLOY"
  id "$CRIAR_DEPLOY" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$CRIAR_DEPLOY"
  usermod -aG docker "$CRIAR_DEPLOY"   # atenção: quem está no grupo docker tem poder de root na máquina
  chown -R "$CRIAR_DEPLOY":"$CRIAR_DEPLOY" /opt/uppia
  if [ -s /root/.ssh/authorized_keys ] && [ ! -s "/home/$CRIAR_DEPLOY/.ssh/authorized_keys" ]; then
    install -d -m 0700 -o "$CRIAR_DEPLOY" -g "$CRIAR_DEPLOY" "/home/$CRIAR_DEPLOY/.ssh"
    install -m 0600 -o "$CRIAR_DEPLOY" -g "$CRIAR_DEPLOY" /root/.ssh/authorized_keys "/home/$CRIAR_DEPLOY/.ssh/authorized_keys"
  fi
fi

echo "== Swap de ${SWAP_GB} GB"
if swapon --show=NAME --noheadings | grep -q .; then
  echo "Já existe swap ativo: nada a fazer."
else
  if [ ! -f /swapfile ]; then
    fallocate -l "${SWAP_GB}G" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=$((SWAP_GB * 1024))
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
printf 'vm.swappiness=10\nvm.vfs_cache_pressure=50\n' > /etc/sysctl.d/99-uppia.conf
sysctl --system >/dev/null

echo "== Porta do sshd e firewall (ufw)"
# Porta(s) REAIS do sshd (não assume 22); inclui configurações em sshd_config.d.
mapfile -t portas_ssh < <(sshd -T 2>/dev/null | awk '$1=="port"{print $2}' | sort -u)
[ "${#portas_ssh[@]}" -gt 0 ] || portas_ssh=(22)
echo "sshd escuta em: ${portas_ssh[*]}"
ufw default deny incoming
ufw default allow outgoing
for p in "${portas_ssh[@]}"; do ufw allow "${p}/tcp"; done
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status verbose

echo "== fail2ban (jail sshd)"
cat > /etc/fail2ban/jail.d/uppia-sshd.local <<JAIL
[sshd]
enabled = true
backend = systemd
port = $(IFS=,; echo "${portas_ssh[*]}")
maxretry = 5
findtime = 10m
bantime = 1h
JAIL
systemctl enable --now fail2ban
systemctl restart fail2ban

echo "== Atualizações automáticas de segurança"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'APT'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT
systemctl enable --now unattended-upgrades || true

echo "== Containers sem acesso ao serviço de metadados (169.254.169.254)"
cat > /etc/systemd/system/uppia-bloqueia-metadados.service <<'UNIT'
[Unit]
Description=Bloqueia 169.254.169.254 para containers (DOCKER-USER)
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/sh -c 'iptables -C DOCKER-USER -d 169.254.169.254 -j DROP 2>/dev/null || iptables -I DOCKER-USER -d 169.254.169.254 -j DROP'

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
if systemctl enable --now uppia-bloqueia-metadados.service; then
  iptables -C DOCKER-USER -d 169.254.169.254 -j DROP && echo "Regra DOCKER-USER ativa (persistente via systemd)."
else
  echo "AVISO: não consegui criar a regra em DOCKER-USER (backend de firewall do Docker sem essa cadeia?). Bloqueie 169.254.169.254 manualmente." >&2
fi

echo "== SSH"
if $ENDURECER_SSH; then
  install -d -m 0755 /etc/ssh/sshd_config.d
  cat > /etc/ssh/sshd_config.d/00-uppia.conf <<'SSH'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
SSH
  if sshd -t; then
    systemctl reload ssh 2>/dev/null || systemctl reload sshd
    echo "SSH endurecido. TESTE o login por chave em outra sessão antes de fechar esta."
  else
    rm -f /etc/ssh/sshd_config.d/00-uppia.conf
    echo "ERRO: sshd -t reprovou a configuração; drop-in removido, nada mudou." >&2
    exit 1
  fi
else
  echo "Estado atual do sshd (sshd -T):"
  sshd -T 2>/dev/null | grep -Ei '^(port|passwordauthentication|kbdinteractiveauthentication|permitrootlogin) ' || true
  echo "RECOMENDAÇÃO: instale sua chave em /root/.ssh/authorized_keys, teste o login por chave e rode de novo com --endurecer-ssh."
fi

cat <<'MSG'

Pronto. Próximos passos (como root, em /opt/uppia):
  1. Código: no SEU computador, implantacao/enviar-codigo.sh root@IP   (ou git clone com deploy key de leitura).
  2. cd /opt/uppia/implantacao && ./gerar-env.sh --dominio SEU.DOMINIO     (ou --ip IP --aceito-http: homologação)
  3. Com 4 GB ou mais: ./implantar.sh.   Com menos de 4 GB: no seu computador implantacao/enviar-imagens.sh root@IP
     e aqui ./implantar.sh --sem-build.
O Docker publica portas direto no iptables e ignora o ufw; por isso o Compose só publica 80 e 443 (proxy).
Guarde uma cópia do .env FORA do servidor (o backup do banco não o inclui).
Backup diário (opcional), crontab do root:  15 3 * * * /opt/uppia/implantacao/backup.sh >> /opt/uppia/backups/backup.log 2>&1
MSG
