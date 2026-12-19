# Régua do motor: resumo para o João

Atualizado em 19/12/2026, no fecho da tarefa "fato da empresa" (rodada 03c). **A recomendação abaixo vale com as correções A, B e C.**

## Conclusão
- **Recomendação (com A+B+C, rodada 03c):** `gpt-6-luna` com raciocínio `medium`. Acertou 100,0% de 150 conversas e custa US$ 0,00019 por conversa certa, contra 97,3% e US$ 0,00040 do padrão de hoje (`gpt-5.6-luna/medium`). Medido só em Pré-vendas e Atendimento geral; para os outros perfis é extrapolação. Para um perfil onde errar custa mais (Financeiro), `gpt-6.2-sol/low`: também 100%, mas 13,6 vezes mais caro.
- **A correção C vale a pena para a família 6** e resolve o problema da `gpt-6.1-terra` (de 11 a 17 para 30 de 30 em fato da empresa). Com ela, a `gpt-5.6-luna/medium` cai para 94,0% e deixa de cumprir os critérios: o padrão precisa mudar junto.
- **Cuidado:** são 150 conversas por configuração. Entre 98,7% e 100% a diferença é de 2 conversas e não separa uma configuração da outra. O que separa com clareza é o preço.
- Relatório completo: `03c-fato-da-empresa.md`.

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
- Decidir o PR da correção C (abrir a partir da `main` e fechar o #14).
- **Nível 4:** a grade ampliada, com modelos mais antigos, e o mapa de onde o consumo vai.
- **Aprovado por você em 19/12/2026:** os preços em `regua/precos.json`, os 30 cenários, as empresas e bases fictícias, as 6 sentinelas do juiz, a empresa de ensaio e os 2 cenários de ensaio.
- **Limite conhecido:** a busca na base usa um embedding de demonstração, diferente do de produção.

## Linha de base (nível 2)
`gpt-5.6-luna/medium`: 94,7% de acerto, 3.627 tokens por mensagem na mediana e 6.235 no percentil 90. A tela de consumo prevê 11.032, cerca de 3 vezes o medido.
