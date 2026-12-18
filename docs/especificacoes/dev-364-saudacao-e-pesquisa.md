# DEV-364: Saudação, encerramento e pesquisa de satisfação (E4.2, E4.3, E4.10 e E4.13)

> Especificação. Só documentação. Ponto de partida: a API da base (`origin/main`, etapa 2) e, para web e motor, o antigo limpo (`$HOME\uppia-antigo`, f25a563, somente leitura). **A confirmar quando a base terminar** onde a base puder mudar (em especial o canal "helena", que vira "uppchannel", e o fim da compatibilidade antiga entre painel e motor).
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seções 3 e 5.2, 4ª rodada) e o plano (E4). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md`. Este arquivo **não tem texto aprovado nem rascunhado**: saudação, encerramento e explicação da pesquisa ficam **PENDENTES** (a Upp escreve; P11 e P16).

## 1. Objetivo e decisões que valem

O agente cumprimenta e se despede conforme uma orientação que o cliente edita, sugerida pelo tom. A pesquisa de satisfação fica desligada por padrão e só liga por escolha explicada.

| Decisão | Fonte |
|---|---|
| Saudação e encerramento são **orientação ao agente**, usada como base. **Não** é mensagem fixa; o webhook não muda e o sistema não envia mensagem própria | Luciano, seção 3 (P3) |
| Saudação obrigatória para publicar | Time, P4 (`docs/perguntas-prioritarias.md`) |
| **Encerramento obrigatório para publicar**, como a saudação (pendência bloqueante); vem preenchido pela sugestão do tom | Luciano, 4ª rodada, resposta 4 |
| A saudação vale **só na primeira mensagem** da conversa; o encerramento vale **só quando o atendimento termina** | Luciano, 4ª rodada, resposta 3 |
| Ao concluir o atendimento, **vale a despedida da ação "concluir atendimento"**; quando a ação não tiver despedida própria, o encerramento do agente é a base | Luciano, 4ª rodada, resposta 5 (confirmado pelo João) |
| Ao concluir, o agente **sempre escreve** a despedida usando o encerramento como base; o sistema **nunca** envia o encerramento como texto fixo | João (respostas, seção 5.2, decisões do João) |
| "Apresentação" faz parte da saudação (não é um quarto campo) | Time, P5 |
| Se o cliente editou a saudação e troca o tom, o sistema **pergunta antes** de substituir | Time, P6 |
| Texto do cliente entra como dado delimitado, com instrução fixa de usá-lo como base | Seção 3 |
| Pesquisa de satisfação desligada por padrão (`NEVER`) | Plano E4.13 |
| Pesquisa é opção recolhida e explicada | Plano E4.10 |

**PENDENTE:** texto da explicação da pesquisa e agentes em que ela "faz sentido" (P11); textos das sugestões (P16, `dev-362-tom.md`).

## 2. Modelo de dados

Sem tabela nova. Campos na configuração do agente (Json). A identidade da base tem `nome` e `assinar` (`config-agente.ts:23`); a forma com saudação é a de 5d5ef71 (`config-agente.ts:18`), sem `apresentacao`:

```
identidade: { nome, assinar, saudacao, encerramento }
habilidade concluir_atendimento: csat: 'NEVER' | 'INTERACTION_ONLY' | 'ALWAYS'   // já existe
```

- Limite de caracteres: em 5d5ef71, `identidade.saudacao` e `identidade.encerramento` estavam em `CAMPOS_COM_LIMITE` (`config-agente.ts:77-81`), ou seja, o limite vinha do perfil. O número 300 citado no plano **não foi encontrado no código**: **a conferir**.
- Entram no hash, na versão e no diff do histórico (`dev-366-historico.md`).
- Padrão da pesquisa muda para `NEVER` (base, `CSAT_PADRAO`, `config-acoes.ts:114`). O seed da base não define `csat` (conferido por busca em `seed-dados.mjs`), então vale o padrão.
- Sem migração de dados (v2 do zero) e sem coluna nova. Se a base pedir uma, será a "próxima migração" (`docs/migracoes.md`).
- Canal: `Agent.canalTipo` já é gravado como `"uppchannel"` desde a `0001_inicial` (o valor `"helena"` e o conversor saíram na etapa 3 da fundação). A pesquisa é enviada ao canal: **a confirmar quando a base terminar**.

## 3. API

Sem rota nova (base, `agentes.controller.ts`).

| Rota | Papéis | Mudança |
|---|---|---|
| `PATCH /agents/:id/draft` (l.78) | CLIENTE_GESTOR | aceita `identidade.saudacao`, `identidade.encerramento` e o `csat` da habilidade |
| `GET /agents/:id/validation` (l.139) | quem lê | pendências de saudação e de encerramento vazios |
| `POST /agents/:id/publish` (l.156) | CLIENTE_GESTOR | `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`) sem saudação ou sem encerramento |

Validações: saudação não vazia, pendência bloqueante `SAUDACAO_OBRIGATORIA` (código e regra de 5d5ef71, `validacao-publicacao.ts:130`); `csat` ∈ `REGRAS_CSAT` (base, `config-acoes.ts:112`; schema `configConcluirSchema` l.161). Encerramento não vazio, pendência bloqueante `ENCERRAMENTO_OBRIGATORIO` (nome proposto; não existia em 5d5ef71), na mesma etapa da saudação.

## 4. Telas

**Identidade** (antigo: `EtapaIdentidade`, `EtapasTexto.tsx:9`; prévia "Assim a mensagem sai" l.44-50; em 5d5ef71 havia os campos de saudação e encerramento).

| Estado | O que mostra |
|---|---|
| Vazio | saudação e encerramento já preenchidos com a sugestão do tom (E2.2), com "voltar à sugestão" |
| Rascunho | texto editado; marca de "não publicado"; ao trocar o tom, pergunta antes de substituir (P6) |
| Publicado | texto vigente |
| Bloqueado | Publicar desabilitado se a saudação ou o encerramento estiverem vazios |

Mensagens: a pergunta ao trocar o tom e a explicação do campo são **PENDENTES**. Em 5d5ef71 a pendência da saudação dizia "Escreva a saudação que o agente usa ao iniciar a conversa."; os textos novos das duas pendências também são **PENDENTES**.

**Pesquisa de satisfação** (antigo: `AcoesHabilidades.tsx`, `OPCOES_CSAT` l.459-463, `BlocoConcluir` l.465, rádio l.482-483; padrão do web `acoes.ts:35`): bloco recolhido, "Nunca" selecionado; ao abrir, a explicação (**PENDENTE**, P11) e as opções. O rótulo de hoje "Padrão: só quando um atendente participou" (l.460) e o texto l.476 mudam, porque o padrão passa a ser "Nunca". Estados: vazio = desligada; rascunho = escolha não publicada; publicado = vigente; bloqueado = sem a habilidade de concluir, a opção não aparece.

## 5. Motor e contrato

- Instruções (base, `prompt-compiler.ts`, `compilarPrompt` l.519-625): voltar as linhas "Saudação ao iniciar a conversa:" e "Encerramento:", como em 5d5ef71 (`prompt-compiler.ts:217-218`, removidas em 8da2381). Texto do cliente delimitado como dado, mais uma instrução fixa (texto **PENDENTE**) que diz: usar a saudação como base **só na primeira mensagem** da conversa; usar o encerramento como base **só quando o atendimento termina**; ao concluir pela ação "concluir atendimento", escrever a despedida da ação **sempre** com base no encerramento.
- Conversa com a ação "concluir atendimento", que tem despedida própria: base, `regras-acao.ts:199-202` (despedida até 300 caracteres, `LIMITES_TEXTO_ACAO` l.133); motor, `_concluir_atendimento` (`ferramentas.py:665`). Decidido (resposta 5 e decisão do João): ao concluir, vale a despedida da ação, e o agente sempre a escreve com base no encerramento.
  Como é hoje (conferido): a ação **não** tem despedida configurada (`configConcluirSchema` só tem `csat`, `config-acoes.ts:161`); a despedida é o parâmetro `despedida` que o agente escreve ao chamar a ação (`regras-acao.ts:199`; motor, `ferramentas.py:665`). Por isso a regra mora só na instrução fixa: o agente escreve o parâmetro `despedida` usando o encerramento como base. O sistema **nunca** envia o encerramento como texto fixo, nem quando o agente não manda o parâmetro (saudação e encerramento são orientação, seção 3). Nada muda em `regras-acao.ts` nem no motor.
- Manifesto: o texto vai nas instruções, **sem campo novo**. Motor sem mudança para a saudação.
- Pesquisa: `csat` vai ao canal como `csatSurveyRule` (base, `mapeamento-uppchannel.ts:117-121`), com `config.csat ?? CSAT_PADRAO` (`regras-acao.ts:202`). Só o padrão muda. O efeito real (nenhuma pesquisa ao concluir) só se confirma com token real, fora do modo demonstração; **nenhuma chamada paga aqui**.
- Webhook (`processar-mensagem.use-case.ts`) não muda.

**De outras tasks:** E2.2 (sugestões por tom, `dev-362-tom.md`), E1.4 (mapa de obrigatórias), E5 (resumo e revisão), E4.9 (padrões ao ligar habilidade). Contratos: C2, C3 (pendências `SAUDACAO_OBRIGATORIA` e `ENCERRAMENTO_OBRIGATORIO`), C10.

## 6. Testes a escrever

Unidade: compilador inclui saudação e encerramento delimitados e a instrução fixa (saudação só na primeira mensagem, encerramento só no fim, despedida da ação escrita com base no encerramento); pendência `ENCERRAMENTO_OBRIGATORIO` com encerramento vazio ou só espaços; limite do perfil respeitado; pendência `SAUDACAO_OBRIGATORIA` com saudação vazia; `CSAT_PADRAO` é `NEVER`; sem escolha, o plano de conclusão leva `NEVER`.
Integração: publicar sem saudação falha; publicar sem encerramento falha; agente novo já nasce com saudação e encerramento da sugestão do tom e publica sem essas pendências; com saudação e encerramento entra na versão e no hash; `requisicaoConcluir` monta `csatSurveyRule: 'NEVER'` por padrão.
Motor: nada novo; testes da ação de concluir seguem verdes (a despedida enviada continua sendo o parâmetro da ação). Integração: concluir sem o parâmetro `despedida` não envia o encerramento como texto (nenhuma mensagem fixa do sistema).
Tela (sem framework no web; roteiro manual): sugestão pré-preenchida; "voltar à sugestão"; pergunta ao trocar de tom com texto editado; pesquisa recolhida e desligada.
Aceite: no antigo há `scripts/aceite`; na base ainda não (a conferir quando a base terminar). Pesquisa não enviada por padrão só se confirma com token real (**manual**).

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API na base `origin/main`; web e motor no antigo f25a563); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `identidade` 23; `CAMPOS_PERMISSAO` 68-94; `CAMPOS_COM_LIMITE` 97-106 | `saudacao`, `encerramento` |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` 7 | valores iniciais |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 519-625 | linhas da identidade |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | 90, 116 | pendência |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | 34-35 | campos novos |
| (a) | `painel/api/src/compartilhado/domain/config-acoes.ts` | 112, 114 | `CSAT_PADRAO = 'NEVER'` |
| (a) | `painel/api/src/modulos/acoes/domain/services/regras-acao.ts` | 202 | só conferir |
| (a) | `painel/api/src/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts` | 117-121 | só conferir |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | 9, 44-50 | saudação e encerramento |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx` | 459-488 | recolhido e explicado |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/acoes.ts` | 35 | `CSAT_PADRAO` |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO` 6 | rótulos |
| (b) | `identidade.saudacao` e `identidade.encerramento` em `config-agente.ts:18`, `:46-47` | 5d5ef71; removidos em 8da2381 | voltam (sem `apresentacao`) |
| (b) | `SAUDACAO_OBRIGATORIA` em `validacao-publicacao.ts:130` | 5d5ef71; removido em 8da2381 | volta |
| (c) | pendência `ENCERRAMENTO_OBRIGATORIO` em `validacao-publicacao.ts` | | nova |
| (b) | linhas da identidade em `prompt-compiler.ts:217-218` | 5d5ef71; removidas em 8da2381 | voltam, delimitadas |
| (c) | instrução fixa "use como base" no compilador | | texto **PENDENTE** |

## 8. Perguntas abertas

1. Limite de caracteres da saudação e do encerramento (o 300 do plano não aparece no código).
2. Texto da explicação da pesquisa e agentes em que ela "faz sentido" (P11).
3. Efeito da pesquisa no Uppchannel: só se confirma com token real.
