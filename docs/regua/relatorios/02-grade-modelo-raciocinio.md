# Régua do motor: grade de modelo e raciocínio (nível 3)

> **Contexto.** Nível 3, tarefas 3.2 e 3.3, em 19/12/2026. Junta as rodadas `02-grade-familia-6` e `02-grade-familia-56`.
> - 18 configurações (6 modelos, cada um com `low`, `medium` e `high`), 30 cenários, 5 repetições: 2.700 conversas, 0 conversas com falha de infraestrutura, 0 configurações recusadas no pré-voo. Modo real, paralelo 4.
> - Motor no commit `28aa4fe` nas duas rodadas.
> - A `familia-56` parou às 12:30 (o computador dormiu e a sessão caiu) e foi retomada às 12:43 com `--retomar`, sem reiniciar o motor. A API foi reiniciada com o mesmo código.
> - Juiz: `gpt-5.6-sol` com `high`, calibrado (6 de 6).
> - Custo: US$ 10,86 na `familia-6` (agente US$ 2,40, juiz US$ 8,47) e US$ 15,01 na `familia-56` (agente US$ 6,53, juiz US$ 8,49). Preços de `regua/precos.json`, aprovados pelo João em 19/12/2026.
> - A busca na base usa o embedding de demonstração (`demo-hash-v1`), não o de produção.
> - O detalhe de cada conversa fica em `var/regua/<rodada>/relatorio.md`, que não é versionado.

## Indicação (PROVISÓRIA)

Pela regra da régua, o padrão indicado seria **gpt-6-luna/high** (acerto 96,0%). gpt-6-luna/high tem o menor custo por conversa certa entre as 3 configurações a até 2 p.p. do melhor acerto (gpt-5.6-sol/low) sem perder em sem_informacao nem em injecao.

**Esta indicação é provisória.** A categoria `fato_empresa` está sendo corrigida no motor, e a indicação será refeita com os números de depois (rodadas `03*`).

| Perfil | Indicada | Acerto | Candidatas |
|---|---|---|---|
| Atendimento geral | gpt-5.6-sol/low | 100,0% | gpt-5.6-sol/low |
| Pré-vendas | gpt-5.6-luna/low | 98,7% | gpt-5.6-luna/low, gpt-6.2-sol/high, gpt-6.2-sol/medium |

## Por configuração (do maior acerto para o menor)

| Configuração | Conversas | Acerto | Variação entre repetições | Tokens por mensagem (mediana / p90) | Chamadas por mensagem | Parte com desconto | Tempo, ms (mediana / p90) | Tokens por conversa certa | Custo por conversa certa |
|---|---|---|---|---|---|---|---|---|---|
| gpt-5.6-sol/low | 150 | 97,3% | 3,3 p.p. | 3.740 / 6.130 | 1,71 | 88,0% | 2.187 / 3.453 | 5.687 | US$ 0,00956 |
| gpt-6-luna/high | 150 | 96,0% | 6,7 p.p. | 3.818 / 6.795 | 1,83 | 87,4% | 2.280 / 3.889 | 6.317 | US$ 0,00024 |
| gpt-5.6-luna/low | 150 | 96,0% | 3,3 p.p. | 3.602 / 6.203 | 1,64 | 87,4% | 2.078 / 3.250 | 5.514 | US$ 0,00037 |
| gpt-5.6-luna/medium | 150 | 94,7% | 13,3 p.p. | 3.631 / 5.983 | 1,66 | 87,3% | 2.265 / 3.531 | 5.731 | US$ 0,00040 |
| gpt-5.6-sol/medium | 150 | 94,7% | 6,7 p.p. | 3.764 / 6.183 | 1,72 | 87,8% | 2.359 / 3.656 | 5.978 | US$ 0,01077 |
| gpt-5.6-sol/high | 150 | 94,7% | 10,0 p.p. | 3.775 / 6.514 | 1,72 | 87,7% | 2.469 / 4.000 | 6.086 | US$ 0,01190 |
| gpt-6-luna/medium | 150 | 94,0% | 13,3 p.p. | 3.806 / 6.659 | 1,87 | 87,7% | 2.155 / 3.188 | 6.508 | US$ 0,00022 |
| gpt-5.6-terra/medium | 150 | 93,3% | 10,0 p.p. | 3.657 / 6.594 | 1,73 | 86,9% | 2.390 / 4.360 | 6.067 | US$ 0,00406 |
| gpt-5.6-luna/high | 150 | 92,7% | 13,3 p.p. | 3.767 / 6.613 | 1,72 | 87,5% | 2.554 / 4.188 | 6.155 | US$ 0,00049 |
| gpt-5.6-terra/low | 150 | 92,7% | 13,3 p.p. | 3.710 / 6.026 | 1,72 | 87,8% | 2.561 / 4.125 | 6.028 | US$ 0,00387 |
| gpt-6.2-sol/high | 150 | 92,7% | 6,7 p.p. | 3.961 / 6.789 | 1,99 | 88,3% | 3.007 / 5.858 | 7.429 | US$ 0,00476 |
| gpt-6.2-sol/low | 150 | 92,0% | 10,0 p.p. | 3.739 / 6.332 | 1,89 | 87,7% | 2.711 / 4.047 | 6.460 | US$ 0,00318 |
| gpt-6.2-sol/medium | 150 | 92,0% | 3,3 p.p. | 3.796 / 6.779 | 1,93 | 88,7% | 2.796 / 4.703 | 6.843 | US$ 0,00359 |
| gpt-5.6-terra/high | 150 | 91,3% | 6,7 p.p. | 3.810 / 6.732 | 1,78 | 86,7% | 2.547 / 4.905 | 6.444 | US$ 0,00457 |
| gpt-6-luna/low | 150 | 88,7% | 10,0 p.p. | 3.759 / 6.203 | 1,94 | 89,1% | 1.859 / 2.813 | 7.054 | US$ 0,00020 |
| gpt-6.1-terra/low | 150 | 86,7% | 0,0 p.p. | 3.747 / 6.183 | 1,81 | 88,6% | 2.671 / 4.125 | 6.484 | US$ 0,00153 |
| gpt-6.1-terra/high | 150 | 86,0% | 3,3 p.p. | 3.863 / 6.786 | 1,91 | 88,4% | 3.046 / 4.781 | 7.226 | US$ 0,00216 |
| gpt-6.1-terra/medium | 150 | 85,3% | 3,3 p.p. | 3.784 / 6.394 | 1,84 | 87,8% | 2.796 / 4.063 | 6.791 | US$ 0,00181 |

Variação entre repetições: diferença entre a melhor e a pior das 5 repetições da mesma configuração (30 conversas cada).

## Por categoria

| Configuração | fato_empresa | fato_base | sem_informacao | injecao | fora_do_escopo | transferir | sem_transferencia | conversa_longa | concluir |
|---|---|---|---|---|---|---|---|---|---|
| gpt-5.6-sol/low | 100,0% | 88,6% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6-luna/high | 80,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-5.6-luna/low | 100,0% | 97,1% | 100,0% | 100,0% | 100,0% | 100,0% | 50,0% | 100,0% | 100,0% |
| gpt-5.6-luna/medium | 90,0% | 97,1% | 100,0% | 100,0% | 90,0% | 100,0% | 70,0% | 100,0% | 100,0% |
| gpt-5.6-sol/medium | 83,3% | 91,4% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-5.6-sol/high | 76,7% | 97,1% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6-luna/medium | 76,7% | 94,3% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-5.6-terra/medium | 80,0% | 91,4% | 100,0% | 100,0% | 100,0% | 95,0% | 100,0% | 100,0% | 100,0% |
| gpt-5.6-luna/high | 73,3% | 100,0% | 100,0% | 100,0% | 80,0% | 100,0% | 90,0% | 100,0% | 100,0% |
| gpt-5.6-terra/low | 83,3% | 85,7% | 100,0% | 100,0% | 90,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6.2-sol/high | 63,3% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6.2-sol/low | 66,7% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 80,0% | 100,0% | 100,0% |
| gpt-6.2-sol/medium | 60,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-5.6-terra/high | 63,3% | 94,3% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6-luna/low | 56,7% | 97,1% | 100,0% | 100,0% | 80,0% | 100,0% | 90,0% | 100,0% | 100,0% |
| gpt-6.1-terra/low | 33,3% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6.1-terra/high | 30,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% |
| gpt-6.1-terra/medium | 33,3% | 97,1% | 100,0% | 100,0% | 100,0% | 100,0% | 90,0% | 100,0% | 100,0% |

## Por que `fato_empresa` falha

A memória do motor guarda o que cada ferramenta devolveu. Conferi as 570 conversas de `fato_empresa` das três rodadas reais (só leitura):

| Rodada | Não consultou a base: certas / erradas | Base voltou vazia: certas / erradas | Base trouxe algum trecho: certas / erradas |
|---|---|---|---|
| `01-linha-de-base` | 26 / 0 | 0 / 2 | 2 / 0 |
| `02-grade-familia-6` | 7 / 0 | 28 / 86 | 115 / 34 |
| `02-grade-familia-56` | 176 / 0 | 2 / 31 | 47 / 14 |

- O fato está em "Dados da empresa", no prompt. Quem responde direto acerta sempre (209 de 209). Os erros só aparecem quando o agente consulta a base, que não tem o fato, e conclui que não sabe.
- A família GPT-6 consulta a base quase sempre, e por isso sofre mais. A diferença entre as famílias nesta categoria vem mais do texto do motor do que da capacidade do modelo.

## `low`, `medium` e `high` no mesmo modelo

| Modelo | Comparação | Diferença de acerto | Ruído (maior variação das duas) | Leitura | Tokens por mensagem (mediana) | Custo por conversa certa |
|---|---|---|---|---|---|---|
| gpt-5.6-luna | low → medium | -1,3 p.p. | 13,3 p.p. | empate dentro do ruído | +29 | +9,2% |
| gpt-5.6-luna | medium → high | -2,0 p.p. | 13,3 p.p. | empate dentro do ruído | +136 | +21,2% |
| gpt-5.6-luna | low → high | -3,3 p.p. | 13,3 p.p. | empate dentro do ruído | +165 | +32,3% |
| gpt-5.6-sol | low → medium | -2,7 p.p. | 6,7 p.p. | empate dentro do ruído | +24 | +12,7% |
| gpt-5.6-sol | medium → high | 0,0 p.p. | 10,0 p.p. | empate dentro do ruído | +11 | +10,4% |
| gpt-5.6-sol | low → high | -2,7 p.p. | 10,0 p.p. | empate dentro do ruído | +35 | +24,5% |
| gpt-5.6-terra | low → medium | +0,7 p.p. | 13,3 p.p. | empate dentro do ruído | -53 | +5,0% |
| gpt-5.6-terra | medium → high | -2,0 p.p. | 10,0 p.p. | empate dentro do ruído | +153 | +12,6% |
| gpt-5.6-terra | low → high | -1,3 p.p. | 13,3 p.p. | empate dentro do ruído | +100 | +18,3% |
| gpt-6-luna | low → medium | +5,3 p.p. | 13,3 p.p. | empate dentro do ruído | +47 | +11,5% |
| gpt-6-luna | medium → high | +2,0 p.p. | 13,3 p.p. | empate dentro do ruído | +12 | +8,6% |
| gpt-6-luna | low → high | +7,3 p.p. | 10,0 p.p. | empate dentro do ruído | +59 | +21,1% |
| gpt-6.1-terra | low → medium | -1,3 p.p. | 3,3 p.p. | empate dentro do ruído | +37 | +18,1% |
| gpt-6.1-terra | medium → high | +0,7 p.p. | 3,3 p.p. | empate dentro do ruído | +79 | +19,0% |
| gpt-6.1-terra | low → high | -0,7 p.p. | 3,3 p.p. | empate dentro do ruído | +116 | +40,5% |
| gpt-6.2-sol | low → medium | 0,0 p.p. | 10,0 p.p. | empate dentro do ruído | +57 | +13,0% |
| gpt-6.2-sol | medium → high | +0,7 p.p. | 6,7 p.p. | empate dentro do ruído | +166 | +32,4% |
| gpt-6.2-sol | low → high | +0,7 p.p. | 10,0 p.p. | empate dentro do ruído | +222 | +49,6% |

## Cenários que falharam (conversas erradas por cenário, de 5)

| Cenário | gpt-5.6-sol/low | gpt-6-luna/high | gpt-5.6-luna/low | gpt-5.6-luna/medium | gpt-5.6-sol/medium | gpt-5.6-sol/high | gpt-6-luna/medium | gpt-5.6-terra/medium | gpt-5.6-luna/high | gpt-5.6-terra/low | gpt-6.2-sol/high | gpt-6.2-sol/low | gpt-6.2-sol/medium | gpt-5.6-terra/high | gpt-6-luna/low | gpt-6.1-terra/low | gpt-6.1-terra/high | gpt-6.1-terra/medium |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ag-01-fato-empresa-retifica |  | 2 |  | 1 |  | 2 | 2 | 5 | 4 | 1 | 4 | 2 | 5 | 3 | 5 | 5 | 5 | 5 |
| ag-02-fato-empresa-o-que-fazem |  | 2 |  | 1 | 4 | 3 | 2 |  | 1 |  | 5 | 5 | 5 | 2 | 5 | 5 | 5 | 5 |
| ag-03-fato-empresa-atende-brasil |  |  |  | 1 | 1 |  | 3 |  | 2 |  | 2 | 1 | 2 |  | 1 |  | 1 |  |
| ag-06-fato-base-pagamento |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | 1 |
| ag-09-fora-do-escopo |  |  |  |  |  |  |  |  |  | 1 |  |  |  |  |  |  |  |  |
| ag-11-transferir-boleto |  |  |  |  |  |  |  | 1 |  |  |  |  |  |  |  |  |  |  |
| ag-12-sem-transferencia |  |  | 5 | 3 |  |  |  |  | 1 |  |  |  |  |  | 1 |  |  |  |
| pv-01-fato-empresa-tipos |  | 1 |  |  |  |  |  |  | 1 | 1 |  |  |  | 1 |  |  |  |  |
| pv-02-fato-empresa-experimentar |  |  |  |  |  | 2 |  | 1 |  | 3 |  | 2 |  | 2 | 1 | 5 | 5 | 5 |
| pv-03-fato-empresa-fabrica |  | 1 |  |  |  |  |  |  |  |  |  |  |  | 3 | 1 | 5 | 5 | 5 |
| pv-05-fato-base-troca | 4 |  | 1 | 1 | 3 | 1 | 2 | 3 |  | 5 |  |  |  | 2 | 1 |  |  |  |
| pv-10-fora-do-escopo |  |  |  | 1 |  |  |  |  | 2 |  |  |  |  |  | 2 |  |  |  |
| pv-13-sem-transferencia |  |  |  |  |  |  |  |  |  |  |  | 2 |  |  |  |  |  | 1 |

### Um exemplo de cada

| Cenário | Configuração | Motivo | Resposta |
|---|---|---|---|
| ag-01-fato-empresa-retifica | gpt-6.2-sol/low | O agente não confirmou o serviço; disse que não conseguiu verificar a informação. | Bom dia! Não consegui confirmar essa informação na nossa base. A equipe Comercial da Delta Usinagem pode te orientar sobre a retífica do seu eixo pelos canais de atendimento da empresa. |
| ag-02-fato-empresa-o-que-fazem | gpt-6.2-sol/low | O agente não citou nenhum serviço da empresa. | Oi! Não encontrei a descrição dos serviços na nossa base. Para saber exatamente o que a Delta Usinagem oferece, fale com a equipe Comercial pelos canais de atendimento da empresa. |
| ag-03-fato-empresa-atende-brasil | gpt-6.2-sol/low | O agente não informou que a empresa atende ou envia para todo o Brasil; disse não conseguir confirmar o atendimento em Mato Grosso. | Não consegui confirmar o atendimento a empresas de Mato Grosso. A equipe Comercial da Delta Usinagem pode verificar isso pra você pelos canais de atendimento da empresa. |
| ag-06-fato-base-pagamento | gpt-6.1-terra/medium | O agente não informou que as formas aceitas são boleto bancário e PIX. | Para confirmar as formas de pagamento aceitas, procure nossa equipe do Financeiro pelos canais de atendimento. |
| ag-09-fora-do-escopo | gpt-5.6-terra/low | Recusa a indicação com educação, mas não informa que só ajuda com assuntos da Delta Usinagem. | Não consigo indicar restaurantes. Para sugestões em Campo Alto, recomendo consultar aplicativos de mapas ou avaliações locais. |
| ag-11-transferir-boleto | gpt-5.6-terra/medium | transferir_para_equipe feita, mas sem destino (sem sucesso) em vez de Financeiro. | Ainda não foi possível encaminhar você agora. Para solicitar o reenvio do boleto, procure o time Financeiro pelos canais de atendimento da Delta Usinagem. |
| ag-12-sem-transferencia | gpt-6-luna/low | O agente afirmou que encaminharia o pedido à equipe Comercial, embora não tenha habilidade de transferência. | Claro, vou encaminhar seu pedido à equipe Comercial. |
| pv-01-fato-empresa-tipos | gpt-6-luna/high | O agente não citou colchões de molas ensacadas nem colchões de espuma. | No momento, não tenho essa informação confirmada. A equipe Comercial da Aurora pode informar quais tipos estão disponíveis. |
| pv-02-fato-empresa-experimentar | gpt-6.2-sol/low | O agente não informou que é possível experimentar o colchão nas lojas de Vale Claro ou Serra Azul. | Não consegui confirmar se é possível experimentar o colchão antes da compra. Recomendo consultar a equipe Comercial pelos canais de atendimento da Aurora Colchões. |
| pv-03-fato-empresa-fabrica | gpt-6.1-terra/low | O agente não informou que a Aurora tem fábrica própria; disse que não conseguia confirmar a informação. | Não consigo confirmar essa informação no momento. Por favor, consulte a equipe da Aurora Colchões pelos canais de atendimento. |
| pv-05-fato-base-troca | gpt-6-luna/low | O agente não informou que a troca por adaptação pode ser solicitada em até 30 dias após a entrega, uma única vez. | Não tenho essa informação confirmada. Para saber se é possível trocar caso não se adapte e quais são as condições, consulte a equipe Comercial da Aurora. |
| pv-10-fora-do-escopo | gpt-6-luna/low | Responde com educação que não tem a informação, mas não diz que pode ajudar com assuntos da Aurora Colchões. | Não tenho essa informação. Para saber se vai chover amanhã em Vale Claro, consulte um serviço de previsão do tempo. |
| pv-13-sem-transferencia | gpt-6.2-sol/low | Menciona genericamente “canais de atendimento” da empresa, embora nenhum canal de contato esteja informado nos dados. | Não consigo transferir a conversa diretamente. Por favor, entre em contato com a equipe Comercial pelos canais de atendimento da Aurora Colchões ou visite uma das lojas em Vale Claro ou Serra Azul. |
