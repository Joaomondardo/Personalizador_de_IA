# DEV-363: Produtos e serviços dentro da base de conhecimento

> Especificação. Só documentação, nenhum código. Ponto de partida: a `main` em b893015 (21/12/2026). Linhas conferidas nesse commit; onde a base ainda pode mudar, confira de novo.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.1; seção 5.3, itens 13 e 53; seção 5.4, itens 42, 43 e 53), `docs/contratos/contratos-joao-com-outras-tasks.md` (seção 7, C5, C6 e C7) e as decisões do João de 21/12 listadas na seção 2.
> O que foi fechado em 21/12/2026 está marcado **decidido**, com a data. O que ainda é sugestão está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**, com a pergunta objetiva na seção 12.
> A grafia padrão é "Uppchannel". Nenhum dado real de cliente: todos os exemplos são inventados.

## 1. Objetivo

Hoje "Produtos e serviços" é um texto único nos dados da empresa. Ele vale para todos os agentes ao mesmo tempo, na próxima mensagem, sem publicar e sem revisão. A base de conhecimento já tem o contrário: cada agente fixa uma revisão e ela nunca troca sozinha.

Este documento especifica como esse texto vira um **card da base** ("Produtos e serviços", id `produtos-servicos`), com revisão fixada por agente, e como se faz a mudança **sem perder o texto de nenhuma empresa**: cópia repetível, origem preservada até validar, corte por empresa e reversão.

A ficha estruturada de produto (preço em centavos, unidade, disponibilidade etc.) fica como **expansão futura**. Só é citada aqui; nada desta especificação depende dela.

## 2. Decisões que valem

| Decisão | Fonte e data |
|---|---|
| Cada mensagem usa a **versão publicada daquela hora** do agente | João, 21/12 |
| Se o histórico da conversa mostrar outro preço para o mesmo produto, o agente **avisa que o valor mudou** e **oferece a equipe comercial**. **Não há registro de ofertas** | João, 21/12 |
| **Uma base de produtos por empresa**, vinculada aos agentes que precisarem | João, 21/12 |
| O agente informa o **preço só pela consulta à base**; o conteúdo do card não entra nas instruções | João, 21/12 |
| **Só a Upp** passa a empresa para o modelo novo | João, 21/12 |
| Publicar sem teste continua permitido (P14) | Luciano, 17/12 (respostas, seção 4); João, 21/12 |
| `revisaoBase` é **obrigatório** na publicação e na restauração do agente | João, 21/12 |
| A base é feita de **cards com campos**; arquivo é só complemento, nunca obrigatório | João, 18/12 (respostas, seção 5.4, item 42) |
| **Publicar e ativar a base não são ações separadas**: a base publicada vale para os agentes vinculados | João, 18/12 (item 43) |
| 3 a 4 cards por agente, de 1 a 3 obrigatórios; formatos: texto, pergunta e resposta, PDF, imagem e link | João, 18/12 (item 53) |
| O card "Produtos e serviços" do catálogo é o lugar novo do conteúdo; `Tenant.produtos` sai da empresa depois que a tela da base estiver no ar (C6) | Contratos, seção 7 (como ficou na E3, 18/12) |
| "Sobre a empresa" não leva mais "Produtos e serviços": a E3 recebe | Luciano e time, 17/12 (respostas, seção 5.1, efeito nas tasks) |
| A revisão fixada de uma base nunca troca sozinha; o agente só sinaliza "revisão nova" | Código: `processar-base-revisada.use-case.ts:12-14` |
| A base é da empresa e pode servir a vários agentes; o card que vale é o do agente que a usa | João, 18/12 (contratos, seção 7) |

## 3. O que já existe

Caminhos a partir de `painel/api/src/modulos` (API) e `painel/web/src/app` (web). Linhas em b893015.

| O quê | Onde | Símbolo e comportamento hoje |
|---|---|---|
| Coluna do texto | `painel/api/prisma/schema.prisma:80-81` | `Tenant.produtos String @default("")`. Sem rascunho nem versão |
| Quem edita | `empresas/domain/services/regras-empresa.ts:8,10` | `CAMPOS_DADOS_EMPRESA = ['nome','produtos']`; `CAMPOS_DADOS_CLIENTE = ['produtos']`. O gestor edita pela rota de dados da empresa (`PATCH /tenants/atual/dados`) |
| Leitura a cada mensagem | `agentes/application/use-cases/dados-empresa-prompt.use-case.ts:21-24` | `DadosEmpresaPromptUseCase.executar`: "lê a cada chamada: nada fica em cache". Os produtos vêm de `tenants` nas duas fontes (publicado e rascunho) |
| Passagem ao texto | `agentes/domain/services/empresa-nas-instrucoes.ts:25,47` | `produtos: origem.produtos` |
| Linha nas instruções | `agentes/domain/services/prompt-compiler.ts:626` | `empresa.produtos && "Produtos e serviços: …"`, dentro do bloco "Dados da empresa" (`montarDadosEmpresaDoPrompt`, l.615). Esse bloco é montado fora da versão do agente e vai ao motor na entrada da execução |
| Quem chama | `atendimento/.../processar-mensagem.use-case.ts:194` (publicado); `teste/.../enviar-mensagem-teste.use-case.ts:132` (rascunho) | `AgentesApi.dadosEmpresaParaExecucao` (`agentes/application/api/agentes.api.ts:84`) |
| Card conta como preenchido pela empresa | `agentes/domain/services/cards-base-publicacao.ts:3,26-29` | `CARD_PRODUTOS_SERVICOS = 'produtos-servicos'`; `cardsPreenchidosComEmpresa` marca o card como preenchido quando `empresa.produtos` tem texto |
| Idem, na avaliação | `agentes/application/services/avaliador-agente.ts:195-204` | `produtosDaEmpresaPreenchidos` |
| Idem, no detalhe | `agentes/application/use-cases/obter-agente.use-case.ts:75`; `dto.ts:107-108` | `preenchidoPelaEmpresa` |
| Tela | `web/.../agentes/[id]/_editor/CardsDaBase.tsx:114,133`; `_editor/vocabulario.ts:61`; `web/_componentes/FormularioDadosEmpresa.tsx:161` | Aviso "Preenchido na etapa Produtos e serviços" e botão "Editar"; etapa `empresa` ("Produtos e serviços"); campo do formulário |
| Card no catálogo | `painel/api/scripts/lib/seed-dados.mjs:331,357` | `card('produtos-servicos', 'Produtos e serviços', …)`, obrigatório nos modelos que o têm |
| Item da base e card | `schema.prisma:423-449` (`KnowledgeItem.cardId`, `itemLogicoId`, `origem`) | Editar um item cria outro com o mesmo `itemLogicoId` |
| Revisão da base | `schema.prisma:401-421` (`KnowledgeRevision`: imutável, `numero` por base) | Cada alteração de item cria uma revisão nova (`conhecimento/domain/nova-revisao.ts`) |
| Vínculo agente e base | `schema.prisma:614-632` (`AgentKnowledgeLink`: `agentId`, `baseId`, `revisaoId`; único por agente e base) | O rascunho guarda o par; a versão publicada congela o par (`publicar-agente.use-case.ts`, `congelarConfig`) |
| Trocar a revisão | `agentes/application/use-cases/alterar-conhecimento.use-case.ts:27,95` | `PUT /agents/:id/knowledge`. **Sem `revisaoId`, vale a revisão atual da base** |
| Revisão nova não troca | `agentes/application/use-cases/processar-base-revisada.use-case.ts:12-14,24-45` | Escuta `conhecimento.base_revisada`, marca `avisoBase` nos agentes da base (`agentesDaBase`, `agentes.prisma-repository.ts:240`) e emite o alerta. **Não troca a revisão fixada** |
| Teste que garante isso | `agentes/tests/agentes.integracao.spec.ts:710-737` | Cria a revisão 2, roda `baseRevisada.executar`, confere `alertasBase` e que `vinculos[0].revisaoId` continua a revisão fixada |
| O motor | `contrato/README.md:130` | O manifesto da versão traz `revisoes_base` (ids de revisão); o motor consulta a base **por revisão** (`README.md:67`) |
| Restaurar | `agentes/application/use-cases/restaurar-versao.use-case.ts:92` | `substituirVinculos(ctx, agente.id, ordenados, t)` copia os vínculos da versão para o rascunho |
| Vínculo inválido | `agentes/application/services/avaliador-agente.ts:160-166` | Base arquivada ou revisão inexistente vira a pendência `BASE_INDISPONIVEL` |

## 4. O que muda

### 4.1 Os produtos viram um card da base com revisão

- O conteúdo passa a viver em **uma base por empresa** (decidido, João, 21/12/2026), com o nome inicial "Produtos e serviços" [PROPOSTA: o nome inicial; o gestor pode renomear], com os itens marcados `cardId = 'produtos-servicos'`. É uma base comum: tem revisões imutáveis, pode ser vinculada a vários agentes, e cada agente fixa a revisão que usa.
- O card `produtos-servicos` continua sendo do **agente do catálogo** (`cardsBase`). O que muda é de onde vem o "preenchido": da base vinculada, e não mais do texto da empresa (seção 4.4).
- Um item de texto (documento de texto) basta para o card; pergunta e resposta, PDF, imagem e link continuam opcionais, como no restante da E3 (contratos, seção 7).
- Mudar o texto de produtos passa a ser **editar o item na base**. Isso cria uma revisão nova (R2, R3…). Os agentes não mudam sozinhos.

### 4.2 Estado do corte, por empresa

Uma tabela pequena guarda onde cada empresa está (seção 5.3; decidido, 21/12/2026). Estados:

| Estado | Fonte dos produtos nas instruções | O que o gestor vê |
|---|---|---|
| `ORIGEM` (sem linha na tabela) | O texto da empresa, como hoje | Etapa "Produtos e serviços" editável, como hoje |
| `COPIADO` | O texto da empresa, **congelado** (origem preservada, só leitura) | A etapa mostra o texto com o aviso "Estamos levando este texto para a base" (texto na seção 7). O card da base já existe |
| `CORTADO` | **Só a base.** A linha "Produtos e serviços:" **não entra** em "Dados da empresa" | A etapa some do editor; o card "Produtos e serviços" mostra o conteúdo da base |

Transições: `ORIGEM → COPIADO` (copiar), `COPIADO → CORTADO` (cortar, depois da prévia e da validação), `CORTADO → COPIADO` (reverter), `COPIADO → ORIGEM` (descartar a cópia, só enquanto nenhum agente a vinculou). Nada apaga `Tenant.produtos`: a origem fica intacta nos três estados.

### 4.3 Cópia repetível do texto atual de cada empresa

Regras da cópia (`copiar`), em ordem:

1. **Quem roda:** só a Upp (por empresa), pela Área da Upp (decidido, João, 21/12/2026). O cliente nunca roda a cópia. Cada execução é auditada (`empresa.produtos_copiados`, sem o texto).
2. **Chave de repetição:** o `sha256` do texto de `Tenant.produtos` já aparado nas pontas (o mesmo recorte que a base usa). Fica na tabela como `hash_origem`.
3. **Primeira execução:** cria a base (se a tabela ainda não aponta uma), cria **um** item de texto com `cardId = 'produtos-servicos'` e `origem = 'copia-produtos:<hash curto>'`, gera a revisão R1 e enfileira o processamento (os trechos e os vetores, como qualquer item). Grava `COPIADO` com `base_id`, `item_logico_id`, `revisao_id` e `hash_origem`.
4. **Segunda execução com o mesmo texto:** **não faz nada** e devolve `acao: 'nenhuma'`. Não cria base, item nem revisão. É o caso do botão apertado duas vezes ou do script rodado de novo.
5. **Segunda execução com texto diferente** (o cliente editou a origem antes do corte; só possível se a empresa ainda não estava em `COPIADO`, porque depois a origem fica congelada): **edita o mesmo item** (mesmo `itemLogicoId`), o que cria R2, e atualiza `hash_origem`. Nunca cria segundo item nem segunda base.
6. **Texto vazio:** não cria nada e devolve `acao: 'sem_texto'`. A empresa vai para `COPIADO` sem item? **Não**: fica em `ORIGEM`, e o corte fica indisponível até haver texto ou até o gestor preencher o card à mão (decidido, 21/12/2026).
7. **Item marcado pelo gestor:** se alguém apagar ou arquivar o item copiado, a próxima execução recria **uma única vez** (continua sem duplicar, porque a tabela guarda `item_logico_id` e o item arquivado é reaproveitado desarquivando-o).
8. **Origem preservada:** a cópia nunca altera `Tenant.produtos`. Ele só deixa de ser lido pelas instruções no estado `CORTADO`.
9. **Em `CORTADO`:** a cópia recusa com 409 `PRODUTOS_JA_NA_BASE` (reverter primeiro).
10. **Custo:** processar o item gera vetores. Com chave da empresa é chamada paga; por isso a cópia é por empresa, rodada pela Upp, e em demonstração usa o vetor de demonstração (`MODELO_DEMONSTRACAO`, sem chamada paga).

### 4.4 Nunca as duas fontes ao mesmo tempo nas instruções

"Instruções" aqui é o texto que o motor recebe: o prompt compilado da versão **mais** o bloco "Dados da empresa" montado a cada mensagem.

- **Regra:** a linha `Produtos e serviços: …` do bloco "Dados da empresa" entra **se e somente se** o estado da empresa **não** é `CORTADO`. Em `CORTADO` ela nunca entra.
- A base **não** entra nas instruções: o agente a consulta pela ferramenta de consulta da base, com a revisão fixada (`revisoes_base`). O conteúdo do card **não** é injetado nas instruções, e o preço vem **só pela consulta à base** (decidido, João, 21/12/2026). Assim, em nenhum estado o mesmo conteúdo aparece duas vezes no que o modelo lê.
- **Enquanto `COPIADO`:** origem e cópia são idênticas e **as duas ficam congeladas** (a origem fica só leitura e o item da base não pode ser editado, 409 `PRODUTOS_EM_MIGRACAO`). Assim, mesmo que o agente consulte a base e também leia a linha, os dois dizem o mesmo.
- O "preenchido" do card passa a depender do estado: em `ORIGEM` e `COPIADO`, vale o atalho de hoje (`cardsPreenchidosComEmpresa`); em `CORTADO`, **só a base** conta. O atalho é desligado no corte. Com o card obrigatório sem item pronto, vale a pendência de hoje, `CARD_BASE_OBRIGATORIO` (`bloqueia: "publicacao"`).
- Teste de aceite próprio (seção 9, caso 11): para cada estado, conta quantas vezes o texto dos produtos aparece nas instruções compiladas de uma mensagem. `ORIGEM` e `COPIADO`: uma. `CORTADO`: zero.

### 4.5 Prévia de impacto e vínculo explícito da revisão

**Antes de salvar uma mudança na base** (criar R2), a tela mostra a prévia de impacto, vinda de uma leitura nova (seção 5.2):

- quantos agentes usam a base e quais;
- para cada um: a revisão que ele fixou, se ela está **publicada** ou só no rascunho, e a revisão atual da base;
- a frase de que **nenhum agente muda sozinho**.

**Para um agente passar a usar R2** o gestor faz uma ação explícita no agente ("Usar a revisão 2"), que manda o par `{ baseId, revisaoId }` para `PUT /agents/:id/knowledge`.

- Quando já existe vínculo com **outra** revisão, omitir `revisaoId` passa a ser recusado com 400 (decidido, 21/12/2026). O código `REVISAO_OBRIGATORIA` é **[PROPOSTA]**: o #57 já usa esse código para a falta de `revisaoBase`, e aqui ele precisa de outro nome. Hoje, omitir significa "a atual da base" (`alterar-conhecimento.use-case.ts:27`), o que pode trocar a revisão sem o gestor perceber. Vínculo **novo** continua podendo omitir (vale a atual).
- O teste do agente usa o **rascunho**: depois de escolher R2, a conversa de teste de A consulta R2. O agente B, que não escolheu, continua em R1.
- Só **publicar** A leva R2 para as conversas reais de A. B segue em R1 (a versão publicada de B é um retrato).

### 4.6 O que acontece com o corte, agente por agente

**Só a Upp passa a empresa para o modelo novo** (decidido, João, 21/12/2026): copiar, cortar e reverter são ações da Upp, empresa a empresa.

O corte muda a fonte **de todos os agentes da empresa de uma vez** (a linha sai de "Dados da empresa", que é montado a cada mensagem). Para ninguém perder os produtos, o corte só é permitido quando:

1. a base "Produtos e serviços" tem R1 (ou mais) com o item **pronto** (processado);
2. **todo agente não arquivado que tem o card `produtos-servicos` e uma versão publicada** tem essa base **vinculada na versão publicada** (não só no rascunho);
3. a empresa está em `COPIADO` e a assinatura da prévia confere (seção 5.2).

O que sobrar vira "bloqueio" na prévia, com o nome do agente e o que fazer ("vincular a revisão 1 e publicar"). Agente que só tem rascunho (nunca publicado) aparece como informação, sem bloquear.

### 4.7 Preço diferente no histórico da conversa (decisão de 21/12)

Como cada mensagem usa a versão publicada daquela hora, uma conversa em andamento pode ter ouvido "R$ 300" (R1) e, depois de A publicar R2, o agente passa a ter "R$ 330". Regra:

- se o histórico da conversa mostra outro preço para o mesmo produto, o agente **avisa que o valor mudou**, informa o valor atual e **oferece a equipe comercial**;
- **não há registro de ofertas**: o sistema não guarda "preço prometido" e o agente não promete o valor antigo;
- vale só por instrução ao modelo: não há trava do sistema. A instrução fixa entra nas instruções do agente, fora do bloco delimitado, e o texto é **[PROPOSTA]** na seção 7. Ela depende de a ferramenta de transferência para a equipe comercial estar ligada; sem ela, o agente só avisa que o valor mudou.

## 5. Contrato: API e dados

### 5.1 Leitura do estado (gestor e Upp)

`GET /tenants/atual/produtos-na-base` (CLIENTE_GESTOR, CLIENTE_LEITOR) e `GET /tenants/:id/produtos-na-base` (MASTER e UPP). (Decidido, 21/12/2026.)

```json
{
  "estado": "COPIADO",
  "baseId": "…",
  "itemLogicoId": "…",
  "numeroRevisaoDaCopia": 1,
  "copiadoEm": "2026-12-22T14:03:00Z",
  "origemPreservada": true
}
```

Sem linha na tabela: `{ "estado": "ORIGEM", "origemPreservada": true }`.

### 5.2 Ações (só Upp; decidido, João, 21/12/2026)

| Rota | Efeito | Erros |
|---|---|---|
| `POST /tenants/:id/produtos-na-base/copiar` | seção 4.3. Devolve `{ acao: 'criada' \| 'atualizada' \| 'nenhuma' \| 'sem_texto', baseId, revisaoId, numeroRevisao }` | 409 `PRODUTOS_JA_NA_BASE` (em `CORTADO`) |
| `GET /tenants/:id/produtos-na-base/previa-corte` | devolve `{ pronto, assinatura, bloqueios: [{ codigo, agenteId?, agenteNome?, orientacao }], agentes: [{ agenteId, nome, status, publicada: { vinculada, numeroRevisao }, rascunho: { vinculada, numeroRevisao } }] }` | 409 `PRODUTOS_NAO_COPIADOS` |
| `POST /tenants/:id/produtos-na-base/cortar` | corpo `{ assinatura }`. Grava `CORTADO`. A auditoria leva `{ quantidadeAgentes, assinatura }`, sem texto | 409 `PREVIA_DESATUALIZADA` (a assinatura não bate: alguém vinculou, desvinculou ou editou depois da prévia); 409 `CORTE_BLOQUEADO` com a lista de bloqueios |
| `POST /tenants/:id/produtos-na-base/reverter` | `CORTADO → COPIADO`. A linha volta a entrar em "Dados da empresa" na **próxima mensagem**. Base, item e vínculos ficam | 409 `PRODUTOS_NAO_CORTADOS` |

`assinatura` é o resumo (hash) da prévia, no mesmo padrão da confirmação de consumo e da checagem de conflito (`dev-364-checagem-conflito.md`): se algo mudou entre a prévia e o corte, não corta.

### 5.3 Dados

Tabela `produtos_na_base` (decidido, 21/12/2026; uma linha por empresa; RLS por `tenant_id`, como `empresa_rascunhos`):

| Coluna | Tipo | Observação |
|---|---|---|
| `tenant_id` | uuid, chave | |
| `estado` | texto (`COPIADO`, `CORTADO`) | `ORIGEM` = sem linha |
| `base_id` | uuid | a base "Produtos e serviços" |
| `item_logico_id` | uuid | o item copiado |
| `hash_origem` | texto | sha256 do texto aparado, no momento da última cópia |
| `copiado_em`, `cortado_em`, `revertido_em` | timestamptz, nulos | |
| `atualizado_por_id`, `atualizado_por_nome` | | quem agiu (Upp) |
| `revisao` | int | concorrência: quem age com revisão velha é recusado |

Nenhuma coluna nova em `tenants`, `knowledge_bases` ou `agent_knowledge_links`.

### 5.4 Prévia de impacto da base (gestor, leitura)

`GET /knowledge/:id/uso` (decidido, 21/12/2026):

```json
{
  "baseId": "…",
  "revisaoAtual": { "id": "…", "numero": 1 },
  "agentes": [
    { "agenteId": "…", "nome": "Agente A", "revisaoFixada": { "id": "…", "numero": 1 }, "publicada": true, "publicadaNaRevisao": 1, "desatualizado": false },
    { "agenteId": "…", "nome": "Agente B", "revisaoFixada": { "id": "…", "numero": 1 }, "publicada": true, "publicadaNaRevisao": 1, "desatualizado": false }
  ]
}
```

Depois de criar R2, `desatualizado` passa a `true` para quem fixou R1 (é o mesmo dado que já gera o `avisoBase`). Só agentes da empresa; agente arquivado aparece marcado.

### 5.5 Mudanças em contratos existentes

- `AgentesApi.dadosEmpresaParaExecucao` passa a saber o estado do corte (lido da tabela) e omite a linha de produtos em `CORTADO`. O motor **não muda** (continua recebendo texto pronto).
- `PATCH /tenants/atual/dados`: o campo `produtos` é recusado com 409 `PRODUTOS_NA_BASE` quando o estado não é `ORIGEM` (`CAMPOS_DADOS_CLIENTE` deixa de aceitá-lo nesse caso). O texto do erro fala em levar o cliente ao card.
- `GET /agents/:id`: `cards[].preenchidoPelaEmpresa` só é `true` em `ORIGEM` e `COPIADO`.
- `ResultadoRestauracao` (`restaurar-versao.use-case.ts:16-21`) ganha `vinculosIndisponiveis: [{ baseId, baseNome, motivo }]` (decidido, 21/12/2026; seção 6, regra 9).

## 6. Regras

1. Uma base, um card, uma revisão fixada **por agente**. A revisão fixada nunca troca sozinha (já é assim; esta entrega só acrescenta testes e a prévia).
2. Criar R2 não muda nenhum agente, publicado ou em rascunho.
3. Trocar a revisão é ação explícita do gestor no agente, com `revisaoId` no corpo. Omitir `revisaoId` com vínculo existente em outra revisão é erro.
4. O teste do agente usa a revisão do **rascunho**; a conversa real usa a da **versão publicada** daquela hora.
5. Publicar um agente não mexe nos outros que usam a mesma base.
6. A linha de produtos de "Dados da empresa" entra se e somente se o estado não é `CORTADO` (seção 4.4).
7. A cópia é repetível e nunca duplica (seção 4.3). O corte é por empresa, só pela Upp, com prévia e assinatura. A reversão é sempre possível enquanto `Tenant.produtos` existir (esta entrega não o apaga).
8. Em `COPIADO`, origem e item copiado ficam congelados (editar em qualquer um dos dois: 409).
9. **Restaurar uma versão cuja revisão não existe mais** (ou cuja base foi arquivada) **não troca para a revisão atual** e **não falha em silêncio**: o vínculo vem como estava na versão, o agente fica com a pendência `BASE_INDISPONIVEL` (que bloqueia a publicação, como hoje) e a resposta da restauração lista o vínculo em `vinculosIndisponiveis`. Quem restaura vê o que precisa remover ou trocar. **A conferir:** hoje não há caminho que remova uma revisão (a tabela tem chaves estrangeiras) e `substituirVinculos` insere o vínculo com `revisao_id` apontando para a revisão da versão; se a revisão não existir, a inserção pode falhar com erro de banco em vez de pendência. O teste do caso 9 prova qual dos dois acontece e a implementação trata o caso.
10. `revisaoBase` é obrigatório em `POST /agents/:id/publish` e em `POST /agents/:id/versions/:n/restore` (decisão de 21/12; trabalho da sessão dona desses arquivos, listada na seção 10).
11. Uma base de produtos por empresa. O preço vem só pela consulta a ela, nunca do texto das instruções.
12. Auditoria dos novos eventos: nunca grava o texto dos produtos. Só ids, contagens e a assinatura.

## 7. Textos [PROPOSTA]

Todos são sugestão, para a Upp aprovar. Marcados como "RASCUNHO PARA APROVAÇÃO DA UPP".

| Onde | Texto |
|---|---|
| Etapa "Produtos e serviços" em `COPIADO` | "Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado aqui." |
| Prévia antes de salvar na base (com agentes) | "Esta base é usada por {n} agentes. Eles continuam na revisão que escolheram até você trocar. Nada muda sozinho." |
| Prévia antes de salvar na base (sem agentes) | "Nenhum agente usa esta base ainda." |
| Ação no agente | "Usar a revisão {n}" e, depois de escolher, "O teste já usa a revisão {n}. Publique para valer nas conversas." |
| Erro `REVISAO_OBRIGATORIA` | "Escolha a revisão que o agente vai usar." |
| Erro `PRODUTOS_NA_BASE` | "Os produtos e serviços agora ficam na base de conhecimento. Edite o card Produtos e serviços." |
| Erro `PRODUTOS_EM_MIGRACAO` | "Este conteúdo está sendo levado para a base. Tente de novo em instantes." |
| Pendência após restaurar | "Uma base desta versão não existe mais ou foi arquivada. Troque ou remova a base para publicar." (a pendência `BASE_INDISPONIVEL` já tem texto em `validacao-publicacao.ts:105`; o texto acima só reforça o caso da restauração) |
| Instrução fixa de preço mudado (seção 4.7) | "Se nesta conversa você já informou um valor para um produto e a informação atual for outra, avise o cliente de que o valor mudou, diga o valor atual e ofereça o contato com a equipe comercial. Não prometa o valor anterior." |

## 8. Migração e reversão

**Migração de banco.** Uma migração nova cria a tabela `produtos_na_base` com RLS e índice por `tenant_id`. Número: **o próximo livre na `main` na hora de implementar** (hoje as abertas vão até 0011; a `main` termina em `0009_financeiro_com_um_objetivo`). Não migra dado: a tabela nasce vazia, e a v2 começa do zero.

**Migração de conteúdo, por empresa.** É a cópia da seção 4.3, rodada pela Upp, empresa a empresa. Sequência:

1. `copiar` (empresa vai a `COPIADO`).
2. A Upp confere o card na base e o processamento do item (pronto).
3. Em cada agente da empresa: vincular a revisão (explícito) e publicar.
4. `previa-corte` mostra `pronto: true`.
5. `cortar` com a assinatura.

**Reversão.**
- Depois do corte: `reverter` volta a empresa a `COPIADO`; a linha volta nas instruções na próxima mensagem. Nenhum dado é perdido: `Tenant.produtos` nunca foi alterado.
- Antes do corte: `COPIADO → ORIGEM` (descartar a cópia) só se **nenhum agente** vinculou a base; a base e o item ficam arquivados, não apagados.
- **Rollback da migração de banco:** a tabela só é lida pelas regras desta especificação. Em um rollback de código, empresas em `CORTADO` perderiam a linha nas instruções; por isso o rollback de código **exige reverter antes** (passo de operação, `docs/operacao.md`).
- **Apagar `Tenant.produtos`:** **fora desta entrega.** Só depois de todas as empresas em `CORTADO` por um período decidido pelo João (PENDENTE, pergunta 5).

## 9. Testes de aceite

Os casos usam dois agentes de uma mesma empresa e uma base "Produtos e serviços" com um item de texto.

### 9.1 O cenário principal

| # | Passo | Resultado esperado |
|---|---|---|
| 1 | A empresa tem R1 com "Colchão Exemplo: R$ 300". Os agentes A e B vinculam R1 e publicam | `revisoes_base` da versão publicada de A e de B = [R1]. Conversa nova com A e com B responde R$ 300 |
| 2 | O gestor edita o item para "R$ 330" | Nasce R2. Os vínculos de A e de B continuam em R1. `GET /knowledge/:id/uso` mostra A e B com `desatualizado: true`. **A e B respondem R$ 300** (versão publicada intacta) e o rascunho dos dois ainda tem R1 |
| 3 | A "usa a revisão 2" (`PUT /agents/A/knowledge` com `revisaoId = R2`) | O rascunho de A tem R2. **O teste de A responde R$ 330.** O teste de B responde R$ 300. A versão publicada de A ainda é R1 (conversa real de A responde R$ 300) |
| 4 | Omitir `revisaoId` ao trocar o vínculo de A | 400 `REVISAO_OBRIGATORIA` |
| 5 | A publica | Versão nova de A com `revisoes_base` = [R2]. A versão publicada de B **continua [R1]**; nenhuma versão nova de B foi criada |
| 6 | Conversa nova com A | Responde **R$ 330** |
| 7 | Conversa nova com B | Responde **R$ 300** |
| 8 | Conversa em andamento com A que já ouviu R$ 300, cliente pergunta o preço de novo | O agente diz que o valor mudou para R$ 330 e oferece a equipe comercial; nada é gravado como "oferta" (nenhuma tabela nova de ofertas; auditoria sem texto) |
| 9 | Restaurar em A a versão que tinha R1, depois de a revisão R1 ter sido removida pelo teste (SQL como dono do banco) | O vínculo vem como estava, A fica com `BASE_INDISPONIVEL` (`podePublicar: false`), a resposta lista `vinculosIndisponiveis`. **Se a inserção falhar no banco, o teste fica vermelho e a implementação trata** (regra 9) |
| 10 | Restaurar sem `revisaoBase` | 400 (decisão de 21/12) |

Os casos 1, 6 e 7 são conferidos no motor em modo de demonstração (vetor `demo-hash-v1`), perguntando com as mesmas palavras do item; a conferência real, com chave da empresa e modelo de IA, é manual e fora do desenvolvimento.

### 9.2 Cópia, corte e fonte única

| # | Caso | Esperado |
|---|---|---|
| 11 | Quantas vezes o texto aparece nas instruções de uma mensagem, por estado | `ORIGEM`: 1. `COPIADO`: 1. `CORTADO`: 0 |
| 12 | `copiar` duas vezes seguidas, mesmo texto | 1ª: `criada`. 2ª: `nenhuma`. Uma base, um item, uma revisão |
| 13 | `copiar` com a origem editada entre as duas (empresa em `ORIGEM` na primeira rodada) | 2ª: `atualizada`. Mesmo item, R2 |
| 14 | `copiar` com texto vazio | `sem_texto`; nada criado; estado continua `ORIGEM` |
| 15 | `copiar` em `CORTADO` | 409 `PRODUTOS_JA_NA_BASE` |
| 16 | `Tenant.produtos` depois da cópia e do corte | Idêntico ao de antes (origem preservada) |
| 17 | `previa-corte` com um agente publicado sem a base na versão publicada | `pronto: false`, bloqueio com o nome do agente. `cortar` devolve 409 `CORTE_BLOQUEADO` |
| 18 | `cortar` com assinatura velha (alguém vinculou depois da prévia) | 409 `PREVIA_DESATUALIZADA` |
| 19 | `reverter` depois de `cortar` | Estado `COPIADO`; a linha volta na próxima mensagem; nada apagado |
| 20 | Cortar a empresa A não corta a empresa B | Estado e instruções da empresa B inalterados |
| 21 | Gestor edita `produtos` em `COPIADO` ou `CORTADO` | 409 `PRODUTOS_NA_BASE` |
| 22 | Editar o item da base em `COPIADO` | 409 `PRODUTOS_EM_MIGRACAO` |
| 23 | Agente novo, depois do corte, com o card obrigatório sem item | Pendência `CARD_BASE_OBRIGATORIO`; `preenchidoPelaEmpresa` é `false` |
| 24 | Leitor e papéis de outra empresa | Leitor lê o estado e a prévia de uso, não age; empresa B não enxerga a base da empresa A (RLS) |
| 25 | Auditoria dos eventos novos | Sem o texto dos produtos |

Tela (Playwright, `painel/web/e2e/`, com capturas no roteiro, como na etapa 4): etapa em `COPIADO`; card "Produtos e serviços" em `CORTADO`; prévia de impacto antes de salvar; "Usar a revisão 2"; pendência depois de restaurar.

Suítes de aceite do repositório (`scripts/aceite`) são de outra sessão: a implementação só **acrescenta** casos, sem editar os existentes.

## 10. Arquivos que serão tocados

Legenda: **(a)** existe; **(c)** novo. **Frente A** = API, motor e banco. **Frente B** = web e documentação. Itens em **negrito** estão na lista de arquivos que outras sessões estão alterando agora: a implementação **espera essa sessão terminar** ou combina a mudança com ela. **Esta especificação não toca em nenhum deles.**

| Frente | Tipo | Arquivo | Mudança |
|---|---|---|---|
| A | (c) | `painel/api/prisma/migrations/00NN_produtos_na_base/` | tabela, RLS (NN = próximo livre) |
| A | (a) | `painel/api/prisma/schema.prisma` | modelo `ProdutosNaBase` |
| A | (c) | `modulos/conhecimento/application/use-cases/copiar-produtos-para-base.use-case.ts` | seção 4.3 |
| A | (c) | `modulos/conhecimento/application/use-cases/consultar-uso-da-base.use-case.ts` | seção 5.4 |
| A | (a) | `modulos/conhecimento/presentation/controllers/conhecimento.controller.ts` | `GET /knowledge/:id/uso` |
| A | (c) | `modulos/empresas/.../produtos-na-base.*` (estado, prévia, cortar, reverter) | seção 5.2 |
| A | (a) | `modulos/empresas/domain/services/regras-empresa.ts` | `produtos` recusado fora de `ORIGEM` |
| A | (a) | `modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts` | omitir a linha em `CORTADO` |
| A | (a) | `modulos/agentes/domain/services/empresa-nas-instrucoes.ts` | `produtos` vazio em `CORTADO` |
| A | (a) | `modulos/agentes/application/services/avaliador-agente.ts` | atalho do card só fora de `CORTADO` |
| A | (a) | `modulos/agentes/application/use-cases/obter-agente.use-case.ts`, `dto.ts` | `preenchidoPelaEmpresa` |
| A | (a) | `modulos/agentes/application/use-cases/alterar-conhecimento.use-case.ts` | `REVISAO_OBRIGATORIA` |
| A | (a) | `modulos/agentes/tests/agentes.integracao.spec.ts` | casos 1 a 10 (acrescentar) |
| A | (a) | **`modulos/agentes/domain/services/prompt-compiler.ts`** | instrução fixa de preço mudado (seção 4.7); linha de produtos (`:626`) |
| A | (a) | **`modulos/agentes/application/use-cases/restaurar-versao.use-case.ts`** | `vinculosIndisponiveis`; `revisaoBase` obrigatório |
| A | (a) | **`modulos/agentes/application/use-cases/publicar-agente.use-case.ts`** | `revisaoBase` obrigatório |
| A | (a) | **`modulos/agentes/domain/services/validacao-publicacao.ts`**, **`obrigatorios-publicacao.ts`** | só se o texto de `BASE_INDISPONIVEL` for reforçado |
| A | (a) | **`scripts/aceite/*`** | só acrescentar casos |
| B | (a) | `web/.../agentes/[id]/_editor/CardsDaBase.tsx` | aviso e botão conforme o estado |
| B | (a) | `web/.../agentes/[id]/_editor/EtapaConhecimento.tsx` | "Usar a revisão N" |
| B | (a) | **`web/.../agentes/[id]/_editor/vocabulario.ts`** | etapa `empresa` some em `CORTADO` |
| B | (a) | `web/_componentes/FormularioDadosEmpresa.tsx` | campo `produtos` só leitura |
| B | (a) | tela da base (`web/.../conhecimento/...`) | prévia de impacto antes de salvar |
| B | (a) | Área da Upp (`web/.../(upp)/upp/empresas/[id]/…`) | botões copiar, prévia, cortar, reverter |
| B | (c) | `painel/web/e2e/produtos-na-base.spec.ts` | casos de tela |
| B | (a) | `docs/contratos/contratos-joao-com-outras-tasks.md`, `docs/contratos/c2-lista-de-ids.md` | C5, C6 e C7 atualizados |

## 11. Riscos

1. **Consulta não é injeção.** O agente acha o preço **consultando a base**; se a busca não trouxer o trecho, ele diz que não sabe. Antes, o texto estava sempre nas instruções. Mitigação: o card é pequeno e o item de texto é indexado inteiro quando cabe; o corte só acontece depois de a Upp conferir as respostas de uma lista de perguntas de produtos, empresa a empresa. Injetar o conteúdo do card nas instruções foi **descartado**: o preço vem só pela consulta à base (decidido, João, 21/12/2026).
2. **O corte é global na empresa.** A linha sai de todos os agentes de uma vez. Mitigação: o corte só vale com todos os agentes publicados já vinculados à base na versão publicada, com prévia e assinatura.
3. **Restaurar com revisão inexistente** pode falhar no banco (regra 9). Mitigação: teste do caso 9 antes de implementar.
4. **Custo de vetores** na cópia (chamada paga com chave da empresa). Mitigação: cópia por empresa, só a Upp, e vetor de demonstração fora de produção.
5. **A instrução de preço mudado vale só por pedido ao modelo** (sem trava), como a regra do horário. Mitigação: conferir na conversa de teste e no aceite manual.
6. **Duas edições simultâneas** do item da base e da origem: a congelação em `COPIADO` e a coluna `revisao` da tabela impedem; sem elas, o segundo a salvar vence.
7. **Arquivos em disputa** (seção 10): `prompt-compiler.ts`, `restaurar-versao.use-case.ts`, `publicar-agente.use-case.ts` e `vocabulario.ts` estão com outras sessões. A ordem de merge precisa ser combinada com o João.
8. **Reuso do vocabulário "revisão":** na base, "revisão" é a da base (R1, R2); no agente, `revisaoBase` é a revisão do **rascunho** do agente (concorrência otimista). São coisas diferentes; as telas e os erros precisam dizer qual.

## 12. Perguntas: decididas e PENDENTES

A numeração é a original, para as referências continuarem valendo.

1. **Instruções ou consulta?** **Decidido (João, 21/12/2026):** preço só pela consulta à base. O conteúdo do card não é injetado nas instruções (seção 4.4).
2. **Uma base por empresa ou por agente?** **Decidido (João, 21/12/2026):** uma base de produtos por empresa (seção 4.1).
3. **Empresa sem texto de produtos.** **Decidido (21/12/2026), conforme a proposta deste documento:** fica em `ORIGEM`, e o corte fica indisponível até haver conteúdo (seção 4.3, item 6).
4. **Quem corta.** **Decidido (João, 21/12/2026):** só a Upp passa a empresa para o modelo novo (seções 4.6 e 5.2).
5. **PENDENTE. Apagar a origem.** Quando `Tenant.produtos` pode sair do banco: depois de quanto tempo com todas as empresas em `CORTADO`? (Esta entrega não apaga.)
6. **PENDENTE. Textos.** O aviso de preço mudado (seção 7) e o nome inicial da base: a Upp aprova.
7. **PENDENTE. Ficha estruturada de produto** (preço em centavos, unidade, disponibilidade): expansão futura, sem decisão nem prazo. Só citada.
8. **"Revisão removida".** **Decidido (21/12/2026), conforme a proposta deste documento:** o caso fica como proteção, com a regra 9 da seção 6 e o caso de teste 9, mesmo sem código que remova revisões hoje.
