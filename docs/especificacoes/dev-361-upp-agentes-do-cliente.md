# DEV-361: A equipe Upp trabalha no agente do cliente

> Especificação. Só documentação, nenhum código. Conferida na `main` em `2d1e320` (21/12/2026). Os PRs #57, #67 e #68 ainda estão abertos; o que depende deles está marcado.
> Textos novos de tela e de erro: **PROPOSTA**, até o João ver a tela (P10). As perguntas ao João e as respostas dele, de 21/12, estão na seção 13.
> Caminhos curtos: `API` = `painel/api/src`, `AG` = `API/modulos/agentes`, `CO` = `API/modulos/conhecimento`, `WEB` = `painel/web/src/app`, `ED` = `WEB/(app)/agentes/[id]`.

## 1. Objetivo e decisões

A equipe Upp faz o processo inteiro pelo cliente: preenche as bases, cria o agente, edita o rascunho, vincula as bases, testa, publica, compara e restaura versões. Também duplica, arquiva e reativa agentes.

| Decisão | Fonte |
|---|---|
| Podem todos da equipe Upp com acesso: `MASTER` e `UPP` | João, 21/12 |
| O cliente vê só "Equipe Upp". O nome da pessoa aparece só no registro que a Upp vê | João, 21/12 |
| A Upp cria, duplica, arquiva e reativa agentes do cliente (P1) | João, 21/12 |
| A Upp cria, preenche, edita e arquiva as bases do cliente, e vê o conteúdo delas (P2) | João, 21/12 |
| Publicar sem testar é permitido, com aviso recomendando o teste, também depois de restaurar (P14 do plano) | `docs/plano-v2-joao.md:30` |
| Existe um acesso de equipe (`UPP`), separado do administrador (`MASTER`) (P13) | João, 21/12, 18h58 |
| As outras respostas às perguntas deste documento | João, 21/12 (seção 13) |

**Continuam fora:** conversas, contatos e mensagens reais, token do Uppchannel, chaves de IA e o endereço do webhook (seção 4).

## 2. Como está hoje

| O que | Onde |
|---|---|
| Rotas de agente fechadas à Upp | `AG/presentation/controllers/agentes.controller.ts`: `@SomenteCliente()` e `ESCRITA = ['CLIENTE_GESTOR']` (l.32) |
| Rotas de base fechadas à Upp | `CO/presentation/controllers/conhecimento.controller.ts`, do mesmo jeito. O "Testar base" fica em `API/modulos/teste/presentation/controllers/teste-base.controller.ts` |
| Segunda trava, nos casos de uso | `AG/application/permissoes.ts` e `CO/application/permissoes.ts`: `exigirEscrita` só aceita o gestor do cliente |
| O detalhe do agente diz que a Upp não edita | `AG/application/use-cases/obter-agente.use-case.ts:120`: `permissoes` só olha `ehPapelGestor` |
| Chat de teste fechado à Upp | `API/modulos/teste/presentation/controllers/teste.controller.ts`: `@SomenteCliente()` e `CLIENTE_GESTOR` |
| A Upp recebe todos os modelos | `GET /profiles`, em `listar-perfis.use-case.ts`: para o papel Upp, `listarTodos` |
| Tela da Upp | `/upp/empresas/[id]/agentes` não veio para a v2. Na v1 ela era de Conversas (`docs/fundacao.md`, seção 4.1) |
| Só entra na Área da Upp quem é administrador | `API/modulos/acesso/domain/services/papel-da-sessao.ts`: a sessão da conta Upp vira `MASTER` ou fica sem acesso. O papel `UPP` existe no código, mas nada o concede. **Muda com a entrega 12** (P13) |
| Modelo a copiar | `API/modulos/empresas/presentation/controllers/empresas.controller.ts:148-205`: `/tenants/:id/empresa` com `@Papeis('MASTER', 'UPP')` e o mesmo caso de uso do cliente |

O que já ajuda: os casos de uso recebem o papel do contexto, e `ctx.paraTenant(id)` (`API/compartilhado/domain/contexto-acesso.ts:76`) troca a empresa e fecha o escopo nela, mantendo a pessoa e o papel.

## 3. Rotas (pontos 1 e 2)

As rotas novas ficam em `/tenants/:id/...`, com `@Papeis('MASTER', 'UPP')`, e chamam os mesmos casos de uso do cliente. **`@SomenteCliente` não muda em nenhum controller.**

### 3.1 Agentes

Controller novo: `AG/presentation/controllers/agentes-upp.controller.ts`, com `@Controller('tenants/:id/agents')`.

| Rota nova | Caso de uso |
|---|---|
| `GET /tenants/:id/agents` | `ListarAgentesUseCase` |
| `POST /tenants/:id/agents` (criar) | `CriarAgenteUseCase` |
| `GET .../:agentId` | `ObterAgenteUseCase` |
| `POST .../:agentId/duplicate` | `DuplicarAgenteUseCase` |
| `POST .../:agentId/archive` e `.../restore` (reativar) | `AlterarArquivamentoUseCase` |
| `PATCH .../:agentId/draft` | `AlterarRascunhoUseCase` |
| `PUT .../:agentId/knowledge` (vincular bases) | `AlterarConhecimentoUseCase` |
| `GET .../:agentId/validation` | `ObterValidacaoUseCase` |
| `POST .../:agentId/token-estimate` (só calcula, não grava) | `EstimarConsumoUseCase` |
| `POST .../:agentId/publish` | `PublicarAgenteUseCase` |
| `GET .../:agentId/versions`, `/versions/compare`, `/versions/:n` | `ConsultarVersoesUseCase` (`compare` declarado antes de `:n`) |
| `POST .../:agentId/versions/:n/restore` | `RestaurarVersaoUseCase` |
| `GET .../:agentId/draft-revisions` | `ConsultarVersoesUseCase.revisoesDoRascunho` |
| `GET .../:agentId/test`, `POST .../test/messages`, `POST .../test/restart` | `TesteApi`, em `teste-upp.controller.ts`, no módulo `teste` |
| `GET .../:agentId/registro` | novo, seção 7.3 |

### 3.2 Bases de conhecimento

Controller novo: `CO/presentation/controllers/conhecimento-upp.controller.ts`, com `@Controller('tenants/:id/knowledge-bases')`. Entram **todas** as rotas de `/knowledge-bases`.

| Rota nova | Caso de uso |
|---|---|
| `GET` e `POST /tenants/:id/knowledge-bases` | `ListarBasesUseCase`, `CriarBaseUseCase` |
| `GET .../:baseId` (a base com os itens) | `ObterBaseUseCase` |
| `PATCH .../:baseId` (nome e descrição) | `AtualizarBaseUseCase` |
| `POST .../:baseId/archive` e `.../restore` | `AlterarArquivamentoBaseUseCase` |
| `GET .../:baseId/revisions` | `ListarRevisoesUseCase` |
| `POST .../:baseId/items/document`, `/items/link`, `/items/faq` | `AdicionarDocumentoUseCase`, `AdicionarLinkUseCase`, `AdicionarFaqUseCase` |
| `PUT .../:baseId/items/:itemId` (só pergunta e resposta) | `EditarItemUseCase` |
| `POST .../:baseId/items/:itemId/archive` e `/retry` | `ArquivarItemUseCase`, `ReprocessarItemUseCase` |
| `GET .../:baseId/test`, `POST .../:baseId/test/questions` | "Testar base", em `teste-base-upp.controller.ts`, no módulo `teste` |
| `GET .../:baseId/registro` | novo, seção 7.3 |

Não existe rota para ler um item ou uma revisão sozinhos: o item vem dentro da base, e a revisão, na lista da base.

### 3.3 Apoio ao editor e à criação

| Rota nova | Devolve |
|---|---|
| `GET /tenants/:id/profiles` | o catálogo daquela empresa (3.4) |
| `GET /tenants/:id/providers/disponiveis` | provedores e modelos para escolher, sem chave. **Só `MASTER`** desde a P13 (seção 4.1); se a equipe também vê, é a P14 |
| `GET /tenants/:id/skills` | habilidades da empresa, só leitura |
| `GET /tenants/:id/empresa/registro` | seção 7.3 |

Já existem e servem como estão: `/tenants/:id/channel/...` (equipes, atendentes, etiquetas e painéis de CRM), `/tenants/:id/empresa` (etapa "Sobre a empresa") e `/tenants/:id` (se a empresa está ativa e liberada, o que o cliente lê em `/agents/acesso`).

### 3.4 Catálogo: a Upp só cria com os modelos daquela empresa

`GET /profiles` devolve **todos** os modelos ao administrador, e continua assim: é a tela de Perfis. Para a equipe ela fica fechada (seção 4.1). Para criar um agente, os dois usam a rota nova, que devolve só o que o cliente veria: modelos ativos, publicados no catálogo e liberados para aquela empresa.

- **Trocar a empresa do contexto não basta.** `ListarPerfisUseCase` decide pelo papel, e o papel continua sendo da Upp. A rota nova usa `listarDisponiveis`, com a empresa da URL.
- **O banco não separa os modelos por empresa:** qualquer empresa pode ler `agent_profiles` inteira. O filtro no código é a única proteção, por isso tem teste próprio (cenário 2).
- **Quem impede de verdade é a criação.** `CriarAgenteUseCase` já procura o modelo só no catálogo da empresa do contexto. Um modelo de fora recebe 404 `PERFIL_NAO_ENCONTRADO`, mesmo que alguém envie o id à mão (cenário 18).
- **Duplicar** segue a regra de hoje: o modelo do agente precisa continuar liberado para a empresa.

### 3.5 Regras das rotas novas

1. **Troca de empresa obrigatória.** Toda rota chama o caso de uso com `ctx.paraTenant(id)`. Sem isso, ele leria e gravaria na própria conta Upp. Além disso, em escopo global o banco deixa de proteger: ele aceita dados de qualquer empresa.
2. **Empresa válida.** Antes do caso de uso, um serviço único confere se a empresa existe e se não é a conta Upp. Se falhar, 404 "Empresa não encontrada.". Sem isso, uma empresa inexistente devolveria uma lista vazia, como se só não tivesse agentes.
3. **Dado de outra empresa:** 404, como já é (`AGENTE_NAO_ENCONTRADO`, `BASE_NAO_ENCONTRADA`, `ITEM_NAO_ENCONTRADO`).
4. **As rotas de webhook não mudam.** `/tenants/:id/agents/:agentId/webhook` já existe e é só do `MASTER` (`webhooks-agente.controller.ts`). O controller novo não declara essa rota.

**Consequência da regra 4:** um agente criado por quem é `UPP` só recebe conversas depois que um `MASTER` ou o gestor do cliente gerar o endereço. A tela diz isso (seção 11).

### 3.6 A trava dos casos de uso

`exigirEscrita`, nos módulos `agentes` e `conhecimento`, passa a aceitar:

- o gestor do cliente, como hoje;
- `MASTER` e `UPP`, **somente** com o contexto já fechado numa empresa (`!ctx.ehGlobal`). Isso pega o esquecimento da regra 1.

O leitor, `UPP_SEM_ACESSO` e qualquer papel desconhecido continuam recusados. A trava é uma função por módulo, usada por todas as escritas.

`ObterAgenteUseCase.permissoes` passa a olhar a mesma regra: para a Upp, `editar`, `publicar` e `arquivar` ficam verdadeiros no agente não arquivado; `restaurar` (reativar), no arquivado. Cada entrega liga só as permissões das rotas que ela abre.

## 4. O que continua fechado (ponto 3)

| Fechado | Como fica garantido |
|---|---|
| Conversas, contatos e mensagens reais | Nenhuma rota nova lê essas tabelas |
| Teste feito pelo cliente | A sessão de teste é por empresa, agente **e pessoa** (`enviar-mensagem-teste.use-case.ts`). A Upp não vê a conversa de teste do cliente, nem o contrário |
| Token do Uppchannel | A tela da empresa mostra só se está configurado |
| Chaves de IA | A lista de provedores não traz a chave nem o final dela |
| Endereço do webhook | Vale como credencial. Segue só com `MASTER`, na aba atual |

**As bases saíram desta lista (P2).** A Upp vê o mesmo que o gestor: perguntas e respostas inteiras; de documento e link, o nome, o endereço, a situação e o erro. O arquivo original não fica guardado depois de lido, então não há o que baixar. No chat de teste seguem só os trechos usados naquela resposta (P3), como o código já devolve à Upp.

A Upp verá os telefones que o cliente escreveu em campos do agente, como "quem pode" no Gestor de Relatórios (#68). São configuração do agente, não contatos de conversa.

### 4.1 O que a equipe (`UPP`) pode e o que é só do administrador (P13)

A API recusa com 403, e a tela esconde. A tabela completa, rota por papel, é o teste `rotas-por-papel-tabela.integracao.spec.ts`: rota nova sem linha na tabela quebra o teste.

| A equipe pode | Só o administrador |
|---|---|
| ver as empresas (`GET /tenants`, `GET /tenants/:id`) | criar, liberar e bloquear empresa; encerrar as sessões de uma empresa |
| agentes, bases, modelos liberados, habilidades e listas do Uppchannel de cada empresa cliente (`/tenants/:id/...`) | chaves de IA e provedores, inclusive a lista sem chave (P14) |
| dados da empresa cliente (`/tenants/:id/empresa`): editar, publicar, restaurar e descartar | dados da própria conta Upp e nome interno das empresas (P16) |
| ler o guia da Upp (`GET /upp-guide`) | catálogo de modelos e de habilidades, e a tela de Perfis inteira, até para ler (P15) |
| receber os avisos em tempo real da própria conta | webhooks, falhas de mensagem, ambiente e saúde do motor (P17) |
| | dar e tirar acesso de qualquer pessoa |

**Uma pessoa tem um acesso só.** Para trocar de equipe para administrador, ou o contrário, é preciso tirar o que ela tem antes. A exceção é a quebra de vidro, na emergência. Tirar o acesso encerra a sessão aberta. Dar, tirar e recusar ficam na auditoria (`acesso.equipe_concedida`, `acesso.equipe_revogada`, `acesso.equipe_recusada`).

## 5. Campos (ponto 4)

Vale a `PoliticaCampos` (`API/modulos/perfis/domain/services/politica-campos.ts`), que já trata `MASTER` e `UPP` da mesma forma:

- veem e editam todos os campos, inclusive os ocultos ao cliente e os de `CAMPOS_SO_DA_UPP`;
- **não** escapam dos limites de tamanho e de valor;
- podem escolher um modelo de IA que não foi marcado para oferta ao cliente (`alterar-rascunho.use-case.ts` só confere isso para o cliente);
- veem o prompt compilado e o manifesto da versão, que o cliente não recebe.

**Efeitos a prever**

- Campo oculto alterado pela Upp não aparece para o cliente na comparação. A tela da Upp marca esses campos com "O cliente não vê este campo" (**PROPOSTA**), para a pessoa saber que precisa contar isso na nota.
- Ao **restaurar** uma versão, o cliente recupera só o que o perfil deixa editar. A Upp recupera a versão inteira, inclusive os campos ocultos (`restaurar-versao.use-case.ts:68`). A confirmação da Upp precisa dizer isso.

## 6. As mesmas travas (ponto 5)

| Trava | Para a Upp |
|---|---|
| Pendências | As mesmas: `PUBLICACAO_BLOQUEADA`. A Upp vê o texto completo, sem a máscara dos campos ocultos |
| Card obrigatório da base sem conteúdo | Bloqueia a publicação, igual. Agora a própria Upp preenche (P2) |
| Acesso da empresa desligado | Impede criar, duplicar, reativar e publicar. As bases podem ser preenchidas antes de liberar o acesso, como hoje |
| Modelo fora do catálogo da empresa | Impede criar (3.4) |
| `revisaoBase` (#57) | **Obrigatória nas quatro escritas do rascunho:** editar, vincular bases, publicar e restaurar versão. Sem ela: 400 `REVISAO_OBRIGATORIA`. Desatualizada: 409 `RASCUNHO_DESATUALIZADO` |
| Teste (P14 do plano) | Publica sem testar, com o mesmo aviso, também após restaurar |
| Nada novo para publicar | 409 `SEM_ALTERACOES`, igual |

A API já exige `revisaoBase` no rascunho e no vínculo de bases (com o código genérico `DADOS_INVALIDOS`); o #57 faz o mesmo em publicar e restaurar versão, com código próprio. As rotas da Upp usam os mesmos esquemas e a conferência do #57 (`PipeComRevisao`) nas quatro. Por isso **só essas quatro esperam o #57**.

Criar, duplicar, arquivar e reativar não usam `revisaoBase`. Arquivar e reativar travam a linha do agente no banco, e repetir a ação devolve 409 (`AGENTE_JA_ARQUIVADO`, `AGENTE_NAO_ARQUIVADO`). Nas bases, a conferência é por item (seção 8.2).

**Textos que hoje falam com o cliente.** Quando quem recebe é da Upp, mudam (**PROPOSTA**):

| Código | Para a Upp |
|---|---|
| `ACESSO_NAO_HABILITADO` | "O acesso desta empresa está desligado. Um administrador da Upp precisa liberar na aba Acesso." |
| `PERFIL_NAO_ENCONTRADO` | "Este modelo não está no catálogo desta empresa. Libere o modelo em Perfis e tente de novo." |
| `PERFIL_INDISPONIVEL` | "O modelo deste agente não está mais liberado para esta empresa. Libere o modelo em Perfis e tente de novo." |
| `COTA_TESTE_ATINGIDA` | "A cota de 200 mensagens de teste da Upp nesta empresa acabou. Ela volta amanhã." |

## 7. Registro e nome da pessoa (ponto 6)

### 7.1 Onde o nome sairia para o cliente

As tabelas guardam o nome de quem gravou, e a API o devolve. Sem mudança, o cliente leria o nome da pessoa da Upp em:

| Lugar | Origem |
|---|---|
| Lista, detalhe e comparação de versões | `consultar-versoes.use-case.ts:61`, `:73` e `:87`. No #67, a comparação continua levando `autorNome` |
| Revisões do rascunho | `serializarRevisaoRascunho` |
| Detalhe do agente, "versão publicada" | `obter-agente.use-case.ts:100` |
| Resposta de publicar | `publicar-agente.use-case.ts:147` |
| Revisões de base (nome **e id**) | `CO/presentation/schemas/serializadores.ts:52` |
| **Dados da empresa: já acontece hoje** | `dados-empresa.use-case.ts`: `atualizadoPorNome`, `autorNome` nas versões, no detalhe e na comparação. A Upp já edita e publica por `/tenants/:id/empresa` |

Avisos: os três eventos em tempo real (`item.status`, `teste.respondido`, `agente.alerta_base`) não levam nome. As mensagens de conflito dizem "outra pessoa". Continuam assim.

### 7.2 Solução: não gravar o nome onde o cliente lê

Quando quem grava é da Upp, o campo `autor_nome` recebe o texto fixo **"Equipe Upp"**. O nome verdadeiro vai só para `audit_logs`, que já grava pessoa, papel, empresa, tipo e hora na mesma transação.

- Um ponto só decide: `nomeParaOCliente(ctx)`, em `API/compartilhado/domain/`. Usam essa função `ServicoAgente.autor` (versões e revisões do rascunho), `DadosEmpresaUseCase` (autor da versão e `atualizadoPorNome`) e o autor da revisão de base.
- `autor_id` continua com o id da pessoa, para a ligação com o registro. **Nenhuma resposta ao cliente leva esse id.** A resposta de revisão de base passa a devolver só o nome.
- O nome do gestor do cliente continua aparecendo, como hoje.
- No histórico de versões, a Upp também lê "Equipe Upp"; o nome ela vê no quadro "Registro" (7.3).
- Não precisa de migração para o que for gravado daqui em diante.

Por que não esconder só na hora de ler: seriam muitos pontos de saída, e o próximo que alguém criar vazaria o nome. Gravando "Equipe Upp", não há o que vazar.

**Custo desta escolha:** `audit_logs` é apagado depois de 365 dias (`API/modulos/retencao/domain/prazos.ts`). Depois disso, nem a Upp sabe quem publicou uma versão antiga. O João aceitou esse prazo (P5).

**Nomes já gravados: não há o que corrigir (P4).** Conferido no servidor em 21/12: nenhum dado de empresa foi gravado pela Upp. **Cuidado até a entrega 1 ir ao ar:** se alguém da Upp editar ou publicar os dados de uma empresa antes disso, o nome fica gravado e o cliente passa a ler. Em `empresa_versoes` ele não sai mais, porque um gatilho no banco recusa alteração.

**Nota de publicação.** É texto livre e o cliente lê. A tela avisa (**PROPOSTA**): "O cliente lê esta nota. Não escreva nomes da equipe."

### 7.3 Onde a Upp vê o nome

Em três quadros "Registro", todos só na Área da Upp. Nenhum reabre `/upp/auditoria`.

| Quadro | Onde fica | Rota |
|---|---|---|
| Do agente | tela do agente | `GET /tenants/:id/agents/:agentId/registro` |
| Da base | tela da base | `GET /tenants/:id/knowledge-bases/:baseId/registro` |
| Dos dados da empresa | aba "Dados da empresa", que já existe. É o que o cliente vê como "Sobre a empresa" | `GET /tenants/:id/empresa/registro` |

São necessários os três: nos três lugares o nome vira "Equipe Upp" (7.2), e sem o quadro a Upp não teria onde ver quem mudou. **Entre a entrega 1 e a entrega 7, essa consulta só é possível direto no banco.**

As três rotas são de `MASTER` e `UPP`, paginadas por cursor, com o mais recente primeiro. Cada linha devolve:

| Campo | Exemplo |
|---|---|
| quando | 21/12/2026 16:48 |
| pessoa | nome gravado no registro |
| de onde | "Equipe Upp" ou "Cliente" |
| ação | "Publicou a versão 4" |

- A leitura usa `ListarAuditoriaUseCase`, que já existe e recusa quem não é da Upp. O filtro ganha `entidade`, `entidadeId` e uma lista exata de tipos: hoje ele aceita um tipo só, pelo começo do nome.
- **São as únicas rotas novas que leem em escopo global**, porque o banco só libera `audit_logs` nesse escopo. O filtro por empresa, agente e base é montado no servidor, com os ids da URL já conferidos. Nunca vem da consulta do usuário.
- **A lista de tipos é fechada em cada quadro** (tabelas abaixo). As mesmas entidades guardam outras coisas, que não aparecem: em `agent`, eventos de atendimento; em `tenant`, entradas, saídas, liberação de acesso e troca de token.
- O campo `mudancas` não sai inteiro; saem só os números de versão e de revisão e os nomes dos campos alterados, nunca o conteúdo.

**O que é gravado no agente**

| Ação | Tipo | Situação |
|---|---|---|
| Criar | `agente.criado` | já grava |
| Duplicar | `agente.duplicado`, no agente novo, com o nome do agente de origem | já grava |
| Editar o rascunho | `agente.rascunho_alterado` | já grava (nomes dos campos, sem o conteúdo) |
| Vincular bases | `agente.conhecimento_alterado` | já grava |
| Publicar | `agente.publicado` | já grava |
| Restaurar versão | `agente.versao_restaurada` | já grava |
| Arquivar e reativar | `agente.arquivado`, `agente.restaurado` | já grava |
| Tentar rota ou campo proibido | `acesso.negado`, `agente.alteracao_negada` | já grava. Entra no quadro só o que tiver o agente como entidade |
| Testar | `teste.iniciado` | **novo**, uma linha por conversa de teste aberta pela Upp. Hoje só a falha é registrada. Sem o texto |
| Só abrir o agente | nenhum | não registra (P6) |

**O que é gravado na base**

| Ação | Tipo | Situação |
|---|---|---|
| Criar e editar nome ou descrição | `conhecimento.base_criada`, `conhecimento.base_atualizada` | já grava |
| Arquivar e restaurar a base | `conhecimento.base_arquivada`, `conhecimento.base_restaurada` | já grava |
| Adicionar, editar, arquivar e reprocessar item | `conhecimento.item_adicionado`, `conhecimento.item_editado`, `conhecimento.item_arquivado`, `conhecimento.item_reprocessado` | já grava, sem o conteúdo |
| Testar a base | `base.testada` | já grava, sem a pergunta e sem a resposta |
| Só abrir a base | nenhum | não registra (P6) |

Nos quatro tipos de item, a entidade gravada é o **item**, e a base está em `mudancas.baseId`. O filtro do quadro junta os dois casos.

**O que é gravado nos dados da empresa**

| Ação | Tipo | Situação |
|---|---|---|
| Editar o rascunho | `tenant.dados_alterados` | já grava (nomes dos campos, sem o conteúdo) |
| Publicar | `empresa.publicada` | já grava |
| Restaurar versão | `empresa.versao_restaurada` | já grava |
| Descartar o rascunho | `empresa.rascunho_descartado` | já grava |

O tipo `tenant.dados_alterados` também vem de `/tenants/:id/dados` (nome interno, produtos e serviços). Essas linhas entram no mesmo quadro.

O salvamento automático gera uma linha por gravação. A tela junta as edições seguidas da mesma pessoa em uma linha: "Editou o rascunho (12 alterações)" (**PROPOSTA**).

**De onde vem o nome.** Do cadastro em "Administradores da Upp", que exige o nome para exibição. O link de entrada não o muda (`API/modulos/acesso/application/use-cases/validar-sessao.service.ts:93`). O acesso de equipe (P13) usa o mesmo cadastro, com o nome obrigatório: é esse nome que vai para o registro, não o do link.

## 8. Cliente e Upp editando ao mesmo tempo (ponto 7)

### 8.1 No rascunho do agente

O rascunho é **um só**, dividido entre cliente e Upp. O que já protege:

- toda escrita trava a linha do agente no banco;
- toda escrita diz a revisão que a tela mostra. Quem chega depois recebe 409, nada é sobrescrito e a tela pede para atualizar;
- o conflito vale para o rascunho inteiro, mesmo que cada um mexa em um campo diferente;
- publicar também para se o rascunho mudar durante a conferência (`RASCUNHO_ALTERADO`).

O texto atual ("alterado por outra pessoa") serve aos dois lados e não revela quem foi.

**Risco que a trava não cobre:** a Upp abre o agente, vê o rascunho atual e publica. Se o cliente deixou uma alteração pela metade, ela vai ao ar junto. O contrário também vale. **PROPOSTA:**

1. No topo do editor, para os dois lados: "Última alteração: Equipe Upp, hoje às 16:48" ou "Última alteração: Cliente, hoje às 16:48". O dado vem da última revisão do rascunho, como `EQUIPE_UPP` ou `CLIENTE`, sem nome.
2. Na confirmação de publicar da Upp, se há alterações do cliente ainda não publicadas: "Este rascunho tem alterações feitas pelo cliente que ainda não foram publicadas. Ao publicar, elas também vão ao ar." Com o atalho para ver o que mudou (depende do comparador, #67).

É só aviso: não impede a publicação (P7). Não há aviso ao vivo de "o cliente está editando agora". Fica fora: o 409 já evita a perda.

### 8.2 Na mesma base

Toda escrita de conteúdo trava a linha da base, então as mudanças entram uma de cada vez. Duas pessoas adicionando itens ao mesmo tempo não se atrapalham: cada uma cria a sua revisão.

**Na mesma pergunta**, hoje a segunda pessoa recebe 404 "Não encontramos este item na base.". Nada é sobrescrito, mas a mensagem engana: parece que a pergunta sumiu. O motivo é que editar cria um item novo no lugar do antigo, e a segunda tela ainda aponta para o antigo.

**PROPOSTA** (`editar-item`, `arquivar-item` e `reprocessar-item`, para o cliente e para a Upp):

| O que aconteceu | Resposta e texto |
|---|---|
| Outra pessoa editou a pergunta que você está editando | 409 `ITEM_DESATUALIZADO`: "Esta pergunta foi alterada por outra pessoa enquanto você editava. Nada foi salvo. Copie o seu texto e atualize a tela para ver a versão atual." |
| Outra pessoa arquivou a pergunta que você está editando | 409 `ITEM_ARQUIVADO`: "Esta pergunta foi arquivada por outra pessoa. Nada foi salvo. Se ainda precisar dela, adicione de novo." |
| Você arquiva ou reprocessa um item que outra pessoa editou | 409 `ITEM_DESATUALIZADO`: "Este item foi alterado por outra pessoa. Nada foi feito. Atualize a tela para ver a versão atual." |
| Você arquiva ou reprocessa um item que outra pessoa já arquivou | 409 `ITEM_ARQUIVADO`: "Este item já foi arquivado por outra pessoa." |
| O item não existe, ou é de outra base ou de outra empresa | 404 `ITEM_NAO_ENCONTRADO`, igual |

- **Como o servidor separa os casos:** o item antigo e o novo têm o mesmo `itemLogicoId`. Se a revisão atual tem outro item com esse id, foi editado; se não tem nenhum, foi arquivado.
- O painel de edição **não fecha e não apaga o que a pessoa escreveu**.
- O texto diz "outra pessoa": não revela se foi o cliente ou a Upp.

**Limite conhecido:** nome e descrição da base não têm essa conferência. Quem salva por último vence, como hoje, e as duas gravações ficam no registro.

### 8.3 Como a tela da Upp sabe que o documento terminou

Hoje a tela da base espera o evento em tempo real `item.status`. **A Upp não recebe esse evento:** a conexão dela é da conta Upp, e `deveEntregar` (`API/modulos/tempo-real/domain/entrega.ts`) só entrega o que é da mesma empresa. Sem mudança, o item ficaria "Processando" até a pessoa recarregar.

**PROPOSTA:** a tela da Upp pergunta de novo ao servidor, só enquanto precisa.

- Se há item "Processando", ela consulta `GET /tenants/:id/knowledge-bases/:baseId` a cada 5 segundos. Depois de 2 minutos, a cada 30.
- Para assim que nenhum item estiver processando. Com a aba do navegador escondida, faz uma pausa e consulta ao voltar.
- Se a consulta falhar, mostra "Não foi possível atualizar a situação dos documentos." e o botão "Tentar de novo".

**Por que não ligar a Upp ao tempo real da empresa:** seria mais uma porta para dados de cliente, aberta o tempo todo e com regra própria de permissão, para economizar alguns segundos.

Os outros dois eventos:

- `agente.alerta_base` avisa o editor que uma base do agente mudou. No modo Upp, o aviso aparece ao abrir ou recarregar o agente, porque já vem na resposta dele.
- `teste.respondido` não faz falta: o chat de teste usa a resposta da própria chamada.

## 9. Isolamento e testes (ponto 8)

O isolamento tem três camadas: a guarda de sessão, a trava do caso de uso e o RLS com escopo `tenant`. Nenhuma política do banco muda.

**Testes de API, com banco real**

| # | Cenário | Esperado |
|---|---|---|
| 1 | Empresas A e B. Upp chama a rota de A com um agente, uma base, um item ou uma revisão de B, em **todas** as rotas novas | 404, nada gravado |
| 2 | Upp lista os agentes, as bases, os provedores, as habilidades e o catálogo de A | nada de B aparece, nem modelo que só B tem |
| 3 | Upp vincula ao agente de A uma base de B | recusado |
| 4 | `UPP_SEM_ACESSO` em todas as rotas novas | 403 e `acesso.negado` |
| 5 | Gestor e leitor de A nas rotas novas, com `/tenants/A/...` e com `/tenants/B/...` | 403 nos dois casos |
| 6 | `MASTER` e `UPP` nas rotas antigas do cliente (`/agents...`, `/knowledge-bases...`) | 403, como hoje, com o motivo `upp_em_rota_de_cliente` na auditoria |
| 7 | Empresa inexistente e a própria conta Upp no `:id` | 404 |
| 8 | Caso de uso de escrita, de agente ou de base, chamado com o contexto da Upp sem `paraTenant` | recusado por `exigirEscrita`, nada gravado na conta Upp |
| 9 | Upp grava no agente, na base e nos dados da empresa (editar, publicar, restaurar, descartar); depois o gestor e o leitor leem **todas** as respostas da tabela 7.1 | só "Equipe Upp". O nome e o id da pessoa não aparecem em nenhum lugar do JSON |
| 10 | Upp lê o registro do agente de A | pessoa, ação e hora de A; nada de B nem de outro agente |
| 11 | Cliente e Upp com a mesma `revisaoBase` | o primeiro grava, o segundo recebe 409 |
| 12 | Upp sem `revisaoBase` nas quatro escritas do rascunho | 400 |
| 13 | Upp altera campo oculto; cliente lê o agente e compara | o campo não aparece |
| 14 | Upp testa; cliente abre o teste dele | conversas separadas. A Upp recebe só os trechos usados na resposta; o cliente não recebe trecho |
| 15 | Upp lê o registro dos dados da empresa A | os quatro tipos da seção 7.3, com pessoa e hora. Nada de B, nem entradas, liberação de acesso ou token |
| 16 | Upp gasta as 200 mensagens dela na empresa A | o cliente de A continua testando, e a Upp continua testando em B. O contrário também vale |
| 17 | Upp testa o Gestor de Relatórios de A (#68) | vê os números de A, nada de B |
| 18 | Upp cria um agente em A com um modelo que só B tem, com um modelo inativo e com um que ainda não foi publicado no catálogo | 404 `PERFIL_NAO_ENCONTRADO`, nada gravado |
| 19 | Upp cria, duplica, arquiva e reativa um agente de A | funciona, e o registro tem a pessoa. Com o acesso da empresa desligado, criar, duplicar e reativar são recusados |
| 20 | Upp adiciona documento, link e pergunta, edita, arquiva e reprocessa em A | gravado e processado na empresa A; nada em B nem na conta Upp |
| 21 | Cliente e Upp editam a mesma pergunta; depois, um edita o que o outro arquivou | o primeiro grava; o segundo recebe 409 `ITEM_DESATUALIZADO` ou `ITEM_ARQUIVADO`. Nada é sobrescrito |
| 22 | Upp lê o registro de uma base de A | os eventos daquela base e dos itens dela. Nada de outra base nem de B |

Os cenários 4 a 6 já são percorridos, em parte, pelas varreduras `rotas-por-papel.integracao.spec.ts` e `rotas-sessao-restrita.integracao.spec.ts`, que descobrem as rotas sozinhas.

**O que a Upp vê ao testar o Gestor de Relatórios (#68).** No teste, essa habilidade lê números **de verdade** da empresa: conversas atendidas, transferências, conclusões, problemas, cards, tokens e os nomes dos agentes de IA. Nunca traz mensagem, nome ou telefone de contato. No modo de teste o #68 não confere o telefone de quem pergunta.

**A Upp também vê esses números (P8).** São totais, e ela precisa deles para saber se o agente funciona. Não pede código novo: o #68 já trata quem testa como usuário do painel. A entrega 6 inclui um teste com uma pessoa da Upp (cenário 17).

## 10. Qual chave paga (ponto 9)

**A do provedor escolhido no agente. No servidor, hoje, é sempre a da Upp.**

- O motor usa a chave do provedor que está no rascunho (`motor/motor/application/resolucao_modelo.py`).
- A v2 tem só provedores globais, da Upp: "o provedor próprio da empresa saiu" (`docs/fundacao.md`, seção 4). **Conferido no servidor em 21/12: não há provedor próprio de empresa.** A coluna `providers.tenant_id` ainda existe; se voltar a ser usada, o teste de um agente com esse provedor gasta a chave do cliente.
- A preparação dos textos da base para a busca, e a própria busca, usam a chave OpenAI da empresa, se houver; senão, a da Upp. Hoje, então, também é a da Upp.
- Quem testa ou preenche não muda a chave.

**Imagem e PDF escaneado não funcionam no servidor.** Esses dois só são lidos com a chave **da própria empresa** (`chaveProprioParaVisao`), e nenhuma tem. O item vira erro com o texto "Para ler imagens e PDF escaneado, cadastre a chave OpenAI da sua empresa em Provedores.", mas a tela Provedores do cliente saiu na v2. Já é assim para o cliente, e será para a Upp. **PENDENTE: P12.**

**Cota de mensagens (P9).** Hoje são 200 mensagens de teste por dia **por empresa**. Se a Upp gastasse essa mesma cota, poderia deixar o cliente sem teste no dia. **Decidido:** a Upp tem cota própria, de 200 mensagens por dia por empresa, e não gasta a do cliente.

- A cota é da equipe, não de cada pessoa: quem é da Upp e testa na mesma empresa divide as 200.
- A contagem passa a separar as mensagens de sessões abertas pela Upp, o que pede uma marca em `test_sessions` (migração, seção 12).
- O limite de 2 testes ao mesmo tempo por empresa continua valendo para os dois juntos. Ele só faz esperar alguns segundos.
- O consumo entra em `token_audits` como teste da empresa, sem dizer quem testou. Fica assim nesta entrega.

**Cota do "Testar base": PENDENTE (P11).** É outra cota: 100 perguntas por dia por empresa. A resposta da P9 fala só das mensagens de teste. Sugestão: cota própria da Upp aqui também, de 100. Pede uma marca em `token_audits`, onde essas perguntas são contadas.

## 11. Tela (ponto 10)

**Caminho:** Área da Upp > Empresas > empresa. Duas abas novas, **"Agentes"** e **"Bases"**, para `MASTER` e `UPP`, só em empresa cliente. A aba atual "Agentes e webhooks", só do `MASTER`, passa a se chamar "Webhooks" (**PROPOSTA**), para não haver duas abas "Agentes".

| Endereço | Tela |
|---|---|
| `/upp/empresas/[id]/agentes` | a empresa, com a aba "Agentes" aberta: lista com busca, situação, versão no ar e última alteração. Botão "Novo agente" e, em cada um, "Duplicar", "Arquivar" ou "Reativar" |
| `/upp/empresas/[id]/agentes/[agenteId]` | o editor, o teste e o quadro "Registro" |
| `/upp/empresas/[id]/agentes/[agenteId]/versoes` | histórico, comparação e restauração |
| `/upp/empresas/[id]/bases` | a empresa, com a aba "Bases" aberta: lista com busca, tipo e situação. Botão "Nova base" |
| `/upp/empresas/[id]/bases/[baseId]` | itens, histórico, "Testar base" e o quadro "Registro" |

O quadro "Registro" dos dados da empresa não precisa de tela nova: entra na aba "Dados da empresa", que já existe (entrega 7).

**Aviso fixo de qual cliente está sendo editado.** Uma faixa no topo do editor, do histórico e da base, que não some ao rolar a página nem no celular, e não pode ser fechada:

> **Você está editando um agente do cliente Alfa Gás.** O cliente vê suas alterações como "Equipe Upp". (**PROPOSTA**; na tela da base, "uma base do cliente Alfa Gás")

- O nome da empresa aparece também no título da aba do navegador e nas confirmações: "Publicar no cliente Alfa Gás?" e "Restaurar a versão 3 no cliente Alfa Gás?" (**PROPOSTA**).
- A faixa não depende só de cor: tem ícone e texto, e o leitor de tela a anuncia ao abrir.

**Criar.** "Novo agente" abre a mesma janela do cliente, com o catálogo **daquela empresa** (3.4). Com o catálogo vazio (**PROPOSTA**): "Nenhum modelo está liberado para o cliente Alfa Gás. Libere em Perfis."

**Arquivar e reativar.** A confirmação sempre diz o nome do cliente e o efeito no atendimento (**PROPOSTA**):

| Situação | Título | Texto |
|---|---|---|
| Arquivar, agente **no ar** | "Arquivar o agente Sofia do cliente Alfa Gás?" | "**Este agente está no ar.** Ele para de responder agora, inclusive nas conversas em andamento. O histórico e as versões ficam guardados." |
| Arquivar, agente fora do ar | o mesmo | "Este agente não está no ar: nenhuma conversa é afetada. O histórico fica guardado." |
| Reativar, com versão publicada | "Reativar o agente Sofia do cliente Alfa Gás?" | "**Ele volta ao ar agora**, com a versão 4." |
| Reativar, sem versão publicada | o mesmo | "Ele volta como rascunho e só atende depois de publicado." |
| Arquivar base | "Arquivar a base Preços do cliente Alfa Gás?" | o texto atual do cliente, que já explica o efeito nos agentes que usam a base |

- O efeito foi conferido no código: o agente arquivado não responde nem as mensagens que já estavam na fila, e reativar devolve a situação "publicado" se havia versão publicada.
- **A tela do cliente não diz isso hoje:** ao arquivar, fala só em "novas conversas"; ao restaurar, não avisa que o agente volta ao ar. **PROPOSTA:** usar os mesmos avisos lá, sem o nome do cliente.
- O botão se chama "Reativar" na Área da Upp, para não confundir com "Restaurar versão" (**PROPOSTA**). Na tela do cliente ele se chama "Restaurar".

**Publicado sem endereço do webhook.** O aviso atual manda ir à lista de agentes, o que não serve para a Upp. **PROPOSTA:** para `MASTER`, "Gere o endereço na aba Webhooks desta empresa."; para `UPP`, "Peça a um administrador da Upp para gerar o endereço na aba Webhooks."

**Reaproveitar o editor e as telas de bases, sem copiar.** São as mesmas telas com um ambiente em volta: a empresa, os endereços e as ações permitidas.

- `agentesApi`, `basesApi`, `testeApi`, `habilidadesApi`, `catalogoCrmApi` e o "Testar base" ganham a versão com `tenantId`, como `dadosEmpresaApi(tenantId)` já faz (`WEB/_api/empresas.ts:117`).
- Onde as telas usam `sessao.conta.id` ou `sessao.conta.nome` como empresa, passam a usar o ambiente. Sem isso, a Upp veria o nome da conta Upp e dados guardados de outra empresa.
- `nomesHabilidades.ts` já trata a sessão da Upp de outro jeito; aqui passa a usar a lista da empresa aberta.
- Os links para `/bases`, `/empresa` e `/agentes` passam a apontar para os endereços da Upp. O caminho do card para a base (`?agente=...&card=...`) e de volta continua funcionando.
- Funcionam no modo Upp: criar base e adicionar resposta pelos cards, "Gerenciar bases", duplicar e arquivar. Some só o guia do cliente.
- A tela da base usa a consulta repetida da seção 8.3 no lugar do tempo real.

**Mudança prevista em `painel/web/e2e/rotas-cortadas.spec.ts`**

- Tirar `/upp/empresas/${COMPANY.alfa}/agentes` de `CORTADAS_UPP`. Os outros quatro endereços ficam.
- Tirar `|\/empresas\/[^/]+\/agentes` de `PADRAO_CORTADO`, senão os links da aba nova reprovam o teste.
- Incluir em `CORTADAS_UPP` o endereço `/upp/empresas/${COMPANY.alfa}/agentes/${AGENTE_QUALQUER}/conversas`: a tela volta, as Conversas não.
- Incluir as telas novas, de agentes e de bases, em `TELAS.upp`, na varredura de links. Os endereços de bases da Upp nunca estiveram na lista de cortados.
- Atualizar `docs/fundacao.md`, que lista a tela de agentes como cortada.

**Testes de tela**

- As duas contas (`MASTER` e `UPP`) fazem o caminho inteiro, da base vazia ao agente publicado.
- A faixa continua visível depois de rolar, em computador e celular.
- O cliente abre o histórico do agente e o da base e lê "Equipe Upp".
- A confirmação de arquivar muda com o agente no ar e fora do ar, e sempre traz o nome do cliente.
- O documento enviado pela Upp passa a "Pronto" sem recarregar a página.
- Conflito entre duas abas, no agente e na base, sem perder o texto digitado.
- Nenhuma chamada do modo Upp sai para `/agents`, `/knowledge-bases` ou `/tenant/...`.

## 12. Entregas (ponto 11)

Cada entrega é um PR e pode ir ao ar sozinha.

| # | Entrega | Arquivos principais | Depende de | Conflitos previstos |
|---|---|---|---|---|
| 1 | **"Equipe Upp" no lugar do nome.** Corrige o vazamento que já existe nos dados da empresa. Branch `feat/equipe-upp-autor` | `API/compartilhado/domain/` (função nova), `AG/application/services/servico-agente.ts`, `dados-empresa.use-case.ts`, repositório e serializador de `conhecimento`, `WEB/_api/bases.ts` | nada | baixo |
| 2 | **Leitura pela Upp.** Agentes (lista, detalhe, validação, consumo, versões, comparação e revisões), bases com itens e revisões, catálogo da empresa, provedores sem chave e habilidades. Branch `feat/upp-le-agentes` | controllers novos em `agentes`, `conhecimento`, `perfis`, `provedores` e `habilidades`; a conferência de empresa válida em `EmpresasApi` | 1 | #57 e #67 mexem no controller e no serializador do cliente; as rotas novas usam os mesmos |
| 3 | **Escrita nas bases.** Criar, preencher, editar, arquivar e restaurar, com a mensagem nova de conflito (8.2) | `CO/application/permissoes.ts`, `conhecimento-upp.controller.ts`, `base-para-escrita.ts` e os três casos de uso de item | 2 | nenhum PR aberto mexe em `conhecimento` |
| 4 | **Criar, duplicar, arquivar e reativar agentes** | `AG/application/permissoes.ts`, `agentes-upp.controller.ts`, `obter-agente.use-case.ts`, textos para a Upp (seção 6) | 2 | #54 mexe em criar, duplicar e obter; #55, em obter |
| 5 | **Escrita no rascunho.** Editar, vincular bases, publicar e restaurar versão | `agentes-upp.controller.ts`, `obter-agente.use-case.ts` | 4 (a trava) e **#57** | #57 mexe em publicar, restaurar, `pipes.ts` e esquemas |
| 6 | **Teste pela Upp.** Chat de teste com cota própria e "Testar base" (P11) | `teste-upp.controller.ts` e `teste-base-upp.controller.ts` (novos), `enviar-mensagem-teste.use-case.ts`, repositórios de teste, migração | 2. O cenário 17 depende do #68 | #65 (mensagem de problema no teste) e #68 |
| 7 | **Registro.** O filtro, as três rotas e o quadro na aba "Dados da empresa". Os quadros da base e do agente entram com as telas deles (8 e 10) | `auditoria/domain/auditoria.ts`, repositório da auditoria, `agentes-upp`, `conhecimento-upp` e `empresas.controller.ts`, `WEB/_componentes/dados-empresa/`, `WEB/_api/empresas.ts` | 1 e 2 | baixo |
| 8 | **Tela das bases da Upp.** Aba, lista, base, faixa, consulta repetida e registro | `WEB/(upp)/upp/empresas/[id]/bases/`, `WEB/(app)/bases/`, `WEB/_api/bases.ts`, `[id]/conteudo.tsx`, `_sessao/permissoes.ts` | 3 e 7. O "Testar base" aparece com a 6 | nenhum PR aberto mexe nas telas de bases |
| 9 | **Editor preparado para o modo Upp.** Só reorganiza, sem mudança visível para o cliente | `WEB/_api/agentes.ts`, `teste.ts` e `habilidades.ts`; `ED/conteudo.tsx`, `ED/_editor/*`, `ED/_componentes/*`, `ED/versoes/conteudo.tsx` | nada na API | **alto:** #52, #53, #54, #55, #57, #66 e #68 mexem no editor, no histórico ou em `_api` |
| 10 | **Tela dos agentes da Upp.** Aba, lista com criar, duplicar, arquivar e reativar, editor, histórico e registro | páginas em `WEB/(upp)/upp/empresas/[id]/agentes/`, `[id]/conteudo.tsx`, `_sessao/permissoes.ts`, `rotas-cortadas.spec.ts`, `docs/fundacao.md` | 4 a 9 | #59 (guias da equipe Upp) cita as telas da empresa e mexe em `rotas-cortadas.spec.ts` |
| 11 | **Avisos de edição ao mesmo tempo** (8.1) | `obter-agente.use-case.ts`, `ModalPublicar.tsx`, `ED/conteudo.tsx` | 10 e #67 | #67 |
| 12 | **Acesso de equipe (P13).** Dar e tirar em "Administradores da Upp", com nome obrigatório; o que é só do administrador fecha para a equipe (4.1). Branch `feat/acesso-equipe-upp` | migração `0018_acesso_de_equipe_upp`, `acesso` (rotas `/upp-admins/team`), controllers de `perfis`, `provedores`, `empresas`, `execucao`, `WEB/(upp)/upp/administradores/`, `_sessao/permissoes.ts` | 2 | baixo |

**Só a entrega 5 espera o #57.** Escrever nas bases (3) e criar, duplicar, arquivar e reativar agentes (4) não dependem dele.

**Ordem**

1. A 1, em cima dela a 2 e, em cima da 2, a 12. Depois, revisão, antes de qualquer escrita.
2. A 3 e a 4, em qualquer ordem: mexem em módulos diferentes. A 7 pode andar junto.
3. A 8 logo depois da 3 e da 7. Com ela, a Upp já preenche as bases dos clientes, sem esperar o editor.
4. A 5 quando o #57 entrar.
5. A 9 quando #52 a #55 e #68 estiverem na `main`; antes disso, o conflito seria refeito a cada PR. Depois, a 10 e a 11.

**Migração.** Duas entregas precisam. A 12 usa a **0018**: `upp_role_grants` passa a aceitar `UPP`. A 6 grava a marca da Upp em `test_sessions`, para a cota própria, e em `token_audits`, se a P11 for sim. A `main` está na 0012, e os números 0013 a 0017 já têm dono. Para a 6, o próximo número livre seria **0019**; conferir na hora.

**Voltar atrás.** As entregas 2 a 11 saem tirando as rotas e a tela. O que a Upp gravou continua valendo: versões, bases e agentes são os mesmos do cliente. Na 1, o que foi gravado como "Equipe Upp" fica assim; o nome segue no registro. A migração da 6 só acrescenta colunas e pode ficar. **Na 12, antes de voltar a API para uma versão anterior, tire todos os acessos de equipe:** a versão anterior não lê o papel e trataria a equipe como administradora.

## 13. Perguntas ao João e respostas (21/12)

| # | Pergunta | Resposta do João |
|---|---|---|
| P1 | A Upp também pode criar, duplicar, arquivar e reativar agentes do cliente? | **Sim** |
| P2 | A Upp pode criar e preencher a base do cliente? Sem isso, um card obrigatório vazio impede a Upp de publicar | **Sim:** cria, preenche, edita e arquiva. Para isso, vê o conteúdo das bases |
| P3 | No teste, a Upp pode ver os trechos da base que o agente usou? | **Sim** |
| P4 | Podemos trocar por "Equipe Upp" os nomes de pessoas da Upp já gravados nos dados da empresa? | **Não precisa.** No servidor, nenhum dado de empresa foi gravado pela Upp |
| P5 | O registro com o nome da pessoa é apagado depois de 365 dias. Isso basta? | **Sim** |
| P6 | Registrar também quando a Upp só abre o agente, sem mudar nada? | **Não** |
| P7 | Se o rascunho tem alterações do cliente ainda não publicadas, a Upp pode publicar tudo junto? | **Sim, com aviso** |
| P8 | Ao testar o Gestor de Relatórios, a Upp pode ver os números reais do cliente? | **Sim** |
| P9 | O teste da Upp gasta a cota diária do cliente? | **Não.** Cota própria, de 200 mensagens por dia por empresa |
| P13 | Quem vai cuidar dos agentes vira administrador, ou criamos o acesso de equipe? | **Sim, criar o acesso de equipe**, separado do administrador (21/12, 18h58). Entrega 12 |
| P10 | Os textos marcados PROPOSTA estão aprovados? | **Ainda não.** Continuam PROPOSTA; o João aprova quando vir a tela |

**PENDENTE**

| # | Pergunta para o João | Sugestão | O que espera a resposta |
|---|---|---|---|
| P10 | Aprovação dos textos | com a tela pronta | nada: as entregas seguem com PROPOSTA |
| P11 (nova) | O "Testar base" tem outra cota: 100 perguntas por dia por empresa. A Upp também tem cota própria aqui? | Sim, 100 por dia por empresa, pelo mesmo motivo da P9 | só o "Testar base" da entrega 6 |
| P12 (nova) | Imagem e PDF escaneado só são lidos com a chave OpenAI da própria empresa, e no servidor nenhuma tem. Hoje esses arquivos dão erro para o cliente, e darão para a Upp. A Upp paga essa leitura com a chave dela? | Sim. O consumo de cada leitura já é registrado por empresa | nada: sem resposta, continua dando erro |
| P14 (nova) | A equipe pode ver a lista de provedores e modelos de IA de uma empresa, sem a chave? Sem ela, não dá para trocar o modelo de IA do agente | Sim, só para escolher, quando a escrita no agente for feita (entrega 5) | nada agora: fica fechado |
| P15 (nova) | A equipe pode abrir a tela de Perfis só para ler? | Não. Para criar um agente bastam os modelos liberados para a empresa | nada: fica fechado |
| P16 (nova) | A equipe pode mudar o nome interno de uma empresa e os dados da própria conta Upp? | Não | nada: fica fechado |
| P17 (nova) | A equipe pode ver a saúde do motor? | Não | nada: fica fechado |
