# DEV-364: Saudação e encerramento; pesquisa de satisfação fora da v2 (E4.2, E4.3, E4.10 e E4.13)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api` e motor em `motor/`, linhas conferidas em c567a5a) e o web na `main` (etapa 4; linhas do web conferidas em 870dd44). **A confirmar quando a base terminar** onde a base ainda puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seções 3, 5.2 e 5.3: 4ª rodada e decisões do João). Textos: `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md` (seções 1 a 4 e 6), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O agente cumprimenta e se despede conforme uma orientação que o cliente edita, sugerida pelo tom. A pesquisa de satisfação sai da v2: não aparece na tela e nunca é enviada.

| Decisão | Fonte |
|---|---|
| Saudação e encerramento são **orientação ao agente**, usada como base. **Não** é mensagem fixa; o webhook não muda e o sistema não envia mensagem própria | Luciano, seção 3 (P3) |
| Saudação obrigatória para publicar | Time, P4 (`docs/perguntas-prioritarias.md`) |
| ~~Encerramento obrigatório para publicar~~ **Encerramento opcional:** pode ficar vazio e não gera pendência; vazio, a linha dele **não entra** nas instruções. Vem preenchido pela sugestão do tom. A **saudação continua obrigatória** | João, 18/12, rodada 6 (respostas, seção 5.4, item 38); mudou a 4ª rodada, resposta 4 |
| A saudação vale **só na primeira mensagem** da conversa; o encerramento vale **só quando o atendimento termina** | Luciano, 4ª rodada, resposta 3 |
| **Nova conversa = novo atendimento no Uppchannel.** Se o contato abre um atendimento novo, o agente cumprimenta de novo, mesmo com memória por contato | João (respostas, seção 5.2) |
| Ao concluir, vale a despedida da ação "concluir atendimento", e o agente **sempre a escreve** usando o encerramento como base; o sistema **nunca** envia o encerramento como texto fixo | Luciano, 4ª rodada, resposta 5; João (seção 5.2) |
| "Apresentação" faz parte da saudação (não é um quarto campo) | Time, P5 |
| `{{nome}}` (nome do agente) e `{{empresa}}` (nome fantasia) **ficam como marcadores no campo** e são trocados **a cada conversa**, quando as instruções do agente são montadas. Mudar o nome do agente ou o nome fantasia atualiza o texto sozinho | João (seção 5.2) |
| Troca de tom: o texto que **não** foi editado troca sozinho pela sugestão do novo tom; a **pergunta** aparece só para o texto editado | Time, P6; João (seção 5.2) |
| Texto do cliente entra como dado delimitado, com instrução fixa de usá-lo como base | Seção 3 |
| **Pesquisa de satisfação sai da v2:** não faz sentido em nenhum agente; sem bloco na tela, sem opção; a ação "concluir atendimento" sempre manda "não enviar" (`NEVER`). A P11 deixa de existir | João (seção 5.2) |
| Saudação e encerramento: **limite de 150 caracteres cada** (o do encerramento vale quando ele está preenchido) | João, 18/12 (seção 5.3; rodada 6, seção 5.4, item 38); subiu de 119 para 150 em 21/12, 20h35 |
| O limite é **fixo para todos os agentes** (não vem do perfil) e conta o **texto como escrito**: `{{nome}}` conta 8 caracteres | João, 18/12 (seção 5.3, item 20) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**PENDENTE:** aprovação da Upp dos textos do rascunho parte 2 (sugestões, instrução fixa, pergunta da troca de tom, pendências).

## 2. Modelo de dados

Sem tabela nova. Campos na configuração do agente (Json). A identidade da base tem `nome` e `assinar` (`config-agente.ts:23`); a forma com saudação é a de 5d5ef71 (`config-agente.ts:18`), sem `apresentacao`:

```
identidade: { nome, assinar, saudacao, encerramento }   // texto com {{nome}} e {{empresa}}
```

- **Marcadores:** o campo guarda `{{nome}}` e `{{empresa}}`. `{{nome}}` vem da própria configuração (o nome do agente está na versão). `{{empresa}}` precisa mudar sem republicar o agente quando o nome fantasia publicado mudar, então a troca acontece **a cada execução**, no mesmo caminho dos dados da empresa (`DadosEmpresaPromptUseCase`, `dados-empresa-prompt.use-case.ts:15`; o motor só troca marcadores, `dados_empresa.py:35`). No teste vale o rascunho da empresa. **Feito (SAU-4):** o compilador troca `{{empresa}}` por um marcador do sistema e o motor o troca por `empresa.nome` (`contrato/README.md`, "Saudação e encerramento"); `neutralizar` protege o marcador.
- **Edição:** para saber se o cliente editou cada texto (troca de tom), o sistema compara o texto com a sugestão do tom atual. Nenhum campo novo é necessário (proposta; **a conferir**).
- Limite de caracteres: **150 cada, fixo para todos os agentes** (João, 18/12; era 119 e subiu para 150 em 21/12, 20h35; respostas, seção 5.3, itens 9 e 20). Não vem do perfil: os dois campos **não** entram em `CAMPOS_COM_LIMITE` (`config-agente.ts:98-107`, a lista dos limites do perfil), diferente de 5d5ef71 (`config-agente.ts:77-81`). A contagem é do **texto como escrito** no campo, com os marcadores: `{{nome}}` conta 8 caracteres (e, pela mesma regra, `{{empresa}}` conta 11), como na contagem do rascunho parte 2.
- Entram no hash, na versão e no diff do histórico (`dev-366-historico.md`).
- **Pesquisa:** feito na `main` (SAU-1, 7d28bee, e sobras em 4ecb573 e cad456b): `CSAT_PADRAO` é `'NEVER'`; `configConcluirSchema` não tem campos e **recusa** quem enviar `csat`; o plano de conclusão manda sempre `NEVER`.
- Sem migração de dados (v2 do zero) e sem coluna nova. Se a base pedir uma, será a "próxima migração" (`docs/migracoes.md`).
- Canal: `Agent.canalTipo` já tem padrão `"uppchannel"` (`schema.prisma:205`).

## 3. API

Sem rota nova (base, `agentes.controller.ts`).

| Rota | Papéis | Mudança |
|---|---|---|
| `PATCH /agents/:id/draft` (l.78) | CLIENTE_GESTOR (`ESCRITA`, l.32) | aceita `identidade.saudacao` e `identidade.encerramento`; **não** aceita mais escolha de pesquisa |
| `GET /agents/:id/validation` (l.139) | quem lê | pendência de saudação vazia (o encerramento é opcional: sem pendência) |
| `POST /agents/:id/publish` (l.156) | CLIENTE_GESTOR | `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`) sem saudação; sem encerramento publica |

Validações: saudação não vazia, pendência bloqueante `SAUDACAO_OBRIGATORIA` (código e regra de 5d5ef71, `validacao-publicacao.ts:130`). **Sai** a pendência `ENCERRAMENTO_OBRIGATORIO`: o encerramento é opcional (João, 18/12, rodada 6). Encerramento preenchido continua limitado a 119 caracteres. Texto da pendência: rascunho parte 2, seção 4.

A sugestão por tom (serviço `sugerir`) devolve os textos **com os marcadores**, sem trocar (`dev-362-tom.md`).

## 4. Telas

**Identidade** (`main`: `EtapaIdentidade`, `EtapasTexto.tsx:9`; prévia "Assim a mensagem sai" l.44-50; em 5d5ef71 havia os campos de saudação e encerramento).

| Estado | O que mostra |
|---|---|
| Vazio | saudação e encerramento já preenchidos com a sugestão do tom, com os marcadores `{{nome}}` e `{{empresa}}`, a ajuda do campo que explica os marcadores e "voltar à sugestão" |
| Rascunho | texto editado; marca de "não publicado". Ao trocar o tom: o texto não editado troca sozinho; para o editado, aparece a pergunta (uma de três versões: só saudação, só encerramento, os dois) |
| Publicado | texto vigente |
| Bloqueado | Publicar desabilitado se a saudação estiver vazia (o encerramento é opcional) |

Mensagens (rascunho parte 2): sugestões e ajuda dos marcadores (seção 1), pergunta da troca de tom (seção 3), pendências (seção 4).

**Pesquisa de satisfação:** **saiu da tela** na `main` (SAU-1, 7d28bee): o bloco do concluir mostra só a orientação (`AcoesHabilidades.tsx`, comentário l.449; `BlocoAcao`, `corpo = <></>`) e o saneamento do web envia `{}` (`acoes.ts`, comentário l.265). Não há estados nem mensagens para ela.

## 5. Motor e contrato

- Instruções (base, `prompt-compiler.ts`, `compilarPrompt` l.507-613): voltar as linhas "Saudação ao iniciar a conversa:" e "Encerramento:", como em 5d5ef71 (`prompt-compiler.ts:217-218`, removidas em 8da2381), delimitadas como dado do cliente, mais a instrução fixa do rascunho parte 2, seção 2. **Encerramento vazio: a linha "Encerramento:" não entra** nas instruções (João, 18/12, rodada 6). Instrução fixa: saudação só na primeira mensagem da conversa (conversa = atendimento no Uppchannel); encerramento só quando o atendimento termina; ao concluir pela ação "concluir atendimento", a despedida é escrita **sempre** com base no encerramento.
- "Primeira mensagem do atendimento" (conferido no SAU-4; testes em `motor/tests/test_execucao.py`):
  - memória por **sessão**: cada atendimento novo chega ao modelo sem histórico. Ele sabe que é a primeira mensagem;
  - memória por **contato**: o modelo recebe as mensagens dos atendimentos anteriores, sem nada que separe um atendimento do outro. Sozinho, ele não teria como saber que o atendimento é novo.
  - **Feito em 22/12, com o OK do João**, só no motor: o `conversa_id` (que já chegava) fica guardado junto de cada mensagem na memória. Quando a memória é de outro atendimento e o contato ainda não recebeu resposta neste, entra uma linha no fim variável das instruções: "Esta é a primeira mensagem de um atendimento novo. As mensagens anteriores são de outros atendimentos deste contato. Cumprimente de novo, usando a saudação." Sem mudar webhook, entrada do motor nem banco, e sem chamada nova de IA. Detalhes em `contrato/README.md`, "Saudação e encerramento".
- Ação "concluir atendimento" (base): a despedida é o parâmetro `despedida` que o agente escreve (`regras-acao.ts:189`; até 300 caracteres, `LIMITES_TEXTO_ACAO` l.123; motor, `_concluir_atendimento`, `ferramentas.py:583`). A ação não tem despedida configurada (`configConcluirSchema` só tinha `csat`, `config-acoes.ts:124`). A regra mora só na instrução fixa; o sistema **nunca** envia o encerramento como texto fixo, nem quando o agente não manda o parâmetro.
- Pesquisa: o plano de conclusão usa sempre `CSAT_PADRAO` = `NEVER` (`regras-acao.ts:193`, feito na SAU-1) e vai ao canal como `csatSurveyRule` (`mapeamento-uppchannel.ts:117-121`, sem mudança). O efeito real (nenhuma pesquisa ao concluir) só se confirma com token real, fora do modo demonstração; **nenhuma chamada paga aqui**.
- Manifesto: sem campo novo; os textos vão nas instruções. Na entrada do motor, `empresa.nome` é novo e opcional (SAU-4).
- Webhook (`processar-mensagem.use-case.ts`) não muda.

**De outras tasks:** E2.2 (sugestões por tom com marcadores, `dev-362-tom.md`), E1.4 (mapa de obrigatórias), E5 (resumo e revisão), E4.9 (padrões ao ligar habilidade: a conclusão não tem mais opção de pesquisa), E4.12 (nome fantasia publicado para `{{empresa}}`). Contratos: C2, C3 (pendência `SAUDACAO_OBRIGATORIA`; `ENCERRAMENTO_OBRIGATORIO` saiu na rodada 6), C10.

## 6. Testes a escrever

Unidade:
- compilador inclui saudação e encerramento delimitados e a instrução fixa (saudação só na primeira mensagem do atendimento, encerramento só no fim, despedida da ação escrita com base no encerramento);
- encerramento vazio (ou só espaços): a linha "Encerramento:" não entra nas instruções;
- marcadores: `{{nome}}` vira o nome do agente; `{{empresa}}` vira o nome fantasia **publicado** no atendimento e o do **rascunho** no teste; mudar o nome fantasia publicado muda o texto sem republicar o agente; `neutralizar` continua protegendo os marcadores do sistema;
- pendência `SAUDACAO_OBRIGATORIA` com texto vazio ou só espaços; encerramento vazio não gera pendência;
- limite fixo: 150 caracteres passam e 151 não (no encerramento, quando preenchido), contados no texto como escrito (`{{nome}}` conta 8); um perfil com outro limite não muda os 150;
- troca de tom: texto igual à sugestão do tom antigo troca sozinho; texto editado não troca sem a resposta do cliente;
- pesquisa (feito na SAU-1): `CSAT_PADRAO` é `NEVER`; o plano de conclusão leva sempre `NEVER`; configuração com `csat` é recusada.

Integração: publicar sem saudação falha; publicar sem encerramento funciona (rodada 6); agente novo já nasce com saudação e encerramento da sugestão do tom (com marcadores) e publica sem essas pendências; com saudação e encerramento entra na versão e no hash; `requisicaoConcluir` monta `csatSurveyRule: 'NEVER'`; rascunho com `csat` é recusado (feito na SAU-1); concluir sem o parâmetro `despedida` não envia o encerramento como texto.
Motor: nada novo; testes da ação de concluir seguem verdes.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): sugestão pré-preenchida com marcadores e ajuda; "voltar à sugestão"; limite de 150 caracteres contado no texto como escrito, com os marcadores; troca de tom com nenhum, um e os dois textos editados; o bloco da pesquisa não aparece.
Aceite: os testes de aceite já estão na base, em `scripts/aceite` (`npm run testar:aceite`; ver `docs/fundacao.md`, "Testes de aceite"). Pesquisa nunca enviada só se confirma com token real (**manual**).

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API e motor na base `main` c567a5a; web na `main` 870dd44, depois da etapa 4); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `identidade` 23; `CAMPOS_PERMISSAO` 68-94; `CAMPOS_COM_LIMITE` 98-107 | `saudacao`, `encerramento`; os dois **fora** de `CAMPOS_COM_LIMITE` (limite fixo, não do perfil) |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` 7 | valores iniciais (sugestão do tom padrão) |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | `neutralizar` 222, `REGEX_MARCADORES` 243, `compilarPrompt` 507-613 | linhas da identidade, instrução fixa, marcadores |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts` | 15 | manda o nome para a troca de `{{empresa}}` a cada execução (feito no SAU-4) |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | `etapaDoCampo` 90, `validarPublicacao` 116 | pendências |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | 34-35 | campos novos |
| (a) | `painel/api/src/compartilhado/domain/config-acoes.ts` | `CSAT_PADRAO` 80, `configConcluirSchema` 128 | **feito** (SAU-1, 7d28bee) |
| (a) | `painel/api/src/modulos/acoes/domain/services/regras-acao.ts` | 193 | **feito** (SAU-1) |
| (a) | `painel/api/src/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts` | 117-121 | só conferir |
| (a) | `motor/motor/application/ferramentas.py` | `_concluir_atendimento` 583 | só conferir |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | 9, 44-50 | saudação, encerramento, ajuda dos marcadores |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx` | o bloco da pesquisa (antigo 459-488) | **já saiu** na `main` (SAU-1, 7d28bee) |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/acoes.ts` | `CSAT_PADRAO` (antigo l.35) | **já saiu** na `main` (SAU-1, 7d28bee) |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO` 6, `ETAPAS` identidade 195 | rótulos e campos da etapa |
| (b) | `identidade.saudacao` e `identidade.encerramento` em `config-agente.ts:18`, `:46-47` | 5d5ef71; removidos em 8da2381 | voltam (sem `apresentacao`) |
| (b) | `SAUDACAO_OBRIGATORIA` em `validacao-publicacao.ts:130` | 5d5ef71; removido em 8da2381 | volta |
| (b) | linhas da identidade em `prompt-compiler.ts:217-218` | 5d5ef71; removidas em 8da2381 | voltam, delimitadas |
| ~~(c)~~ | ~~pendência `ENCERRAMENTO_OBRIGATORIO` em `validacao-publicacao.ts`~~ | | **sai** (encerramento opcional, João, 18/12, rodada 6) |
| (c) | instrução fixa sobre saudação e encerramento no compilador | | feito no SAU-4; texto do rascunho parte 2, seção 2, aprovado pelo João em 22/12, 00h04 |
| (c) | pergunta da troca de tom na tela (três versões) | | texto no rascunho parte 2, seção 3 |

## 8. Perguntas abertas

1. ~~Limite de caracteres da saudação e do encerramento (o 300 do plano não aparece no código).~~ Respondida (João, 18/12; respostas, seção 5.3, itens 9 e 20): 150 caracteres cada, fixo para todos os agentes, contado no texto como escrito (`{{nome}}` conta 8).
