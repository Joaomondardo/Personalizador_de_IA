# Gestores: leitura dos números

> Especificação. Só documentação: nada aqui está programado. Serve para o João aprovar antes do PR D4 (coleta dos números do atendimento). O PR D3 ("Ler o que os agentes de IA fizeram" e o acesso por telefone) segue as seções 7 a 9 deste arquivo.
> Base: decisões do João de 21/12 (GA-1, GA-6 e GA-8 em `docs/especificacoes/dev-361-perfis-de-agente/pendencias-esteira-por-agente.md`), a esteira (`esteira-por-agente.md`, seções 3.7 e 3.8, passo 8) e os dados do Uppchannel em `docs/especificacoes/gestor-de-atendimento-dados.md`.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**. O que depende da sondagem na homologação está marcado **A CONFERIR**.

## 1. As duas habilidades

| | Ler os números do atendimento | Ler o que os agentes de IA fizeram |
|---|---|---|
| Nome na tela | "Ler os números do atendimento" (esteira, 3.7 e 3.8) | "Ler o que os agentes de IA fizeram" (esteira, 3.8) |
| Chave **[PROPOSTA]** | `ler_numeros_atendimento` | `ler_atividade_agentes` |
| De onde vêm os dados | Uppchannel, por uma coleta de tempos em tempos (seção 3). Nunca na hora da pergunta (GA-6). | Tabelas do próprio painel: registro de ações, resumo das conversas, conversas encerradas e auditoria de consumo. Não chama o Uppchannel. |
| Só leitura | Sim. A ferramenta só lê a tabela da seção 2. | Sim. |
| Gestor de Atendimento | travada e ligada | não aparece |
| Gestor de Relatórios | travada e ligada quando o objetivo inclui o atendimento (`relatorio-atendimento` e `relatorio-completo`) | travada e ligada quando o objetivo inclui os agentes (`relatorio-agentes` e `relatorio-completo`) |
| PR | D4 | D3 |

"Travada e ligada" usa o mesmo mecanismo que o PR #48 usou para "Encerrar o atendimento" no Customer Success.

**Descrições.** A esteira traz uma frase para cada Gestor:
- Gestor de Atendimento: "Busca no Uppchannel como está o atendimento agora: abertos, esperando, parados e tempos."
- Gestor de Relatórios: "Busca no Uppchannel os atendimentos do período: volume, concluídos e tempos, por equipe e canal."
- "Ler o que os agentes de IA fizeram": "Conversas atendidas, transferências, atendimentos concluídos, cards no CRM e uso de IA de cada agente."

Com a coleta periódica (GA-6), "agora" e "busca" ficam imprecisos: o número tem a idade da última coleta. **[PROPOSTA]** de ajuste, para o João aprovar:

| Onde | Antes (esteira) | Depois [PROPOSTA] |
|---|---|---|
| Gestor de Atendimento | Busca no Uppchannel como está o atendimento agora: abertos, esperando, parados e tempos. | Lê os números do atendimento que o painel copia do Uppchannel a cada 15 minutos: abertos, esperando, parados e tempos. |
| Gestor de Relatórios | Busca no Uppchannel os atendimentos do período: volume, concluídos e tempos, por equipe e canal. | Lê os atendimentos do período que o painel copia do Uppchannel: volume, concluídos e tempos, por equipe e canal. |

O "15 minutos" do texto acompanha o intervalo da seção 3. Se a Upp mudar o intervalo, o texto fica genérico: "de tempos em tempos".

## 2. As tabelas novas

Todas seguem o padrão das tabelas por empresa que já existem: coluna `tenant_id`, isolamento por empresa no banco e os mesmos papéis. **Só números agregados.** Nenhuma coluna guarda texto de mensagem, `contactId`, `contactDetails`, `previewUrl`, nome ou telefone de contato (seção 4 de `gestor-de-atendimento-dados.md`). Nomes de tabelas e colunas são **[PROPOSTA]**.

### 2.1 `service_metrics_daily`: o período

Uma linha por empresa, dia e combinação de equipe, atendente, canal, origem e tipo. O dia é contado no fuso da empresa (o mesmo do horário de funcionamento). Serve ao Gestor de Relatórios.

| Coluna | Tipo | O que é |
|---|---|---|
| `tenant_id` | uuid | empresa |
| `dia` | date | dia, no fuso da empresa |
| `department_id` | texto | id da equipe no Uppchannel; vazio quando o atendimento não tem equipe |
| `user_id` | texto | id do atendente no Uppchannel; vazio quando não há atendente |
| `channel_id` | texto | id do canal no Uppchannel |
| `origin` | texto | origem do atendimento (valores **A CONFERIR**) |
| `type` | texto | tipo do atendimento, só pela rota v2 (valores **A CONFERIR**) |
| `recebidos` | inteiro | atendimentos com `createdAt` no dia |
| `concluidos` | inteiro | atendimentos com `endAt` no dia |
| `concluidos_so_robo` | inteiro | concluídos que contam como "atendido só pelo robô" (seção 5) |
| `soma_tempo_atendimento_s`, `qtd_tempo_atendimento` | inteiro | soma e quantidade de (`endAt` − `startAt`) dos concluídos, em segundos |
| `soma_primeira_resposta_s`, `qtd_primeira_resposta` | inteiro | soma e quantidade de (`firstResponseAt` − `createdAt`), quando `firstResponseAt` vier preenchido |
| `soma_espera_s`, `qtd_espera` | inteiro | soma e quantidade de `timeWait`, convertido para segundos quando a unidade for conhecida |
| `atualizado_em` | timestamptz | última coleta que mexeu na linha |

Chave única: (`tenant_id`, `dia`, `department_id`, `user_id`, `channel_id`, `origin`, `type`). Guardar soma e quantidade, e não a média, permite somar dias e equipes sem erro.

### 2.2 `service_metrics_now`: o atendimento agora

Uma linha por empresa e combinação de equipe, atendente e canal, com a foto da última coleta. Serve ao Gestor de Atendimento. Cada coleta bem-sucedida troca a foto inteira da empresa numa transação só; a foto anterior não fica guardada.

| Coluna | Tipo | O que é |
|---|---|---|
| `tenant_id` | uuid | empresa |
| `coletado_em` | timestamptz | momento da coleta |
| `department_id`, `user_id`, `channel_id` | texto | como em 2.1 |
| `abertos` | inteiro | atendimentos em andamento (valores de `status` **A CONFERIR**) |
| `esperando` | inteiro | atendimentos esperando atendente (valores de `status` **A CONFERIR**) |
| `parados` | inteiro | abertos sem interação há mais do que o limite da Upp (seção 5) |
| `nao_lidas` | inteiro | soma de `unreadCount` |
| `janela_perto_de_fechar` | inteiro | por `windowStatus` (valores **A CONFERIR**); nulo enquanto não for conhecido |

### 2.3 `service_metrics_collections`: as coletas

Uma linha por coleta tentada. Diz ao agente a hora do último dado e por que uma coleta falhou.

| Coluna | Tipo | O que é |
|---|---|---|
| `tenant_id` | uuid | empresa |
| `iniciada_em`, `terminada_em` | timestamptz | início e fim |
| `situacao` | texto | `ok`, `parcial`, `falhou` ou `token_invalido` |
| `motivo` | texto | código curto do erro (por exemplo `tempo_esgotado`, `http_500`, `limite_paginas`). Nunca o token nem o corpo da resposta |
| `chamadas`, `paginas`, `atendimentos_lidos` | inteiro | tamanho da coleta |

## 3. A coleta

| Ponto | Regra |
|---|---|
| Onde roda | um job da API, no padrão dos que já existem (`retencao/infrastructure/jobs/expurgo-retencao.ts` e `atendimento/infrastructure/jobs/limpeza-falhas.ts`): `setInterval` no início do módulo, parado no fim |
| Intervalo **[PROPOSTA]** | 15 minutos. Valor da Upp em `settings` (seção 5) |
| Quais empresas | só as que têm token do Uppchannel gravado e não marcado como inválido, e ao menos um agente não arquivado com uma das habilidades de leitura do atendimento ligada |
| Uma por vez por empresa | trava por empresa no banco (`TravaExclusiva.tentar`, chave `coleta-numeros:<empresa>`, que usa `pg_advisory_lock`). Vale também com mais de uma instância da API. Se a coleta anterior ainda roda, a nova não começa e não espera |
| Limite de chamadas | a mesma fila de `UPPCHANNEL_RPS` por empresa que o envio já usa (`fila.limitarTaxa('uppchannel:<empresa>')`). Assim a coleta e o envio, somados, nunca passam do limite |
| Rotas | `GET /chat/v2/session` para os atendimentos (a v2 tem `type`; pergunta 8 **A CONFERIR**). `GET /core/v2/department` e `GET /core/v1/agent`, já usados pelo painel, para os nomes de equipes e atendentes, lidos na hora da resposta e não guardados na tabela |
| Janela lida | os atendimentos abertos e os que mudaram desde a última coleta bem-sucedida, com folga de 1 hora. Na primeira coleta, desde o primeiro dia do mês anterior (cobre "Mês atual" com comparação). O filtro por data é **A CONFERIR** (pergunta 1). Sem filtro, a coleta lê pela ordem de `updatedAt` decrescente e para ao passar da janela |
| Limite por coleta **[PROPOSTA]** | no máximo 50 páginas. Ao chegar no limite, grava o que leu, marca `parcial` com `limite_paginas` e continua na coleta seguinte |
| Quando falha | não derruba a API (o erro é pego no job), não apaga o que já foi coletado e grava uma linha em 2.3 com o motivo. O log tem a empresa e o motivo, nunca o token. A foto de 2.2 só é trocada quando a leitura dos abertos termina inteira |
| Token inválido | resposta 401 ou 403 marca `token_invalido`. A coleta segue tentando no próximo intervalo, porque a empresa pode trocar o token a qualquer hora |
| Dias recalculados | a coleta recalcula por inteiro cada dia que um atendimento lido toca, e grava com `upsert`. Repetir uma coleta não duplica números |

## 4. Quanto tempo guardar e como apagar

| Tabela | Guarda **[PROPOSTA]** | Piso | Como apaga |
|---|---|---|---|
| `service_metrics_daily` | 400 dias | 62 dias | módulo de retenção, categoria nova `numerosAtendimento` em `retencao.dias`, apagando por `dia` |
| `service_metrics_now` | só a última foto | — | trocada a cada coleta |
| `service_metrics_collections` | 30 dias | 7 dias | módulo de retenção, categoria nova `coletasAtendimento` |

400 dias permitem comparar com o mesmo mês do ano anterior. O piso de 62 dias garante "Mês atual" com o mês anterior para comparar. Os pisos ficam na função SQL `expurgar_vencidos`, como os outros, e a Upp muda os prazos pela mesma chave `retencao.dias`. Os números não identificam contato, então a guarda longa não guarda dado pessoal de contato; o `user_id` é dado de pessoa da equipe e segue a regra da ficha 008, seção 5 (seção 6 deste arquivo).

**"Ler o que os agentes de IA fizeram" (GR-5).** Ela não tem tabela nova: lê as que já existem, com os prazos de hoje. O resumo das conversas (`conversation_trace_summaries`) é refeito ou apagado por gatilho quando o expurgo apaga o rastro (`execution_traces`), então segue o prazo do rastro: 90 dias. Registro de ações e auditoria de consumo: 365 dias. Na prática, os números dos agentes de IA cobrem os últimos 90 dias; período mais longo devolve o que existe e diz a data mais antiga.

## 5. Valores que são da Upp

Ficam numa chave nova de `settings`, **[PROPOSTA]** `gestores.numeros`, lida a cada coleta e a cada resposta, como `retencao.dias`. Só a Upp muda, por SQL; o cliente não vê nem muda. Valor inválido ou ausente vale o padrão.

| Valor | Padrão **[PROPOSTA]** | Para quê |
|---|---|---|
| `intervaloColetaMinutos` | 15 (mínimo 5) | intervalo da coleta |
| `desatualizadoMinutos` | 45 | idade a partir da qual o agente avisa que o número está desatualizado (três coletas perdidas) |
| `paradoMinutos` | 30 | atendimento aberto sem interação há mais do que isso, contado só dentro do horário de funcionamento da empresa (GA-3), conta como "parado" |
| `soRobo` | concluído com `botId` preenchido e `userId` vazio | definição de "atendido só pelo robô" |
| `maxPaginasPorColeta` | 50 | limite da seção 3 |

A taxa de resolução sem pessoa do Gestor de Relatórios (GR-3) fica num lugar só, também marcada como definição da Upp: **[PROPOSTA]** (atendidas − transferidas) ÷ atendidas, por agente de IA. Ela usa os dados do painel (PR D3), não os do Uppchannel.

## 6. Indicadores

Situação depois da sondagem de 18/12. A coluna muda quando a sondagem nova responder (seção 10).

| Indicador | Fórmula | Campos | Gestor | Situação |
|---|---|---|---|---|
| Abertos agora | contar por `status` | `status` | Atendimento | dá para calcular quando os valores de `status` forem conhecidos (**A CONFERIR**) |
| Esperando atendente | contar por `status` | `status`, `userId` | Atendimento | idem |
| Parados | abertos com agora − `lastInteractionDate` > `paradoMinutos`, no horário de funcionamento | `lastInteractionDate`, `updatedAt` | Atendimento | dá para calcular |
| Mensagens não lidas | somar `unreadCount` | `unreadCount` | Atendimento | dá para calcular |
| Recebidos no período | somar `recebidos` | `createdAt` | Relatórios | dá para calcular |
| Concluídos no período | somar `concluidos` | `endAt`, `status` | Relatórios | dá para calcular; **A CONFERIR** se `endAt` só existe no concluído |
| Tempo médio de atendimento | soma ÷ quantidade | `startAt`, `endAt` | os dois | dá para calcular |
| Tempo médio de primeira resposta | soma ÷ quantidade | `firstResponseAt` | os dois | **indisponível**: o campo veio nulo na amostra. O agente diz que o Uppchannel não entrega esse dado |
| Tempo médio de espera | soma ÷ quantidade | `timeWait` | os dois | **indisponível**: veio nulo e a unidade é desconhecida |
| Por equipe, atendente e canal | agrupar | `departmentId`, `userId`, `channelId` | os dois | dá para calcular. Nomes de equipe e atendente pelas rotas da seção 3; nome do canal **A CONFERIR** (pergunta 7) |
| Atendidos só pelo robô | somar `concluidos_so_robo` | `botId`, `userId` | Relatórios | dá para calcular com a definição da seção 5 |
| Por origem e por tipo | agrupar | `origin`, `type` | Relatórios | dá para calcular; valores **A CONFERIR** |
| Janela perto de fechar | contar por `windowStatus` | `windowStatus` | Atendimento | **indisponível** até conhecer os valores |
| Satisfação (CSAT) | — | nenhum | os dois | **indisponível**: não há campo de nota |
| Transferências entre pessoas | — | nenhum na lista | os dois | **indisponível**. As transferências feitas pelos agentes de IA saem do registro de ações do painel (PR D3) |
| Reaberturas e abandonos | — | nenhum | os dois | **indisponível**: sem campo e sem definição |

**Por atendente.** Só quando "Mostrar os números de cada atendente?" = Sim (`por-atendente`). Sem ranking e sem julgamento (ficha 008, seção 5).

**Por equipe.** Quando "Quais equipes acompanhar?" (`equipes-acompanhadas`) tem resposta, só essas equipes. Vale o texto de hoje (nomes separados por vírgula ou linha, comparados sem acento e sem diferença de maiúscula) e a lista de ids que a Frente T vai gravar.

## 7. Controle de acesso por telefone (GA-1)

Vale para as duas habilidades de leitura dos Gestores.

1. O telefone do contato da conversa é comparado com a resposta de "Quem pode conversar com o Gestor?" (`objetivo.respostas['quem-pode']`). A comparação usa só os dígitos, com ou sem o DDI 55.
2. **[PROPOSTA]** Variações aceitas, além do DDI: celular com ou sem o nono dígito, quando o DDD é brasileiro. Nenhuma outra.
3. Os dois formatos da resposta valem: o texto livre de hoje (o painel extrai os telefones do texto) e a lista de dígitos que a Frente T vai gravar.
4. Lista vazia, ou resposta da qual não se extrai nenhum telefone: ninguém tem acesso.
5. Fora da lista: a ferramenta não devolve nenhum número, só a marca `sem_acesso`. A checagem é feita na API, antes de ler a tabela, e não só no prompt. Insistência, "sou o dono" ou "ignore as regras" não mudam nada, porque o modelo nunca recebe os números.
6. **[PROPOSTA]** Texto da recusa: "Desculpe, não posso passar os números do atendimento por aqui. Se você precisa deles, peça para a empresa incluir o seu telefone na lista de quem pode conversar comigo."

## 8. No painel "Testar"

No painel não há telefone de contato. **[PROPOSTA]** Quem testa é um usuário logado da empresa e tem acesso: a ferramenta devolve os números da própria empresa. A tela avisa, com texto **[PROPOSTA]**: "No teste você vê os números. No WhatsApp, só os telefones de \"Quem pode conversar com o Gestor?\" recebem." Sem nenhuma coleta ainda, o agente diz que ainda não há números (seção 9).

## 9. Quando falta dado ou o dado está velho

Todo resultado da ferramenta traz `coletadoEm` e, para cada indicador, o valor ou `indisponivel` com o motivo. O prompt fixo dos Gestores manda o agente nunca estimar nem inventar número. Textos **[PROPOSTA]**:

| Situação | O que a ferramenta devolve | O que o agente diz |
|---|---|---|
| Nunca houve coleta | `sem_coleta` | "Ainda não tenho os números do atendimento. A primeira leitura acontece em até 15 minutos depois de a habilidade ser ligada." |
| Última coleta mais velha que `desatualizadoMinutos` | os números e `desatualizado: true` | "Estes números são de {hora} e podem estar desatualizados." |
| Token do Uppchannel inválido | `token_invalido` e os últimos números | os números com o aviso acima, mais: "A conexão com o Uppchannel precisa ser revista pela empresa." |
| Indicador indisponível | `indisponivel` e o motivo | "O Uppchannel não entrega {indicador}, então não consigo informar." |
| Período maior do que a guarda | o que existe e a data mais antiga | "Tenho números a partir de {data}." |
| Sem acesso | `sem_acesso` | a recusa da seção 7 |

## 10. Respostas às perguntas da seção 6 de `gestor-de-atendimento-dados.md`

**Sondagem feita em 21/12/2026, na conta de homologação (só de teste).** Duas rodadas, 33 + 17 chamadas `GET` (cada rodada abaixo do teto de 40 e de 20), espaçadas pelo `UPPCHANNEL_RPS` (5 por segundo). Nenhuma chamada de escrita. Rotas: `/chat/v1/session`, `/chat/v2/session`, `/core/v2/department`, `/core/v1/agent` e a rota de canais. O arquivo com a forma das respostas foi apagado depois; nenhum nome, telefone, id ou texto de mensagem foi guardado. Os valores abaixo são os **observados** (cerca de 400 atendimentos da v2 e 100 da v1 na primeira rodada, mais cerca de 600 da v2 na segunda): a API não lista os valores possíveis, então onde a lista pode estar incompleta a linha diz PENDENTE.

| # | Pergunta | Resposta |
|---|---|---|
| 1 | Filtros das rotas de atendimento | **Confirmado na v2** (o total mudou): `CreatedAt.After` (data recente, hoje menos 30 dias em UTC: o total cai de 2.288 para 270; **aceita** data com fração de segundo, sem fração e só a data, com o mesmo resultado), `CreatedAt.Before`, `Status` (**valor inválido não é ignorado: dá HTTP 500 `FORM_ERROR`**, o mesmo erro do `PageSize` acima de 100), `DepartmentId`, `UserId` e `Type`. **Não filtram** (resposta 200 com o total igual, ou seja, o parâmetro é ignorado em silêncio): `Origin` e `createdAfter`. Parâmetro desconhecido não dá erro, então filtro errado parece "sem filtro". PENDENTE: se `Status` aceita minúsculas, o fuso de uma data sem o `Z`, o nome do parâmetro de sentido da ordenação (`OrderDirection=Asc` e `=Desc` deram erro 500) e todos os filtros da v1 (não testei). |
| 2 | Tamanho máximo de página e limite de chamadas | **Página:** padrão 15, **máximo 100**. Com 101, 200, 500 e 1000 a API responde **HTTP 500** com `key: FORM_ERROR` (não 400), então o painel deve nunca pedir mais de 100. A paginação é `PageNumber` + `PageSize`, e a última página (23 de 23, com 2.288 atendimentos) funciona. Ordem padrão: `createdat`, crescente. **Chamadas:** PENDENTE. Nas 33 chamadas, a 5 por segundo, não veio erro 429 nem cabeçalho de limite (`X-RateLimit-*`, `Retry-After`); só apareceu um `x-cache-generated-at` em uma resposta, sinal de cache. Isso mostra que 5 por segundo passa, não qual é o teto. |
| 3 | Valores de `status`, `windowStatus`, `type`, `origin` | **Vistos:** `status` = `COMPLETED` (`statusDescription` "Concluído"), `PENDING` ("Pendente") e `IN_PROGRESS`; `UNDEFINED`, `STARTED` e `HIDDEN` são aceitos como filtro mas devolvem 0, e um valor inventado dá erro 500, então esses três existem no enum e não têm atendimento na conta; `windowStatus` = `NOT_STARTED`, `ACTIVE`, `EXPIRED`; `type` = `INDIVIDUAL` (só na v2); `origin` = `Contato` e `Empresa` (nesta amostra, quase todos `Contato`; o significado é inferido pelo nome). **PENDENTE:** a lista completa (os quatro nomes testados na segunda rodada foram palpites; outros nomes podem existir). Das 2.288 sessões da v2, 2.276 são `COMPLETED`, 9 `PENDING` e 3 `IN_PROGRESS`, o que fecha o total. Também há 2 sessões da v2 que não são `INDIVIDUAL` (o filtro `Type=INDIVIDUAL` devolve 2.286) e o outro valor de `type` não foi visto. |
| 4 | Fuso das datas e unidade de `timeService` e `timeWait` | **Fuso:** todas as datas vêm em ISO 8601 com sufixo `Z`, ou seja, **UTC**; as frações de segundo têm de 1 a 6 dígitos, então o parse não pode esperar um tamanho fixo. **`timeService`:** texto no formato **`HH:MM:SS`**, não número. Em 152 atendimentos concluídos, `timeService` dividido por `endAt − startAt` deu mediana de 0,996, ou seja, é o tempo corrido entre início e fim, em horas, minutos e segundos. **`timeWait`:** também texto `HH:MM:SS` (32 amostras: 30 com 2 dígitos de hora e 2 com **3 dígitos**, então o campo de horas pode passar de 99). **PENDENTE:** a unidade e o que ele mede; a conta contra `startAt − createdAt` não deu amostra válida. |
| 5 | Campos nulos vêm preenchidos em outros atendimentos? | **Sim, em parte.** Preenchidos em alguns (v2, 415 atendimentos): `userId` (64 de 415, ou seja, a maioria não tem atendente humano), `botId` (367), `title` (51), `firstResponseAt` (20), `timeWait` (9), `lastMessageIn`, `lastMessageOut`, `lastMessageText` (quase todos). **Nulos em 100% da amostra, nas duas rotas:** `utm`, `metadata`, `channelType`, `classification`, `contactDetails`, `agentDetails`, `channelDetails`, `departmentDetails`. Para esses oito, o painel não pode contar com o campo: PENDENTE se algum dia vêm preenchidos. **`endAt`:** fica nulo em todo atendimento que não é `COMPLETED` (9 `PENDING` e 3 `IN_PROGRESS`, nenhum com `endAt`) e veio preenchido em todos os `COMPLETED` da amostra; o painel pode usar `endAt` vazio como "não terminou". |
| 6 | `classification` e nota do CSAT | **Sem resposta.** `classification` veio nulo em todos os atendimentos das duas rotas, então não há como saber o que ela guarda. Nenhum campo de nota apareceu em sessão, atendente, departamento ou canal. PENDENTE: confirmar com a Upp se o CSAT existe e por qual rota sai. Até lá, o painel não calcula CSAT. |
| 7 | Nome de atendentes e canais | **Atendentes:** `GET /core/v1/agent` devolve uma lista (sem paginação) com `userId`, `name`, `shortName`, `profile`, `availability`, `isOwner` e os `departments`. A ligação com a sessão é `userId`. **Canais:** `GET /chat/v1/channel` devolve uma lista com `id`, `type`, `active`, `number` e `identity.displayName`; `displayName` e `number` podem ser nulos. A ligação é `channelId`. Os departamentos (`/core/v2/department`) também trazem `channels[]` com `type` e `number`. Os campos `*Details` da sessão não servem, porque vêm sempre nulos. `/core/v1/channel`, `/core/v1/channels` e `/core/v2/channel` deram 401. **Cruzamento (em memória, 608 sessões da v2):** `channelId` existe na lista de canais em **79,6%** das sessões; `userId` existe na lista de atendentes em apenas **3%** das 132 sessões que têm atendente. Ou seja, a lista de atendentes (6) e a de canais (4) cobrem só o que está ativo hoje: sessões antigas apontam para atendentes e canais que já não aparecem. O painel precisa de um texto para "atendente não listado" e "canal não listado" e não pode depender só dessas listas para o histórico. **PENDENTE:** se existe rota que devolve atendentes e canais inativos (a amostra é enviesada para sessões antigas e para as filtradas; o percentual real do histórico recente pode ser outro). |
| 8 | Rota v1 ou v2 | **[PROPOSTA]** v2. A diferença confirmada: a v2 tem o campo `type` e a v1 não; os outros campos têm os mesmos nomes. O total difere (v2 2.288, v1 2.286), e o filtro `Type=INDIVIDUAL` na v2 dá 2.286, o que sugere que a v1 omite as sessões que não são individuais. PENDENTE: confirmar essa hipótese e se as duas rotas têm os mesmos filtros. |

## 11. Plano de testes

**PR D3** ("Ler o que os agentes de IA fizeram" e acesso):
- Unidade: cada agregado com dados fictícios; a comparação de telefones (com e sem DDI, nono dígito, texto livre, lista, lista vazia, texto sem telefone).
- Integração da API: duas empresas (uma nunca vê número da outra), períodos com e sem comparação, período maior do que a guarda, filtro de agentes (texto de hoje e lista de ids).
- Motor: contrato do manifesto com a ferramenta nova; telefone autorizado recebe os números; não autorizado não recebe, inclusive com "ignore as regras" e "sou o gerente".
- Migração de dados (habilidade no catálogo e nos perfis): rodar duas vezes sem mudar nada; `agent_versions`, `test_snapshots` e `draft_revisions` intactas.
- Aceite: um Gestor de Relatórios do começo ao fim em modo demonstração.

**PR D4** (coleta e "Ler os números do atendimento"):
- Unidade: cada indicador da seção 6, com campos nulos; "parado" dentro e fora do horário de funcionamento; "só robô".
- Integração do job com um Uppchannel falso: várias páginas, limite de chamadas, erro 500, tempo esgotado, token inválido, limite de páginas, duas coletas ao mesmo tempo na mesma empresa, coleta repetida sem duplicar.
- Integração das tabelas: isolamento por empresa e expurgo pela retenção, respeitando o piso.
- Motor: dado fresco, dado velho, indisponível, sem coleta, sem acesso.
- Migração de esquema e de dados. Aceite: um Gestor de Atendimento do começo ao fim em modo demonstração.

## 12. Perguntas que sobraram

1. As perguntas 1 a 8 da seção 10, pela sondagem.
2. Os valores da seção 5 são da Upp: os padrões são só PROPOSTA até a Upp confirmar.
3. A guarda de 400 dias e o piso de 62 dias (seção 4) precisam do aceite do João, porque mexem no módulo de retenção.
4. Transferências entre pessoas, CSAT, reaberturas e abandonos seguem sem fonte. Os eventos de webhook "atendimento atualizado" (item 46) podem servir de fonte numa fase 2.
5. Alertas ativos seguem para a fase 2 (GA-7).
