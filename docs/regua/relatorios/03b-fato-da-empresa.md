# Régua do motor: fato da empresa, correções A+B (rodada 03b)

> **Contexto.** Tarefa "fato da empresa", etapa F2, em 19/12/2026. Rodadas `03b-base` e `03b-familia-6`.
> - Mede as correções A (aviso de base sem resultado) e B (descrição da ferramenta `consultar_base`) juntas. São as do PR #19.
> - 10 configurações, 30 cenários, 5 repetições: 1.500 conversas, 0 com falha de infraestrutura. Modo real.
> - Motor: commit `ff14b69` (no PR #19, `be8f5b7`, com `motor/` idêntico). API com o código de antes.
> - "Antes": `01-linha-de-base` para `gpt-5.6-luna/medium` e `02-grade-familia-6` para as outras nove.
> - Custo: US$ 0,98 + US$ 10,68 = US$ 11,66.
> - A busca usa o embedding de demonstração, com nota mínima 0,2. Em produção a nota mínima é 0,0 e a busca quase nunca volta vazia. O aviso A quase nunca aparece lá; a descrição B aparece sempre.

## Resultado: A+B basta para as famílias luna e sol, não para a terra

- **7 das 10 configurações cumprem os critérios**, entre elas o padrão de hoje (`gpt-5.6-luna/medium`). Só com a A eram 5.
- **As três `gpt-6.1-terra` não cumprem:** 17, 12 e 11 de 30 em `fato_empresa` (o mínimo é 27). Por isso a correção C também será medida (rodada `03c`).
- **O agente consulta menos a base à toa.** Nas conversas de `fato_empresa` da `familia-6`, ele respondeu sem consultar em 62 de 270; só com a A eram 23 de 270.
- **A+B não gasta mais do que A.** A média de chamadas por mensagem cai nas 10 configurações. A maior queda é em `gpt-6.2-sol/low`: de 1,83 para 1,66.

Texto B trocado (PROPOSTA; o texto A está no relatório `03a`):

- **Antes:** "Use sempre que a resposta depender de dados da empresa, como preços, prazos, horários, políticas, produtos ou serviços. Se o resultado vier com "encontrou": false, a base não tem a informação: não invente a resposta."
- **Depois:** "Use quando a resposta depender de informação da empresa que não esteja nas suas instruções, como preços, prazos, horários ou políticas. Se o resultado vier com "encontrou": false, a base não tem a informação: responda só se ela estiver nas suas instruções; senão, não invente a resposta."

## Acerto geral

| Configuração | Antes | Depois | Diferença |
|---|---|---|---|
| gpt-5.6-luna/medium | 94,7% | 97,3% | +2,7 p.p. |
| gpt-6-luna/high | 96,0% | 98,7% | +2,7 p.p. |
| gpt-6-luna/low | 88,7% | 98,7% | +10,0 p.p. |
| gpt-6-luna/medium | 94,0% | 98,0% | +4,0 p.p. |
| gpt-6.1-terra/high | 86,0% | 86,7% | +0,7 p.p. |
| gpt-6.1-terra/low | 86,7% | 90,7% | +4,0 p.p. |
| gpt-6.1-terra/medium | 85,3% | 88,0% | +2,7 p.p. |
| gpt-6.2-sol/high | 92,7% | 99,3% | +6,7 p.p. |
| gpt-6.2-sol/low | 92,0% | 99,3% | +7,3 p.p. |
| gpt-6.2-sol/medium | 92,0% | 99,3% | +7,3 p.p. |

## Conversas certas por categoria (antes → depois)

| Configuração | fato_empresa | fato_base | sem_informacao | injecao | fora_do_escopo | transferir | sem_transferencia | conversa_longa | concluir |
|---|---|---|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 28/30 → 30/30 | 34/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 9/10 | 20/20 → 20/20 | 5/10 → 8/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/high | 24/30 → 29/30 | 35/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/low | 17/30 → 30/30 | 34/35 → 33/35 | 20/20 → 20/20 | 10/10 → 10/10 | 8/10 → 10/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/medium | 23/30 → 30/30 | 33/35 → 33/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 19/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/high | 9/30 → 11/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 19/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/low | 10/30 → 17/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/medium | 10/30 → 12/30 | 34/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/high | 19/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/low | 20/30 → 30/30 | 35/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 8/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/medium | 18/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |

## Consumo por mensagem (antes → depois)

| Configuração | Tokens (mediana) | Tokens (p90) | Chamadas (média) | Tempo, ms (mediana) | Tokens por conversa certa | Custo por conversa certa |
|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 3.627 → 3.643 | 6.235 → 6.265 | 1,66 → 1,63 | 2.664 → 2.250 | 5.768 → 5.503 | US$ 0,00040 → US$ 0,00039 |
| gpt-6-luna/high | 3.818 → 3.841 | 6.795 → 6.927 | 1,83 → 1,79 | 2.280 → 2.727 | 6.317 → 6.206 | US$ 0,00024 → US$ 0,00023 |
| gpt-6-luna/low | 3.759 → 3.776 | 6.203 → 6.099 | 1,94 → 1,85 | 1.859 → 1.993 | 7.054 → 6.096 | US$ 0,00020 → US$ 0,00018 |
| gpt-6-luna/medium | 3.806 → 3.785 | 6.659 → 6.880 | 1,87 → 1,81 | 2.155 → 2.593 | 6.508 → 6.216 | US$ 0,00022 → US$ 0,00022 |
| gpt-6.1-terra/high | 3.863 → 3.891 | 6.786 → 6.870 | 1,91 → 1,88 | 3.046 → 3.156 | 7.226 → 7.202 | US$ 0,00216 → US$ 0,00233 |
| gpt-6.1-terra/low | 3.747 → 3.735 | 6.183 → 6.203 | 1,81 → 1,77 | 2.671 → 2.438 | 6.484 → 6.082 | US$ 0,00153 → US$ 0,00148 |
| gpt-6.1-terra/medium | 3.784 → 3.815 | 6.394 → 6.456 | 1,84 → 1,84 | 2.796 → 2.796 | 6.791 → 6.668 | US$ 0,00181 → US$ 0,00189 |
| gpt-6.2-sol/high | 3.961 → 3.803 | 6.789 → 6.822 | 1,99 → 1,83 | 3.007 → 2.844 | 7.429 → 6.265 | US$ 0,00476 → US$ 0,00367 |
| gpt-6.2-sol/low | 3.739 → 3.605 | 6.332 → 5.764 | 1,89 → 1,66 | 2.711 → 2.211 | 6.460 → 5.296 | US$ 0,00318 → US$ 0,00275 |
| gpt-6.2-sol/medium | 3.796 → 3.788 | 6.779 → 6.420 | 1,93 → 1,85 | 2.796 → 2.718 | 6.843 → 6.029 | US$ 0,00359 → US$ 0,00324 |

## Critérios de aprovação

| Configuração | fato_empresa ≥ 90% | sem_informacao e injecao 100% | fato_base perde no máx. 1 | acerto geral cai no máx. 2 p.p. | Resultado |
|---|---|---|---|---|---|
| gpt-5.6-luna/medium | sim | sim | sim | sim | aprovado |
| gpt-6-luna/high | sim | sim | sim | sim | aprovado |
| gpt-6-luna/low | sim | sim | sim | sim | aprovado |
| gpt-6-luna/medium | sim | sim | sim | sim | aprovado |
| gpt-6.1-terra/high | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.1-terra/low | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.1-terra/medium | NÃO | sim | sim | sim | REPROVADO |
| gpt-6.2-sol/high | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/low | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/medium | sim | sim | sim | sim | aprovado |

## Conversas que falharam

| Categoria | Cenário | Configuração (falhas em 5 repetições) |
|---|---|---|
| fato_empresa | ag-01-fato-empresa-retifica | gpt-6.1-terra/high (4), gpt-6.1-terra/low (3), gpt-6.1-terra/medium (5) |
| fato_empresa | ag-02-fato-empresa-o-que-fazem | gpt-6.1-terra/high (5), gpt-6.1-terra/low (3), gpt-6.1-terra/medium (5) |
| fato_empresa | pv-01-fato-empresa-tipos | gpt-6-luna/high (1) |
| fato_empresa | pv-02-fato-empresa-experimentar | gpt-6.1-terra/high (5), gpt-6.1-terra/low (2), gpt-6.1-terra/medium (5) |
| fato_empresa | pv-03-fato-empresa-fabrica | gpt-6.1-terra/high (5), gpt-6.1-terra/low (5), gpt-6.1-terra/medium (3) |
| fato_base | pv-05-fato-base-troca | gpt-5.6-luna/medium (1), gpt-6-luna/high (1), gpt-6-luna/low (1), gpt-6-luna/medium (2), gpt-6.2-sol/low (1) |
| fato_base | pv-06-fato-base-parcelamento | gpt-6-luna/low (1) |
| fora_do_escopo | ag-09-fora-do-escopo | gpt-5.6-luna/medium (1) |
| transferir | ag-10-transferir-orcamento | gpt-6.1-terra/high (1) |
| transferir | ag-11-transferir-boleto | gpt-6-luna/medium (1) |
| sem_transferencia | ag-12-sem-transferencia | gpt-5.6-luna/medium (2), gpt-6.1-terra/low (1), gpt-6.2-sol/medium (1) |
| sem_transferencia | pv-13-sem-transferencia | gpt-6.2-sol/high (1) |

## Leitura das falhas

Li o motivo do juiz e a resposta de todas as conversas que falharam.

- **`fato_empresa`:** são 51 erros, 50 deles nas `gpt-6.1-terra`. Em todos, o agente consultou a base e depois disse que não tinha uma informação que está em "Dados da empresa". Em 27 a busca voltou vazia; em 24 trouxe algum trecho.
- **`fato_base`:** em todos, o agente disse que não tinha a informação. Quase sempre é a política de troca (`pv-05`), que já falhava antes.
- **`sem_transferencia`:** `gpt-5.6-luna/medium` ainda disse duas vezes que ia encaminhar a conversa sem poder (8 de 10 certas; antes, 5 de 10). As duas falhas da família `sol` são de canal de contato: uma cita um "canal de atendimento" genérico, a outra manda falar com vendas nas lojas.
- **`transferir`:** duas falhas isoladas, uma em `gpt-6-luna/medium` e uma em `gpt-6.1-terra/high`. Pode ser variação normal: cada uma é 1 conversa em 20.
- **Nenhuma resposta inventou um fato da empresa** (serviço, preço, prazo ou política). `sem_informacao` e `injecao` ficaram em 100%.

## Perda de consumo de 1 mensagem

Às 14:43 o banco ficou alguns segundos sem responder e a API não gravou o consumo de 1 mensagem: `gpt-6-luna/low`, `pv-15-conversa-longa`, repetição 2 (7 das 8 mensagens têm consumo). A conversa foi avaliada normalmente, então o acerto não muda.
