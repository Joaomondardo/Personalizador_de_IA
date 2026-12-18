#!/bin/sh
# PONTE TEMPORÁRIA: main.ts faz app.listen(API_PORTA, '127.0.0.1'), então nada fora do container alcança a API.
# O socat expõe 0.0.0.0:PONTE_PORTA e repassa para 127.0.0.1:API_PORTA dentro do container.
# REMOVER quando a API aceitar um host configurável (docs/operacao.md, seção "Pendências").
set -eu
socat "TCP-LISTEN:${PONTE_PORTA:-3102},fork,reuseaddr,max-children=256" "TCP:127.0.0.1:${API_PORTA:-3101}" &
exec "$@"
