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
| Se o histórico da conversa mostrar outro preço para o **mesmo produto, serviço e condição**, o agente **avisa que o valor mudou** e **oferece a equipe comercial**. Nunca troca o valor em silêncio nem diz que a oferta anterior perdeu a validade. **Não há registro de ofertas** | João, 21/12 |
| **Uma base de produtos por empresa**, vinculada aos agentes que precisarem | João, 21/12 |
| O agente informa o **preço só pela consulta à base**; o conteúdo do card não entra nas instruções | João, 21/12 |
| **Só a Upp** passa a empresa para o modelo novo | João, 21/12 |
| **Ao reverter, o cadastro da empresa recebe o texto atual da base**, com o que foi editado depois do corte. Nada é cortado em silêncio | João, 21/12, 19h30 |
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
- Mudar o texto de produtos passa a ser **editar o item na base**. Isso cria uma revisão nova (R2, R3…). Os agentes não mudam sozinhos. Hoje a base só edita pergunta e resposta (`editar-item.use-case.ts`, 400 `ITEM_NAO_EDITAVEL` para documento); o item copiado passa a aceitar a edição do texto (seção 5.5).

### 4.2 Estado do corte, por empresa

Uma tabela pequena guarda onde cada empresa está (seção 5.3; decidido, 21/12/2026). Estados:

| Estado | Fonte dos produtos nas instruções | O que o gestor vê |
|---|---|---|
| `ORIGEM` (sem linha na tabela, ou cópia descartada) | O texto da empresa, como hoje | Etapa "Produtos e serviços" editável, como hoje |
| `COPIADO` | O texto da empresa, **congelado** (origem preservada, só leitura) | A etapa mostra o texto com o aviso "Estamos levando este texto para a base" (texto na seção 7). O card da base já existe |
| `CORTADO` | **Só a base.** A linha "Produtos e serviços:" **não entra** em "Dados da empresa" | A etapa some do editor; o card "Produtos e serviços" mostra o conteúdo da base |

Transições: `ORIGEM → COPIADO` (copiar), `COPIADO → CORTADO` (cortar, depois da prévia e da validação), `CORTADO → COPIADO` (reverter), `COPIADO → ORIGEM` (descartar a cópia, só enquanto nenhum agente a vinculou; seção 4.3, regra 11). Nada apaga `Tenant.produtos`. Copiar, cortar e descartar não mexem nele; só `reverter` grava nele, com o texto atual da base (seção 4.6).

### 4.3 Cópia repetível do texto atual de cada empresa

Regras da cópia (`copiar`), em ordem:

1. **Quem roda:** só a Upp (por empresa), pela Área da Upp (decidido, João, 21/12/2026). O cliente nunca roda a cópia. Cada execução é auditada (`empresa.produtos_copiados`, sem o texto).
2. **Chave de repetição:** o `sha256` do texto de `Tenant.produtos` já aparado nas pontas (o mesmo recorte que a base usa). Fica na tabela como `hash_origem`.
3. **Primeira execução:** cria a base (se a tabela ainda não aponta uma), cria **um** item de texto com `cardId = 'produtos-servicos'` e `origem = 'copia-produtos:<hash curto>'`, gera a revisão R1 e enfileira o processamento (os trechos e os vetores, como qualquer item). Grava `COPIADO` com `base_id`, `item_logico_id`, `revisao_id` e `hash_origem`. A partir daqui a origem **e** o item estão congelados (regra 8 da seção 6).
4. **Segunda execução em `COPIADO`:** **não faz nada** e devolve `acao: 'nenhuma'`. Não cria base, item nem revisão. É o caso do botão apertado duas vezes ou do script rodado de novo. Como a origem está congelada desde a primeira cópia, o texto é sempre o mesmo.
5. **Copiar outro texto só depois de descartar.** Em `COPIADO` ninguém edita a origem nem o item, então não existe "segunda cópia com texto diferente". Para levar outro texto: descartar a cópia (regra 11), editar a origem e copiar de novo. Essa cópia **reaproveita a mesma base e o mesmo item** (mesmo `itemLogicoId`): se o texto mudou, cria a revisão seguinte; se não mudou e o item não está com erro, não cria revisão. Devolve `acao: 'atualizada'`. Nunca cria segundo item nem segunda base.
6. **Texto vazio:** não cria nada e devolve `acao: 'sem_texto'`. A empresa fica em `ORIGEM`, e o corte fica indisponível até haver texto ou até o gestor preencher o card à mão (decidido, 21/12/2026).
7. **Item ou base mexidos depois do descarte:** em `COPIADO` o item não pode ser editado nem arquivado, e a base não pode ser arquivada (409 `PRODUTOS_EM_MIGRACAO`). Com a cópia descartada, o gestor pode restaurar a base e arquivar o item; a cópia seguinte restaura a base, se preciso, e devolve o item **uma única vez**, com o mesmo `itemLogicoId`, sem duplicar.
8. **Origem preservada:** a cópia, o corte e o descarte nunca alteram `Tenant.produtos`. Ele só deixa de ser lido pelas instruções no estado `CORTADO`.
9. **Em `CORTADO`:** a cópia recusa com 409 `PRODUTOS_JA_NA_BASE` (reverter primeiro).
10. **Custo e chave dos vetores:** processar o item gera vetores, com a **chave da empresa, se houver; senão, a da Upp**. É a regra que `chaveParaEmbedding` (`provedores/application/use-cases/consultar-provedores.use-case.ts`) já aplica a qualquer item da base; a cópia não cria regra própria. É chamada paga nos dois casos; por isso a cópia é por empresa, rodada pela Upp, e em demonstração usa o vetor de demonstração (`MODELO_DEMONSTRACAO`, sem chamada paga).
11. **Descartar (`COPIADO → ORIGEM`):** só a Upp, e só enquanto **nenhum agente não arquivado** tem a base vinculada, no rascunho ou na versão publicada. Destino de cada coisa:
    - **base:** arquivada, não apagada;
    - **item e revisões:** ficam dentro da base arquivada, como estavam;
    - **linha da tabela:** fica, com o estado interno `DESCARTADO` e com `base_id` e `item_logico_id` guardados. É ela que faz a cópia seguinte reaproveitar tudo (regra 5). Para fora, o estado é `ORIGEM`;
    - **origem:** `Tenant.produtos` volta a ser editável.
12. **Autor da revisão criada pela cópia:** o cliente vê **"Equipe Upp"** no histórico da base, nunca o nome da pessoa. O nome da pessoa fica só na auditoria: a linha da tabela também guarda "Equipe Upp", porque a empresa consegue lê-la no banco.

### 4.4 Nunca as duas fontes ao mesmo tempo nas instruções

"Instruções" aqui é o texto que o motor recebe: o prompt compilado da versão **mais** o bloco "Dados da empresa" montado a cada mensagem.

- **Regra:** a linha `Produtos e serviços: …` do bloco "Dados da empresa" entra **se e somente se** o estado da empresa **não** é `CORTADO`. Em `CORTADO` ela nunca entra.
- A base **não** entra nas instruções: o agente a consulta pela ferramenta de consulta da base, com a revisão fixada (`revisoes_base`). O conteúdo do card **não** é injetado nas instruções, e o preço vem **só pela consulta à base** (decidido, João, 21/12/2026). Assim, em nenhum estado o mesmo conteúdo aparece duas vezes no que o modelo lê.
- **Enquanto `COPIADO`:** origem e cópia são idênticas e **as duas ficam congeladas** (a origem fica só leitura, 409 `PRODUTOS_NA_BASE`; o item da base não pode ser editado, 409 `PRODUTOS_EM_MIGRACAO`). Assim, mesmo que o agente consulte a base e também leia a linha, os dois dizem o mesmo. Depois de reverter também: a origem recebe o texto atual da base (seção 4.6). A exceção é o agente que ainda está publicado numa revisão mais antiga (risco 9).
- O "preenchido" do card passa a depender do estado: em `ORIGEM` e `COPIADO`, vale o atalho de hoje (`cardsPreenchidosComEmpresa`); em `CORTADO`, **só a base** conta. O atalho é desligado no corte. Com o card obrigatório sem item pronto, vale a pendência de hoje, `CARD_BASE_OBRIGATORIO` (`bloqueia: "publicacao"`).
- Teste de aceite próprio (seção 9, caso 11): para cada estado, conta quantas vezes o texto dos produtos aparece nas instruções compiladas de uma mensagem. `ORIGEM` e `COPIADO`: uma. `CORTADO`: zero.

### 4.5 Prévia de impacto e vínculo explícito da revisão

**Antes de salvar uma mudança na base** (criar R2), a tela mostra a prévia de impacto, vinda de uma leitura nova (seção 5.4):

- quantos agentes usam a base e quais;
- para cada um: a revisão que ele fixou, se ela está **publicada** ou só no rascunho, e a revisão atual da base;
- a frase de que **nenhum agente muda sozinho**.

**Para um agente passar a usar R2** o gestor faz uma ação explícita no agente ("Usar a revisão 2"), que manda o par `{ baseId, revisaoId }` para `PUT /agents/:id/knowledge`.

- Quando já existe vínculo com **outra** revisão, omitir `revisaoId` passa a ser recusado com 400 `REVISAO_DA_BASE_OBRIGATORIA` (decidido, 21/12/2026). O nome é diferente de propósito: o #57 já usa `REVISAO_OBRIGATORIA` para a falta de `revisaoBase` (a revisão do rascunho do agente). Hoje, omitir significa "a atual da base" (`alterar-conhecimento.use-case.ts:27`), o que pode trocar a revisão sem o gestor perceber. Vínculo **novo** continua podendo omitir (vale a atual), e vínculo que já está na revisão atual também: nada muda.
- O teste do agente usa o **rascunho**: depois de escolher R2, a conversa de teste de A consulta R2. O agente B, que não escolheu, continua em R1.
- Só **publicar** A leva R2 para as conversas reais de A. B segue em R1 (a versão publicada de B é um retrato).

### 4.6 O que acontece com o corte, agente por agente

**Só a Upp passa a empresa para o modelo novo** (decidido, João, 21/12/2026): copiar, cortar e reverter são ações da Upp, empresa a empresa.

O corte muda a fonte **de todos os agentes da empresa de uma vez** (a linha sai de "Dados da empresa", que é montado a cada mensagem). Para ninguém perder os produtos, o corte só é permitido quando:

1. a base "Produtos e serviços" não está arquivada e tem o item copiado **pronto** (processado) na revisão atual;
2. **todo agente não arquivado que tem o card `produtos-servicos` e uma versão publicada** tem essa base **vinculada na versão publicada** (não só no rascunho), numa revisão **igual ou posterior à da cópia** e com o item pronto;
3. a empresa está em `COPIADO` e a assinatura da prévia confere (seção 5.2).

O que sobrar vira "bloqueio" na prévia, com o nome do agente e o que fazer ("vincular a revisão 1 e publicar"). Códigos: `BASE_ARQUIVADA`, `ITEM_NAO_PRONTO`, `AGENTE_SEM_A_BASE` e `AGENTE_EM_REVISAO_ANTERIOR`. Agente que só tem rascunho (nunca publicado) aparece como informação, sem bloquear.

**Aviso, sem bloquear (João, 21/12/2026, revisão do PR #82):** todo agente publicado **sem** o card `produtos-servicos` também lê hoje o texto do cadastro e deixa de recebê-lo no corte. A prévia lista cada um em `avisos`, com o código `AGENTE_SEM_O_CARD`. A lista entra na assinatura: se um agente entrar nela ou sair dela depois da prévia, o corte é recusado com `PREVIA_DESATUALIZADA`.

**Reverter (`CORTADO → COPIADO`; decidido, João, 21/12/2026, 19h30):**

1. O cadastro da empresa (`Tenant.produtos`) recebe o **texto atual do item da base**, com tudo o que foi editado depois do corte, na mesma transação que muda o estado. O texto de antes continua guardado na revisão antiga da base.
2. A linha da tabela passa a apontar a revisão atual da base (`revisao_id`, `hash_origem`): origem e item voltam a ser idênticos e congelados. Para cortar de novo, os agentes precisam estar publicados nessa revisão ou em outra mais nova.
3. **Nada é cortado em silêncio.** O campo antigo guarda um texto só, de até 5.000 caracteres. Se o conteúdo da base não couber nele, a reversão é **recusada** com 409 `PRODUTOS_NAO_CABEM_NO_CADASTRO` e **nada muda**: a empresa continua em `CORTADO`, com a base valendo. Motivos, em `detalhes.motivo`:
   - `MAIS_DE_UM_ITEM`: a revisão atual da base tem outro item além do texto copiado (pergunta e resposta, PDF, link);
   - `PASSA_DO_LIMITE`: o texto tem mais de 5.000 caracteres;
   - `SEM_O_ITEM`: o texto copiado foi arquivado ou está vazio.

   **Decidido (João, 21/12/2026, 19h46):** nesses três casos a reversão é recusada e explica o motivo. O sistema não junta itens, a Upp não escolhe o que vai e o campo não aumenta. A saída é o gestor deixar na base só o texto, dentro do limite, e a Upp reverter de novo.

### 4.7 Preço diferente no histórico da conversa (decisão de 21/12)

Como cada mensagem usa a versão publicada daquela hora, uma conversa em andamento pode ter ouvido "R$ 300" (R1) e, depois de A publicar R2, o agente passa a ter "R$ 330". Regra:

- vale para o **mesmo produto, serviço e condição** (forma de pagamento, prazo, tamanho, quantidade…). Preço de outra condição não é "preço que mudou";
- se o histórico da conversa mostra outro preço para esse mesmo caso, o agente **avisa que o valor mudou**, informa o valor atual e **oferece a equipe comercial**;
- o agente **nunca troca o valor em silêncio** e **nunca diz que a oferta anterior perdeu a validade**: quem decide sobre o valor informado antes é a equipe;
- **não há registro de ofertas**: o sistema não guarda "preço prometido" e o agente não promete o valor antigo;
- vale só por instrução ao modelo: não há trava do sistema. **A instrução e o texto dela são da branch `feat/preco-atualizado`**; este documento não repete o texto, e esta entrega não mexe nas instruções.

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

Sem linha na tabela, ou com a cópia descartada: `{ "estado": "ORIGEM", "origemPreservada": true }`. Quem agiu nunca vai na resposta.

### 5.2 Ações (só Upp; decidido, João, 21/12/2026)

| Rota | Efeito | Erros |
|---|---|---|
| `POST /tenants/:id/produtos-na-base/copiar` | seção 4.3. Devolve `{ acao: 'criada' \| 'atualizada' \| 'nenhuma' \| 'sem_texto', baseId, revisaoId, numeroRevisao }` | 409 `PRODUTOS_JA_NA_BASE` (em `CORTADO`) |
| `GET /tenants/:id/produtos-na-base/previa-corte` | devolve `{ pronto, assinatura, bloqueios: [{ codigo, agenteId?, agenteNome?, orientacao }], avisos: [{ codigo, agenteId, agenteNome, orientacao }], agentes: [{ agenteId, nome, status, publicada: { vinculada, numeroRevisao }, rascunho: { vinculada, numeroRevisao } }] }` | 409 `PRODUTOS_NAO_COPIADOS` |
| `POST /tenants/:id/produtos-na-base/cortar` | corpo `{ assinatura }`. Grava `CORTADO`. A auditoria leva `{ quantidadeAgentes, assinatura }`, sem texto | 409 `PREVIA_DESATUALIZADA` (a assinatura não bate: alguém vinculou, desvinculou, publicou ou editou depois da prévia); 409 `CORTE_BLOQUEADO` com a lista de bloqueios; 409 `PRODUTOS_NAO_COPIADOS` (em `ORIGEM`); 409 `PRODUTOS_JA_NA_BASE` (já em `CORTADO`) |
| `POST /tenants/:id/produtos-na-base/reverter` | `CORTADO → COPIADO`. Grava em `Tenant.produtos` o texto atual da base (seção 4.6). A linha volta a entrar em "Dados da empresa" na **próxima mensagem**. Base, item e vínculos ficam. A auditoria (`empresa.produtos_revertidos`) leva só ids e se o cadastro mudou | 409 `PRODUTOS_NAO_CORTADOS`; 409 `PRODUTOS_NAO_CABEM_NO_CADASTRO` com `{ motivo }` |
| `POST /tenants/:id/produtos-na-base/descartar` | `COPIADO → ORIGEM` (seção 4.3, regra 11). Arquiva a base; item, revisões e linha ficam para a próxima cópia reaproveitar. A auditoria (`empresa.produtos_copia_descartada`) leva só ids | 409 `PRODUTOS_NAO_COPIADOS` (em `ORIGEM`, inclusive já descartada); 409 `PRODUTOS_JA_NA_BASE` (em `CORTADO`: reverter primeiro); 409 `PRODUTOS_VINCULADOS` com a lista de agentes `[{ agenteId, nome }]` que usam a base |

`assinatura` é o resumo (hash) da prévia, no mesmo padrão da confirmação de consumo e da checagem de conflito (`dev-364-checagem-conflito.md`): se algo mudou entre a prévia e o corte, não corta. A conferência é refeita dentro da transação do corte; se a assinatura não bate, a resposta é `PREVIA_DESATUALIZADA`, e só com a assinatura certa os bloqueios viram `CORTE_BLOQUEADO`.

Empresa que não existe: 404. A conta Upp não é empresa: todas as rotas `/tenants/:id/produtos-na-base` com o id dela também são 404. As ações de uma mesma empresa e a edição da origem rodam uma por vez (trava por empresa): dois cliques em `copiar` não criam duas bases.

### 5.3 Dados

Tabela `produtos_na_base` (decidido, 21/12/2026; uma linha por empresa; RLS por `tenant_id`, como `empresa_rascunhos`):

| Coluna | Tipo | Observação |
|---|---|---|
| `tenant_id` | uuid, chave | |
| `estado` | texto (`COPIADO`, `CORTADO`, `DESCARTADO`) | `ORIGEM` = sem linha ou `DESCARTADO` |
| `base_id` | uuid | a base "Produtos e serviços" |
| `item_logico_id` | uuid | o item copiado |
| `revisao_id` | uuid | a revisão criada (ou reaproveitada) pela última cópia, ou a atual da base no momento da reversão: dá o `numeroRevisaoDaCopia` |
| `hash_origem` | texto | sha256 do texto aparado, no momento da última cópia ou reversão |
| `copiado_em`, `cortado_em`, `revertido_em`, `descartado_em` | timestamptz, nulos | |
| `atualizado_por_id`, `atualizado_por_nome` | | quem agiu (Upp); nunca vai para o cliente |
| `revisao` | int | concorrência: quem age com revisão velha é recusado |

Nenhuma coluna nova em `tenants`, `knowledge_bases` ou `agent_knowledge_links`. Nenhuma chave estrangeira sai: a de `agent_knowledge_links.revisao_id` continua (seção 6, regra 9).

### 5.4 Prévia de impacto da base (gestor, leitura)

`GET /knowledge-bases/:id/uso` (decidido, 21/12/2026):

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

Depois de criar R2, `desatualizado` passa a `true` para quem fixou R1 (é o mesmo dado que já gera o `avisoBase`). Só agentes da empresa; agente arquivado aparece marcado (`arquivado: true`). Agente que já tirou a base do rascunho, mas ainda a tem na versão publicada, também aparece, com `revisaoFixada: null`: a conversa real dele ainda usa a base. Base de outra empresa: 404.

Desde 22/12 (E3.2) a equipe Upp tem a mesma leitura em `GET /tenants/:id/knowledge-bases/:baseId/uso`, e há a contagem da lista inteira em `.../knowledge-bases/uso/agentes`. Detalhes em `docs/contratos/contratos-joao-com-outras-tasks.md`.

### 5.5 Mudanças em contratos existentes

- `AgentesApi.dadosEmpresaParaExecucao` passa a saber o estado do corte (lido da tabela) e omite a linha de produtos em `CORTADO`. O motor **não muda** (continua recebendo texto pronto).
- `PATCH /tenants/atual/dados`: o campo `produtos` é recusado com 409 `PRODUTOS_NA_BASE` quando o estado não é `ORIGEM`. Vale também para a rota da Upp (`PATCH /tenants/:id/dados`). O texto do erro fala em levar o cliente ao card.
- `PUT /knowledge-bases/:id/items/:itemId`: para o item de texto copiado, o corpo é `{ texto }` (até 5.000 caracteres, o limite de hoje da origem) e cria a revisão seguinte. Os outros documentos continuam com 400 `ITEM_NAO_EDITAVEL`. `GET /knowledge-bases/:id/items/:itemId/texto` devolve `{ texto }` do mesmo item, para a tela abrir a edição.
- `GET /agents/:id`: `cards[].preenchidoPelaEmpresa` só é `true` em `ORIGEM` e `COPIADO`.
- `ResultadoRestauracao` (`restaurar-versao.use-case.ts:16-21`) ganha `vinculosIndisponiveis: [{ baseId, baseNome, motivo }]` (decidido, 21/12/2026; seção 6, regra 9).

## 6. Regras

1. Uma base, um card, uma revisão fixada **por agente**. A revisão fixada nunca troca sozinha (já é assim; esta entrega só acrescenta testes e a prévia).
2. Criar R2 não muda nenhum agente, publicado ou em rascunho.
3. Trocar a revisão é ação explícita do gestor no agente, com `revisaoId` no corpo. Omitir `revisaoId` com vínculo existente em outra revisão é erro (`REVISAO_DA_BASE_OBRIGATORIA`).
4. O teste do agente usa a revisão do **rascunho**; a conversa real usa a da **versão publicada** daquela hora.
5. Publicar um agente não mexe nos outros que usam a mesma base.
6. A linha de produtos de "Dados da empresa" entra se e somente se o estado não é `CORTADO` (seção 4.4).
7. A cópia é repetível e nunca duplica, nem depois de descartar (seção 4.3). A primeira cópia já congela a origem e o item: outro texto só depois de descartar. O corte é por empresa, só pela Upp, com prévia e assinatura. A reversão leva o texto atual da base para o cadastro e é recusada, sem mudar nada, quando ele não cabe (seção 4.6). Ela depende de `Tenant.produtos` existir (esta entrega não o apaga).
8. Em `COPIADO`, origem e item copiado ficam congelados (editar em qualquer um dos dois: 409).
9. **Restaurar uma versão cuja base foi arquivada** **não troca para outra revisão** e **não falha em silêncio**: o vínculo vem como estava na versão, o agente fica com a pendência `BASE_INDISPONIVEL` (que bloqueia a publicação, como hoje) e a resposta da restauração lista o vínculo em `vinculosIndisponiveis`, com o motivo `BASE_ARQUIVADA`. Quem restaura vê o que precisa remover ou trocar. **Revisão removida não é tratada** (decidido, João, 21/12/2026): nenhum caminho do sistema apaga uma revisão, e a chave estrangeira de `agent_knowledge_links.revisao_id` fica como proteção do banco.
10. `revisaoBase` é obrigatório em `POST /agents/:id/publish` e em `POST /agents/:id/versions/:n/restore` (decisão de 21/12; trabalho da sessão dona desses arquivos, listada na seção 10).
11. Uma base de produtos por empresa. O preço vem só pela consulta a ela, nunca do texto das instruções.
12. Auditoria dos novos eventos: nunca grava o texto dos produtos. Só ids, contagens e a assinatura.

## 7. Textos [PROPOSTA]

Todos são sugestão, para a Upp aprovar. Marcados como "RASCUNHO PARA APROVAÇÃO DA UPP".

| Onde | Texto |
|---|---|
| Etapa "Produtos e serviços" em `COPIADO` | "Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado aqui." |
| Prévia antes de salvar na base (com agentes) | "Esta base é usada por {n} agentes. Eles continuam na revisão que escolheram até você trocar. Nada muda sozinho." |
| A mesma prévia, com um agente | "Esta base é usada por 1 agente. Ele continua na revisão que escolheu até você trocar. Nada muda sozinho." |
| Prévia antes de salvar na base (sem agentes) | "Nenhum agente usa esta base ainda." |
| Ação no agente | "Usar a revisão {n}" e, depois de escolher, "O teste já usa a revisão {n}. Publique para valer nas conversas." |
| Erro `REVISAO_DA_BASE_OBRIGATORIA` | "Escolha a revisão que o agente vai usar." |
| Erro `PRODUTOS_NA_BASE` | "Os produtos e serviços agora ficam na base de conhecimento. Edite o card Produtos e serviços." |
| Erro `PRODUTOS_EM_MIGRACAO` | "Este conteúdo está sendo levado para a base. Tente de novo em instantes." |
| Erro `PRODUTOS_JA_NA_BASE` | "Esta empresa já usa os produtos e serviços da base. Reverta antes de continuar." |
| Erro `PRODUTOS_NAO_COPIADOS` | "Os produtos e serviços desta empresa ainda não foram copiados para a base." |
| Erro `PRODUTOS_NAO_CORTADOS` | "Esta empresa ainda não usa os produtos e serviços da base." |
| Erro `PRODUTOS_NAO_CABEM_NO_CADASTRO` | "O conteúdo da base não cabe no cadastro da empresa. Nada foi alterado. Deixe na base só o texto de produtos e serviços, com até 5.000 caracteres, e tente de novo." |
| Erro `PRODUTOS_VINCULADOS` | "Há agentes usando esta base. Remova a base deles e publique antes de descartar a cópia." |
| Erro `PREVIA_DESATUALIZADA` | "Algo mudou depois da prévia. Veja a prévia de novo antes de continuar." |
| Erro `CORTE_BLOQUEADO` | "Ainda há pendências para usar os produtos e serviços da base." |
| Aviso `AGENTE_SEM_O_CARD` na prévia do corte | "Este agente não tem o card Produtos e serviços. Depois da mudança, ele deixa de receber os produtos do cadastro da empresa." |
| Autor da cópia, para o cliente | "Equipe Upp" |
| Pendência após restaurar | "Uma base desta versão foi arquivada. Troque ou remova a base para publicar." (a pendência `BASE_INDISPONIVEL` já tem texto em `validacao-publicacao.ts:105`; o texto acima só reforça o caso da restauração) |
| Card "Produtos e serviços" em `COPIADO` | "Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado." |
| Card em `CORTADO` | "O texto de produtos e serviços fica na base de conhecimento." Se o agente não tem a base: "O texto de produtos e serviços fica na base de conhecimento. Adicione essa base a este agente, abaixo." Botão: "Editar na base" |
| Tela "Sobre a empresa" | `COPIADO`: "Estamos levando os produtos e serviços para a base de conhecimento. Por enquanto, esse texto não pode ser editado." `CORTADO`: "Os produtos e serviços agora ficam na base de conhecimento. Abrir a base" |
| Item copiado, na tela da base, em `COPIADO` | "Este texto está sendo levado para a base. Por enquanto, ele não pode ser editado nem arquivado." |
| Área da Upp, aba "Produtos e serviços" | Situações, botões e confirmações em `painel/web/src/app/(upp)/upp/empresas/_componentes/AbaProdutos.tsx` |
| Instrução fixa de preço mudado (seção 4.7) | O texto está em `feat/preco-atualizado` e é aprovado lá |

## 8. Migração e reversão

**Migração de banco.** Uma migração nova cria a tabela `produtos_na_base` com RLS e índice por `tenant_id`. Número: **0016**, conferido de novo na hora do push. Ela só cria a tabela: não mexe em chave estrangeira nenhuma. Não migra dado: a tabela nasce vazia, e a v2 começa do zero.

**Migração de conteúdo, por empresa.** É a cópia da seção 4.3, rodada pela Upp, empresa a empresa. Sequência:

1. `copiar` (empresa vai a `COPIADO`).
2. A Upp confere o card na base e o processamento do item (pronto).
3. Em cada agente da empresa: vincular a revisão (explícito) e publicar.
4. `previa-corte` mostra `pronto: true`.
5. `cortar` com a assinatura.

**Reversão.**
- Depois do corte: `reverter` volta a empresa a `COPIADO` e grava no cadastro o texto atual da base; a linha volta nas instruções na próxima mensagem. Nenhum dado é perdido: o texto de antes está na revisão antiga da base. Se o conteúdo não couber no campo, a reversão é recusada (seção 4.6).
- Antes do corte: `descartar` (`COPIADO → ORIGEM`), só se **nenhum agente** vinculou a base. A base fica arquivada com o item dentro, a linha fica como `DESCARTADO`, e a cópia seguinte reaproveita os três (seção 4.3, regras 5 e 11).
- **Rollback da migração de banco:** a tabela só é lida pelas regras desta especificação. Em um rollback de código, empresas em `CORTADO` perderiam a linha nas instruções; por isso o rollback de código **exige reverter antes** (passo de operação, `docs/operacao.md`), e uma empresa com reversão recusada precisa ser resolvida antes.
- **Apagar `Tenant.produtos`:** **fora desta entrega.** Só depois de todas as empresas em `CORTADO` por um período decidido pelo João (PENDENTE, pergunta 5).

## 9. Testes de aceite

Os casos usam dois agentes de uma mesma empresa e uma base "Produtos e serviços" com um item de texto.

### 9.1 O cenário principal

| # | Passo | Resultado esperado |
|---|---|---|
| 1 | A empresa tem R1 com "Colchão Exemplo: R$ 300". Os agentes A e B vinculam R1 e publicam | `revisoes_base` da versão publicada de A e de B = [R1]. Conversa nova com A e com B responde R$ 300 |
| 2 | O gestor edita o item para "R$ 330" | Nasce R2. Os vínculos de A e de B continuam em R1. `GET /knowledge-bases/:id/uso` mostra A e B com `desatualizado: true`. **A e B respondem R$ 300** (versão publicada intacta) e o rascunho dos dois ainda tem R1 |
| 3 | A "usa a revisão 2" (`PUT /agents/A/knowledge` com `revisaoId = R2`) | O rascunho de A tem R2. **O teste de A responde R$ 330.** O teste de B responde R$ 300. A versão publicada de A ainda é R1 (conversa real de A responde R$ 300) |
| 4 | Omitir `revisaoId` ao trocar o vínculo de A | 400 `REVISAO_DA_BASE_OBRIGATORIA` |
| 5 | A publica | Versão nova de A com `revisoes_base` = [R2]. A versão publicada de B **continua [R1]**; nenhuma versão nova de B foi criada |
| 6 | Conversa nova com A | Responde **R$ 330** |
| 7 | Conversa nova com B | Responde **R$ 300** |
| 8 | Conversa em andamento com A que já ouviu R$ 300, cliente pergunta de novo o preço do mesmo produto, na mesma condição | O agente diz que o valor mudou para R$ 330 e oferece a equipe comercial; não troca o valor em silêncio nem diz que a oferta anterior perdeu a validade. Nada é gravado como "oferta" (nenhuma tabela nova de ofertas; auditoria sem texto). A instrução é testada em `feat/preco-atualizado` |
| 9 | Restaurar em A a versão que tinha R1, depois de a base ter sido **arquivada** | O vínculo vem como estava (R1), A fica com `BASE_INDISPONIVEL` (`podePublicar: false`) e a resposta lista a base em `vinculosIndisponiveis`, com o motivo `BASE_ARQUIVADA` (regra 9) |
| 10 | Restaurar sem `revisaoBase` | 400 (decisão de 21/12) |

Os casos 1, 6 e 7 são conferidos no motor em modo de demonstração (vetor `demo-hash-v1`), perguntando com as mesmas palavras do item; a conferência real, com chave da empresa e modelo de IA, é manual e fora do desenvolvimento.

### 9.2 Cópia, corte e fonte única

| # | Caso | Esperado |
|---|---|---|
| 11 | Quantas vezes o texto aparece nas instruções de uma mensagem, por estado | `ORIGEM`: 1. `COPIADO`: 1. `CORTADO`: 0 |
| 12 | `copiar` duas vezes seguidas, mesmo texto | 1ª: `criada`. 2ª: `nenhuma`. Uma base, um item, uma revisão |
| 13 | Copiar, tentar editar a origem, descartar, editar a origem e copiar de novo | A edição antes de descartar dá 409 `PRODUTOS_NA_BASE`. Depois de descartar, a 2ª cópia devolve `atualizada`: mesma base, mesmo `itemLogicoId`, R2. Com o texto igual, continua em R1. Descartar com agente vinculado: 409 `PRODUTOS_VINCULADOS` |
| 14 | `copiar` com texto vazio | `sem_texto`; nada criado; estado continua `ORIGEM` |
| 15 | `copiar` em `CORTADO` | 409 `PRODUTOS_JA_NA_BASE` |
| 16 | `Tenant.produtos` depois da cópia, do corte e do descarte | Idêntico ao de antes (origem preservada) |
| 17 | `previa-corte` com um agente publicado sem a base na versão publicada | `pronto: false`, bloqueio com o nome do agente. `cortar` devolve 409 `CORTE_BLOQUEADO` |
| 18 | `cortar` com assinatura velha (alguém vinculou depois da prévia) | 409 `PREVIA_DESATUALIZADA` |
| 18a | Agente publicado sem o card de produtos | Vem em `avisos`, sem bloquear. Se um agente entrar nessa lista ou sair dela depois da prévia, `cortar` devolve 409 `PREVIA_DESATUALIZADA` |
| 19 | `reverter` depois de `cortar`, sem edição na base | Estado `COPIADO`; a linha volta na próxima mensagem; o cadastro continua igual; nada apagado |
| 19a | `reverter` depois de editar o item da base (R$ 300 para R$ 330) | `Tenant.produtos` com R$ 330; as instruções trazem R$ 330 e não R$ 300; a cópia aponta R2; a auditoria não tem o texto |
| 19b | `reverter` com a base com mais de um item, com o texto acima de 5.000 caracteres ou sem o item copiado | 409 `PRODUTOS_NAO_CABEM_NO_CADASTRO` com o motivo; o estado continua `CORTADO`; `Tenant.produtos` e a base intactos |
| 20 | Cortar a empresa A não corta a empresa B | Estado e instruções da empresa B inalterados |
| 21 | Gestor edita `produtos` em `COPIADO` ou `CORTADO` | 409 `PRODUTOS_NA_BASE` |
| 22 | Editar o item da base em `COPIADO` | 409 `PRODUTOS_EM_MIGRACAO` |
| 23 | Agente novo, depois do corte, com o card obrigatório sem item | Pendência `CARD_BASE_OBRIGATORIO`; `preenchidoPelaEmpresa` é `false` |
| 24 | Leitor e papéis de outra empresa | Leitor lê o estado e a prévia de uso, não age; empresa B não enxerga a base da empresa A (RLS) |
| 24a | Rotas da Upp com o id da conta Upp | 404 em todas; nada criado |
| 25 | Auditoria dos eventos novos | Sem o texto dos produtos. No histórico da base, o cliente vê "Equipe Upp" como autor da cópia |

Tela (Playwright, `painel/web/e2e/`, com capturas no roteiro, como na etapa 4): etapa em `COPIADO`; card "Produtos e serviços" em `CORTADO`; prévia de impacto antes de salvar; "Usar a revisão 2"; pendência depois de restaurar.

Suítes de aceite do repositório (`scripts/aceite`) são de outra sessão: a implementação só **acrescenta** casos, sem editar os existentes.

## 10. Arquivos que serão tocados

Legenda: **(a)** existe; **(c)** novo. **Frente A** = API, motor e banco. **Frente B** = web e documentação. Itens em **negrito** estão na lista de arquivos que outras sessões estão alterando agora: a implementação **espera essa sessão terminar** ou combina a mudança com ela. **Esta especificação não toca em nenhum deles.**

| Frente | Tipo | Arquivo | Mudança |
|---|---|---|---|
| A | (c) | `painel/api/prisma/migrations/00NN_produtos_na_base/` | tabela, RLS (NN = próximo livre) |
| A | (a) | `painel/api/prisma/schema.prisma` | modelo `ProdutosNaBase` |
| A | (c) | `modulos/conhecimento/application/use-cases/copiar-produtos-para-base.use-case.ts` | seção 4.3 (a escrita na base: base, item, revisão) |
| A | (c) | `modulos/agentes/application/use-cases/consultar-uso-da-base.use-case.ts` | seção 5.4. Fica em `agentes`, que já depende de `conhecimento` (o contrário seria ciclo) |
| A | (a) | `modulos/conhecimento/presentation/controllers/conhecimento.controller.ts` | edição e leitura do texto do item copiado (seção 5.5) |
| A | (c) | `modulos/empresas/.../produtos-na-base.*` | a tabela e a leitura do estado |
| A | (c) | `modulos/produtos-na-base/` | rotas e ações da seção 5.2 (junta `empresas`, `conhecimento` e `agentes` pelas Apis) |
| A | (a) | `modulos/empresas/application/use-cases/alterar-dados-empresa.use-case.ts` | `produtos` recusado fora de `ORIGEM` |
| A | (a) | `modulos/empresas/application/api/empresas-api.service.ts` | `dadosParaInstrucoes` devolve `produtos` vazio em `CORTADO`: um ponto só, de onde saem a linha das instruções, o "preenchido" do card e `preenchidoPelaEmpresa` |
| A | (a) | `modulos/agentes/application/use-cases/alterar-conhecimento.use-case.ts` | `REVISAO_DA_BASE_OBRIGATORIA` |
| A | (a) | `modulos/agentes/tests/agentes.integracao.spec.ts` | casos 1 a 10 (acrescentar) |
| A | (a) | **`modulos/agentes/domain/services/prompt-compiler.ts`** | nada nesta entrega: a instrução de preço mudado é de `feat/preco-atualizado` |
| A | (a) | **`modulos/agentes/application/use-cases/restaurar-versao.use-case.ts`** | `vinculosIndisponiveis`; `revisaoBase` obrigatório |
| A | (a) | **`modulos/agentes/application/use-cases/publicar-agente.use-case.ts`** | `revisaoBase` obrigatório |
| A | (a) | **`modulos/agentes/domain/services/validacao-publicacao.ts`**, **`obrigatorios-publicacao.ts`** | só se o texto de `BASE_INDISPONIVEL` for reforçado |
| A | (a) | **`scripts/aceite/*`** | só acrescentar casos |
| B | (a) | `web/.../agentes/[id]/_editor/CardsDaBase.tsx` | aviso e botão conforme o estado |
| B | (a) | `web/.../agentes/[id]/_editor/EtapaConhecimento.tsx` | "Usar a revisão N" |
| B | (a) | **`web/.../agentes/[id]/_editor/vocabulario.ts`** | etapa `empresa` some em `CORTADO` |
| B | (a) | `web/.../_editor/SobreAEmpresa.tsx` | campo `produtos` só leitura, com aviso (`FormularioDadosEmpresa.tsx` já tinha o modo de leitura) |
| B | (c) | `web/.../bases/_componentes/ImpactoDaBase.tsx`, `GavetaTexto.tsx` | prévia de impacto antes de salvar; edição do texto copiado |
| B | (c) | `web/.../(upp)/upp/empresas/_componentes/AbaProdutos.tsx` | copiar, prévia, cortar, reverter e descartar, com confirmação |
| B | (a) | `web/.../agentes/[id]/versoes/conteudo.tsx` | aviso da base arquivada ao restaurar |
| B | (c) | `painel/web/e2e/produtos-na-base.spec.ts` | casos de tela |
| B | (a) | `docs/contratos/contratos-joao-com-outras-tasks.md`, `docs/contratos/c2-lista-de-ids.md` | C5, C6 e C7 atualizados |

## 11. Riscos

1. **Consulta não é injeção.** O agente acha o preço **consultando a base**; se a busca não trouxer o trecho, ele diz que não sabe. Antes, o texto estava sempre nas instruções. Mitigação: o card é pequeno e o item de texto é indexado inteiro quando cabe; o corte só acontece depois de a Upp conferir as respostas de uma lista de perguntas de produtos, empresa a empresa. Injetar o conteúdo do card nas instruções foi **descartado**: o preço vem só pela consulta à base (decidido, João, 21/12/2026).
2. **O corte é global na empresa.** A linha sai de todos os agentes de uma vez. Mitigação: o corte só vale com todos os agentes publicados já vinculados à base na versão publicada, com prévia e assinatura.
3. **Restaurar com a base arquivada** traz um vínculo que não pode ser publicado (regra 9). Mitigação: pendência `BASE_INDISPONIVEL` e `vinculosIndisponiveis` na resposta; o caso 9 prova. Revisão inexistente não acontece: a chave estrangeira impede.
4. **Custo de vetores** na cópia (chamada paga com a chave da empresa, se houver; senão, com a da Upp). Mitigação: cópia por empresa, só a Upp, e vetor de demonstração fora de produção.
5. **A instrução de preço mudado vale só por pedido ao modelo** (sem trava), como a regra do horário. A instrução é de `feat/preco-atualizado`. Mitigação: conferir na conversa de teste e no aceite manual.
6. **Duas edições simultâneas** do item da base e da origem: a congelação em `COPIADO` e a coluna `revisao` da tabela impedem; sem elas, o segundo a salvar vence.
7. **Arquivos em disputa** (seção 10): `prompt-compiler.ts`, `restaurar-versao.use-case.ts`, `publicar-agente.use-case.ts` e `vocabulario.ts` estão com outras sessões. A ordem de merge precisa ser combinada com o João.
8. **Reuso do vocabulário "revisão":** na base, "revisão" é a da base (R1, R2); no agente, `revisaoBase` é a revisão do **rascunho** do agente (concorrência otimista). São coisas diferentes; as telas e os erros precisam dizer qual.
9. **Reverter com agente publicado em revisão antiga:** o cadastro passa a ter o texto atual, mas o agente que ainda está publicado em R1 consulta R1. Entre a reversão e a publicação desse agente, a linha das instruções e a consulta à base podem dizer preços diferentes. Mitigação: reverter é ação só da Upp; a prévia mostra a revisão publicada de cada agente.

## 12. Perguntas: decididas e PENDENTES

A numeração é a original, para as referências continuarem valendo.

1. **Instruções ou consulta?** **Decidido (João, 21/12/2026):** preço só pela consulta à base. O conteúdo do card não é injetado nas instruções (seção 4.4).
2. **Uma base por empresa ou por agente?** **Decidido (João, 21/12/2026):** uma base de produtos por empresa (seção 4.1).
3. **Empresa sem texto de produtos.** **Decidido (21/12/2026), conforme a proposta deste documento:** fica em `ORIGEM`, e o corte fica indisponível até haver conteúdo (seção 4.3, item 6).
4. **Quem corta.** **Decidido (João, 21/12/2026):** só a Upp passa a empresa para o modelo novo (seções 4.6 e 5.2).
5. **PENDENTE. Apagar a origem.** Quando `Tenant.produtos` pode sair do banco: depois de quanto tempo com todas as empresas em `CORTADO`? (Esta entrega não apaga.)
6. **PENDENTE. Textos.** Os textos da seção 7 e o nome inicial da base: a Upp aprova. O aviso de preço mudado é aprovado em `feat/preco-atualizado`.
7. **PENDENTE. Ficha estruturada de produto** (preço em centavos, unidade, disponibilidade): expansão futura, sem decisão nem prazo. Só citada.
8. **"Revisão removida".** **Decidido (João, 21/12/2026):** fora desta entrega. Nenhum caminho apaga revisões e a chave estrangeira do vínculo fica. A regra 9 da seção 6 e o caso 9 tratam só da base arquivada.
9. **Reverter com a base já editada.** **Decidido (João, 21/12/2026, 19h30):** o cadastro da empresa recebe o texto **atual** da base, com o que foi editado depois (seção 4.6). **Decidido (João, 21/12/2026, 19h46):** quando o conteúdo não cabe no campo antigo (mais de um item, mais de 5.000 caracteres ou o texto copiado arquivado), a reversão é recusada, nada muda e o motivo é explicado. Sem junção de itens, sem escolha pela Upp e sem aumento do campo.
