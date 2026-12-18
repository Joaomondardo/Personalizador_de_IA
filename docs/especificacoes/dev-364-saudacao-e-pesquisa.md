# DEV-364: Saudação, encerramento e pesquisa de satisfação (E4.2, E4.3, E4.10 e E4.13)

> Especificação. Só documentação. Base: sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida; **a confirmar quando a base terminar** onde a base puder mudar (em especial o canal "helena" que vira "uppchannel" e o fim da compatibilidade antiga entre painel e motor).
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 3 e plano, itens de E4). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md`. Este arquivo **não tem texto aprovado nem rascunhado**: saudação, encerramento e explicação da pesquisa ficam **PENDENTES** (a Upp escreve; P11 e P16).

## 1. Objetivo e decisões que valem

O agente cumprimenta e se despede conforme uma orientação que o cliente edita, sugerida pelo tom. A pesquisa de satisfação fica desligada por padrão e só liga por escolha explicada.

| Decisão | Fonte |
|---|---|
| Saudação e encerramento são **orientação ao agente**, usada como base. **Não** é mensagem fixa; o webhook não muda e o sistema não envia mensagem própria | Luciano, seção 3 (P3) |
| Saudação obrigatória para publicar | Time, P4 (`docs/perguntas-prioritarias.md`) |
| "Apresentação" faz parte da saudação (não é quarto campo) | Time, P5 |
| Se o cliente editou a saudação e troca o tom, o sistema **pergunta antes** de substituir | Time, P6 |
| Texto do cliente entra como dado delimitado, com instrução fixa de usá-lo como base | Seção 3 |
| Pesquisa de satisfação desligada por padrão (`NEVER`) | Plano E4.13 |
| Pesquisa é opção recolhida e explicada | Plano E4.10 |

**PENDENTE:** saudação vale só na 1ª mensagem? encerramento só quando o agente conclui? (partes da P3, sem resposta); texto da explicação da pesquisa (P11); quais agentes "fazem sentido" para a pesquisa (P11); textos das sugestões (P16, `dev-362-tom.md`).

## 2. Modelo de dados

Sem tabela nova. Campos na configuração do agente (Json, `ConfigAgente`), forma de 5d5ef71:

```
identidade: { nome, assinar, saudacao, encerramento }   // limite 300 caracteres cada (a confirmar)
acoes / habilidade de conclusão: csat: 'NEVER' | 'INTERACTION_ONLY' | 'ALWAYS'   // já existe
```

- `apresentacao` **não** volta (P5: dentro da saudação).
- Entram no hash, na versão e no diff do histórico (`dev-366-historico.md`).
- Padrão da pesquisa muda para `NEVER` no código e no seed. Sem migração de dados (v2 do zero). Nenhuma coluna nova: se a base nova pedir uma, será "próxima migração" (`docs/migracoes.md`), **a confirmar quando a base terminar**.
- Canal: o `canal_tipo` do agente (padrão "helena" no antigo) vira "uppchannel" na base nova. A pesquisa é enviada ao canal; **a confirmar quando a base terminar**.

## 3. API

Sem rota nova.

| Rota | Papéis | Mudança |
|---|---|---|
| `PATCH /agents/:id/draft` | CLIENTE_GESTOR | aceita `identidade.saudacao`, `identidade.encerramento` e o `csat` da habilidade |
| `GET /agents/:id/validation` | quem lê | pendência de saudação vazia |
| `POST /agents/:id/publish` | CLIENTE_GESTOR | falha com `PUBLICACAO_BLOQUEADA` sem saudação |

Validações: saudação obrigatória e não vazia (código de pendência: `SAUDACAO_OBRIGATORIA` do antigo); saudação e encerramento até 300 caracteres (do antigo, **a confirmar**); `csat` ∈ `REGRAS_CSAT` (`config-acoes.ts:168`). Erro de campo: o padrão do antigo.
Encerramento é opcional (não há decisão contrária; **PENDENTE**, pergunta 3).

## 4. Telas

**Identidade** (`EtapaIdentidade`, `EtapasTexto.tsx:9`, prévia da assinatura :48; tela de 5d5ef71 tinha prévia em bolha).

| Estado | O que mostra |
|---|---|
| Vazio | saudação e encerramento já preenchidos com a sugestão do tom (E2.2), com botão "voltar à sugestão" |
| Rascunho | texto editado; marca de "não publicado"; ao trocar o tom, pergunta antes de substituir (P6) |
| Publicado | texto vigente |
| Bloqueado | publicar fica desabilitado se a saudação estiver vazia (pendência) |

Mensagens: pergunta ao trocar o tom e explicação do campo: **PENDENTE** (sem texto aprovado).

**Pesquisa de satisfação** (`AcoesHabilidades.tsx:459-488`, `OPCOES_CSAT`): bloco recolhido, valor "Nunca" selecionado; ao abrir, mostra a explicação (**PENDENTE**, P11) e as opções (`ALWAYS`, `INTERACTION_ONLY`). Estados: vazio = desligada; rascunho = escolha não publicada; publicado = vigente; bloqueado = sem a habilidade de concluir o atendimento, a opção não aparece.

## 5. Motor e contrato

- Instruções (`prompt-compiler.ts`): voltar as linhas "Saudação ao iniciar a conversa:" e "Encerramento:" no bloco Identidade (antigo cerca da l.216 em 5d5ef71, removidas em 8da2381). Texto do cliente delimitado como dado, mais uma instrução fixa de usá-lo como base. A instrução fixa: **PENDENTE** (texto a combinar).
- Conversa com a habilidade "concluir atendimento", que tem despedida própria no antigo (`API/modulos/acoes/`, pendência 4.5 do plano). Precedência entre a despedida da ação e o encerramento do agente: **PENDENTE** (pergunta 2).
- Manifesto: o texto vai nas instruções, **sem campo novo**. Nenhuma mudança no motor para a saudação.
- Pesquisa: `csat` enviado ao canal como `csatSurveyRule` (`mapeamento-uppchannel.ts:117-121`). Só o padrão muda. O efeito real (nenhuma pesquisa enviada ao concluir) só se confirma com token real, fora do modo demonstração; **sem chamada paga aqui**.
- Webhook (`processar-mensagem.use-case.ts`) não muda.

**De outras tasks:** E2.2 (sugestões de saudação e encerramento por tom, `dev-362-tom.md`), E1.4 (mapa de obrigatórias: saudação), E3/E5 (resumo e revisão), E4.9 (padrões ao ligar habilidade). Contratos: C2, C3 (pendência `SAUDACAO_OBRIGATORIA`), C10.

## 6. Testes a escrever

Unidade: compilador inclui saudação e encerramento delimitados e a instrução fixa; sem encerramento não gera linha; limite de 300; pendência de saudação vazia; `CSAT_PADRAO` é `NEVER`; `config.csat ?? CSAT_PADRAO` (`regras-acao.ts:205`) devolve `NEVER` sem escolha.
Integração: publicar sem saudação falha; com saudação entra na versão e no hash; habilidade de concluir sem escolha manda `NEVER`; `csatSurveyRule` correspondente em `mapeamento-uppchannel`.
Motor: nada novo; teste existente da ação de concluir segue verde.
Tela (sem framework no web; roteiro manual): sugestão pré-preenchida; "voltar à sugestão"; pergunta ao trocar de tom com texto editado; bloco da pesquisa recolhido e desligado.
Aceite (`scripts/aceite`): pesquisa não é enviada por padrão, só com token real (**manual**).

## 7. Arquivos do antigo que serão alterados

| Arquivo | Linhas | Mudança |
|---|---|---|
| `painel/api/src/modulos/agentes/domain/config-agente.ts` | `identidade`; `CAMPOS_PERMISSAO` 78-105 | `saudacao`, `encerramento` |
| `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` | valores iniciais |
| `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | bloco Identidade, `compilarPrompt` 520-627 | linhas novas |
| `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | 90, 116 | `SAUDACAO_OBRIGATORIA` |
| `painel/api/src/modulos/perfis/domain/campos.ts` | | tipos e limites |
| `painel/api/src/compartilhado/domain/config-acoes.ts` | 168, 170 | `CSAT_PADRAO = 'NEVER'` |
| `painel/api/src/modulos/acoes/domain/services/regras-acao.ts` | 205 | padrão |
| `painel/api/src/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts` | 117-121 | só conferir |
| `painel/api/scripts/lib/seed-dados.mjs` | arquivo | sem pesquisa no seed |
| `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | 9, 48 | saudação e encerramento |
| `painel/web/src/app/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx` | 459-488 | recolhido e explicado |
| `painel/web/src/app/(app)/agentes/[id]/_editor/acoes.ts` | 35 | `CSAT_PADRAO` |
| `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 6 (`ROTULO_CAMPO`), 193-202 | rótulos |

## 8. Perguntas abertas

1. A saudação vale só na primeira mensagem? O encerramento só quando o agente conclui? (P3, parte sem resposta.)
2. Quem prevalece: despedida da ação "concluir atendimento" ou encerramento do agente?
3. O encerramento é obrigatório? Só a saudação foi decidida.
4. Limite de 300 caracteres continua?
5. Texto da explicação da pesquisa e agentes em que "faz sentido" (P11).
6. Efeito da pesquisa no Uppchannel: só se confirma com token real.
