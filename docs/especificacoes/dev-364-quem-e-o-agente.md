# DEV-364: "Quem é o agente" no início do editor (E4.1)

> Especificação. Só documentação. Ponto de partida: a base na `main` (linhas conferidas em ad685db) e o PR #4 do Deivity (branch `feat/e1-catalogo`, commit 26e9c40, **ainda não juntado**; lido com `git show origin/feat/e1-catalogo:<arquivo>`). As linhas do PR #4 podem mudar até ele entrar: **a confirmar** quando entrar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.3, itens 13, 22 e 31; seção 5.4, itens 35 a 37 e 40) e `docs/perguntas-prioritarias.md` (P17, aprovada). Ids: `docs/contratos/c2-lista-de-ids.md`. Textos: `docs/rascunhos/textos-para-aprovacao-upp-parte-3.md`, seção 2, **RASCUNHO PARA APROVAÇÃO DA UPP**.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**.

> **Decisões de 18/12, rodada 7 (vale sobre o texto abaixo).** Fonte: João, 18/12 (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 70). Respondem às perguntas abertas do fim onde tocam nelas.
> - Etapa "Quem é o agente", id `quem`, a primeira do editor. Id novo `objetivo.id` (C2 atualizado).
> - Texto curto (`objetivo.descricao`): até 300 caracteres, limite fixo para todos.
> - O agente do catálogo marca `objetivo.id` como obrigatório. A pendência de obrigatório vem da regra geral da E1.4 (não de uma pendência própria desta especificação).
> - Catálogo sem objetivos: a etapa mostra só o texto curto.
> - Objetivo retirado do catálogo: bloqueia a publicação até o cliente escolher outro.
> - Sem "função" separada para o cliente.
> - Mudar o texto do objetivo no catálogo deixa o teste do agente desatualizado.
> - O nome do agente fica na etapa Identidade.
> - A lista de agentes mostra o título do objetivo.

## 1. Objetivo e decisões que valem

O editor abre mostrando quem é o agente: o modelo da Upp que o cliente escolheu no catálogo, o que ele faz e o objetivo dele. O cliente escolhe o objetivo numa lista que a Upp definiu para aquele agente e pode completar com um texto curto. O campo "Comportamento" sai.

| Decisão | Fonte |
|---|---|
| O cliente **escolhe o objetivo numa lista** e pode completar com um **texto curto opcional**, guiado por perguntas | P17 aprovada (João, 18/12; respostas, seção 5.3, item 13) |
| A lista de objetivos é **do agente do catálogo**, definida pela Upp. **Não** vem do departamento | João, 18/12 (seção 5.3, item 31) |
| O **departamento não é fixo**: depende do nome da equipe que o cliente dá na plataforma. Sai do agente do catálogo | João, 18/12 (seção 5.3, item 22; seção 5.4, item 37) |
| Os campos obrigatórios são definidos **por agente do catálogo**, não por departamento | João, 18/12 (seção 5.4, item 37) |
| O campo **"Comportamento" de hoje some** | P17 |
| **Não pedir a mesma coisa duas vezes** | pedido firme da E4.1 (mapeamento, PDF de referência) |
| Catálogo: os 8 agentes das fichas do Ruda, modelos genéricos; 4 publicados e 4 em rascunho até a Upp validar | João, 18/12 (seção 5.4, item 35) |
| Ids no padrão da lista C2 | João, 18/12 (seção 5.4, item 40) |
| Testes de tela com Playwright, com capturas no roteiro | João, 18/12 (seção 5.3, item 8) |

**Base no PR #4 (E1.1, Deivity):** o agente do catálogo é o próprio perfil (`AgentProfile`), com `situacaoCatalogo`, `objetivos` e `obrigatorios` (`perfis/domain/catalogo.ts`; `schema.prisma`, `AgentProfile`). Cada objetivo tem `id`, `titulo`, `descricao`, `perguntasGuia` e `exemplos` (`ObjetivoCatalogo`). No máximo 20 objetivos por agente (`MAXIMO_OBJETIVOS`) e 10 itens por lista (`MAXIMO_ITENS_OBJETIVO`). O cliente recebe `objetivos` e `obrigatorios` em `PerfilParaCliente` (`perfis/domain/perfil.ts`; `montarPerfilParaCliente` em `visao-perfil.ts`). O comentário de `ObjetivoCatalogo.id` diz: "Estável: o agente guarda o id escolhido". **O PR #4 ainda não grava o id escolhido no agente**: isso é desta especificação.

**PENDENTE:** aprovação da Upp dos textos da parte 3, seção 2, e dos objetivos de cada agente do catálogo (no seed do PR #4 eles estão marcados como rascunho para a Upp aprovar; `exemplos` vazios em todos).

## 2. Modelo de dados

Sem tabela nova. Hoje: `objetivo: { descricao: string }` e `comportamento: { descricao: string }` (`config-agente.ts:38-39`).

| Id (C2) | Tipo | Situação | Observação |
|---|---|---|---|
| `objetivo.id` **[PROPOSTA]** | identificador (até 40, o formato de `ID_OBJETIVO` do PR #4) ou `null` | **novo** | o objetivo escolhido na lista do agente do catálogo |
| `objetivo.descricao` | texto | existe; **muda de papel** | passa a ser o **texto curto opcional** que completa o objetivo escolhido. Teto de hoje: 5000 (`TETO_TEXTO_LONGO`, `campos.ts:121`) |
| `comportamento.descricao` | texto | **sai** | P17. Hoje: `campos.ts:41`, `config-agente.ts:39`, teto 4000 |

- **Forma [PROPOSTA]:** `objetivo: { id: string | null; descricao: string }`. Agente novo nasce com `id: null` e `descricao: ''` (`configVazia`, `config-padrao.ts:15`). Se o agente do catálogo tiver **um** objetivo só, o agente nasce com ele escolhido.
- **Limite do texto curto:** **PENDENTE** (P17: "o limite de tamanho fica a definir"). **[PROPOSTA]** 300 caracteres, fixo para todos os agentes e fora dos limites do perfil, como a saudação (`LIMITE_FIXO_TEXTO`, `campos.ts:94`); espaços das pontas removidos ao salvar.
- **Valor válido de `objetivo.id`:** um id que existe hoje em `perfil.objetivos` do agente do catálogo, ou `null`. Id desconhecido ao salvar: 400 **[PROPOSTA]** `OBJETIVO_INVALIDO`.
- **Objetivo retirado do catálogo depois de escolhido:** o rascunho guarda o id; a validação mostra a pendência `OBJETIVO_INDISPONIVEL` (seção 3), como as opções que deixaram de existir (`pendenciasOpcao`, `validacao-publicacao.ts:58`). **[PROPOSTA]**
- **Ids da C2 que mudam:** entra `objetivo.id`; sai `comportamento.descricao` (já marcada "sai" na C2, l.92). Entram e saem também das cópias (`DEFINICAO_CAMPOS`, `CAMPOS_PERMISSAO` de `config-agente.ts:68-94`, `seed-dados.mjs`) e da lista do PR #4 `IDS_OBRIGAVEIS` (`perfis/domain/catalogo.ts`), que hoje traz `objetivo.descricao`.
- **Obrigatoriedade:** por agente do catálogo (`obrigatorios`). **[PROPOSTA]** O catálogo marca `objetivo.id` (não o texto curto). No seed do PR #4, SDR, SDR consultivo e Vendedor marcam `objetivo.descricao`; com esta especificação, a marca passa a `objetivo.id`. Sem a marca, vale o aviso que existe hoje (`SEM_OBJETIVO`, `validacao-publicacao.ts:133`).
- **Hash e versão:** `objetivo.id` entra na versão e no hash. Hoje o hash trata objetivo vazio como ausente (`hash.ts:39-40`); a regra passa a olhar `id` e `descricao` juntos.
- **Comportamento enviado por cliente antigo:** **[PROPOSTA]** 400, como `tom.*` no TOM-2 (respostas, seção 5.4, item 50).
- Sem migração de dados: a v2 começa do zero. O campo sai do seed (no PR #4, `padroes.comportamento` e o limite `'comportamento.descricao': 4000`).

## 3. API

Sem rota nova. O editor já recebe o perfil do cliente (`PerfilParaCliente`) com `nome`, `descricao`, `objetivos` e `obrigatorios` (PR #4).

| Rota | Papéis | Mudança |
|---|---|---|
| `PATCH /agents/:id/draft` | CLIENTE_GESTOR e Upp | aceita `objetivo.id`; recusa `comportamento.descricao`; limite novo de `objetivo.descricao` |
| `GET /agents/:id/validation` | quem lê | pendências abaixo |
| `POST /agents/:id/publish` | quem publica | bloqueia com as pendências bloqueantes |
| listagem de agentes (`listar-agentes.use-case.ts:31-43`) | quem lê | **[PROPOSTA]** o resumo da lista passa a ser o **título do objetivo escolhido**, não o começo do texto |

Pendências **[PROPOSTA]**, no formato `PendenciaPublicacao`, etapa `quem` (seção 4), com o campo `bloqueia` do contrato C3 (formato ainda com a E5):

| Código | Campo | Quando | Bloqueia |
|---|---|---|---|
| `OBJETIVO_OBRIGATORIO` | `objetivo.id` | o agente do catálogo marca o objetivo como obrigatório e nenhum foi escolhido | só a publicação |
| `OBJETIVO_INDISPONIVEL` | `objetivo.id` | o id escolhido não existe mais na lista do catálogo | só a publicação |
| `SEM_OBJETIVO` (existe) | `objetivo.id` | objetivo não obrigatório e nenhum escolhido | nada (aviso, como hoje) |

**De quem é a pendência:** a E1.4 junta as pendências de obrigatórios do catálogo (contratos, seção 5, resposta do Deivity). **PENDENTE:** se `OBJETIVO_OBRIGATORIO` sai da regra genérica da E1.4 ("campo obrigatório vazio") ou desta parte.

## 4. Telas

### 4.1 Etapa nova "Quem é o agente"

Hoje o objetivo fica na etapa Identidade (`_editor/EtapasTexto.tsx:52-62`, com `SUGESTOES_OBJETIVO` de `_editor/vocabulario.ts:155`), e a etapa Comportamento é outra (`EtapasTexto.tsx:182-195`; `vocabulario.ts:198`). Lista de etapas em `vocabulario.ts:192-202`; na API, `EtapaId` e `ETAPAS` em `validacao-publicacao.ts:12-24`.

**[PROPOSTA]** Etapa nova com id `quem`, a **primeira** do editor. **PENDENTE:** o nome final da etapa (em aberto no mapeamento: "perfil" e "comportamento" se confundem) e o id (dono do C2 e E1.4, contrato C3).

Blocos:
1. **Sobre este agente** (só leitura): nome e descrição do agente do catálogo (`PerfilParaCliente.nome` e `.descricao`). Sem departamento (decisão). **[PROPOSTA]** A `funcao` do perfil não aparece: ela é escrita para o agente ("Você é o SDR da empresa…", seed do PR #4) e não vai ao cliente (`PerfilParaCliente` não a traz). **PENDENTE:** se a Upp quer um texto de função para o cliente, separado.
2. **Objetivo:** um cartão por objetivo da lista (título e descrição), escolha única (`GrupoRadio` e `CartaoRadio`, que já existem em `@/componentes`).
3. **Depois de escolher:** as perguntas-guia e os exemplos daquele objetivo, como ajuda, e o campo do texto curto opcional, com contador.

| Estado | O que mostra |
|---|---|
| Vazio (nenhum objetivo escolhido) | "Sobre este agente" e a lista de objetivos sem escolha; o campo do texto curto aparece só depois de escolher |
| Um objetivo só no catálogo | já escolhido; o cartão aparece marcado |
| Catálogo sem objetivos | "Sobre este agente" e a mensagem da parte 3, seção 2.5; sem lista e sem texto curto **[PROPOSTA]**. **PENDENTE:** se o texto curto aparece sozinho |
| Rascunho | objetivo e texto editados; marca de "não publicado" |
| Publicado | objetivo vigente |
| Objetivo indisponível | o objetivo antigo aparece riscado, com o aviso da pendência; a lista atual para escolher outro |
| Somente leitura (leitor; campo em `leitura` no perfil) | o objetivo escolhido e o texto, sem edição (`ValorLeitura`) |
| Bloqueado pela Upp | `BloqueadoPelaUpp`, como os outros campos |
| Oculto (perfil) | só "Sobre este agente" |

### 4.2 O que sai de outras etapas

- **Identidade:** perde o bloco do objetivo (`EtapasTexto.tsx:52-62`). Ficam nome, assinatura, saudação e encerramento (E4.2 e E4.3). A descrição da etapa muda (`vocabulario.ts:196`: hoje fala do objetivo).
- **Comportamento:** a etapa sai inteira (`EtapaComportamento`; `conteudo.tsx:561-562`; `vocabulario.ts:198`; `MODELOS_COMPORTAMENTO`, `vocabulario.ts:36-152`). Também sai a etapa `comportamento` da API (`EtapaId`, `ETAPAS` e `etapaDoCampo`, `validacao-publicacao.ts:12-24` e 100-101).
- **`SUGESTOES_OBJETIVO`** (`vocabulario.ts:155`) sai: a lista vem do catálogo.
- O que hoje se escreve no Comportamento passa a vir do agente do catálogo (método da Upp, interno) e das habilidades ligadas (E4.8 e E4.9).

## 5. Motor e contrato

- **Instruções** (`prompt-compiler.ts`): hoje "Objetivo do agente:" (l.535) e "Como conduzir a conversa:" (l.537) entram como texto do cliente, com uma instrução fixa cada (l.564-572).
  - **Sai** o bloco do comportamento e a instrução dele (l.537 e 569-572).
  - **[PROPOSTA]** O objetivo escolhido entra com o título e a descrição do catálogo. É texto da Upp, então vai **sem** o delimitador de texto do cliente, como as regras de conduta (l.529-532).
  - O texto curto do cliente entra **com** o delimitador, logo abaixo, e mantém a instrução fixa de hoje (l.566), ajustada para "complementa o objetivo escolhido" (texto na parte 3, seção 2.8).
  - Perguntas-guia e exemplos **não** vão às instruções: são ajuda de tela **[PROPOSTA]**.
- **Texto do objetivo alterado pela Upp no catálogo:** a versão publicada guarda as instruções compiladas, então o atendimento não muda até a próxima publicação. O rascunho e o teste passam a usar o texto novo. **[PROPOSTA]** Mudar o texto do catálogo marca o teste como desatualizado (a identidade de comportamento inclui o texto do objetivo). **PENDENTE.**
- Atualizar os retratos sem subir `VERSAO_FORMATO` **[PROPOSTA]**, como no TOM-2.
- O motor e o manifesto não mudam.

**De outras tasks:** E1.1 (PR #4: lista de objetivos e obrigatórios por agente), E1.4 (pendências dos obrigatórios; contrato C3), E5.1 (revisão por etapa e resumo, C10), E6 (histórico por etapa: a etapa nova e a saída de Comportamento), E8 (guia: a tarefa de escolher o objetivo e a saída da etapa Comportamento).

## 6. Testes a escrever

Unidade:
- `objetivo.id` aceita um id da lista do agente do catálogo e `null`; recusa id desconhecido (400);
- `comportamento.descricao` enviado: 400;
- texto curto: limite (se aprovado) contado depois de tirar os espaços das pontas;
- pendências `OBJETIVO_OBRIGATORIO`, `OBJETIVO_INDISPONIVEL` e o aviso `SEM_OBJETIVO`, cada uma no seu caso;
- compilador: objetivo do catálogo sem delimitador, texto curto com delimitador, sem "Como conduzir a conversa";
- hash: escolher outro objetivo muda o hash; objetivo vazio continua contando como ausente.

Integração:
- agente nasce com o objetivo escolhido quando o catálogo tem um só;
- publicar sem objetivo, num agente que o exige, falha; num agente que não exige, publica com aviso;
- objetivo retirado do catálogo bloqueia a publicação até escolher outro;
- listagem mostra o título do objetivo.

Tela (Playwright, em `painel/web/e2e/`, com capturas): os estados da seção 4.1; a etapa Comportamento não aparece; a etapa Identidade não tem mais o objetivo; "Quem é o agente" é a primeira etapa.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe na `main`; **(p)** vem do PR #4, ainda não juntado; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `objetivo` e `comportamento` 38-39; `CAMPOS_PERMISSAO` 68-94; `CAMPOS_COM_LIMITE` 98-107 | `objetivo.id`; sai `comportamento` |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | 15-16 | valores iniciais |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | `DEFINICAO_CAMPOS` 40-41; `TETO_TEXTO_LONGO` 121 | id novo; sai comportamento; limite do texto curto |
| (a) | `painel/api/scripts/lib/seed-dados.mjs` | cópia da lista; padrões dos perfis | ids |
| (a) | `painel/api/src/modulos/agentes/domain/hash.ts` | 39-43 | objetivo com id; sai comportamento |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | `EtapaId` e `ETAPAS` 12-24; `etapaDoCampo` 90-113; 133 | etapa `quem`; sai `comportamento`; pendências |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 535-537, 564-572 | objetivo do catálogo; sai comportamento |
| (a) | `painel/api/src/modulos/agentes/domain/services/estimativa-consumo.ts` | 99-100 | conta o objetivo; sai comportamento |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/listar-agentes.use-case.ts` | 31-43 | resumo = título do objetivo |
| (p) | `painel/api/src/modulos/perfis/domain/catalogo.ts` | `IDS_OBRIGAVEIS` | `objetivo.id` no lugar de `objetivo.descricao` |
| (p) | `painel/api/scripts/lib/seed-dados.mjs` (versão do PR #4) | `obrigatorios` dos modelos; `padroes.comportamento`; limite 4000 | idem |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | 52-62; 182-195 | sai o objetivo da Identidade; sai `EtapaComportamento` |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO` 12-13; `LIMITE_PADRAO` 34; 36-152; 155; `ETAPAS` 192-202 | etapa nova; saem modelos e sugestões |
| (a) | `painel/web/src/app/(app)/agentes/[id]/conteudo.tsx` | 29, 558-562 | etapa nova primeiro; sai Comportamento |
| (c) | componente da etapa "Quem é o agente" | | blocos da seção 4.1 |
| (a) | `docs/contratos/c2-lista-de-ids.md` | l.91-92 | `objetivo.id` novo; forma do `objetivo.descricao` (o dono do C2 atualiza) |

## 8. Perguntas abertas

1. Nome e id da etapa nova ("Quem é o agente", id `quem`)? Ela vem antes de "Produtos e serviços", que hoje é a primeira (`vocabulario.ts:195`)?
2. O id novo fica `objetivo.id`? (dono do C2)
3. Limite do texto curto opcional (P17: a definir). Proposta: 300, fixo para todos.
4. O catálogo marca `objetivo.id` como obrigatório no lugar de `objetivo.descricao`? (E1.1, PR #4)
5. A pendência `OBJETIVO_OBRIGATORIO` vem da regra genérica de obrigatórios da E1.4 ou desta parte?
6. Agente do catálogo sem nenhum objetivo: o cliente vê só o texto curto, ou nada?
7. Se a Upp tirar do catálogo um objetivo já escolhido, a pendência bloqueia a publicação até o cliente escolher outro?
8. A Upp quer mostrar ao cliente uma "função" do agente, separada da `funcao` que vai ao agente? Hoje o cliente vê só a descrição.
9. Mudar o texto de um objetivo no catálogo deixa o teste dos agentes desatualizado?
10. O nome do agente (hoje na Identidade) também vai para "Quem é o agente", ou fica onde está?
11. A lista de agentes passa a mostrar o título do objetivo escolhido como resumo?
