# DEV-364: Habilidades com sim ou não, num lugar só, que já preenchem o comportamento (E4.8 e E4.9)

> Especificação. Só documentação. Ponto de partida: a base na `main` (linhas conferidas em 633d588) e o PR #4 do Deivity (branch `feat/e1-catalogo`, commit 26e9c40, **ainda não juntado**). **A confirmar** quando o PR #4 entrar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.3, itens 13 e 16) e `docs/perguntas-prioritarias.md` (P10, aprovada). Ids: `docs/contratos/c2-lista-de-ids.md`. Textos: `docs/rascunhos/textos-para-aprovacao-upp-parte-3.md`, seção 3, **RASCUNHO PARA APROVAÇÃO DA UPP**.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**.

> **Decisões de 18/12, rodada 7 (vale sobre o texto abaixo).** Fonte: João, 18/12 (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 71). Respondem às perguntas abertas do fim onde tocam nelas.
> - Etapa "O que o agente faz".
> - Transferir e concluir contam como escrita no Uppchannel e só valem depois da homologação. Antes dela, a habilidade aparece **travada**, com "Em breve".
> - No modo demonstração, a marca de homologação é dispensada.
> - Só a Upp marca e desmarca a homologação, com auditoria. Mudança de código não tira a marca sozinha.
> - O roteiro e a evidência do teste real entram no roteiro da VER-9 (`docs/planos/implantacao-vercel.md`). A evidência fica num documento no repositório, sem token e sem dado de cliente.
> - "Quando usar": **opção A**, um texto por habilidade no agente do catálogo.
> - Configuração padrão por habilidade no catálogo: sim. Fica na E1.1, depois do PR #4; a E1 é do João (item 84).
> - Ajustes do cliente: os que o perfil deixar editar.
> - A trava por empresa continua, na Área da Upp.
> - Nomes de rotas e caminhos ficam com quem implementar.

> **Implementado em 22/12 (vale sobre o texto abaixo).** Pedido do João de 22/12, 06h05. Textos em `habilidades-quando-usar.md`; os novos, em `textos-para-aprovar.md`, seção 33.
> - O "quando usar" mora em `agent_profiles.quando_usar` (`{ habilidade: texto }`, até 500 caracteres), gravado pela migração 0024 sem sobrescrever a Upp. A Upp edita em Perfis, aba Habilidades, com auditoria só do nome do campo. Texto apagado pela Upp continua vazio.
> - Nas instruções, o texto entra no lugar do "SOMENTE quando as instruções mandarem", com as regras comuns das habilidades ligadas que têm texto. Sem texto, nada muda.
> - O texto fica fora da identidade de comportamento e o formato continua 3: agente publicado só muda na próxima publicação, e "Publique de novo" não aparece por causa dele.
> - "Mover", "Anotar" e "Marcar resultado" só são ligadas com "Criar card" (tela e API). Rascunho antigo não muda: a tela avisa. Desligar "Criar card" desliga as três.
> - Customer Success: "Criar card" editável e desligada, sugerida; "Anotar" saiu das ligadas por padrão.
> - A liberação por homologação (seção 5) não faz parte desta entrega.

## 1. Objetivo e decisões que valem

O cliente liga e desliga as habilidades do agente com sim ou não, num lugar só: o editor do agente. Ao ligar, o agente já sabe quando usar a habilidade, sem o cliente ir a outra etapa escrever o comportamento.

| Decisão | Fonte |
|---|---|
| Habilidades ficam **só no editor do agente**, na etapa "O que o agente faz", com sim ou não. A tela "Habilidades" do menu **sai para o cliente** | P10 aprovada (João, 18/12; respostas, seção 5.3, item 13) |
| O liga e desliga **por empresa** passa para a **Área da Upp → Empresas**, ao lado dos agentes liberados: a Upp define quais habilidades a empresa tem, o perfil limita por agente e o cliente só diz sim ou não em cada agente. O **catálogo global** continua na Área da Upp | P10 (a recomendação aprovada) |
| Habilidades que **escrevem no Uppchannel** só são liberadas **depois de um teste com token real numa conta de homologação** | décima decisão (João, 18/12; seção 5.3, item 16) |
| A escolha da habilidade **preenche o comportamento**: não é preciso ir a Comportamento para completar | pedido firme da E4.8 e da E4.9 (mapeamento, PDF de referência) |
| O campo "Comportamento" some | P17 (ver `dev-364-quem-e-o-agente.md`) |
| Testes de tela com Playwright, com capturas no roteiro | João, 18/12 (seção 5.3, item 8) |

**PENDENTE:** aprovação da Upp dos textos da parte 3, seção 3, e do texto de "quando usar" de cada habilidade em cada agente do catálogo (seção 2.3).

## 2. Mapeamento: onde as habilidades estão hoje

### 2.1 Os lugares

| Lugar | Quem usa | O que faz | Arquivos |
|---|---|---|---|
| **Tela "Habilidades" do menu, visão do cliente** | gestor do cliente (`CLIENTE_GESTOR`) | liga e desliga cada habilidade **para a empresa inteira** (todos os agentes). Mostra a situação: "Ainda não disponível", "Não liberada pela Upp", "Ativa na empresa", "Desligada na empresa" | `painel/web/src/app/(app)/habilidades/conteudo.tsx:14-26`; `_componentes/HabilidadesEmpresa.tsx`; link no menu `_sessao/CascaCliente.tsx:16`; API `tenant/skills` (`habilidades/presentation/controllers/tenant-habilidades.controller.ts:12-31`), gravando em `TenantSkill` (`schema.prisma`, `model TenantSkill`) |
| **Tela "Habilidades" do menu, visão da Upp** | administrador da Upp (`MASTER`) | mantém o **catálogo global**: nome, descrição, se está habilitada | mesma rota `/habilidades` (`conteudo.tsx:16-25`, `HabilidadesGlobais.tsx`); link em `_sessao/EstruturaUpp.tsx:19` ("Habilidades (catálogo global)"); API `skills` (`habilidades.controller.ts:22-27`), gravando em `Skill` |
| **Etapa "Habilidades" do editor do agente** | gestor do cliente | liga e desliga cada habilidade **neste agente** (`habilidades.ativas`) e, logo abaixo da habilidade ligada, ajusta a configuração dela (equipes permitidas, painel e etapas do CRM, campos do contato) | `_editor/EtapaHabilidades.tsx:26-85`; configuração em `_editor/AcoesHabilidades.tsx` (`BlocoAcao`, l.1085-1101); etapa em `_editor/vocabulario.ts:202` |
| **Perfil (agente do catálogo), na Área da Upp** | equipe Upp | nível de cada habilidade por perfil: oculto, leitura ("definida pela Upp") ou edição | `PerfilAgente.habilidades` (`perfis/domain/perfil.ts`); o editor mostra "Ativa, definida pela Upp" (`EtapaHabilidades.tsx:61-66`) |

Observação: o mapeamento cita, dentro da etapa do editor, dois blocos ("Habilidades ativas" e "Configuração das habilidades de atendimento"). Na `main` eles **já estão juntos**: a configuração abre logo abaixo da habilidade ligada (`EtapaHabilidades.tsx:68`). A duplicidade que resta é entre a tela do menu e a etapa do editor.

### 2.2 As quatro travas de hoje

Uma habilidade só funciona num agente quando passa por todas:
1. **Catálogo global** (`Skill`): `implementada` e `habilitada` (`habilidades/domain/habilidade.ts`, `ehFuncional`). Hoje, no seed, as habilidades da fase 1 estão todas `implementada: true` (`seed-dados.mjs:86-103`).
2. **Empresa** (`TenantSkill.habilitada`; sem linha vale `true`). Hoje quem muda é o gestor do cliente (`habilidades-da-empresa.use-case.ts:22-45`).
3. **Perfil** (`permissoes` das habilidades): oculto, leitura ou edição.
4. **Agente** (`habilidades.ativas`).

**A conferir:** como a trava 2 chega à validação do agente. O avaliador olha só `implementada` e `habilitada` do catálogo (`avaliador-agente.ts:126-129`), e o aviso da tela do menu diz que desligar "só impede testar e publicar um agente que ainda a use" (`HabilidadesEmpresa.tsx`).

### 2.3 Por que hoje é preciso ir a Comportamento

As habilidades de ação entram nas instruções com "SOMENTE quando as instruções mandarem" (`prompt-compiler.ts:140-154`, `USO_HABILIDADE`). "As instruções" são o texto que o cliente escreve em Comportamento. Por isso cada habilidade ligada mostra uma orientação com exemplo e o botão "Ir para Comportamento" (`AcoesHabilidades.tsx:179-212`). Com o Comportamento fora (P17), sem outra mudança, o agente teria as ferramentas e nenhuma ordem de quando usá-las.

## 3. Qual lugar fica (E4.8)

**Fica a etapa do editor do agente** (P10 aprovada). **[PROPOSTA]** A etapa passa a se chamar "O que o agente faz" (nome da P10).

| Hoje | Depois |
|---|---|
| Tela "Habilidades" no menu do cliente | **sai** do menu do cliente (`CascaCliente.tsx:16`) e da rota `/habilidades` para a conta cliente |
| Liga e desliga por empresa, feito pelo cliente | vai para a **Área da Upp → Empresas**, numa aba nova "Habilidades" **[PROPOSTA]** (hoje a página da empresa tem as abas Acesso, Falhas e Webhooks: `(upp)/upp/empresas/_componentes/`). Usa o mesmo `TenantSkill` |
| API `PATCH /tenant/skills/:chave` (só `CLIENTE_GESTOR`) | **[PROPOSTA]** sai para o cliente; entra `PATCH /tenants/:id/skills/:chave` para a Upp, com o mesmo registro de auditoria (`habilidades-da-empresa.use-case.ts:36-43`). `GET /tenant/skills` pode ficar só para leitura, se a etapa precisar. **PENDENTE:** nomes das rotas |
| Catálogo global (Upp, `MASTER`) | continua; muda só o caminho na Área da Upp **[PROPOSTA]** (`/upp/habilidades`), para não dividir a rota `/habilidades` entre cliente e Upp |
| Etapa do editor | continua, com sim ou não, e só mostra as habilidades que passam pelas travas 1, 2 e 3 (seção 2.2) |

**PENDENTE:** a trava por empresa continua existindo? Com o catálogo por agente (PR #4: cada agente do catálogo já diz quais habilidades tem), a Upp pode preferir só o perfil. A P10 aprovada mantém a trava, na Área da Upp.

## 4. Habilidade ligada preenche o comportamento (E4.9)

### 4.1 O que acontece ao ligar [PROPOSTA]

1. **Quando usar:** cada habilidade tem um texto pronto de "quando usar", **definido pela Upp para cada agente do catálogo**. Ele entra nas instruções do agente no lugar do "SOMENTE quando as instruções mandarem". O cliente não escreve nada.
2. **Configuração padrão:** se o agente do catálogo trouxer configuração padrão para a habilidade (ex.: equipes permitidas na transferência), ela entra no rascunho ao ligar (`habilidades.acoes`). É o `configPadraoHabilidades` do C1 (plano, seção 3), que o PR #4 **ainda não traz**. **PENDENTE** (E1.1).
3. **Ajustes do cliente:** os blocos de configuração de hoje (`BlocoAcao`) continuam só onde o perfil deixa editar. **PENDENTE:** quais ajustes continuam com o cliente e quais passam a vir só do catálogo.
4. **Falta algo que só a Upp configura:** pendência que bloqueia a publicação, com o texto da parte 3, seção 3.5. Código **[PROPOSTA]** `HABILIDADE_SEM_CONFIGURACAO_DA_UPP`.

### 4.2 Onde mora o texto de "quando usar" [PROPOSTA]

| Opção | Como | Vantagem | Custo |
|---|---|---|---|
| A (recomendada) | no agente do catálogo: `usoHabilidades: Record<ChaveHabilidade, string>` ao lado de `objetivos` e `obrigatorios` (PR #4) | cada agente diz quando transferir, criar card etc., do jeito do seu papel | a E1.1 acrescenta um campo; a Upp escreve um texto por habilidade em cada agente |
| B | no catálogo global (`Skill`) | um texto só por habilidade | o mesmo texto para SDR e Financeiro: o agente não sabe para qual equipe transferir |
| C | no método do perfil (`metodo`, interno) | já existe | texto livre, sem ligação com o sim ou não: ligar a habilidade não muda nada no método |

**PENDENTE:** a escolha (E1.1). Em qualquer opção, a regra de hoje sobre ids e falhas (`REGRA_COMUM_ACOES`, `prompt-compiler.ts:157-158`) continua.

### 4.3 Instruções

- `USO_HABILIDADE` (`prompt-compiler.ts:140-154`): as frases de transferência, CRM e conclusão deixam de depender de "as instruções" do cliente. Com a opção A: `- {chave} ({nome}): {texto do catálogo}`. Sem texto no catálogo, vale o de hoje **[PROPOSTA]**.
- "Temas a evitar" (E4.4) também acionam a transferência (`dev-364-regras.md`).
- A ordem das habilidades não muda o comportamento (comentário de `prompt-compiler.ts:625`).
- Muda o texto compilado: **[PROPOSTA]** atualizar os retratos sem subir `VERSAO_FORMATO`, como no TOM-2.

### 4.4 Tela

Na etapa "O que o agente faz":
- cada habilidade com o seletor sim ou não, nome e descrição, como hoje;
- **sai** a orientação com o botão "Ir para Comportamento" (`AcoesHabilidades.tsx:191-212`). No lugar, uma linha só de leitura com o resumo de quando o agente usa a habilidade (vindo do catálogo) **[PROPOSTA]**;
- as habilidades de card continuam com o aviso "Ligue também 'Criar card no CRM'…" (`AcoesHabilidades.tsx:199-204`).

| Estado | O que mostra |
|---|---|
| Vazio | habilidades do agente com o valor padrão do catálogo (`padroes.habilidades.ativas`) |
| Rascunho | sim ou não alterados; marca de "não publicado" |
| Publicado | habilidades vigentes |
| Definida pela Upp (perfil em `leitura`) | seletor travado, com "Ativa, definida pela Upp" ou "Desativada, definida pela Upp" (como hoje) |
| Aguardando liberação (seção 5) | seletor travado e o selo da parte 3, seção 3.4 |
| Sem nenhuma habilidade | a etapa não aparece (hoje `Habilidades` devolve `null`, `EtapaHabilidades.tsx:29`) |

## 5. Liberação das habilidades que escrevem no Uppchannel (décima decisão)

**Quais são [PROPOSTA]:** as que chamam o gateway e mudam algo no Uppchannel, ou seja, todas as que **não** são do tipo `leitura`:
- tipo `escrita`: `atualizar_contato`, `criar_card_crm`, `alterar_card_crm`, `anotar_card` e `marcar_resultado_card` (`seed-dados.mjs:93-97`);
- tipo `acao_atendimento`: `transferir_para_equipe`, `transferir_para_atendente` e `concluir_atendimento` (l.89-91).

**PENDENTE:** se transferir e concluir contam como "escrever no Uppchannel". Se contarem, nenhum agente transfere antes do teste de homologação.

**Como fica [PROPOSTA]:**
- uma marca nova no catálogo global (`Skill`): `homologadaEm` (data) e `homologadaPor` (quem). Migração nova (`docs/migracoes.md`);
- uma habilidade de escrita só é funcional com `implementada`, `habilitada` **e** homologada (muda `ehFuncional`, `habilidade.ts`). As de `leitura` não precisam da marca;
- quem marca: só a Upp (`MASTER`), no catálogo global, com registro na auditoria;
- antes da marca, a habilidade aparece na etapa travada, com o selo "Em breve" (parte 3, seção 3.4) **[PROPOSTA]**. **PENDENTE:** se aparece travada ou não aparece;
- agente que já tenha a habilidade ligada sem homologação: pendência de opção que já existe, `HABILIDADE_INDISPONIVEL` (`avaliador-agente.ts:128`).

**O teste com token real:** feito pela Upp, à mão, numa conta de homologação do Uppchannel, fora do desenvolvimento. **Não** é teste automático deste projeto e **não** roda aqui (sem chamada paga e sem token real nos testes). **PENDENTE:** o roteiro do teste (o que conferir em cada habilidade), quem guarda a evidência e se uma mudança no gateway da habilidade tira a marca.

**Modo demonstração:** o canal é simulado (`acoes/application/estrategias/estrategia-acao.ts:63`). **[PROPOSTA]** Com `MODO_DEMONSTRACAO` ligado, a marca não é exigida, para os testes de tela funcionarem.

## 6. Modelo de dados, API e contrato

- **Configuração do agente:** sem campo novo. `habilidades.ativas` e `habilidades.acoes` continuam (`config-agente.ts:53`).
- **Agente do catálogo:** `usoHabilidades` (opção A) e `configPadraoHabilidades`. **PENDENTE** (E1.1).
- **Catálogo global:** `homologadaEm` e `homologadaPor` **[PROPOSTA]**.
- **Rotas:** as da seção 3.
- **Histórico:** `habilidades.acoes` não está em `CAMPOS_PERMISSAO`, então o histórico não a compara (`c2-lista-de-ids.md`, l.100 e l.196). **PENDENTE** (C10).
- **Motor e manifesto:** sem mudança. As ferramentas continuam em `motor/motor/application/ferramentas.py`.

**De outras tasks:** E1.1 (PR #4: textos de uso e configuração padrão por agente; habilidades por agente do catálogo), E1.2 (Área da Upp → Empresas), E4.1 (saída do Comportamento), E4.4 (temas a evitar e transferência), E5.1 (revisão por etapa), E6 (histórico de `habilidades.acoes`), E8 (guia: a tarefa "ligar uma habilidade" e a saída da tela do menu).

## 7. Testes a escrever

Unidade:
- `ehFuncional`: habilidade de escrita sem a marca de homologação não é funcional; com a marca, é; habilidade de leitura não precisa da marca;
- com `MODO_DEMONSTRACAO`, a marca não é exigida (se aprovado);
- compilador: com texto de uso do catálogo, a linha da habilidade usa esse texto; sem texto, usa o de hoje; não aparece mais "quando as instruções mandarem" quando há texto do catálogo;
- ligar a habilidade aplica a configuração padrão do catálogo, sem apagar o que o cliente já tinha.

Integração:
- cliente não altera habilidade da empresa (rota antiga sai ou responde 403);
- Upp liga e desliga habilidade de uma empresa, com auditoria;
- só `MASTER` marca a homologação; a marca vai para a auditoria;
- agente com habilidade não homologada ligada: pendência `HABILIDADE_INDISPONIVEL`;
- pendência `HABILIDADE_SEM_CONFIGURACAO_DA_UPP` quando falta configuração que só a Upp faz.

Tela (Playwright, com capturas): o menu do cliente não tem "Habilidades"; a etapa "O que o agente faz" sem o botão "Ir para Comportamento"; os estados da seção 4.4; a aba "Habilidades" na empresa, na Área da Upp.

Aceite: o teste com token real é **manual**, feito pela Upp na conta de homologação.

## 8. Arquivos que serão alterados

Legenda: **(a)** existe na `main`; **(p)** vem do PR #4; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/web/src/app/_sessao/CascaCliente.tsx` | 16 | sai o link do menu |
| (a) | `painel/web/src/app/_sessao/EstruturaUpp.tsx` | 19 | caminho do catálogo global |
| (a) | `painel/web/src/app/(app)/habilidades/` | `conteudo.tsx`, `_componentes/HabilidadesEmpresa.tsx` | sai para o cliente; `HabilidadesGlobais.tsx` vai para a Área da Upp |
| (c) | aba "Habilidades" em `painel/web/src/app/(upp)/upp/empresas/` | | liga e desliga por empresa |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaHabilidades.tsx` | 26-85 | estados novos; selo de homologação |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx` | `ORIENTACAO` 179-188; `Orientacao` 191-212 | sai "Ir para Comportamento"; resumo do uso |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ETAPAS` 202 | nome "O que o agente faz" |
| (a) | `painel/api/src/modulos/habilidades/presentation/controllers/tenant-habilidades.controller.ts` | 22-31 | `PATCH` sai do cliente |
| (a) | `painel/api/src/modulos/habilidades/application/use-cases/habilidades-da-empresa.use-case.ts` | 22-45 | quem altera passa a ser a Upp |
| (a) | `painel/api/src/modulos/habilidades/domain/habilidade.ts` | `ehFuncional` | marca de homologação |
| (a) | `painel/api/prisma/schema.prisma` | `model Skill` | `homologadaEm`, `homologadaPor` (migração nova) |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | `USO_HABILIDADE` 140-154; `textoHabilidades` 358 | texto de uso do catálogo |
| (a) | `painel/api/src/modulos/agentes/application/services/avaliador-agente.ts` | 126-129 | pendência de configuração da Upp |
| (p) | `painel/api/src/modulos/perfis/domain/catalogo.ts` | | `usoHabilidades`, `configPadraoHabilidades` (E1.1) |

## 9. Perguntas abertas

1. Transferir e concluir contam como "escrever no Uppchannel" para a décima decisão, ou só as do tipo `escrita` (contato e CRM)?
2. A marca de homologação fica no catálogo global (`Skill`), com data e autor? Uma mudança na habilidade tira a marca?
3. Qual é o roteiro do teste com token real em homologação, e onde fica a evidência?
4. Antes da homologação, a habilidade aparece travada ("Em breve") ou não aparece na etapa?
5. No modo demonstração, a marca de homologação é dispensada?
6. Onde mora o texto de "quando usar": no agente do catálogo (opção A), no catálogo global (B) ou no método do perfil (C)? (E1.1)
7. O agente do catálogo traz configuração padrão por habilidade (`configPadraoHabilidades`)? O PR #4 ainda não traz. (E1.1)
8. Quais ajustes de habilidade (equipes, painel e etapas do CRM, campos do contato) continuam com o cliente?
9. A trava por empresa continua (na Área da Upp, como diz a P10), ou basta o agente do catálogo?
10. Nomes das rotas novas da Upp para as habilidades da empresa, e o novo caminho do catálogo global na Área da Upp.
11. O nome da etapa fica "O que o agente faz"?
12. Como hoje a trava da empresa chega à validação do agente? (a conferir no código; seção 2.2)
