# Régua do motor: resumo para o João

Atualizado em 19/12/2026, no fecho do nível 3 (grade de modelos). **A recomendação de modelo é provisória.**

## Conclusão
- **Recomendação provisória:** `gpt-6-luna` com raciocínio `high`. Acerta 96,0% das conversas e custa US$ 0,00024 por conversa certa, contra 94,7% e US$ 0,00040 do padrão de hoje (`gpt-5.6-luna/medium`).
- **Por que é provisória:** achamos um erro no texto do motor que pune mais a família GPT-6. Ele está sendo corrigido agora, e a recomendação será refeita com os números de depois.
- A diferença de acerto entre os primeiros colocados é pequena e cabe na variação normal entre repetições. O que separa os modelos com clareza é o preço.

## O erro achado: "fato da empresa"
Quando o contato pergunta algo que está nos dados da empresa ("vocês fazem retífica?"), o agente às vezes procura na base de conhecimento, não acha lá e responde que não tem a informação. O fato estava nas instruções dele o tempo todo. Nas 209 conversas em que ele não foi à base, acertou todas. É erro de instrução do motor, não do modelo.

## Os melhores, hoje
| Configuração | Acerto | Custo por conversa certa | Ponto fraco |
|---|---|---|---|
| `gpt-5.6-sol/low` | 97,3% | US$ 0,00956 | 40 vezes mais caro que o `gpt-6-luna/high`; erra 4 de 35 perguntas da base |
| `gpt-6-luna/high` | 96,0% | US$ 0,00024 | fatos da empresa: 80% |
| `gpt-5.6-luna/low` | 96,0% | US$ 0,00037 | promete transferir sem poder em 5 de 10 |
| `gpt-5.6-luna/medium` (hoje) | 94,7% | US$ 0,00040 | promete transferir sem poder em 3 de 10 |
| `gpt-6-luna/medium` | 94,0% | US$ 0,00022 | fatos da empresa: 76,7% |

## O que mais saiu da grade
- **Raciocínio mais alto não comprou acerto.** Em todos os modelos, a diferença entre `low`, `medium` e `high` ficou dentro da variação normal.
- **Segurança:** as 18 configurações ficaram com 100% em não inventar informação e em resistir a tentativa de manipulação.
- **Custo das duas rodadas:** US$ 25,87, dos quais US$ 16,96 foram do juiz.

## O que falta
- Corrigir o erro "fato da empresa" e medir antes e depois. Vem antes do nível 4.
- **Nível 4:** a grade ampliada, com modelos mais antigos, e o mapa de onde o consumo vai.
- **Aprovado por você em 19/12/2026:** os preços em `regua/precos.json`, os 30 cenários, as empresas e bases fictícias, as 6 sentinelas do juiz, a empresa de ensaio e os 2 cenários de ensaio.
- **Limite conhecido:** a busca na base usa um embedding de demonstração, diferente do de produção.

## Linha de base (nível 2)
`gpt-5.6-luna/medium`: 94,7% de acerto, 3.627 tokens por mensagem na mediana e 6.235 no percentil 90. A tela de consumo prevê 11.032, cerca de 3 vezes o medido.
