#!/bin/sh
# PONTE TEMPORÁRIA: motor/__main__.py fixa host="127.0.0.1". O socat expõe 0.0.0.0:PONTE_PORTA e repassa
# para 127.0.0.1:MOTOR_PORTA dentro do container. REMOVER quando o host for configurável (docs/implantacao.md, seção "Pendências de código").
set -eu
socat "TCP-LISTEN:${PONTE_PORTA:-8101},fork,reuseaddr,max-children=256" "TCP:127.0.0.1:${MOTOR_PORTA:-8100}" &
exec "$@"
