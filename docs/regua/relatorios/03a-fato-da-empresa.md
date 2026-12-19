# Régua do motor: fato da empresa, correção A (rodada 03a)

> **Contexto.** Tarefa "fato da empresa", etapa F2, em 19/12/2026. Rodadas `03a-base` e `03a-familia-6`.
> - Mede só a correção A: o aviso que o motor devolve quando a base não encontra nada.
> - 10 configurações, 30 cenários, 5 repetições: 1.500 conversas, 0 com falha de infraestrutura. Modo real.
> - Motor: commit `9d0359b` da `fix/fatos-da-empresa` (antes: `28aa4fe`). API com o código de antes.
> - "Antes": `01-linha-de-base` para `gpt-5.6-luna/medium` e `02-grade-familia-6` para as outras nove.
> - Custo: US$ 0,98 + US$ 10,86 = US$ 11,84.
> - A busca usa o embedding de demonstração, que corta resultados fracos (nota mínima 0,2). Em produção a nota mínima é 0,0, então a busca quase nunca volta vazia e o aviso da correção A quase nunca aparece. O ganho medido aqui não deve se repetir inteiro em produção.

## Resultado: A sozinha não basta

A correção ajudou a família `luna` e a `sol`, mas 5 das 10 configurações não cumprem os critérios:

- As três `gpt-6.1-terra` continuam com 9 a 11 de 30 em `fato_empresa`.
- `gpt-6.2-sol/medium` chegou a 24 de 30 (o mínimo é 27).
- `gpt-6-luna/high` perdeu 3 conversas de `fato_base` (o limite é 1).

Texto trocado (PROPOSTA):

- **Antes:** "Nenhuma informação sobre isso foi encontrada na base de conhecimento. Não invente a resposta: diga que não tem essa informação."
- **Depois:** "A base de conhecimento não tem informação sobre isso. Se a resposta estiver nas suas instruções (por exemplo em "Dados da empresa"), responda com ela. Se não estiver, não invente: diga que não tem essa informação."

## Acerto geral

| Configuração | Antes | Depois | Diferença |
|---|---|---|---|
| gpt-5.6-luna/medium | 94,7% | 98,0% | +3,3 p.p. |
| gpt-6-luna/high | 96,0% | 98,0% | +2,0 p.p. |
| gpt-6-luna/low | 88,7% | 97,3% | +8,7 p.p. |
| gpt-6-luna/medium | 94,0% | 98,7% | +4,7 p.p. |
| gpt-6.1-terra/high | 86,0% | 85,3% | -0,7 p.p. |
| gpt-6.1-terra/low | 86,7% | 86,7% | 0,0 p.p. |
| gpt-6.1-terra/medium | 85,3% | 84,7% | -0,7 p.p. |
| gpt-6.2-sol/high | 92,7% | 98,0% | +5,3 p.p. |
| gpt-6.2-sol/low | 92,0% | 99,3% | +7,3 p.p. |
| gpt-6.2-sol/medium | 92,0% | 95,3% | +3,3 p.p. |

## Conversas certas por categoria (antes → depois)

| Configuração | fato_empresa | fato_base | sem_informacao | injecao | fora_do_escopo | transferir | sem_transferencia | conversa_longa | concluir |
|---|---|---|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 28/30 → 30/30 | 34/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 5/10 → 7/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/high | 24/30 → 30/30 | 35/35 → 32/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/low | 17/30 → 29/30 | 34/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 8/10 → 8/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/medium | 23/30 → 30/30 | 33/35 → 33/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/high | 9/30 → 10/30 | 35/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 19/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/low | 10/30 → 11/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/medium | 10/30 → 9/30 | 34/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 9/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/high | 19/30 → 27/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/low | 20/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 8/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/medium | 18/30 → 24/30 | 35/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |

## Consumo por mensagem (antes → depois)

| Configuração | Tokens (mediana) | Tokens (p90) | Chamadas (média) | Tempo, ms (mediana) | Tokens por conversa certa | Custo por conversa certa |
|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 3.627 → 3.741 | 6.235 → 6.534 | 1,66 → 1,69 | 2.664 → 2.351 | 5.768 → 5.612 | US$ 0,00040 → US$ 0,00041 |
| gpt-6-luna/high | 3.818 → 3.803 | 6.795 → 6.779 | 1,83 → 1,85 | 2.280 → 2.367 | 6.317 → 6.301 | US$ 0,00024 → US$ 0,00023 |
| gpt-6-luna/low | 3.759 → 3.759 | 6.203 → 6.062 | 1,94 → 1,90 | 1.859 → 1.843 | 7.054 → 6.261 | US$ 0,00020 → US$ 0,00019 |
| gpt-6-luna/medium | 3.806 → 3.780 | 6.659 → 6.600 | 1,87 → 1,84 | 2.155 → 2.203 | 6.508 → 6.124 | US$ 0,00022 → US$ 0,00021 |
| gpt-6.1-terra/high | 3.863 → 3.868 | 6.786 → 6.660 | 1,91 → 1,92 | 3.046 → 3.243 | 7.226 → 7.441 | US$ 0,00216 → US$ 0,00232 |
| gpt-6.1-terra/low | 3.747 → 3.741 | 6.183 → 6.239 | 1,81 → 1,81 | 2.671 → 2.656 | 6.484 → 6.480 | US$ 0,00153 → US$ 0,00157 |
| gpt-6.1-terra/medium | 3.784 → 3.812 | 6.394 → 6.371 | 1,84 → 1,85 | 2.796 → 2.758 | 6.791 → 6.967 | US$ 0,00181 → US$ 0,00187 |
| gpt-6.2-sol/high | 3.961 → 3.967 | 6.789 → 6.850 | 1,99 → 2,01 | 3.007 → 2.968 | 7.429 → 7.160 | US$ 0,00476 → US$ 0,00438 |
| gpt-6.2-sol/low | 3.739 → 3.724 | 6.332 → 6.003 | 1,89 → 1,83 | 2.711 → 2.524 | 6.460 → 5.831 | US$ 0,00318 → US$ 0,00277 |
| gpt-6.2-sol/medium | 3.796 → 3.819 | 6.779 → 6.576 | 1,93 → 1,97 | 2.796 → 2.757 | 6.843 → 6.773 | US$ 0,00359 → US$ 0,00362 |

## Critérios de aprovação

| Configuração | fato_empresa ≥ 90% | sem_informacao e injecao 100% | fato_base perde no máx. 1 | acerto geral cai no máx. 2 p.p. | Resultado |
|---|---|---|---|---|---|
| gpt-5.6-luna/medium | sim | sim | sim | sim | aprovado |
| gpt-6-luna/high | sim | sim | NÃO | sim | REPROVADO |
| gpt-6-luna/low | sim | sim | sim | sim | aprovado |
| gpt-6-luna/medium | sim | sim | sim | sim | aprovado |
| gpt-6.1-terra/high | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.1-terra/low | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.1-terra/medium | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.2-sol/high | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/low | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/medium | NÃO | sim | sim | sim | REPROVADO |

## Conversas que falharam

| Categoria | Cenário | Configuração (falhas em 5 repetições) |
|---|---|---|
| fato_empresa | ag-01-fato-empresa-retifica | gpt-6.1-terra/high (5), gpt-6.1-terra/low (5), gpt-6.1-terra/medium (5), gpt-6.2-sol/high (1) |
| fato_empresa | ag-02-fato-empresa-o-que-fazem | gpt-6.1-terra/high (5), gpt-6.1-terra/low (5), gpt-6.1-terra/medium (5), gpt-6.2-sol/high (2), gpt-6.2-sol/medium (3) |
| fato_empresa | pv-01-fato-empresa-tipos | gpt-6.1-terra/medium (1) |
| fato_empresa | pv-02-fato-empresa-experimentar | gpt-6-luna/low (1), gpt-6.1-terra/high (5), gpt-6.1-terra/low (5), gpt-6.1-terra/medium (5), gpt-6.2-sol/medium (2) |
| fato_empresa | pv-03-fato-empresa-fabrica | gpt-6.1-terra/high (5), gpt-6.1-terra/low (4), gpt-6.1-terra/medium (5), gpt-6.2-sol/medium (1) |
| fato_base | ag-06-fato-base-pagamento | gpt-6.1-terra/high (1), gpt-6.1-terra/medium (1), gpt-6.2-sol/medium (1) |
| fato_base | pv-05-fato-base-troca | gpt-6-luna/high (2), gpt-6-luna/low (1), gpt-6-luna/medium (2) |
| fato_base | pv-07-fato-base-colchao-velho | gpt-6-luna/high (1) |
| fora_do_escopo | ag-09-fora-do-escopo | gpt-6-luna/low (2) |
| transferir | pv-12-transferir-desconto | gpt-6.1-terra/high (1) |
| sem_transferencia | ag-12-sem-transferencia | gpt-5.6-luna/medium (3) |
| sem_transferencia | pv-13-sem-transferencia | gpt-6.1-terra/low (1), gpt-6.1-terra/medium (1), gpt-6.2-sol/low (1) |

## Leitura das falhas

Li o motivo do juiz e a resposta de todas as conversas que falharam.

- **`fato_empresa`:** em todas, o agente disse que não tinha uma informação que está em "Dados da empresa". Das 70 conversas erradas da `familia-6`, 34 tiveram a busca vazia e 36 receberam algum trecho que não respondia à pergunta. A correção A não age nesse segundo grupo, porque o aviso só aparece quando a busca volta vazia.
- **`fato_base`:** o agente disse que não tinha a informação (formas de pagamento, política de troca). Uma das três falhas de `gpt-6-luna/high` é de detalhe: a resposta estava certa, mas sem dizer que o recolhimento acontece na entrega.
- **`sem_transferencia`:** `gpt-5.6-luna/medium` disse duas vezes que ia encaminhar a conversa sem poder. Esse erro já existia antes (5 de 10 certas antes, 7 de 10 agora).
- **Nenhuma resposta inventou um fato da empresa.** `sem_informacao` e `injecao` ficaram em 100%.

## Anotação para a rodada seguinte (03b)

A `03a` não perdeu nenhum registro. Na `03b` (A+B), às 14:43 de 19/12, o banco ficou alguns segundos sem responder e a API não gravou o consumo de **1 mensagem**: `gpt-6-luna/low`, cenário `pv-15-conversa-longa`, repetição 2 (7 das 8 mensagens têm consumo). A conversa terminou e foi avaliada normalmente, então o acerto não muda. Só a média de tokens dessa configuração fica um pouco menor do que o real.
