# C2: lista de ids dos campos da configuração do agente

> **Dono:** o João (fonte: João, 18/12; respostas, seção 5.4, item 40; fecha a T2 do plano). Vale o padrão desta lista, não os ids em inglês da E1.4 do Ruda.
> Só documentação, nada implementado. Base conferida na `main` (a5d62f2). Web: na `main` depois da etapa 4 (linhas conferidas em 870dd44).
> Atualizado com as decisões do João de 18/12, rodada 5 (`docs/respostas-luciano-2026-12-17.md`, seção 5.3, itens 1 a 23), e rodada 7 (seção 5.4, itens 69 e 70: ids da etapa "Regras" e de "Quem é o agente"). A etapa de regras continua com o nome "Regras" (decisão do João, 21/12). A checagem de conflito ao publicar está em `docs/especificacoes/dev-364-checagem-conflito.md`.
> Fontes:
> - `docs/plano-v2-joao.md` ("plano"): seção 1 (registro único de partes), seção 3 (C2) e seção 6 (T2);
> - `docs/contratos/contratos-joao-com-outras-tasks.md` ("contratos"), seção 1;
> - `docs/especificacoes/*.md`.
>
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não foi possível confirmar está marcado **PENDENTE**.

---

## 1. O que já existe na base

### 1.1 As listas de ids

Um id é `seção.nome`, com dois níveis. Hoje há **24 folhas de permissão** e **1 folha derivada**, guardadas em **três cópias** que um teste mantém iguais:

| Onde | Linhas | O que é |
|---|---|---|
| `painel/api/src/modulos/perfis/domain/campos.ts` | `DEFINICAO_CAMPOS` 33-58 | as 24 folhas com o tipo de cada uma (`DefCampo`, l.8-25) |
| idem | `CAMPOS_PERMISSAO` 62 | a mesma lista, derivada das chaves de `DEFINICAO_CAMPOS` |
| idem | `CAMPOS_DE_CONFIG` 65 | as 23 sem `conhecimento.bases`, cujos vínculos ficam fora da config |
| idem | `CAMPOS_DERIVADOS` 76 | `habilidades.acoes`, que segue o nível de `habilidades.ativas` e não tem permissão própria |
| idem | `CAMPOS_COM_LIMITE` 90-92, `CAMPOS_LISTA` 95, `TETO_TEXTO_LONGO` 114 | campos com limite de caracteres e listas |
| `painel/api/src/modulos/agentes/domain/config-agente.ts` | `CAMPOS_PERMISSAO` 68-93 | **cópia** das 24 folhas, porque um módulo não importa o outro (comentário em `campos.ts:4-6`) |
| idem | `CAMPOS_COM_LIMITE` 98-107 | cópia dos campos com limite |
| idem | `ConfigAgente` 22-62 | o formato do JSON do rascunho, da versão e dos padrões do perfil |
| `painel/api/scripts/lib/seed-dados.mjs` | `CAMPOS_PERMISSAO` 130-142 | **cópia** usada pelos perfis de exemplo (`permissoes`, l.144) |
| `painel/api/src/modulos/perfis/tests/campos.spec.ts` | 22-25 e 28-34 | confere que as cópias têm as mesmas 24 folhas e os mesmos limites |
| `painel/web/.../_editor/vocabulario.ts` | `ROTULO_CAMPO` 6-32 | rótulo de cada id na tela; tem as 24 mais `habilidades.acoes` |

`campos.spec.ts:22-25` compara o `CAMPOS_PERMISSAO` de `campos.ts` com o do seed, e o nome do teste diz "e, portanto, de agentes/domain". Não foi encontrado teste que compare diretamente com a cópia de `config-agente.ts`.

### 1.2 Onde mais um id é usado

| Uso | Arquivo e linha | Como |
|---|---|---|
| Permissão por perfil (oculto, leitura, edição) | `perfis/domain/services/politica-campos.ts`: `nivelDoCampo` 40, `nivelEfetivoCampo` 51, `projetarParaPapel` 69-83, `projetarConfig` 130-136, `validarPatch` 213, `aplicarPatch` 279 | lê `perfil.permissoes[id]` e percorre `CAMPOS_PERMISSAO` |
| Valor de cada campo | `perfis/domain/services/valor-campo.ts`: `limiteDoCampo` 28, `validarValorCampo` 43-48, `validarConfigAcoes` 120 | valida pelo tipo de `DEFINICAO_CAMPOS` |
| Padrões do perfil | `perfis/domain/services/definicao-perfil.ts`: 47, 66, 111 | copia só as folhas conhecidas |
| Tela de perfis | `perfis/domain/services/visao-perfil.ts`: 70-72 | devolve a lista de campos, tipos, limites e listas |
| Validação de publicação | `agentes/domain/services/validacao-publicacao.ts`: `etapaDoCampo` 90-114; pendências 128-166 | a pendência leva o id em `campo`. A etapa sai da seção do id: seção desconhecida cai em `ia` (l.111-112) |
| Pendências de opção | `agentes/application/services/avaliador-agente.ts`: 93-155 | `ia.provedorId`, `ia.modelo`, `ia.esforco`, `formatacao.modelo`, `habilidades.ativas`, `conhecimento.bases` |
| Histórico | `agentes/domain/services/comparar-configs.ts`: `ler` 13-17, laço sobre `CAMPOS_PERMISSAO` 25, casos de `memoria.modo` 30 e `conhecimento.bases` 34 | compara campo a campo pelo id |
| Restaurar | `agentes/application/use-cases/restaurar-versao.use-case.ts`: 18, 80 | `camposNaoRestaurados` por id |
| Listagem de agentes | `agentes/application/use-cases/listar-agentes.use-case.ts`: 30, 32 | visibilidade de `tom.preset` e `objetivo.descricao` |
| Estimativa de consumo | `agentes/domain/services/estimativa-consumo.ts`: 99-105 | textos contados por id |
| Exportação para outros módulos | `agentes/application/api/agentes.api.ts`: 35 | `CAMPOS_PERMISSAO` e `CAMPOS_COM_LIMITE` |

**O compilador de instruções não usa ids.** `prompt-compiler.ts` lê a config pelos caminhos do objeto (`config.tom.preset`, `config.identidade.nome`...). O motor também não usa ids: recebe só o manifesto e as instruções.

### 1.3 Existe algo como o `partes.ts`?

**Não. O registro único de partes é novo** (plano, seção 1: "PROPOSTA PARA O TIME"). O que mais se parece com ele hoje:

- `ETAPAS` e `EtapaId` em `validacao-publicacao.ts:12-24`, com as etapas `identidade`, `tom`, `comportamento`, `regras`, `conhecimento`, `respostas`, `habilidades`, `ia` e `revisao`;
- `etapaDoCampo` (l.90-114), que liga o id à etapa pela seção;
- `ETAPAS` do web (`vocabulario.ts:193`, na `main`).

Não existe uma lista que diga, para cada id, a parte, o rótulo e o resumo juntos.

---

## 2. Lista proposta

Colunas:
- **Situação:**
  - **existe**: continua como está;
  - **sai**: deixa de existir;
  - **novo**: ainda não existe na base;
  - **PENDENTE**: o futuro ou o dono não estão confirmados.
- **Parte:** a etapa de hoje (`etapaDoCampo`) ou a proposta. O agrupamento final depende da decisão 8.
- **Obrigatório:** obrigatório para publicar. "condicional" quando só bloqueia em certos casos.
- **E1:** mapa de campos do agente do catálogo (C1; hoje, `permissoes` do perfil). O departamento não é fixo no catálogo (João, 18/12; seção 5.3, item 22). **E5:** pendências e teste. **E6:** histórico e resumo por parte.

### 2.1 Configuração do agente

| Id | Parte | Tipo | Obrigatório | Task dona | E1 | E5 | E6 | Situação | De onde vem |
|---|---|---|---|---|---|---|---|---|---|
| `identidade.nome` | identidade | texto | sim (`NOME_OBRIGATORIO`, `validacao-publicacao.ts:128`) | E4.2 (João) | sim | sim | sim | existe | base |
| `identidade.assinar` | identidade | booleano | não | E4.2 (João) | sim | sim (`NOME_INVALIDO_PARA_ASSINAR`, l.129-131) | sim | existe | base |
| `identidade.saudacao` | identidade | texto com `{{nome}}` e `{{empresa}}`, até 150 caracteres, limite fixo para todos os agentes (não vem do perfil, fora de `CAMPOS_COM_LIMITE`), contado no texto como escrito: `{{nome}}` conta 8 (João, 18/12; 150 desde 21/12, 20h35 (João), antes 119) | sim (`SAUDACAO_OBRIGATORIA`; a pendência é a SAU-3) | E4.3 (João) | sim | sim | sim | **entrou** (SAU-2, na `main`) | especificação (`dev-364-saudacao-e-pesquisa.md`) |
| `identidade.encerramento` | identidade | texto com `{{nome}}` e `{{empresa}}`, até 150 caracteres, com o mesmo limite fixo (João, 18/12; 150 desde 21/12, 20h35 (João), antes 119) | **não**: opcional (João, 18/12, rodada 6; `ENCERRAMENTO_OBRIGATORIO` saiu) | E4.3 (João) | sim | sim | sim | **entrou** (SAU-2, na `main`) | especificação (idem) |
| `tom.preset` | tom | enum de 6 tons | não (sempre tem valor; padrão `proximo`, `config-padrao.ts:10`) | E2.1 (João) | sim | não | sim | existe | base |
| `tom.exemplo` | tom | texto | não | E2.1 (João) | sim | não | sim | **saiu** (TOM-2, na `main`; enviado à API, 400) | especificação (`dev-362-tom.md`) |
| `tom.formato` | tom | enum (`curta`, `longa`, `automatico`) | não | E2.1 (João) | sim | não | sim | **saiu** (P2, João, 18/12; TOM-2, na `main`; enviado à API, 400) | base |
| `tom.notas` | tom | texto | não | E2.1 (João) | sim | não | sim | **saiu** (P2, João, 18/12; TOM-2, na `main`; enviado à API, 400) | base |
| `objetivo.id` | `quem` (etapa "Quem é o agente", a primeira do editor) | identificador de um objetivo do agente do catálogo | quando o catálogo marcar como obrigatório; a pendência vem da regra geral da E1.4. Objetivo retirado do catálogo bloqueia a publicação até escolher outro | E4.1 (João) | sim (o catálogo marca o obrigatório) | sim | sim | **novo** (item 70, João, 18/12) | especificação (`dev-364-quem-e-o-agente.md`) |
| `objetivo.descricao` | `quem` | texto curto, até 300, limite fixo para todos | não | E4.1 (João) | sim | sim | sim | **muda**: vira o texto curto ao lado do objetivo escolhido; com catálogo sem objetivos, é o único campo da etapa (item 70, João, 18/12) | base e especificação |
| `comportamento.descricao` | comportamento | texto | não | E4.1 (João) | sim | não | sim | **sai** (P17 aprovada, João, 18/12: "O campo 'Comportamento' de hoje some") | base |
| `horarios.faixas` | `horarios` (etapa nova, **[PROPOSTA]**) | `faixas` (tipo novo) | sim (`HORARIO_NAO_DEFINIDO`) | E4.6 e E4.7 (João) | sim | sim | sim | **novo** | especificação (`dev-364-horarios.md`) e plano C2 |
| `horarios.mensagemFora` | `horarios` (**[PROPOSTA]**) | texto | não **[PROPOSTA]** (tem texto padrão) | E4.6 (João) | sim | não | sim | **novo** | especificação e plano C2 |
| `regras.conduta` | regras | `conduta` (ids do catálogo) | não | E4.4 (João, plano C2) | sim | não | sim | existe (P9 aprovada, João, 18/12: fica na etapa "Regras", id `regras`, item 69) | base |
| `regras.cliente` | regras | lista de textos | não | E4.4 (João, plano C2) | sim | não | sim | existe (P9 aprovada pela estrutura, João, 18/12: "Outras regras" vira lista de itens curtos, na etapa "Regras"; o cliente adiciona por conta própria e o conflito é checado com IA ao publicar, decisão 9 (especificação: `dev-364-checagem-conflito.md`); se a IA apontar conflito, a publicação para e mostra o conflito, mas o gestor pode confirmar e "publicar mesmo assim"; a confirmação fica registrada na auditoria, item 34) | base |
| `regras.temasEvitar` | regras | lista de textos (mecanismo atual: 300 por item, até 50) | não. Transferência desligada com temas cadastrados gera pendência que bloqueia só a publicação | E4.4 (João) | sim (o catálogo diz se a transferência é permitida) | sim | sim | **novo** (item 69, João, 18/12; o plano chamava de `respostas.temasEvitar`). Só existe com a transferência liberada: permitida no catálogo **e** ligada pelo cliente; todos os temas vão para o destino do catálogo | especificação (`dev-364-regras.md`) |
| `regras.informacoesMencionar` | regras | lista de textos (mecanismo atual: 300 por item, até 50) | não | E4.4 (João) | sim | não | sim | **novo** (item 69, João, 18/12; o plano chamava de `respostas.informacoesMencionar`). "Sempre mencionar"; vale quando o assunto for relacionado (P8) | especificação (`dev-364-regras.md`) |
| `habilidades.ativas` | habilidades | `habilidades` | não (pendência de opção quando a habilidade não está disponível) | E4.8 (João) | sim | sim | sim | existe | base |
| `habilidades.acoes` (derivada) | habilidades | config por ação | condicional (configuração fora do formato bloqueia, l.154-157) | E4.9 (João) | segue `habilidades.ativas` | sim | **PENDENTE**: não está em `CAMPOS_PERMISSAO`, então o histórico de hoje não a compara | existe | base (`campos.ts:76`) |
| `formatacao.modelo` | respostas | identificador | sim (`FORMATACAO_MODELO_OBRIGATORIO`, `avaliador-agente.ts:118`) | **PENDENTE** (E5.4? plano C11) | sim | sim | sim | existe | base |
| `formatacao.instrucoes` | respostas | instruções | não | **PENDENTE** (E5.4?) | sim | não | sim | existe | base |
| `formatacao.limiteTokens` | respostas | limite de tokens | não | **PENDENTE** (E5.4?) | sim | não | sim | existe | base |
| `ia.provedorId` | ia | identificador | sim (`PROVEDOR_OBRIGATORIO`, l.136) | **PENDENTE** (E5.2? plano C11) | sim | sim | sim | existe | base |
| `ia.modelo` | ia | identificador | sim (`MODELO_OBRIGATORIO`, l.137) | **PENDENTE** (E5.2?) | sim | sim | sim | existe | base |
| `ia.esforco` | ia | enum | condicional (`ESFORCO_INCOMPATIVEL`, `avaliador-agente.ts:100`) | **PENDENTE** (E5.2?) | sim | sim | sim | existe | base |
| `ia.temperatura` | ia | temperatura | não | **PENDENTE** (E5.2?) | sim | não | sim | existe | base |
| `ia.instrucoes` | ia | instruções | não | **PENDENTE** (E5.2?) | sim | não | sim | existe | base |
| `ia.tetoTokens` | ia | teto de tokens | não (só aviso `TETO_TOKENS_BAIXO`, l.166) | **PENDENTE** (E5.2?) | sim | sim (aviso) | sim | existe | base |
| `ia.envio` | respostas (`etapaDoCampo`, l.92) | envio | não | **PENDENTE** | sim | não | sim | existe | base |
| `problemas.mensagem` | ia (cai no padrão de `etapaDoCampo`) | texto | não | **PENDENTE** | sim | não | sim | existe | base |
| `memoria.modo` | respostas (l.92) | enum (`sessao`, `contato`) | não | **PENDENTE** | sim | não | sim (ausente vale `sessao`, `comparar-configs.ts:30`) | existe | base |
| `conhecimento.bases` | conhecimento | bases (vínculos fora da config) | condicional (`BASE_SEM_ITEM_PRONTO`, l.141-143) | **PENDENTE** (E3?) | sim | sim | sim (só base e revisão, l.34) | existe | base |

- **"E5.2?" e "E5.4?":** o plano só liga "IA" e "formatação" a essas tasks na pergunta C11. Não há confirmação de quem é dono desses ids.
- **`regras.temasEvitar` e `regras.informacoesMencionar`:** no plano (C2) apareciam como `respostas.*`. O item 69 (João, 18/12) fixou a seção `regras`, a mesma de `regras.conduta` e `regras.cliente`, e a etapa com id `regras`, que continua com o nome "Regras" (João, 21/12).
- **Partes novas:** `horarios` e `empresa` hoje cairiam na etapa `ia`, porque `etapaDoCampo` manda seção desconhecida para lá (l.111-112). A etapa nova está no contrato C3 (contratos, seção 2).

### 2.2 Dados da empresa (fora da configuração do agente)

Estes ids **não** entram em `CAMPOS_PERMISSAO` nem na config do agente. Servem só para o histórico e o resumo da empresa (contratos, seção 1, **[PROPOSTA]**). Os nomes vêm de `EmpresaRascunho` (`dev-364-dados-empresa.md`, seção 2).

| Id | Parte | Tipo | Obrigatório | Task dona | E1 | E5 | E6 | Situação | De onde vem |
|---|---|---|---|---|---|---|---|---|---|
| `empresa.razaoSocial` | empresa | texto (2 a 120) | sim, para publicar a empresa (especificação, seção 3) | E4.12 (João) | não | não (a pendência `EMPRESA_NAO_PUBLICADA` não tem campo) | sim | **novo** | [PROPOSTA] (contratos, seção 1) |
| `empresa.nomeFantasia` | empresa | texto (2 a 120) | sim, para publicar a empresa | E4.12 (João) | não | sim, indiretamente: vale para `{{empresa}}` no teste (rascunho) | sim | **novo** | [PROPOSTA] |
| `empresa.cnpj` | empresa | 14 caracteres normalizados (numérico ou alfanumérico da Receita), verificadores conferidos (EMP-1) | a conferir (a especificação só diz o formato válido) | E4.12 (João) | não | não | sim (nunca em log) | **novo** | [PROPOSTA] |
| `empresa.setor` | empresa | texto (até 200) | não (hoje padrão vazio, `empresas.schema.ts:18`) | E4.12 (João) | não | não | sim | **novo** (hoje `Tenant.setor`) | [PROPOSTA] |
| `empresa.diferenciais` | empresa | texto (até 2000) | não (`empresas.schema.ts:20`) | E4.12 (João) | não | não | sim | **novo** (hoje `Tenant.diferenciais`) | [PROPOSTA] |
| `empresa.publicoAlvo` | empresa | texto (até 1000) | não (`empresas.schema.ts:21`) | E4.12 (João) | não | não | sim | **novo** (hoje `Tenant.publicoAlvo`) | [PROPOSTA] |

"Produtos e serviços" (`Tenant.produtos`) não recebe id aqui: o conteúdo vai para a base da empresa, no card `produtos-servicos` (C6, DEV-363).

### 2.3 Contagem

| | Quantos | Quais |
|---|---|---|
| Existem hoje | 24 | as 23 folhas de `DEFINICAO_CAMPOS` mais a derivada `habilidades.acoes` (eram 24 folhas antes do TOM-2 e 21 depois dele; a SAU-2 somou `identidade.saudacao` e `identidade.encerramento`) |
| Saem | 4 | `tom.exemplo`; `tom.formato` e `tom.notas` (P2, João, 18/12; os três já saíram no TOM-2, na `main`: hoje são 21 folhas); `comportamento.descricao` (P17 aprovada, João, 18/12) |
| Novos (do João) | 13 | `identidade.saudacao` e `identidade.encerramento` (já entraram na SAU-2, na `main`), `horarios.faixas`, `horarios.mensagemFora`, os 6 `empresa.*`, `objetivo.id` (item 70), `regras.temasEvitar` e `regras.informacoesMencionar` (item 69) |
| PENDENTE | 13 | tasks de outros donos ou dono não confirmado: `formatacao.*` (3), `ia.*` (7), `problemas.mensagem`, `memoria.modo`, `conhecimento.bases`. Nas tasks do João, nenhum: `objetivo.*` e `regras.*` fecharam nos itens 69 e 70 |

---

## 3. Regra para incluir, renomear ou tirar um id [PROPOSTA]

1. **Quem pede:** o dono da task que precisa do campo. Pede por escrito, com id, parte, tipo, obrigatoriedade, task dona e quem usa (as colunas da seção 2).
2. **Quem aprova:** o João, como dono do C2 (João, 18/12).
   - Um id que é de outra task precisa do "de acordo" do dono dela.
   - Um id que muda a pendência de publicação precisa também da E1.4 (C3).
3. **Onde fica registrado:** neste arquivo, numa linha da tabela da seção 2, com a data e a fonte, e no mesmo pull request que muda o código. Um id não entra no código antes de estar aqui.
4. **O que muda junto, no mesmo pull request:**
   - as três cópias da lista: `perfis/domain/campos.ts` (`DEFINICAO_CAMPOS`), `agentes/domain/config-agente.ts` (`CAMPOS_PERMISSAO` e, se for texto com limite do perfil, `CAMPOS_COM_LIMITE`; um limite fixo, como o da saudação, fica fora dessa lista) e `scripts/lib/seed-dados.mjs`. `campos.spec.ts` precisa continuar passando, e a contagem fixa de 24 e 23 (l.24 e l.32) muda junto;
   - o tipo `ConfigAgente` e `configVazia()`;
   - `etapaDoCampo`, se a seção for nova;
   - o histórico: `comparar-configs.ts` usa a lista sozinho, mas casos especiais, como `memoria.modo` e `conhecimento.bases`, pedem código e teste próprios;
   - o resumo por parte (C10), quando existir;
   - os perfis do seed (`permissoes` e `padroes`) e o mapa de campos da E1 (C1);
   - a estimativa de consumo, se o campo for texto que vai às instruções;
   - no web (etapa 4): `ROTULO_CAMPO` e `descreverValor`.
5. **Renomear:** conta como tirar o antigo e incluir o novo. Como a v2 começa do zero, não há dados para migrar (respostas, premissa de 17/12). Mesmo assim, os perfis do seed e os testes mudam junto.
6. **Tirar:** o id sai das três cópias e do tipo, e o histórico deixa de mostrá-lo. Versões antigas não existem na v2.

---

## 4. Perguntas aos donos

### Dono da E1

- O mapa de campos do agente do catálogo (C1) usa estes ids como chave, do mesmo jeito que `perfil.permissoes` usa hoje? (O departamento não é fixo no catálogo: João, 18/12.)
- O mapa aceita os ids novos `identidade.saudacao`, `identidade.encerramento`, `horarios.faixas` e `horarios.mensagemFora`?
- Algum id hoje sem dono (`ia.envio`, `problemas.mensagem`, `memoria.modo`) é da E1?

### Dono da E3

- `conhecimento.bases` é da E3? Continua com esse id?
- **Respondida (DEV-363):** "Produtos e serviços" (C6) não precisa de id novo na configuração do agente. O conteúdo fica só na base, e o agente guarda o vínculo de sempre (`conhecimento.bases`).

### Dono da E5

- Os ids `ia.*` (7) e `formatacao.*` (3) são da E5 (E5.2 e E5.4)? Algum deles sai ou muda de nome na v2?
- `ia.envio` e `memoria.modo` ficam com a E5?
- `problemas.mensagem` é da E5?
- A revisão final (E5.1) e o teste usam os ids desta lista sem tradução?

---

## 5. PENDENTE

| Id | Por quê | Quem responde |
|---|---|---|
| `formatacao.modelo`, `formatacao.instrucoes`, `formatacao.limiteTokens` | dono não confirmado; o plano só cita E5.4 na C11 | dono da E5 |
| `ia.provedorId`, `ia.modelo`, `ia.esforco`, `ia.temperatura`, `ia.instrucoes`, `ia.tetoTokens` | dono não confirmado; o plano só cita E5.2 na C11 | dono da E5 |
| `ia.envio`, `memoria.modo`, `problemas.mensagem` | nenhum documento diz o dono | donos da E1 e da E5 |
| `conhecimento.bases` | dono não confirmado | dono da E3 |
| `habilidades.acoes` no histórico | não está em `CAMPOS_PERMISSAO`, então `compararConfigs` não a compara | João (E4.9 e E6), ao fazer o C10 |
| `empresa.cnpj` obrigatório para publicar a empresa? | a especificação só diz o formato | João (E4.12) |
