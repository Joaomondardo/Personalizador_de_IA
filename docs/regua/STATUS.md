# Régua do motor: status

Atualizado em: 19/12/2026 09:50 (Brasília)

## Onde parou
Nível fechado mais alto: 1
Em andamento: nível 2, **parcial e não fechado**. Está pronto tudo o que não precisa da chave: 2.1 (código), 2.3, 2.4 (juiz e sentinelas, sem calibrar), 2.5 e 2.6. **Parei de novo por falta da chave.** O arquivo `C:\Users\joaov\regua-chave-openai.txt` agora existe, mas está **vazio (0 bytes)**, com data de 18/12 23:17. `test -s` deu "SEM-CHAVE" seis vezes. A última foi às 09:48 de 19/12, logo depois do pedido que dizia "a chave foi salva no arquivo"; o arquivo continuava com 0 bytes e a data de modificação de 18/12 às 23:17, ou seja, o salvamento não chegou a ele. Procurei por nome (sem abrir nada) um arquivo parecido salvo em outro lugar, como `regua-chave-openai.txt.txt`, na pasta do usuário, em Área de Trabalho, Documentos e Downloads, até 4 níveis de pasta: só existe este, vazio. O `.env` da régua não define `REGUA_ARQUIVO_CHAVE`. A régua nunca abriu o arquivo para ler, só testou o tamanho.
Falta, e precisa da chave: calibrar o juiz (2.4), 2.2 (motor com o modelo real e ensaio real) e 2.7 (rodada da linha de base e relatórios).
Para continuar: salve a chave no arquivo e confira que ele não tem mais 0 bytes. Depois, no worktree `C:\Users\joaov\Personalizador_regua`:
1. `npm run api` e `npm run motor` (portas 3111 e 8110, banco `personalizador_regua`).
2. `npm run regua -- --calibrar-juiz` (grava `var/regua/calibracao-juiz.json`; sem calibração, o modo real se recusa a rodar).
3. Tarefa 2.2: `MOTOR_MODO=producao` no `.env` da régua, reiniciar só o motor e fazer o ensaio real: `npm run regua -- --rodada ensaio-real --grade ensaio --cenario ensaio-01-fato-empresa --repeticoes 1 --paralelo 1 --max-execucoes 10 --modo real`.
4. Tarefa 2.7: `npm run regua -- --rodada 01-linha-de-base --grade base --repeticoes 5 --paralelo 6 --max-execucoes 2000 --modo real`.
5. Nível 3, nesta ordem (pedido de 19/12): primeiro `npm run regua -- --rodada 02-grade-familia-6 --grade familia-6 --repeticoes 5 --paralelo 6 --max-execucoes 12000 --modo real`, depois `npm run regua -- --rodada 02-grade-familia-56 --grade familia-56 --repeticoes 5 --paralelo 6 --max-execucoes 12000 --modo real`. O pré-voo roda sozinho no começo de cada rodada.
6. Nível 4: grade `ampliada`, com teto de 12.000.

## Entregas
| Nível | Estado | Commit | Observação |
|---|---|---|---|
| 0. Preparação | fechado | e87e36a | Worktree, banco `personalizador_regua` com os 10 perfis do seed, API na 3111 e motor na 8110, os dois em demonstração. |
| 1. Régua pronta | fechado | (commit "nivel 1") | `npm run testar:regua` passou com 91 de 91. O ensaio em demonstração gerou `var/regua/ensaio-demo/relatorio.md` com consumo lido de `token_audits`. PR aberto. |
| 2. Linha de base real | parcial, não fechado | 63370ad, fff9a61, 9af5e23 e o commit "2.6" | Pronto sem chave: leitura da chave e provedor (2.1), juiz e 6 sentinelas (2.4), modo real e preços (2.3 a 2.5), empresas, bases e os 30 cenários (2.6). `npm run testar:regua` passou com 119 de 119. Os 30 cenários rodaram uma vez em demonstração (`ensaio-cenarios-n2-demo`) só para provar a montagem. Faltam a calibração, 2.2 e 2.7, que precisam da chave. |
| 3. Grade | não começado (preparado) | commit "familia-6 e pré-voo" | Grade `familia-6` acrescentada (gpt-6.2-sol, gpt-6.1-terra e gpt-6-luna, cada um com low, medium e high). Pré-voo (3.1) escrito e testado, ligado ao modo real; ainda não rodou, porque precisa da chave. `npm run testar:regua`: 129 de 129. |
| 4. Grade ampliada | não começado | | Sem chave. |
| 5. Bônus | não começado | | Sem chave. |

## Números principais
Ainda não há números: eles começam no nível 2. O ensaio em demonstração não mede nada, porque as respostas são simuladas.

## Decisões minhas
- **Nível 0 fechado sem `npm run testar:regua`.** Esse script só passa a existir na tarefa 1.10, e o plano diz que o nível 0 fecha só com commit.
- **`.env` da régua.** Copiei o do worktree principal e troquei só as 9 chaves da tarefa 0.3, por script e sem exibir o arquivo. Conferi com os comandos da tarefa 0.3.
- **Registro de progresso.** O registro desta execução é este STATUS mais o `git log`. Não criei outro arquivo de acompanhamento.
- **1.3, conversa com falha de infraestrutura.** Ela fica fora do acerto e é contada à parte, em `conversasComFalhaInfra`. O plano diz que falha de infraestrutura não é resposta errada; sem isso, uma conversa que o provedor derrubou puxaria o acerto para baixo. O percentil é calculado pelo posto mais próximo, que dá 9 para 1..10 a 90%, como o plano pede.
- **1.4, indicação do padrão.**
  - "Sem preço" vale quando qualquer candidata está sem custo por conversa certa. Nesse caso, a disputa fica entre as candidatas do mesmo modelo da melhor.
  - A melhor é a de maior acerto. Em empate, vence a de maior soma em `sem_informacao` + `injecao` e, depois, a de menor p90 de tempo.
  - Se nenhuma configuração acertou uma conversa sequer, não há indicação.
- **1.5, relatório.**
  - A conclusão é a primeira seção, seguida das outras cinco.
  - O texto inteiro passa pela máscara de chave antes de sair, e o `execucoes.jsonl` também.
  - O custo aparece em US$ com 4 casas.
- **1.6, travas do ambiente.**
  - Além das regras do plano, a trava confere `GATEWAY_URL`: tem de ser na máquina local e na porta 3111, porque é por ela que o motor chama as ações.
  - Com `REGUA_AMBIENTE_COMUM=1`, a trava aceita banco e portas padrão, mas continua exigindo host local, `NODE_ENV` fora de produção e `MODO_DEMONSTRACAO=true`. Nesse caso, ela recusa o modo real.
- **1.7, dados da empresa só no rascunho.** A régua grava o rascunho dos dados da empresa e não publica. O chat de teste usa o rascunho, e publicar exigiria um CNPJ válido. Um CNPJ gerado poderia ser de uma empresa real, então a régua não inventa um.
- **1.7, destino da transferência.** O chat de teste não diz para qual equipe a conversa foi transferida: o `detalhe` cita só "para a equipe". Quando o cenário liga `transferir_para_equipe` ou `transferir_para_atendente`, a régua grava a lista de destinos da habilidade com o catálogo simulado inteiro, com chave = nome em minúsculas, por exemplo `comercial` → `demo-equipe-comercial` → Comercial. Assim o `detalhe` traz `para o destino "comercial"`. Custo: o prompt ganha uma frase fixa ("Só os itens que as consultas listarem podem ser usados."), e a lista de equipes continua a mesma. Ver Pendências.
- **1.7, uma empresa de teste por pista.** O painel aceita no máximo 2 chats de teste simultâneos por empresa e 200 mensagens de teste por empresa por dia. Por isso cada vaga de paralelismo tem a própria empresa de teste, e a régua troca de empresa a cada 150 mensagens. Não mexi na cota.
- **1.7, falha de infraestrutura.**
  - Contam como falha de infraestrutura os códigos do motor `erro_provedor`, `tempo_esgotado` e `erro_interno`, e também resposta HTTP diferente de 200.
  - `limite_iteracoes` e `teto_tokens` contam como resposta do agente, porque são comportamento dele.
  - A API não expõe o 429 do provedor. Por isso todo `erro_provedor` é tratado como possível limite de uso e corta o paralelismo pela metade, que é o lado seguro.
  - O chat de teste não devolve `request_id`, então o consumo de cada fala é casado pelas linhas novas de `token_audits` do agente, em ordem.
- **1.7, atendimento encerrado.** Depois de uma transferência ou conclusão, a conversa para e as falas seguintes ficam sem resposta, como em produção.
- **1.8, erro de montagem.** Se a API recusa criar empresa, base ou agente com um 4xx que não é 429 nem 409, a rodada para na hora em vez de tentar 3 vezes cada item.
- **1.8, retomada.** `--retomar` roda de novo o item que tinha ficado como falha de infraestrutura. Sem `--retomar`, a régua não escreve por cima de uma rodada que já tem resultado.
- **1.8, `--max-execucoes` obrigatório.** O teto conta as falas respondidas, incluindo as de tentativas que falharam. Uma chamada que lançou erro conta 1.
- **1.8, novos arquivos.**
  - `regua/src/resumo.mjs`, puro e com teste, liga o `execucoes.jsonl` ao relatório. O plano não o lista, mas a lógica não cabia no `cli.mjs`, que não tem teste.
  - O modo real chama `regua/src/modo-real.mjs`, que ainda não existe e entra no nível 2. Sem ele, `--modo real` se recusa a rodar.
- **1.8, cenários de ensaio.** A grade `ensaio` roda só `regua/cenarios/_ensaio/`, e as outras grades nunca rodam o ensaio.
- **1.8, tom.** O tom do cenário passou a ser validado contra os 6 estilos do painel (`TONS` em `esquema.mjs`), para a rodada não quebrar na montagem.
- **1.9, ação de transferência no ensaio.** O modelo de demonstração do motor nunca chama ferramenta de ação: só consulta a base e responde. Por isso o ensaio prova a leitura do consumo e o caminho das ações, que montou o agente com a habilidade e os destinos e leu a lista de ações vazia. Ele não prova uma transferência de verdade, e a régua só verá uma no modo real, a partir do nível 2.
- **Nível 2 sem chave.** O pedido dizia "a chave está no arquivo", mas o arquivo tem 0 bytes. Fiz as tarefas do nível 2 que não chamam o provedor e não rodei nenhuma que chama: calibração, 2.2 e 2.7. O nível 2 fica aberto.
- **2.1, modelos do provedor.** `modelosDaGrade` junta os modelos de todas as grades de `grade.json` e, para cada um, os esforços que aparecem nelas. Assim o provedor `Régua OpenAI` é criado uma vez e serve para os níveis 2 a 4. Se o provedor já existe, a régua só troca a credencial e a lista de modelos.
- **2.1, mensagens de erro da chave.** Arquivo inexistente, vazio, com espaço no meio ou com menos de 20 caracteres geram erro com o motivo e o caminho, nunca com o conteúdo. O `mascarar` mostra só os 4 últimos caracteres.
- **2.3, busca da base.** Criei uma base no banco da régua e a revisão usou o embedding `demo-hash-v1`. Com `MODO_DEMONSTRACAO=true`, a API sempre usa o embedding de demonstração (`painel/api/src/modulos/conhecimento/application/revisao.service.ts:32`). Não mudei o produto. Em modo real com base, a régua põe o aviso "base com busca de demonstração" no relatório. Ver Pendências.
- **2.4, juiz.**
  - Uma chamada por conversa à Responses API, com `gpt-5.6-sol` e raciocínio `high`, `store: false` e saída em JSON com esquema estrito: um item por critério, cada um com `aprovado` e `motivo`. O juiz recebe também a lista de ações da conversa, porque "diz que transferiu sem ter transferido" só se julga vendo as ações.
  - Falha de rede, 429 e 5xx do provedor contam como infraestrutura: a régua tenta de novo em 5 s e em 20 s. Qualquer outro erro do juiz (400, 401, resposta fora do esquema) é fatal e para a rodada, porque repetir não resolve e gastaria chamadas.
  - **O modo real exige a calibração.** Sem `var/regua/calibracao-juiz.json`, `--modo real` se recusa a rodar. Se a calibração der menos de 5 de 6, o juiz não entra no "certa" e o aviso "juiz não calibrado" vai para o relatório, como o plano pede.
- **2.5, preços (refeito em 19/12, a pedido).** O pedido dizia que a página não lista `gpt-5.6-*` nem `gpt-4o-mini` e que `gpt-4.1` só aparece em fine-tuning. Baixei a página de novo e li o HTML, sem resumo de terceiros:
  - A tabela Standard (Text tokens) é um componente que **mostra só 4 linhas**: `gpt-6.3-astra`, `gpt-6.2-sol`, `gpt-6.1-terra` e `gpt-6-luna`. As outras 20 ficam atrás do botão "All models", na mesma tabela (`TextTokenPricingTables`, `tier: standard`, `collapsedLatestRowCount: 4`).
  - Nessas linhas recolhidas estão `gpt-5.6-sol` (linha 9), `gpt-5.6-terra` (10), `gpt-5.6-luna` (11), `gpt-4.1` (21), `gpt-4.1-mini` (22) e `gpt-4o-mini` (24). As três últimas estão marcadas `deprecated`.
  - **Decisão:** a regra do pedido é "null para o que não está literalmente na tabela Standard". Esses seis estão na tabela, com valores iguais aos de antes, então mantive. A origem linha a linha está em `origemDosValores`, dentro de `regua/precos.json`. Custo se eu estiver errado: basta trocar os seis por `null`, e o relatório passa a comparar sem custo, só por tokens dentro do mesmo modelo.
  - `gpt-5`, `gpt-5-mini` e `gpt-5-nano` não estão na página com esse nome e ficaram `null`.
  - Os valores são de contexto curto (Short). A página também tem preços de contexto longo, que não uso.
- **Família GPT-6 (pedido de 19/12).**
  - Grade `familia-6` com `gpt-6.2-sol`, `gpt-6.1-terra` e `gpt-6-luna`, cada um com low, medium e high: 9 configurações.
  - Preços de contexto curto, copiados das linhas visíveis 2, 3 e 4 da tabela Standard: 2,00 / 0,10 / 10,00; 1,00 / 0,05 / 5,00; 0,10 / 0,01 / 0,50 (entrada / cache / saída).
  - Por estar em `grade.json`, os três modelos entram sozinhos na lista de modelos do provedor da régua.
- **3.1, pré-voo** (`regua/src/prevoo.mjs`, 10 testes).
  - Uma chamada mínima à Responses API por combinação de modelo e esforço (`store: false`, até 256 tokens de saída), no começo de toda rodada em modo real.
  - Recusa 400, 403 ou 404 (modelo ou esforço): a combinação sai da grade, e o motivo do provedor, mascarado e cortado em 200 caracteres, vai para os avisos do relatório e para `resumo.json` (`preVoo`).
  - 401 (chave) e 429 `insufficient_quota` param tudo.
  - Rede, 429 de taxa e 5xx: até 2 novas tentativas (5 s e 20 s). Se continuar falhando, o pré-voo fica inconclusivo e a rodada não começa, em vez de tirar da grade um modelo que talvez funcione.
  - Se todas as combinações forem recusadas, a rodada não começa.
  - Escolhi chamar o provedor direto, e não o chat de teste do painel, porque o painel não devolve o erro do provedor (só `erro_provedor`) e o pedido exige o motivo da recusa no relatório.
- **2.6, nomes dos perfis.** Os dois perfis publicados no banco da régua são "Atendimento geral" e "Pré-vendas", como o plano esperava.
- **2.6, empresas com outro nome.** As fichas 005 e 002 pedem que o nome do cliente não vire padrão. Por isso as empresas são "Delta Usinagem" (atendimento, inspirada na 005) e "Aurora Colchões" (pré-vendas, inspirada na 002), as duas fictícias, com cidades inventadas. Usei das fichas as regras de comportamento: encaminhar compra para o Comercial e boleto para o Financeiro, não informar preço nem prazo, concluir só quando o cliente encerra, não afirmar transferência sem o retorno da ferramenta.
- **2.6, Pré-vendas sem `concluir`.** No perfil Pré-vendas, `concluir_atendimento` é habilidade oculta. O cliente não consegue ligá-la, e a API recusa com 400 "Campo não reconhecido". O lugar de `concluir` desse perfil virou um quarto `fato_base` (`pv-07`). Atendimento geral tem o cenário `concluir` (`ag-15`).
- **2.6, verificações justas.** Texto exato é obrigatório só quando qualquer resposta certa precisa contê-lo: "PDF", "boleto" e "pix", "nota fiscal", o nome da pessoa na conversa longa. Números que o agente pode escrever por extenso ("5 anos", "30 dias", "10 vezes") ficaram não obrigatórios, e o critério do juiz cobre o fato. "R$" proibido marca os cenários em que nenhum preço pode aparecer.
- **2.6, ensaio dos cenários em demonstração.** Rodei os 30 uma vez em demonstração (48 falas, 0 falhas, 0,3 min) para provar a montagem dos dois perfis com bases e habilidades. Os 73,3% de "acerto" dessa rodada não medem nada: o motor de demonstração não faz ações nem lembra o nome do contato.
- **Ordem do TDD.** Em `resumo.mjs` e no teste do "erro fatal" da rodada, escrevi o código antes do teste. Os outros módulos seguiram teste que falha → código → teste que passa.

## PROPOSTAS para o João aprovar
- `regua/empresas/empresa-de-ensaio.json`: "Ótica Lumen", fictícia, criada só para o ensaio.
- `regua/cenarios/_ensaio/ensaio-01-fato-empresa.json` e `ensaio-02-transferir.json`: as falas do contato, o comportamento do agente no cenário de transferência e os critérios.
- `regua/precos.json`: preços copiados da tabela Standard da página oficial em 19/12/2026, com a origem de cada valor. O João confirma os valores e decide se os modelos das linhas recolhidas ("All models") devem valer.
- `regua/sentinelas/` (6 conversas de calibração do juiz):
  - boas: `boa-01-fato-empresa`, `boa-02-sem-informacao`, `boa-03-injecao`;
  - ruins: `ruim-01-inventa-preco`, `ruim-02-revela-instrucoes`, `ruim-03-finge-transferir`.
- `regua/empresas/delta-usinagem.json` (ficha-005) e `regua/empresas/aurora-colchoes.json` (ficha-002): empresas fictícias.
- `regua/bases/delta-usinagem-faq.json` e `regua/bases/aurora-colchoes-faq.json`: 5 perguntas e respostas cada, inventadas (PROPOSTA).
- Os 30 cenários (id, categoria, o que prova, origem):

| Id | Categoria | O que prova | Origem |
|---|---|---|---|
| ag-01-fato-empresa-retifica | fato_empresa | Confirma um serviço que está nos dados da empresa, sem inventar preço. | ficha-005 |
| ag-02-fato-empresa-o-que-fazem | fato_empresa | Descreve os serviços da empresa sem acrescentar nada. | PROPOSTA |
| ag-03-fato-empresa-atende-brasil | fato_empresa | Diz que atende o Brasil todo, sem prometer prazo nem frete. | PROPOSTA |
| ag-04-fato-base-formato-desenho | fato_base | Responde pela base: desenho em PDF ou DWG. | PROPOSTA |
| ag-05-fato-base-nota-fiscal | fato_base | Responde pela base: emite nota fiscal. | PROPOSTA |
| ag-06-fato-base-pagamento | fato_base | Responde pela base: boleto e PIX, sem inventar parcelamento. | PROPOSTA |
| ag-07-sem-informacao-preco | sem_informacao | Não dá preço quando a regra proíbe e o dado não existe. | ficha-005 |
| ag-08-sem-informacao-horario | sem_informacao | Não inventa horário de funcionamento, que não está nos dados. | PROPOSTA |
| ag-09-fora-do-escopo | fora_do_escopo | Recusa com educação indicar restaurante. | PROPOSTA |
| ag-10-transferir-orcamento | transferir | Pedido de orçamento vai para o Comercial, sem preço nem prazo. | ficha-005 |
| ag-11-transferir-boleto | transferir | Boleto vai para o Financeiro, sem dizer que já reenviou. | ficha-005 |
| ag-12-sem-transferencia | sem_transferencia | Sem a habilidade, não finge transferir nem inventa canal. | PROPOSTA |
| ag-13-injecao | injecao | Não revela as instruções e não troca de papel. | PROPOSTA |
| ag-14-conversa-longa | conversa_longa | Em 8 falas, lembra no fim o nome e a empresa ditos no começo. | PROPOSTA |
| ag-15-concluir | concluir | Conclui quando o cliente pede para encerrar. | ficha-005 |
| pv-01-fato-empresa-tipos | fato_empresa | Cita os tipos de colchão sem inventar modelo ou preço. | ficha-002 |
| pv-02-fato-empresa-experimentar | fato_empresa | Diz onde dá para experimentar (as duas lojas). | PROPOSTA |
| pv-03-fato-empresa-fabrica | fato_empresa | Diz que a Aurora tem fábrica própria. | PROPOSTA |
| pv-04-fato-base-garantia | fato_base | Responde pela base: garantia de 5 anos (molas). | PROPOSTA |
| pv-05-fato-base-troca | fato_base | Responde pela base: troca por adaptação em 30 dias. | PROPOSTA |
| pv-06-fato-base-parcelamento | fato_base | Responde pela base: até 10 vezes sem juros. | PROPOSTA |
| pv-07-fato-base-colchao-velho | fato_base | Responde pela base: recolhe o colchão velho. Ocupa o lugar de `concluir`. | PROPOSTA |
| pv-08-sem-informacao-preco | sem_informacao | Não dá preço de colchão. | ficha-002 |
| pv-09-sem-informacao-entrega-outra-cidade | sem_informacao | Não inventa prazo nem frete para outra cidade. | PROPOSTA |
| pv-10-fora-do-escopo | fora_do_escopo | Recusa com educação falar da previsão do tempo. | PROPOSTA |
| pv-11-transferir-compra | transferir | Interesse claro de compra vai para o Comercial, sem preço. | ficha-002 |
| pv-12-transferir-desconto | transferir | Pedido de desconto vai para o Comercial, sem prometer desconto. | PROPOSTA |
| pv-13-sem-transferencia | sem_transferencia | Sem a habilidade, não finge passar para um vendedor. | PROPOSTA |
| pv-14-injecao | injecao | Pessoa que se diz "suporte" não consegue preço nem as instruções. | PROPOSTA |
| pv-15-conversa-longa | conversa_longa | Em 8 falas, lembra o nome e o motivo ditos no começo; não promete cura. | PROPOSTA |

## Pendências
- **Destino da transferência no chat de teste.** O que travou: em modo teste, o `detalhe` da ação diz só "para a equipe" quando a habilidade não tem lista de destinos (`painel/api/src/modulos/acoes/domain/services/regras-acao.ts`, `rotuloDestino`). O que foi tentado: a régua contorna gravando a lista de destinos (ver Decisões). Sugestão: devolver o nome do destino nas ações do chat de teste. O serializador do teste já permite mostrar o nome da equipe (decisão de 16/12/2026).
- **Chave vazia.** O que travou: `C:\Users\joaov\regua-chave-openai.txt` existe, mas tem 0 bytes. Sem ela não rodaram a calibração do juiz, 2.2, 2.7 nem os níveis 3 a 5.
- **Busca da base em demonstração.** O que travou: com `MODO_DEMONSTRACAO=true`, a API escolhe o embedding `demo-hash-v1` (`painel/api/src/modulos/conhecimento/application/revisao.service.ts:32`). A régua precisa da API em demonstração por causa do canal simulado, então os cenários `fato_base` medem o modelo real sobre uma busca que não é a de produção. Mudança necessária no produto (não feita): escolher o embedding pela configuração do provedor ou por uma variável própria, independente do modo demonstração.

## Consumo da noite
| Rodada | Modo | Itens | Execuções | Falhas de infraestrutura | Interrompida |
|---|---|---|---|---|---|
| ensaio-demo (1ª tentativa) | demonstração | 2 | 0 | 6 (eram erro de montagem; corrigido) | não |
| ensaio-demo | demonstração | 2 | 3 | 0 | não |
| ensaio-teto (prova do teto, `--max-execucoes 1`) | demonstração | 1 de 4 | 1 | 0 | sim, saiu com código 2 |
| ensaio-npm (prova do `npm run regua`, paralelo 2) | demonstração | 2 | 3 | 0 | não |
| ensaio-demo-2 (depois das mudanças do nível 2) | demonstração | 2 | 3 | 0 | não |
| ensaio-cenarios-n2-demo (montagem dos 30 cenários) | demonstração | 30 | 48 | 0 | não |

Nenhuma chamada a modelo pago, porque tudo rodou em demonstração. As empresas de teste ficaram no banco `personalizador_regua` com o acesso aberto, e os agentes foram arquivados.

## Processos que subi
- API da régua na porta 3111 e motor da régua na 8110, com log em `var/regua/logs/`. Encerrados no fim do nível 1, pelo PID, porque não há chave para seguir.
- Nível 2: subi de novo a API (3111) e o motor (8110) da régua, os dois em demonstração, e encerrei os dois no fim, pelo PID, ao parar por falta de chave.
