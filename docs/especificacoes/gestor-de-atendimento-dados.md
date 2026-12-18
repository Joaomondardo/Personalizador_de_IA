# Gestor de Atendimento: dados do Uppchannel

> Especificação. Só documentação. Base: a **sondagem só de leitura de 18/12**, na conta de **homologação** do Uppchannel. Ela registrou **só nomes e tipos** dos campos, nenhum valor. Nenhum dado de conversa ou de contato foi guardado.
> Decisões: `docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 46 (Gestor de Atendimento coleta os dados da operação) e item 35 (o modelo fica em rascunho até a Upp validar). Ficha do modelo: `docs/especificacoes/dev-361-perfis-de-agente/ficha-008-gestor-de-atendimento-upp.md`.
> **Decisões do João de 18/12 (itens 86 a 88; vale sobre o texto abaixo):** o agente recebe os números por uma **habilidade nova, só de leitura** (item 86, seção 5); metas e prazos são **configurados pela Upp** e **bloqueados para o cliente** (item 87); indicadores **por atendente aparecem** (item 88), com o nome do atendente **a conferir**.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**. O que a sondagem não conseguiu confirmar está marcado **A CONFERIR**.

## 1. O que a sondagem fechou

| Pergunta do item 46 | Resposta da sondagem de 18/12 |
|---|---|
| A API devolve indicadores já calculados? | **Não.** As rotas devolvem os atendimentos um a um, em lista paginada. Os indicadores são **calculados pelo painel**. |
| Quais são os campos de data da lista? | `createdAt`, `startAt`, `endAt`, `firstResponseAt`, `lastInteractionDate`, `updatedAt` (seção 2.3). |
| A nota do CSAT sai pela API? | **Nenhum campo de nota apareceu.** O campo `classification` veio nulo e é **A CONFERIR**: pode ou não ter relação com avaliação. |

## 2. Rotas e campos

### 2.1 Rotas

| Rota | Método | O que devolve |
|---|---|---|
| `/chat/v1/session` | `GET` | lista paginada de atendimentos |
| `/chat/v2/session` | `GET` | lista paginada de atendimentos; tem o campo `type`, que a v1 não tem |

Filtros aceitos pelas duas rotas (por data, situação, equipe): **A CONFERIR**. O item 46 diz que há "filtros e paginação", mas a sondagem registrou só a forma da resposta.

### 2.2 Paginação

A resposta das duas rotas traz:

| Campo | Para quê |
|---|---|
| `items` | os atendimentos da página |
| `totalItems` | total de atendimentos que atendem ao filtro |
| `totalPages` | total de páginas |
| `pageNumber` | página atual |
| `pageSize` | tamanho da página |
| `hasMorePages` | se ainda há páginas |
| `orderBy` | campo da ordenação |
| `orderDirection` | sentido da ordenação |

A CONFERIR: o tamanho máximo de página e se há limite de chamadas por minuto. Hoje o painel espaça as chamadas ao Uppchannel com `UPPCHANNEL_RPS`, padrão 5 por segundo (`painel/api/src/compartilhado/infrastructure/ambiente.ts`).

### 2.3 Campos do atendimento

| Grupo | Campos |
|---|---|
| Identificação | `id`, `number`, `title` |
| Situação | `status`, `statusDescription`, `windowStatus`, `unreadCount` |
| Tipo e origem | `type` (só na v2), `origin` |
| Ligações | `companyId`, `contactId`, `departmentId`, `userId`, `botId`, `channelId` |
| Endereço | `previewUrl` |
| Datas | `createdAt`, `startAt`, `endAt`, `firstResponseAt`, `lastInteractionDate`, `updatedAt` |
| Tempos | `timeService`, `timeWait` |

A CONFERIR em todos:
- os valores possíveis de `status`, `windowStatus`, `type` e `origin` (a sondagem não registrou valores);
- o fuso das datas;
- a unidade de `timeService` e `timeWait` (segundos, minutos ou outra).

### 2.4 Campos que vieram nulos no atendimento amostrado

Formato **A CONFERIR**: com um só atendimento na amostra, não dá para saber se estes campos nunca vêm ou se só estavam vazios nele.

`firstResponseAt`, `timeWait`, `classification`, `utm`, `metadata`, `channelType`, `lastMessageIn`, `lastMessageOut`, `lastMessageText`, `agentDetails`, `contactDetails`, `departmentDetails`, `channelDetails`.

**[PROPOSTA]** Nova sondagem só de leitura, com mais atendimentos da conta de homologação (abertos, concluídos, com e sem atendente humano), registrando de novo só nomes, tipos e se veio nulo.

## 3. Indicadores que o painel pode calcular [PROPOSTA]

As fórmulas, as metas e as janelas de tempo são **configuradas pela Upp** e bloqueadas para o cliente (item 87; ficha 008, seção 14). Quais valores a Upp usa fica **PENDENTE com a Upp** (item 94). Esta tabela só diz **se os dados existem**.

| Indicador | Como calcular | Campos | Situação |
|---|---|---|---|
| Atendimentos recebidos no período | contar por `createdAt` | `createdAt` | dá para calcular |
| Atendimentos concluídos no período | contar com `endAt` no período | `endAt`, `status` | dá para calcular; **A CONFERIR** se `endAt` só existe quando o atendimento foi concluído |
| Em andamento e pendentes agora | contar por `status` | `status`, `statusDescription` | dá para calcular quando os valores de `status` forem conhecidos (**A CONFERIR**) |
| Mensagens não lidas | somar `unreadCount` | `unreadCount` | dá para calcular |
| Por equipe, atendente, robô e canal | agrupar | `departmentId`, `userId`, `botId`, `channelId` | dá para calcular os ids. Os **nomes**: equipes pela rota de equipes que o painel já conhece (`GET /core/v2/department`, `EQUIPES_FONTE`); atendentes e canais **A CONFERIR** (os `*Details` vieram nulos). Por atendente: **mostrar** (item 88); o nome do atendente é **PENDENTE técnico** |
| Tempo de atendimento | `endAt` − `startAt`, ou `timeService` | `startAt`, `endAt`, `timeService` | dá para calcular pelas datas; `timeService` depende da unidade (**A CONFERIR**) |
| Atendimentos parados | agora − `lastInteractionDate` (ou `updatedAt`), acima de um limite | `lastInteractionDate`, `updatedAt` | dá para calcular; o limite é da Upp (item 87), valor **PENDENTE** |
| Janela de conversa perto de fechar | agrupar por `windowStatus` | `windowStatus` | **A CONFERIR** os valores |
| Atendidos só pelo robô ou com pessoa | `botId` e `userId` preenchidos | `botId`, `userId` | dá para calcular os dados; a definição de "atendido pelo robô" é **PENDENTE** |
| Por origem | agrupar por `origin` | `origin` | dá para calcular |
| Por tipo | agrupar por `type` | `type` | só pela rota v2 |
| Tempo de primeira resposta | `firstResponseAt` − `createdAt` (ou `startAt`) | `firstResponseAt` | **PENDENTE**: veio nulo na amostra |
| Tempo de espera | `timeWait` | `timeWait` | **PENDENTE**: veio nulo na amostra |
| Por tipo de canal | agrupar por `channelType` | `channelType` | **PENDENTE**: veio nulo; `channelId` serve enquanto isso |
| Origem de campanha (UTM) | agrupar por `utm` | `utm` | **PENDENTE**: veio nulo na rota. O UTM já chega no webhook do agente (item 46), que pode servir de fonte para as conversas que passam por ele |
| Satisfação (CSAT) | — | nenhum campo de nota | **PENDENTE**: `classification` **A CONFERIR** |
| Transferências | — | nenhum campo na lista | **PENDENTE**: precisa do histórico do atendimento ou dos eventos de webhook "atendimento atualizado" (item 46) |
| Reaberturas e abandonos | — | nenhum campo na lista | **PENDENTE**: sem campo e sem definição |

## 4. Cuidados com os dados

- **Só números agregados** vão para o Gestor de Atendimento: contagens, tempos e agrupamentos. O texto das mensagens (`lastMessageText`, `lastMessageIn`, `lastMessageOut`) não é guardado nem mostrado, mesmo quando vier preenchido.
- `contactId` e `contactDetails` identificam pessoas. **[PROPOSTA]** O painel não guarda esses campos; usa só para contar.
- `previewUrl` é um endereço de dentro do Uppchannel. **[PROPOSTA]** Não é guardado nem mostrado.
- Indicador por atendente (`userId`) é dado sobre pessoa da equipe. A ficha 008 (seção 5) proíbe tirar conclusão sobre desempenho individual sem contexto. **Decidido: mostrar** (item 88). Continua valendo a ficha 008 (seção 5): o agente não tira conclusão sobre desempenho individual sem contexto. **PENDENTE técnico:** a sondagem só traz o `userId`; como obter o nome do atendente fica **a conferir** (pergunta 7).

## 5. Como o agente recebe os números

**Decidido: opção (a)** (item 86). Hoje o modelo "Gestor de Atendimento" do catálogo só tem a habilidade `consultar_base` (PR #9, `seed-dados.mjs`), e a base não recebe dados vivos.
- **(a) escolhida:** uma **habilidade nova, só de leitura** (nome **PENDENTE**; ex. "Consultar indicadores do atendimento"). O painel busca as rotas da seção 2 no Uppchannel, calcula a seção 3 e entrega ao agente **só os números**.
- (b) descartada: um resumo periódico guardado como item da base.

Também **PENDENTE**:
- nome da habilidade nova. Dona: **FRENTE A**, que escreve a especificação antes de programar (item 94);
- se a coleta é feita na hora da pergunta ou de tempos em tempos;
- quanto tempo de histórico guardar (a retenção já existente vale para conversas, não para estes números).

## 6. Perguntas abertas

1. Quais filtros as rotas `/chat/v1/session` e `/chat/v2/session` aceitam?
2. Qual o tamanho máximo de página e o limite de chamadas?
3. Quais os valores possíveis de `status`, `windowStatus`, `type` e `origin`?
4. Em que fuso vêm as datas, e em que unidade vêm `timeService` e `timeWait`?
5. Os campos nulos da seção 2.4 vêm preenchidos em outros atendimentos?
6. `classification` tem relação com avaliação? Onde fica a nota do CSAT, se existir?
7. Como pegar o nome de atendentes e canais (rota própria ou os campos `*Details`)?
8. Usar a rota v1 ou a v2? A v2 tem `type`; a diferença entre elas é só essa?
9. ~~Como o agente recebe os números?~~ Decidido: habilidade nova só de leitura (item 86). Dona: FRENTE A, especificação antes de programar (item 94). Aberto: nome.
10. ~~Mostrar indicadores por atendente?~~ Decidido: mostrar (item 88). Aberto: como obter o nome do atendente (pergunta 7).
11. ~~Quem define fórmulas, metas e limites?~~ Decidido: a Upp, bloqueado para o cliente (item 87). Valores: **PENDENTE com a Upp** (item 94).
