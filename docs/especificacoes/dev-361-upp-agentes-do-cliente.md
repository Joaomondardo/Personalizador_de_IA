# DEV-361: A equipe Upp trabalha no agente do cliente

> Especificação. Só documentação, nenhum código. Conferida na `main` em `2d1e320` (21/12/2026). Os PRs #57, #67 e #68 ainda estão abertos; o que depende deles está marcado.
> Textos novos de tela e de erro: **PROPOSTA**, até o João ver a tela (P10). As perguntas ao João e as respostas dele, de 21/12, estão na seção 13.
> Caminhos curtos: `API` = `painel/api/src`, `AG` = `API/modulos/agentes`, `WEB` = `painel/web/src/app`, `ED` = `WEB/(app)/agentes/[id]`.

## 1. Objetivo e decisões

A equipe Upp abre o agente de um cliente e faz o processo inteiro: vê, edita o rascunho, vincula bases, testa, publica, compara e restaura.

| Decisão | Fonte |
|---|---|
| Podem todos da equipe Upp com acesso: `MASTER` e `UPP` | João, 21/12 |
| O cliente vê só "Equipe Upp". O nome da pessoa aparece só no registro que a Upp vê | João, 21/12 |
| Publicar sem testar é permitido, com aviso recomendando o teste, também depois de restaurar (P14) | `docs/plano-v2-joao.md:30` |
| Respostas às perguntas P1 a P10 deste documento | João, 21/12 (seção 13) |

**Fora desta entrega:** conversas, contatos, mensagens, token do Uppchannel, chaves de IA e a edição do conteúdo das bases (P2). Criar, duplicar, arquivar e reativar agentes também ficam fora por agora (P1).

## 2. Como está hoje

| O que | Onde |
|---|---|
| Rotas de agente fechadas à Upp | `AG/presentation/controllers/agentes.controller.ts`: `@SomenteCliente()` e `ESCRITA = ['CLIENTE_GESTOR']` (l.32) |
| Segunda trava, no caso de uso | `AG/application/permissoes.ts:6`: `exigirEscrita` só aceita gestor do cliente |
| O detalhe do agente diz que a Upp não edita | `AG/application/use-cases/obter-agente.use-case.ts:120`: `permissoes` só olha `ehPapelGestor` |
| Chat de teste fechado à Upp | `API/modulos/teste/presentation/controllers/teste.controller.ts`: `@SomenteCliente()` e `CLIENTE_GESTOR` |
| Tela da Upp | `/upp/empresas/[id]/agentes` não veio para a v2. Na v1 ela era de Conversas (`docs/fundacao.md`, seção 4.1) |
| Modelo a copiar | `API/modulos/empresas/presentation/controllers/empresas.controller.ts:148-205`: `/tenants/:id/empresa` com `@Papeis('MASTER', 'UPP')` e o mesmo caso de uso do cliente |

O que já ajuda: os casos de uso recebem o papel do contexto, e `ctx.paraTenant(id)` (`API/compartilhado/domain/contexto-acesso.ts:76`) troca a empresa e fecha o escopo nela, mantendo a pessoa e o papel.

## 3. Rotas (pontos 1 e 2)

Controller novo, `AG/presentation/controllers/agentes-upp.controller.ts`, com `@Controller('tenants/:id/agents')` e `@Papeis('MASTER', 'UPP')`. **`@SomenteCliente` não muda em nenhum controller.**

| Rota nova | Caso de uso (o mesmo do cliente) |
|---|---|
| `GET /tenants/:id/agents` | `ListarAgentesUseCase` |
| `GET .../:agentId` | `ObterAgenteUseCase` |
| `PATCH .../:agentId/draft` | `AlterarRascunhoUseCase` |
| `PUT .../:agentId/knowledge` | `AlterarConhecimentoUseCase` |
| `GET .../:agentId/validation` | `ObterValidacaoUseCase` |
| `POST .../:agentId/token-estimate` | `EstimarConsumoUseCase` |
| `POST .../:agentId/publish` | `PublicarAgenteUseCase` |
| `GET .../:agentId/versions`, `/versions/compare`, `/versions/:n` | `ConsultarVersoesUseCase` (`compare` declarado antes de `:n`) |
| `POST .../:agentId/versions/:n/restore` | `RestaurarVersaoUseCase` |
| `GET .../:agentId/draft-revisions` | `ConsultarVersoesUseCase.revisoesDoRascunho` |
| `GET .../:agentId/test`, `POST .../test/messages`, `POST .../test/restart` | `TesteApi`, em `teste-upp.controller.ts`, no módulo `teste` |
| `GET .../:agentId/registro` | novo, seção 7.3 |

Rotas de apoio que o editor usa e que hoje são só do cliente:

| Rota nova | Devolve |
|---|---|
| `GET /tenants/:id/knowledge-bases` | a lista de `ListarBasesUseCase`: nome, descrição, tipo, contagens e revisão. Nenhum item e nenhum conteúdo |
| `GET /tenants/:id/providers/disponiveis` | provedores e modelos para escolher, sem chave |
| `GET /tenants/:id/skills` | habilidades da empresa, só leitura |

Uma rota nova para os dados da empresa: `GET /tenants/:id/empresa/registro` (seção 7.3).

Já existem e servem como estão: `/tenants/:id/channel/...` (equipes, atendentes, etiquetas e painéis de CRM) e `/tenants/:id/empresa` (etapa "Sobre a empresa").

**Regras das rotas novas**

1. **Troca de empresa obrigatória.** Toda rota chama o caso de uso com `ctx.paraTenant(id)`. Sem isso, `escopoDaEmpresa` usaria a própria conta Upp. Nas rotas de apoio o risco é maior: em escopo global, o banco devolve dados de todas as empresas.
2. **Empresa válida.** Antes do caso de uso, um serviço único confere se a empresa existe e se não é a conta Upp. Se falhar, 404 "Empresa não encontrada.". Sem isso, uma empresa inexistente devolveria uma lista vazia, como se só não tivesse agentes.
3. **Agente de outra empresa:** 404 `AGENTE_NAO_ENCONTRADO`, como já é.
4. **Colisão de nomes.** `/tenants/:id/agents/:agentId/webhook` já existe e é só do `MASTER` (`webhooks-agente.controller.ts`). O controller novo não declara essa rota.

**Segunda trava.** Não ampliar `exigirEscrita`: ela também protege criar, duplicar e arquivar. Criar `exigirEdicao(ctx)` em `permissoes.ts`, que aceita:

- o gestor do cliente, como hoje;
- `MASTER` e `UPP`, **somente** se o contexto já estiver fechado numa empresa (`!ctx.ehGlobal`). Isso pega o esquecimento da regra 1.

Ela entra em quatro casos de uso: alterar rascunho, alterar conhecimento, publicar e restaurar versão. Os outros continuam com `exigirEscrita`.

`ObterAgenteUseCase.permissoes` passa a devolver `editar` e `publicar` verdadeiros para a Upp quando o agente não está arquivado; `arquivar` e `restaurar` (reativar) seguem falsos para ela.

## 4. O que continua fechado (ponto 3)

| Fechado | Como fica garantido |
|---|---|
| Conversas, contatos e mensagens reais | Nenhuma rota nova lê essas tabelas |
| Teste feito pelo cliente | A sessão de teste é por empresa, agente **e pessoa** (`enviar-mensagem-teste.use-case.ts`). A Upp não vê a conversa de teste do cliente, nem o contrário |
| Token do Uppchannel | A tela da empresa mostra só se está configurado |
| Chaves de IA | A lista de provedores não traz a chave nem o final dela |
| Endereço do webhook | Vale como credencial. Segue só com `MASTER`, na aba atual |
| Conteúdo das bases | A Upp vincula pelo nome; não abre itens. Única exceção: no teste, os trechos usados naquela resposta (P3). São os que a busca entregou ao agente, e é o que o código já devolve à Upp |

A Upp verá os telefones que o cliente escreveu em campos do agente, como "quem pode" no Gestor de Relatórios (#68). São configuração do agente, não contatos de conversa.

## 5. Campos (ponto 4)

Vale a `PoliticaCampos` (`API/modulos/perfis/domain/services/politica-campos.ts`), que já trata `MASTER` e `UPP` da mesma forma:

- veem e editam todos os campos, inclusive os ocultos ao cliente e os de `CAMPOS_SO_DA_UPP`;
- **não** escapam dos limites de tamanho e de valor;
- podem escolher um modelo que não foi marcado para oferta ao cliente (`alterar-rascunho.use-case.ts` só confere isso para o cliente);
- veem o prompt compilado e o manifesto da versão, que o cliente não recebe.

**Efeitos a prever**

- Campo oculto alterado pela Upp não aparece para o cliente na comparação. A tela da Upp marca esses campos com "O cliente não vê este campo" (**PROPOSTA**), para a pessoa saber que precisa contar isso na nota.
- Ao **restaurar**, o cliente recupera só o que o perfil deixa editar. A Upp recupera a versão inteira, inclusive os campos ocultos (`restaurar-versao.use-case.ts:68`). A confirmação da Upp precisa dizer isso.

## 6. As mesmas travas (ponto 5)

| Trava | Para a Upp |
|---|---|
| Pendências | As mesmas: `PUBLICACAO_BLOQUEADA`. A Upp vê o texto completo, sem a máscara dos campos ocultos |
| Acesso da empresa desligado | Continua impedindo publicar. O texto atual fala com o cliente ("Fale com a Upp"). Para a Upp, **PROPOSTA**: "O acesso desta empresa está desligado. Um administrador da Upp precisa liberar na aba Acesso." |
| `revisaoBase` (#57) | **Obrigatória nas quatro escritas** da Upp: rascunho, bases, publicar e restaurar. Sem ela: 400 `REVISAO_OBRIGATORIA`. Desatualizada: 409 `RASCUNHO_DESATUALIZADO` |
| Teste (P14) | Publica sem testar, com o mesmo aviso, também após restaurar |
| Nada novo para publicar | 409 `SEM_ALTERACOES`, igual |

A API já exige `revisaoBase` no rascunho e nas bases (com o código genérico `DADOS_INVALIDOS`); o #57 faz o mesmo em publicar e restaurar, com código próprio. As rotas da Upp usam os mesmos esquemas e a conferência do #57 (`PipeComRevisao`) nas quatro, então a escrita da Upp (entrega 3) só entra depois do #57.

**Limite conhecido:** se faltar conteúdo em um card obrigatório da base, a Upp não consegue resolver, porque não edita bases. Só o cliente resolve, e a Upp precisa avisá-lo. Fica assim por agora (P2).

## 7. Registro e nome da pessoa (ponto 6)

### 7.1 Onde o nome sairia para o cliente

As tabelas guardam o nome de quem gravou, e a API o devolve. Sem mudança, o cliente leria o nome da pessoa da Upp em:

| Lugar | Origem |
|---|---|
| Lista, detalhe e comparação de versões | `consultar-versoes.use-case.ts:61`, `:73` e `:87`. No #67, a comparação continua levando `autorNome` |
| Revisões do rascunho | `serializarRevisaoRascunho` |
| Detalhe do agente, "versão publicada" | `obter-agente.use-case.ts:100` |
| Resposta de publicar | `publicar-agente.use-case.ts:147` |
| Revisões de base (nome **e id**) | `API/modulos/conhecimento/presentation/schemas/serializadores.ts:52`. A Upp não grava bases nesta entrega |
| **Dados da empresa: já acontece hoje** | `dados-empresa.use-case.ts`: `atualizadoPorNome`, `autorNome` nas versões, no detalhe e na comparação. A Upp já edita e publica por `/tenants/:id/empresa` |

Avisos: os três eventos em tempo real (`item.status`, `teste.respondido`, `agente.alerta_base`) não levam nome. As mensagens de conflito dizem "outra pessoa". Continuam assim.

### 7.2 Solução: não gravar o nome onde o cliente lê

Quando quem grava é da Upp, o campo `autor_nome` recebe o texto fixo **"Equipe Upp"**. O nome verdadeiro vai só para `audit_logs`, que já grava pessoa, papel, empresa, tipo e hora na mesma transação.

- Um ponto só decide: `nomeParaOCliente(ctx)`, em `API/compartilhado/domain/`. Usam essa função `ServicoAgente.autor`, `DadosEmpresaUseCase` (autor da versão e `atualizadoPorNome`) e o autor da revisão de base, por segurança.
- `autor_id` continua com o id da pessoa, para a ligação com o registro. **Nenhuma resposta ao cliente leva esse id.** A resposta de revisão de base passa a devolver só o nome.
- No histórico de versões, a Upp também lê "Equipe Upp"; o nome ela vê no quadro "Registro" (7.3).
- Não precisa de migração para o que for gravado daqui em diante.

Por que não esconder só na hora de ler: seriam muitos pontos de saída, e o próximo que alguém criar vazaria o nome. Gravando "Equipe Upp", não há o que vazar.

**Custo desta escolha:** `audit_logs` é apagado depois de 365 dias (`API/modulos/retencao/domain/prazos.ts`). Depois disso, nem a Upp sabe quem publicou uma versão antiga. O João aceitou esse prazo (P5).

**Nomes já gravados: não há o que corrigir (P4).** Conferido no servidor em 21/12: nenhum dado de empresa foi gravado pela Upp. **Cuidado até a entrega 1 ir ao ar:** se alguém da Upp editar ou publicar os dados de uma empresa antes disso, o nome fica gravado e o cliente passa a ler. Em `empresa_versoes` ele não sai mais, porque um gatilho no banco recusa alteração.

**Nota de publicação.** É texto livre e o cliente lê. A tela avisa (**PROPOSTA**): "O cliente lê esta nota. Não escreva nomes da equipe."

### 7.3 Onde a Upp vê o nome

Em dois quadros "Registro", os dois só na Área da Upp. Nenhum reabre `/upp/auditoria`.

| Quadro | Onde fica | Rota |
|---|---|---|
| Do agente | tela do agente | `GET /tenants/:id/agents/:agentId/registro` |
| Dos dados da empresa | aba "Dados da empresa", que já existe. É o que o cliente vê como "Sobre a empresa" | `GET /tenants/:id/empresa/registro` |

O segundo existe porque, nos dados da empresa, o nome também vira "Equipe Upp" (7.2). Sem ele, a Upp não teria onde ver quem mudou.

As duas rotas são de `MASTER` e `UPP`, paginadas por cursor, com o mais recente primeiro. Cada linha devolve:

| Campo | Exemplo |
|---|---|
| quando | 21/12/2026 16:48 |
| pessoa | nome gravado no registro |
| de onde | "Equipe Upp" ou "Cliente" |
| ação | "Publicou a versão 4" |

- A leitura usa `ListarAuditoriaUseCase`, que já existe e recusa quem não é da Upp. O filtro ganha `entidade`, `entidadeId` e uma lista exata de tipos: hoje ele aceita um tipo só, pelo começo do nome.
- **São as únicas rotas novas que leem em escopo global**, porque o banco só libera `audit_logs` nesse escopo. O filtro por empresa e por agente é montado no servidor, com os ids da URL já conferidos (empresa válida e agente daquela empresa). Nunca vem da consulta do usuário.
- **No quadro da empresa entram só os quatro tipos da segunda tabela abaixo.** A mesma entidade (`tenant`) guarda também entradas, saídas, liberação de acesso e troca de token, que não aparecem.
- O campo `mudancas` não sai inteiro; saem só os números de versão e de revisão e os nomes dos campos alterados, nunca o conteúdo.

**O que é gravado no agente**

| Ação | Tipo | Situação |
|---|---|---|
| Editar o rascunho | `agente.rascunho_alterado` | já grava (nomes dos campos, sem o conteúdo) |
| Vincular bases | `agente.conhecimento_alterado` | já grava |
| Publicar | `agente.publicado` | já grava |
| Restaurar versão | `agente.versao_restaurada` | já grava |
| Tentar rota ou campo proibido | `acesso.negado`, `agente.alteracao_negada` | já grava. Entra no quadro só o que tiver o agente como entidade |
| Testar | `teste.iniciado` | **novo**, uma linha por conversa de teste aberta pela Upp. Hoje só a falha é registrada. Sem o texto |
| Só abrir o agente | nenhum | não registra (P6) |

**O que é gravado nos dados da empresa**

| Ação | Tipo | Situação |
|---|---|---|
| Editar o rascunho | `tenant.dados_alterados` | já grava (nomes dos campos, sem o conteúdo) |
| Publicar | `empresa.publicada` | já grava |
| Restaurar versão | `empresa.versao_restaurada` | já grava |
| Descartar o rascunho | `empresa.rascunho_descartado` | já grava |

O tipo `tenant.dados_alterados` também vem de `/tenants/:id/dados` (nome interno, produtos e serviços). Essas linhas entram no mesmo quadro.

O salvamento automático gera uma linha por gravação. A tela junta as edições seguidas da mesma pessoa em uma linha: "Editou o rascunho (12 alterações)" (**PROPOSTA**).

**Cuidado com o nome vazio.** A entrada da Upp exige o id da pessoa, mas não o nome. Sem nome no link, o registro guarda "Conta" mais o nome da conta. Nesse caso os dois quadros mostram "Pessoa sem nome" e os primeiros caracteres do id (**PROPOSTA**), para separar uma pessoa da outra. Convém confirmar que os links da Upp sempre levam o nome.

## 8. Cliente e Upp editando ao mesmo tempo (ponto 7)

O rascunho é **um só**, dividido entre cliente e Upp. O que já protege:

- toda escrita trava a linha do agente no banco;
- toda escrita diz a revisão que a tela mostra. Quem chega depois recebe 409, nada é sobrescrito e a tela pede para atualizar;
- o conflito vale para o rascunho inteiro, mesmo que cada um mexa em um campo diferente;
- publicar também para se o rascunho mudar durante a conferência (`RASCUNHO_ALTERADO`).

O texto atual ("alterado por outra pessoa") serve aos dois lados e não revela quem foi.

**Risco que a trava não cobre:** a Upp abre o agente, vê o rascunho atual e publica. Se o cliente deixou uma alteração pela metade, ela vai ao ar junto. O contrário também vale. **PROPOSTA:**

1. No topo do editor, para os dois lados: "Última alteração: Equipe Upp, hoje às 16:48" ou "Última alteração: Cliente, hoje às 16:48". O dado vem da última revisão do rascunho, como `EQUIPE_UPP` ou `CLIENTE`, sem nome.
2. Na confirmação de publicar da Upp, se há alterações do cliente ainda não publicadas: "Este rascunho tem alterações feitas pelo cliente que ainda não foram publicadas. Ao publicar, elas também vão ao ar." Com o atalho para ver o que mudou (depende do comparador, #67).

É só aviso: não impede a publicação (P7). Não há aviso ao vivo de "o cliente está editando agora", e a conta Upp não recebe os eventos em tempo real da empresa. Fica fora: o 409 já evita a perda.

## 9. Isolamento e testes (ponto 8)

O isolamento tem três camadas: a guarda de sessão, a trava do caso de uso e o RLS com escopo `tenant`. Nenhuma política do banco muda.

**Testes de API, com banco real**

| # | Cenário | Esperado |
|---|---|---|
| 1 | Empresas A e B. Upp chama a rota de A com um agente de B, em **todas** as rotas novas | 404, nada gravado |
| 2 | Upp lista os agentes, as bases e os provedores de A | nada de B aparece |
| 3 | Upp vincula ao agente de A uma base de B | recusado |
| 4 | `UPP_SEM_ACESSO` em todas as rotas novas | 403 e `acesso.negado` |
| 5 | Gestor e leitor de A em `/tenants/A/agents...` e em `/tenants/B/agents...` | 403 nos dois casos |
| 6 | `MASTER` e `UPP` nas rotas antigas `/agents...` | 403, como hoje, com o motivo `upp_em_rota_de_cliente` na auditoria |
| 7 | Empresa inexistente e a própria conta Upp no `:id` | 404 |
| 8 | Caso de uso chamado com o contexto da Upp sem `paraTenant` | recusado por `exigirEdicao` |
| 9 | Upp edita, publica e restaura o agente e os dados da empresa, e descarta o rascunho da empresa; depois o gestor e o leitor leem **todas** as respostas da tabela 7.1 | só "Equipe Upp". O nome e o id da pessoa não aparecem em nenhum lugar do JSON |
| 10 | Upp lê o registro do agente de A | pessoa, ação e hora de A; nada de B nem de outro agente |
| 11 | Cliente e Upp com a mesma `revisaoBase` | o primeiro grava, o segundo recebe 409 |
| 12 | Upp sem `revisaoBase` nas quatro escritas | 400 |
| 13 | Upp altera campo oculto; cliente lê o agente e compara | o campo não aparece |
| 14 | Upp testa; cliente abre o teste dele | conversas separadas. A Upp recebe só os trechos usados na resposta; o cliente não recebe trecho |
| 15 | Upp lê o registro dos dados da empresa A | os quatro tipos da seção 7.3, com pessoa e hora. Nada de B, nem entradas, liberação de acesso ou token |
| 16 | Upp gasta as 200 mensagens dela na empresa A | o cliente de A continua testando, e a Upp continua testando em B. O contrário também vale |
| 17 | Upp testa o Gestor de Relatórios de A (#68) | vê os números de A, nada de B |

Os cenários 4 a 6 já são percorridos, em parte, pelas varreduras `rotas-por-papel.integracao.spec.ts` e `rotas-sessao-restrita.integracao.spec.ts`, que descobrem as rotas sozinhas.

**O que a Upp vê ao testar o Gestor de Relatórios (#68).** No teste, essa habilidade lê números **de verdade** da empresa: conversas atendidas, transferências, conclusões, problemas, cards, tokens e os nomes dos agentes de IA. Nunca traz mensagem, nome ou telefone de contato. No modo de teste o #68 não confere o telefone de quem pergunta.

**A Upp também vê esses números (P8).** São totais, e ela precisa deles para saber se o agente funciona. Não pede código novo: o #68 já trata quem testa como usuário do painel. A entrega 4 inclui um teste com uma pessoa da Upp (cenário 17).

## 10. Qual chave paga o teste (ponto 9)

**A do provedor escolhido no agente. No servidor, hoje, é sempre a da Upp.**

- O motor usa a chave do provedor que está no rascunho (`motor/motor/application/resolucao_modelo.py`).
- A v2 tem só provedores globais, da Upp: "o provedor próprio da empresa saiu" (`docs/fundacao.md`, seção 4). **Conferido no servidor em 21/12: não há provedor próprio de empresa.** A coluna `providers.tenant_id` ainda existe; se voltar a ser usada, o teste de um agente com esse provedor gasta a chave do cliente.
- A busca na base usa a chave OpenAI da empresa, se houver; senão, a da Upp. Hoje, então, também é a da Upp.
- Quem testa não muda a chave.

**Cota de mensagens (P9).** Hoje são 200 mensagens de teste por dia **por empresa**. Se a Upp gastasse essa mesma cota, poderia deixar o cliente sem teste no dia. **Decidido:** a Upp tem cota própria, de 200 mensagens por dia por empresa, e não gasta a do cliente.

- A cota é da equipe, não de cada pessoa: quem é da Upp e testa na mesma empresa divide as 200.
- A contagem passa a separar as mensagens de sessões abertas pela Upp, o que pede uma marca em `test_sessions` (migração, seção 12).
- O limite de 2 testes ao mesmo tempo por empresa continua valendo para os dois juntos. Ele só faz esperar alguns segundos.
- O consumo entra em `token_audits` como teste da empresa, sem dizer quem testou. Fica assim nesta entrega.

## 11. Tela (ponto 10)

**Caminho:** Área da Upp > Empresas > empresa > aba **"Agentes"**, para `MASTER` e `UPP`, só em empresa cliente. A aba atual "Agentes e webhooks", só do `MASTER`, passa a se chamar "Webhooks" (**PROPOSTA**), para não haver duas abas "Agentes".

| Endereço | Tela |
|---|---|
| `/upp/empresas/[id]/agentes` | a empresa, com a aba "Agentes" aberta: lista com busca, situação, versão no ar e última alteração |
| `/upp/empresas/[id]/agentes/[agenteId]` | o editor, o teste e o quadro "Registro" |
| `/upp/empresas/[id]/agentes/[agenteId]/versoes` | histórico, comparação e restauração |

O quadro "Registro" dos dados da empresa não precisa de tela nova: entra na aba "Dados da empresa", que já existe (entrega 5).

**Aviso fixo de qual cliente está sendo editado.** Uma faixa no topo do editor e do histórico, que não some ao rolar a página nem no celular, e não pode ser fechada:

> **Você está editando um agente do cliente Alfa Gás.** O cliente vê suas alterações como "Equipe Upp". (**PROPOSTA**)

- O nome da empresa aparece também no título da aba do navegador e nas confirmações: "Publicar no cliente Alfa Gás?" e "Restaurar a versão 3 no cliente Alfa Gás?" (**PROPOSTA**).
- A faixa não depende só de cor: tem ícone e texto, e o leitor de tela a anuncia ao abrir.

**Reaproveitar o editor, sem copiar.** É o mesmo editor com um ambiente em volta: a empresa, os endereços e as ações permitidas.

- `agentesApi`, `testeApi`, `habilidadesApi`, `catalogoCrmApi` e a lista de bases ganham a versão com `tenantId`, como `dadosEmpresaApi(tenantId)` já faz (`WEB/_api/empresas.ts:117`).
- Onde o editor usa `sessao.conta.id` ou `sessao.conta.nome` como empresa, passa a usar o ambiente. Sem isso, a Upp veria o nome da conta Upp e dados guardados de outra empresa.
- `nomesHabilidades.ts` já trata a sessão da Upp de outro jeito; aqui passa a usar a lista da empresa aberta.
- No modo Upp somem os links para `/bases`, `/empresa` e `/agentes` (dão erro para a Upp), os botões de criar base e FAQ pelos cards, o guia do cliente e o menu com duplicar e arquivar.
- No card de base sem conteúdo, no modo Upp: "Só o cliente pode preencher este conteúdo." (**PROPOSTA**).

**Mudança prevista em `painel/web/e2e/rotas-cortadas.spec.ts`**

- Tirar `/upp/empresas/${COMPANY.alfa}/agentes` de `CORTADAS_UPP`. Os outros quatro endereços ficam.
- Tirar `|\/empresas\/[^/]+\/agentes` de `PADRAO_CORTADO`, senão os links da aba nova reprovam o teste.
- Incluir em `CORTADAS_UPP` o endereço `/upp/empresas/${COMPANY.alfa}/agentes/${AGENTE_QUALQUER}/conversas`: a tela volta, as Conversas não.
- Incluir a tela nova em `TELAS.upp`, na varredura de links.
- Atualizar `docs/fundacao.md`, que lista a tela como cortada.

**Testes de tela:** as duas contas (`MASTER` e `UPP`) fazem o caminho inteiro; a faixa continua visível após rolar, em computador e celular; o cliente abre o histórico e lê "Equipe Upp"; conflito entre duas abas; nenhuma chamada do modo Upp sai para `/agents`, `/knowledge-bases` ou `/tenant/...`.

## 12. Entregas (ponto 11)

Cada entrega é um PR e pode ir ao ar sozinha.

| # | Entrega | Arquivos principais | Depende de | Conflitos previstos |
|---|---|---|---|---|
| 1 | **"Equipe Upp" no lugar do nome.** Corrige o vazamento que já existe nos dados da empresa | `API/compartilhado/domain/` (função nova), `AG/application/services/servico-agente.ts`, `dados-empresa.use-case.ts`, repositório e serializador de `conhecimento`, `WEB/_api/bases.ts` | nada | baixo |
| 2 | **Leitura pela Upp.** Listar, ver, validação, consumo, versões, comparação e rotas de apoio | `agentes-upp.controller.ts` e serviço da empresa válida (novos), `agentes.module.ts`, controllers novos em `conhecimento`, `provedores` e `habilidades` | 1 | #67 muda o formato da comparação; a rota nova usa o mesmo serializador |
| 3 | **Escrita pela Upp.** Rascunho, bases, publicar e restaurar | `permissoes.ts`, os quatro casos de uso, `obter-agente.use-case.ts` | 2 e **#57** | #57 mexe em publicar, restaurar, `pipes.ts` e esquemas |
| 4 | **Teste pela Upp**, com cota própria | `teste-upp.controller.ts` (novo), `enviar-mensagem-teste.use-case.ts`, repositórios de teste, migração | 2. O cenário 17 depende do #68 | #65 (mensagem de problema no teste) |
| 5 | **Registro.** O filtro, as duas rotas e o quadro na aba "Dados da empresa". O tipo `teste.iniciado` entra na 4; o quadro do agente, na 7 | `auditoria/domain/auditoria.ts`, repositório da auditoria, `agentes-upp.controller.ts`, `empresas.controller.ts`, `WEB/_componentes/dados-empresa/`, `WEB/_api/empresas.ts` | 1 e 2 | baixo |
| 6 | **Editor preparado para o modo Upp.** Só reorganiza, sem mudança visível para o cliente | `WEB/_api/agentes.ts`, `teste.ts`, `habilidades` e `bases`; `ED/conteudo.tsx`, `ED/_editor/*`, `ED/_componentes/*`, `ED/versoes/conteudo.tsx` | nada na API | **alto:** #52, #53, #54, #55, #57, #66 e #68 mexem no editor, no histórico ou em `_api` |
| 7 | **Tela da Upp.** Aba, lista, faixa, editor, histórico e registro | páginas em `WEB/(upp)/upp/empresas/[id]/agentes/`, `[id]/conteudo.tsx`, `_sessao/permissoes.ts`, `rotas-cortadas.spec.ts`, `docs/fundacao.md` | 2 a 6 | #59 (guias da equipe Upp) cita as telas da empresa |
| 8 | **Avisos de edição ao mesmo tempo** (seção 8) | `obter-agente.use-case.ts`, `ModalPublicar.tsx`, `ED/conteudo.tsx` | 7 e #67 | #67 |

**Ordem:** a 1 e, em cima dela, a 2. A 3 depois do #57. A 6 entra quando #52 a #55 e #68 estiverem na `main`; antes disso, o conflito seria refeito a cada PR.

**Migração.** Só a entrega 4 precisa: a marca da Upp em `test_sessions`, para a cota própria. A `main` está na 0009, o #54 usa a 0010, o #55 a 0011 e o #68 a 0012. O próximo número livre seria **0013**; conferir na hora.

**Voltar atrás.** As entregas 2 a 8 saem tirando as rotas e a tela; o que a Upp publicou continua valendo como versão normal. Na 1, o que foi gravado como "Equipe Upp" fica assim; o nome segue no registro. A migração da 4 só acrescenta uma coluna e pode ficar.

## 13. Perguntas ao João e respostas (21/12)

| # | Pergunta | Resposta do João |
|---|---|---|
| P1 | A Upp também pode criar, duplicar, arquivar e reativar agentes do cliente? | **Não agora** |
| P2 | A Upp pode criar e preencher a base do cliente? Sem isso, um card obrigatório vazio impede a Upp de publicar | **Não agora** |
| P3 | No teste, a Upp pode ver os trechos da base que o agente usou? | **Sim, só os trechos usados na resposta** |
| P4 | Podemos trocar por "Equipe Upp" os nomes de pessoas da Upp já gravados nos dados da empresa? | **Não precisa.** No servidor, nenhum dado de empresa foi gravado pela Upp |
| P5 | O registro com o nome da pessoa é apagado depois de 365 dias. Isso basta? | **Sim** |
| P6 | Registrar também quando a Upp só abre o agente, sem mudar nada? | **Não** |
| P7 | Se o rascunho tem alterações do cliente ainda não publicadas, a Upp pode publicar tudo junto? | **Sim, com aviso** |
| P8 | Ao testar o Gestor de Relatórios, a Upp pode ver os números reais do cliente? | **Sim** |
| P9 | O teste da Upp gasta a cota diária do cliente? | **Não.** Cota própria, de 200 mensagens por dia por empresa |
| P10 | Os textos marcados PROPOSTA estão aprovados? | **Ainda não.** Continuam PROPOSTA; o João aprova quando vir a tela |

**PENDENTE:** só a aprovação dos textos (P10), que acontece com a tela pronta (entregas 5 e 7). Nenhuma entrega está parada por falta de resposta.
