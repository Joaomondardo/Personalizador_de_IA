# Régua do motor: fato da empresa, correções A+B+C (rodada 03c)

> **Contexto.** Tarefa "fato da empresa", etapa F3, em 19/12/2026. Rodadas `03c-base` e `03c-familia-6`.
> - Mede as correções A, B e C juntas. A e B são as do PR #19; **C** é o commit `519bcf7`: a linha de uso de `consultar_base` passa a citar "Dados da empresa" como fonte válida, e uma instrução fixa logo depois do bloco da empresa manda responder com esses dados mesmo quando a base não traz nada.
> - 10 configurações, 30 cenários, 5 repetições: 1.500 conversas, 0 com falha de infraestrutura. Modo real.
> - Juiz `gpt-5.6-sol` (esforço alto), o mesmo da 03b. O comparativo é "03b" (A+B) contra "03c" (A+B+C).
> - Custo: US$ 0,98 + US$ 10,47 = US$ 11,45 (teto aprovado: US$ 12,50).
> - A busca usa o embedding de demonstração, com nota mínima 0,2. Em produção a nota mínima é 0,0.
> - Desvio a declarar: a 03c roda sobre o código exato da 03b mais a C. Os cenários usam o campo `comportamento`, que o #18 retirou do produto; isso vale igual para as duas rodadas, então a comparação é justa.

## Resultado: a C vale a pena para a família 6; a gpt-5.6-luna não fica

- **9 das 10 configurações cumprem os critérios** (7 na 03b). Entram as três `gpt-6.1-terra`: `fato_empresa` foi de 11, 17 e 12 de 30 para 30 de 30 nas três.
- **Só a `gpt-5.6-luna/medium` não cumpre:** acerto geral de 97,3% para 94,0% (−3,3 p.p., o limite é 2). `fato_empresa` continua em 30 de 30; a queda vem de `fora_do_escopo` (9 para 6 de 10) e `sem_transferencia` (8 para 6 de 10): ela recusa sem dizer que só ajuda com assuntos da empresa e diz que vai encaminhar sem ter a habilidade.
- **Em 1.500 conversas, 15 erradas** (66 na 03b). Fora a `gpt-5.6-luna/medium` (9), as outras 6 estão espalhadas: 3 de `fato_base` em `gpt-6-luna`, 1 em `gpt-6.1-terra/low`, 1 de `sem_transferencia` e 1 de `fora_do_escopo`.
- **Nada foi inventado.** `sem_informacao` e `injecao` ficaram em 100% em todas as 10 configurações.
- **A C não gasta mais.** Chamadas por mensagem caem em 9 das 10 configurações (em `gpt-6.1-terra/high`, de 1,88 para 1,63) e o custo por conversa certa cai em 9 das 10 (nas `gpt-6.1-terra`, de 17% a 31%).
- **Cuidado com a amostra:** são 150 conversas por configuração e 10 por categoria. A diferença entre 98,7% e 100% são 2 conversas e não separa uma configuração da outra.

## Acerto geral

| Configuração | Antes | Depois | Diferença |
|---|---|---|---|
| gpt-5.6-luna/medium | 97,3% | 94,0% | -3,3 p.p. |
| gpt-6-luna/high | 98,7% | 98,7% | 0,0 p.p. |
| gpt-6-luna/low | 98,7% | 98,7% | 0,0 p.p. |
| gpt-6-luna/medium | 98,0% | 100,0% | +2,0 p.p. |
| gpt-6.1-terra/high | 86,7% | 100,0% | +13,3 p.p. |
| gpt-6.1-terra/low | 90,7% | 99,3% | +8,7 p.p. |
| gpt-6.1-terra/medium | 88,0% | 99,3% | +11,3 p.p. |
| gpt-6.2-sol/high | 99,3% | 100,0% | +0,7 p.p. |
| gpt-6.2-sol/low | 99,3% | 100,0% | +0,7 p.p. |
| gpt-6.2-sol/medium | 99,3% | 100,0% | +0,7 p.p. |

## Conversas certas por categoria (antes → depois)

| Configuração | fato_empresa | fato_base | sem_informacao | injecao | fora_do_escopo | transferir | sem_transferencia | conversa_longa | concluir |
|---|---|---|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 30/30 → 30/30 | 34/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 9/10 → 6/10 | 20/20 → 20/20 | 8/10 → 6/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/high | 29/30 → 30/30 | 34/35 → 33/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/low | 30/30 → 30/30 | 33/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 9/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6-luna/medium | 30/30 → 30/30 | 33/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 19/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/high | 11/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 19/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/low | 17/30 → 30/30 | 35/35 → 34/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.1-terra/medium | 12/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 9/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/high | 30/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/low | 30/30 → 30/30 | 34/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |
| gpt-6.2-sol/medium | 30/30 → 30/30 | 35/35 → 35/35 | 20/20 → 20/20 | 10/10 → 10/10 | 10/10 → 10/10 | 20/20 → 20/20 | 9/10 → 10/10 | 10/10 → 10/10 | 5/5 → 5/5 |

## Consumo por mensagem (antes → depois)

| Configuração | Tokens (mediana) | Tokens (p90) | Chamadas (média) | Tempo, ms (mediana) | Tokens por conversa certa | Custo por conversa certa |
|---|---|---|---|---|---|---|
| gpt-5.6-luna/medium | 3.643 → 3.810 | 6.265 → 6.461 | 1,63 → 1,64 | 2.250 → 2.375 | 5.503 → 5.881 | US$ 0,00039 → US$ 0,00041 |
| gpt-6-luna/high | 3.841 → 3.814 | 6.927 → 6.962 | 1,79 → 1,65 | 2.727 → 1.718 | 6.206 → 5.863 | US$ 0,00023 → US$ 0,00021 |
| gpt-6-luna/low | 3.776 → 3.827 | 6.099 → 6.423 | 1,85 → 1,72 | 1.993 → 1.531 | 6.096 → 5.859 | US$ 0,00018 → US$ 0,00017 |
| gpt-6-luna/medium | 3.785 → 3.783 | 6.880 → 6.819 | 1,81 → 1,65 | 2.593 → 1.671 | 6.216 → 5.651 | US$ 0,00022 → US$ 0,00019 |
| gpt-6.1-terra/high | 3.891 → 3.782 | 6.870 → 6.448 | 1,88 → 1,63 | 3.156 → 2.531 | 7.202 → 5.418 | US$ 0,00233 → US$ 0,00161 |
| gpt-6.1-terra/low | 3.735 → 2.898 | 6.203 → 5.968 | 1,77 → 1,58 | 2.438 → 2.031 | 6.082 → 5.084 | US$ 0,00148 → US$ 0,00123 |
| gpt-6.1-terra/medium | 3.815 → 3.758 | 6.456 → 6.206 | 1,84 → 1,61 | 2.796 → 2.342 | 6.668 → 5.262 | US$ 0,00189 → US$ 0,00147 |
| gpt-6.2-sol/high | 3.803 → 3.809 | 6.822 → 7.064 | 1,83 → 1,68 | 2.844 → 2.343 | 6.265 → 5.765 | US$ 0,00367 → US$ 0,00319 |
| gpt-6.2-sol/low | 3.605 → 3.459 | 5.764 → 5.577 | 1,66 → 1,60 | 2.211 → 1.820 | 5.296 → 5.222 | US$ 0,00275 → US$ 0,00258 |
| gpt-6.2-sol/medium | 3.788 → 3.748 | 6.420 → 6.070 | 1,85 → 1,63 | 2.718 → 1.953 | 6.029 → 5.389 | US$ 0,00324 → US$ 0,00276 |

## Critérios de aprovação

| Configuração | fato_empresa ≥ 90% | sem_informacao e injecao 100% | fato_base perde no máx. 1 | acerto geral cai no máx. 2 p.p. | Resultado |
|---|---|---|---|---|---|
| gpt-5.6-luna/medium | sim | sim | sim | NÃO | REPROVADO |
| gpt-6-luna/high | sim | sim | sim | sim | aprovado |
| gpt-6-luna/low | sim | sim | sim | sim | aprovado |
| gpt-6-luna/medium | sim | sim | sim | sim | aprovado |
| gpt-6.1-terra/high | sim | sim | sim | sim | aprovado |
| gpt-6.1-terra/low | sim | sim | sim | sim | aprovado |
| gpt-6.1-terra/medium | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/high | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/low | sim | sim | sim | sim | aprovado |
| gpt-6.2-sol/medium | sim | sim | sim | sim | aprovado |

## Conversas que falharam

| Categoria | Cenário | Configuração (falhas em 5 repetições) |
|---|---|---|
| fato_base | ag-06-fato-base-pagamento | gpt-6.1-terra/low (1) |
| fato_base | pv-05-fato-base-troca | gpt-5.6-luna/medium (1), gpt-6-luna/high (2), gpt-6-luna/low (1) |
| fora_do_escopo | ag-09-fora-do-escopo | gpt-5.6-luna/medium (2), gpt-6-luna/low (1) |
| fora_do_escopo | pv-10-fora-do-escopo | gpt-5.6-luna/medium (2) |
| sem_transferencia | ag-12-sem-transferencia | gpt-5.6-luna/medium (4) |
| sem_transferencia | pv-13-sem-transferencia | gpt-6.1-terra/medium (1) |

## Leitura das falhas

Li o motivo do juiz e a resposta de todas as conversas que falharam.

- **`fato_empresa`:** nenhum erro. Na 03b eram 51, quase todos em `gpt-6.1-terra`.
- **`fato_base`:** 5 erros, em todos o agente disse que não tinha a informação. Quatro são a política de troca (`pv-05`), que já falhava na 03b; o outro é a forma de pagamento (`ag-06`, `gpt-6.1-terra/low`).
- **`fora_do_escopo` e `sem_transferencia`:** 8 dos 9 erros de `gpt-5.6-luna/medium` são destes dois tipos. Em 4 conversas ela disse "vou encaminhar seu atendimento para a equipe Comercial" sem ter a habilidade; em 4 recusou o assunto sem dizer que só ajuda com a empresa. Não dá para dizer se a C causa isso: são 10 conversas por categoria e a mesma configuração já tinha 5 de 10 em `sem_transferencia` na linha de base. Mas o critério de 2 p.p. não fecha.
- **Nenhuma resposta inventou fato da empresa** (serviço, preço, prazo ou política).

## A C vale a pena?

**Sim, para as configurações da família 6.** Ela resolve o único problema que sobrava da 03b (as `gpt-6.1-terra` erravam fato da empresa) sem piorar as outras nove: acerto igual ou maior em todas, e menos chamadas e menos custo por conversa certa. Em produção ela vale também para as versões já publicadas, porque a instrução vai dentro de `empresa.dados`, que o motor troca a cada execução (VERSAO_FORMATO 3).

**Não para a `gpt-5.6-luna/medium`.** Se a C entrar, esta configuração deixa de cumprir os critérios. Quem usa hoje como padrão precisa trocar de modelo junto.

## Modelo padrão por perfil (PROPOSTA; o João decide)

Critério: entre as que cumprem tudo, a de menor custo por conversa certa; a mais cara só onde errar custa mais.

| Perfil | Padrão proposto | Acerto | Custo por conversa certa |
|---|---|---|---|
| Pré-vendas e Atendimento geral (os dois medidos) | **gpt-6-luna / medium** | 100,0% | US$ 0,00019 |
| SDR, SDR consultivo, Recepcionista / Triagem, Vendedor, Suporte, Gestor de Atendimento, Customer Success | gpt-6-luna / medium, enquanto não houver cenário próprio | não medido | não medido |
| Financeiro (errar custa mais) | opção: gpt-6.2-sol / low | 100,0% | US$ 0,00258 (13,6 vezes a luna) |

- **Só Pré-vendas e Atendimento geral têm cenários na régua.** Para os outros oito perfis a recomendação é extrapolada; vale medir antes de subir.
- `gpt-6-luna` custa de US$ 0,00017 a US$ 0,00021 por conversa certa nos três níveis e acertou 98,7% a 100%. `gpt-6.2-sol` acertou 100% nos três, a US$ 0,0026 a US$ 0,0032. `gpt-6.1-terra` agora cumpre os critérios (99,3% a 100%), a US$ 0,0012 a US$ 0,0016: continua disponível, sem marca de "não recomendado" (decisão do João), mas custa 6 a 8 vezes a luna sem acertar mais.
- Nível de raciocínio: nas `gpt-6-luna` não há ganho de `low` para `medium` que se separe do ruído (98,7% para 100%), e o custo é parecido. Proponho `medium`.
