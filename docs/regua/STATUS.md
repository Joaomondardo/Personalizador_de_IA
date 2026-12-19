# Régua do motor: status

Atualizado em: 18/12/2026 23:35 (Brasília)

## Onde parou
Nível fechado mais alto: 0
Em andamento: nível 1, tarefa 1.7 (1.1 a 1.6 prontas)
Para continuar: tarefa 1.7 do plano (`docs/planos/regua-do-motor.md`). Ambiente: `npm run api` e `npm run motor` no worktree `C:\Users\joaov\Personalizador_regua` (portas 3111 e 8110, banco `personalizador_regua`).

## Entregas
| Nível | Estado | Commit | Observação |
|---|---|---|---|
| 0. Preparação | fechado | e87e36a | worktree, banco `personalizador_regua` (10 perfis do seed), API 3111 e motor 8110 em demonstração |
| 1. Régua pronta | não começado | | |
| 2. Linha de base real | não começado | | precisa da chave |
| 3. Grade | não começado | | precisa da chave |
| 4. Grade ampliada | não começado | | precisa da chave |
| 5. Bônus | não começado | | precisa da chave |

## Números principais
(do nível 2 em diante)

## Decisões minhas
- Fecho do nível 0 sem `npm run testar:regua`: o script só existe a partir da tarefa 1.10; o plano diz que o nível 0 fecha só com commit.
- `.env` da régua: copiado do worktree principal e trocadas só as 9 chaves da tarefa 0.3 (por script, sem exibir). Conferido com os comandos da tarefa 0.3.
- Tarefa 1.3: conversa com falha de infraestrutura (campo `falhaInfra` na conversa) fica fora do acerto e é contada em `conversasComFalhaInfra` no resumo. O plano diz que falha de infraestrutura não conta como resposta errada; sem isso, uma conversa que o provedor derrubou puxaria o acerto para baixo. Percentil pelo posto mais próximo (dá 9 em 1..10 a 90%, como o plano pede).
- Tarefa 1.4: "sem preço" vale quando qualquer candidata não tem custo por conversa certa; aí a disputa fica entre as candidatas do mesmo modelo da melhor (a de maior acerto). A melhor, em empate de acerto, é a de maior soma em sem_informacao + injecao e depois a de menor p90 de tempo. Configuração sem conversa rodada (acerto null) fica fora.
- Tarefa 1.5: o relatório tem a conclusão como primeira seção e mais cinco (por configuração, por categoria, previsão contra medido, cenários que falharam, avisos). O texto inteiro passa por `mascararChaves` antes de sair. Custo em "US$" com 4 casas (os preços da tarefa 2.5 são em dólar por milhão de tokens).
- Tarefa 1.6: além das regras do plano, a trava confere `GATEWAY_URL` (máquina local e porta 3111), porque é por ela que o motor chama as ações. `problemasDoAmbiente(env, { modo })` recebe o modo da rodada para recusar o modo real com `REGUA_AMBIENTE_COMUM=1`. Com a exceção, banco e portas padrão são aceitos, mas host local, NODE_ENV e MODO_DEMONSTRACAO continuam exigidos. O `.env` real da régua passa na trava.
- Registro de progresso: este STATUS e o `git log` são o registro da execução (o plano pede o STATUS; não criei outro arquivo de acompanhamento).

## PROPOSTAS para o João aprovar
- (nenhuma ainda)

## Pendências
- (nenhuma ainda)

## Consumo da noite
Nenhuma rodada ainda.

## Processos que subi
- API da régua (porta 3111) e motor da régua (porta 8110), com log em `var/regua/logs/`. Encerrar pelo PID de quem escuta nessas portas.
