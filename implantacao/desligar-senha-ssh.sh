#!/usr/bin/env bash
# Desliga o login por SENHA no SSH do servidor (só chave). NÃO roda sozinho em lugar nenhum: execute no servidor, como root, com autorização
# expressa do dono (pendência 4.11). Faz o mínimo seguro:
#   1. recusa se não houver chave autorizada para o usuário que está rodando (para não trancar você fora);
#   2. grava um arquivo próprio em /etc/ssh/sshd_config.d/ (não edita o sshd_config principal);
#   3. valida com `sshd -t` e só então recarrega o serviço (as sessões abertas continuam);
#   4. mostra como testar em OUTRA janela ANTES de fechar esta, e como desfazer.
# Uso: sudo ./desligar-senha-ssh.sh            (aplica)
#      sudo ./desligar-senha-ssh.sh --desfazer (volta ao padrão do servidor)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "ERRO: rode como root (sudo)." >&2; exit 1; }
arq=/etc/ssh/sshd_config.d/99-uppia-sem-senha.conf
usuario="${SUDO_USER:-root}"
casa="$(getent passwd "$usuario" | cut -d: -f6)"

recarregar() { systemctl reload ssh 2>/dev/null || systemctl reload sshd; }

if [ "${1:-}" = "--desfazer" ]; then
  rm -f "$arq"; sshd -t && recarregar && echo "Desfeito: o login por senha volta ao padrão do servidor."; exit 0
fi

grep -qE '^[[:space:]]*Include[[:space:]]+/etc/ssh/sshd_config\.d/' /etc/ssh/sshd_config || { echo "ERRO: o sshd_config não inclui sshd_config.d/; ajuste à mão." >&2; exit 1; }
[ -s "$casa/.ssh/authorized_keys" ] || { echo "ERRO: $casa/.ssh/authorized_keys está vazio ou não existe. Instale a sua chave ANTES, senão você perde o acesso." >&2; exit 1; }
echo "Chaves autorizadas para $usuario: $(grep -cE '^(ssh-|ecdsa-|sk-)' "$casa/.ssh/authorized_keys")"

cat > "$arq" <<'CONF'
# Uppia: só chave. Gerado por implantacao/desligar-senha-ssh.sh (desfazer: --desfazer).
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
PermitRootLogin prohibit-password
CONF
chmod 644 "$arq"
if ! sshd -t; then rm -f "$arq"; echo "ERRO: configuração inválida; nada foi alterado." >&2; exit 1; fi
recarregar
echo "Pronto. NÃO feche esta sessão ainda: abra OUTRA janela e teste a entrada com a chave (ssh -o PreferredAuthentications=publickey ...)."
echo "E confirme que a senha foi recusada: ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password ... (deve dar Permission denied)."
echo "Se algo der errado, nesta sessão: sudo ./desligar-senha-ssh.sh --desfazer"
