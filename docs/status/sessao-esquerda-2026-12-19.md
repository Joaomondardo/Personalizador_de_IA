# Sessão da esquerda, 19/12/2026

Uma linha por item, escrita ao terminar cada um.

| Item | PR | Situação |
|---|---|---|
| 1. Registro de imagens (FRENTE R) | #22 | Mergeado pelo João. O workflow "Imagens" rodou na `main` e passou (execução 50530267291), já com envio ao ghcr. Falta testar `./implantar.sh --pull` no servidor. |
| 2. Sem limite de consumo | #24 | Aberto, sem merge. API com banco, E2E das telas afetadas, tipos e arquitetura verdes. |
| 3. QA de perguntas repetidas | #16 | Atualizado com a `main`. Só roda com `QA_PERGUNTAS=1` e espera por condição. Continua fazendo sentido depois do #18: achou 1 repetição ("Nome do agente", ao criar e em Identidade). |
| 4. Esconder "IA e formatação" do cliente | #25 | Rascunho, sem merge. A decisão mudou (retorno do Luciano): a etapa não será escondida, será simplificada no #29. Fica aberto até o João dizer se pode fechar. |
| L0. Registro do retorno do Luciano | #26 | Aberto, sem merge. `docs/retornos/luciano-2026-12-19.md`. |
| L1. Perguntas por agente (só proposta) | #26 | Aberto, sem merge. `docs/especificacoes/perguntas-por-agente.md`. Parei aí, como pedido. |
| L2. Habilidades sugeridas já ligadas | #31 | Aberto, sem merge. API com banco, tela, tipos e arquitetura verdes. |
| L3. Ordem das etapas (IA por último) | #30 | Aberto, sem merge. API do módulo agentes com banco e 47 testes de tela verdes. |
| L4. Escolha simples do modelo | #29 | Aberto, sem merge. API com banco, E2E completo, tipos e arquitetura verdes; aceite só com as 5 falhas que já estão na `main`. |
| 5. FRENTE C: rodada 03c (A+B+C) | #13 (relatório), #32 (a C) | Rodada fechada: 1.500 conversas, 0 falhas de infraestrutura, US$ 11,45 de US$ 12,50. 9 das 10 configurações cumprem os critérios; a C vale para a família 6 e derruba a `gpt-5.6-luna/medium` (94,0%). Proposta de padrão: `gpt-6-luna/medium`. #32 aberto, sem merge; #14 fechado com comentário, branch mantido. |
| 6. Este arquivo e o resumo final | este PR | Docs. |
| 4. Pergunta sobre os 8 agentes do catálogo | este arquivo | Respondida abaixo. |

## Os 8 agentes do catálogo precisam estar publicados para "Quem é o agente"?

**Para a etapa em si, não.** Ela mostra o nome, a descrição e os objetivos do modelo de que o agente nasceu, mesmo que esse modelo esteja em Rascunho. Um agente que já existe continua abrindo, editando e publicando normalmente.

**Para criar agentes a partir deles, sim.** O cliente só vê, em "Escolher no catálogo", modelos que estejam ao mesmo tempo publicados, ativos e liberados para a empresa dele. A API também recusa criar a partir de um modelo em Rascunho.

O que o cliente vê com os 8 em Rascunho:

| Situação no servidor | Em "Escolher no catálogo" | Em "Quem é o agente" |
|---|---|---|
| "Atendimento geral" e "Pré-vendas" liberados para a empresa | Só esses dois | "Sobre este agente" e o texto curto do objetivo. Não aparecem a lista de objetivos, as perguntas-guia nem os exemplos, porque esses dois modelos não têm objetivos cadastrados. |
| Nenhum modelo publicado e liberado para a empresa | "O catálogo está vazio. A Upp ainda não publicou agentes no catálogo da sua empresa." | O cliente não chega à etapa, porque não consegue criar o agente. |

Ou seja: a parte nova da etapa (escolher o objetivo, com guias e exemplos) só aparece para o cliente depois que a Upp publicar os modelos que têm objetivos.

Dois cuidados para publicar:

- Publicar não basta. Na instalação de produção, nenhum modelo nasce liberado para empresas: é preciso também liberar cada um para a empresa.
- O **Gestor de Atendimento** tem só 2 cards da base, e o mínimo para publicar é 3. A tela vai recusar até ele ganhar mais um.

Fontes: `painel/web/.../_editor/EtapaQuem.tsx`, `perfis.prisma-repository.ts` (`disponivelPara`), `perfis-api.service.ts`, `catalogo.ts` (`MINIMO_CARDS_PUBLICADO`), `seed-dados.mjs` (`perfisDeProducao`) e `catalogo-base.mjs`. Lido no código; o banco do servidor não foi consultado.
