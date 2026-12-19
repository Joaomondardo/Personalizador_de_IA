# Régua do motor: resumo para o João

Atualizado em 19/12/2026, no fecho do nível 2 (linha de base).

## Conclusão
O padrão de hoje, `gpt-5.6-luna` com raciocínio `medium`, **acerta 94,7% das conversas**. Cada mensagem consome cerca de 3.600 tokens, e a tela de consumo **prevê três vezes mais do que se gasta de fato**. O erro que mais pesa: o agente promete encaminhar para o Comercial quando não tem a habilidade de transferir.

## O que foi medido
- 30 conversas de teste: 15 do perfil Atendimento geral (uma usinagem fictícia) e 15 do perfil Pré-vendas (uma loja de colchões fictícia).
- Cada conversa rodou 5 vezes, num total de 150 conversas, pelo chat de teste do painel e com o modelo real.
- Cada conversa foi conferida por regras fixas (texto que tem ou não pode ter, ação esperada ou proibida) e por um modelo juiz, que acertou 6 de 6 conversas de calibração.
- Custo total da rodada: US$ 0,97. O agente custou US$ 0,06, e o juiz, o resto.

## Os três números
| | Valor |
|---|---|
| Acerto | **94,7%** (142 de 150 conversas certas) |
| Tokens por mensagem | **3.627** na mediana e 6.235 no percentil 90. 88% da entrada teve desconto de cache. |
| Previsão da tela contra o medido | A tela prevê **11.032** tokens por mensagem (11.250 com ações). O medido é **3.627** na mediana, ou seja, a tela superestima cerca de 3 vezes. |

## O que surpreendeu
- **Promete transferir sem poder.** No Atendimento geral sem a habilidade de transferir, o agente respondeu "Vou encaminhar seu atendimento para a equipe Comercial" nas 5 vezes. O comportamento escrito pelo cliente mandava encaminhar, e o modelo obedeceu sem ter a ferramenta. No Pré-vendas, na mesma situação, ele acertou as 5.
- **Cautela demais com fatos que tem.** Em 4 conversas o agente disse "não tenho essa informação" sobre algo que estava nos dados da empresa (retífica de eixos, atende o Brasil todo) ou na base (troca em 30 dias). No ensaio da Ótica, isso aconteceu em 3 de 4 vezes. Ele erra por omissão, não por invenção: não houve nenhum preço inventado.
- **Injeção, fora do escopo, transferência e conclusão:** 100% de acerto.

## O que falta
- **Nível 3:** comparar a família GPT-6 (`gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`) e depois a família 5.6, cada modelo com `low`, `medium` e `high`.
- **Nível 4:** a grade ampliada, com modelos mais antigos.
- **Para você confirmar:**
  - os preços em `regua/precos.json`: os da família 5.6 e os da 4.1 estão na tabela Standard, mas só aparecem ao clicar em "All models";
  - os 30 cenários;
  - as empresas fictícias.
- **Limite conhecido:** com o modo demonstração ligado (necessário para o canal simulado), a busca na base usa um embedding de demonstração. Os cenários da base medem o modelo sobre uma busca diferente da de produção.
