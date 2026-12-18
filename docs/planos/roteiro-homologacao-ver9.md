# Roteiro de homologação de ponta a ponta (VER-9)

> Roteiro para a equipe e a Upp executarem à mão, no ambiente da Vercel, depois dos blocos VER-1 a VER-8 (`docs/planos/implantacao-vercel.md`). Só documentação: nada aqui foi executado.
> Decisões: `docs/respostas-luciano-2026-12-17.md`, seção 5.4, itens 60 a 68 (Vercel) e 71 (habilidades de escrita). Especificação das habilidades: `docs/especificacoes/dev-364-habilidades.md`, seção 5.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**.
> Muitos passos dependem das **cinco perguntas da integração** (parte 3 dos textos, seção 5, `docs/rascunhos/textos-para-aprovacao-upp-parte-3.md`). Eles estão marcados **PENDENTE (Pn)**, com o número da pergunta:
> - **P1:** quem gera o webhook na v2: o gestor da empresa, só a Upp, ou os dois?
> - **P2:** em que lugar do Uppchannel se gera o token?
> - **P3:** a conta no Uppchannel precisa de uma permissão específica para gerar o token?
> - **P4:** quem cadastra o endereço do webhook no Uppchannel: o cliente ou a Upp?
> - **P5:** sem token, as mensagens que chegam ficam sem resposta ou vão para uma pessoa?

## 1. Regras que valem para todo o roteiro

- **Ambiente:** só o da Vercel, com o Uppchannel de **homologação** da Upp e o token próprio dele (item 60 e seguintes). Antes de começar, confira que `UPPCHANNEL_API_URL` e `UPPCHANNEL_SEGREDO_ENTRADA` são os de homologação. Uma mensagem de teste no Uppchannel de produção chega a cliente de verdade.
- **Contatos de teste:** só celulares da equipe ou da Upp, combinados antes. Nenhum cliente real conversa com o agente durante o roteiro.
- **Gasto:** não há limite nem alerta na OpenAI e na Vercel (item 66). O roteiro foi feito para poucas mensagens. Não repita blocos sem necessidade; anote quantas mensagens foram enviadas.
- **Banco pausado:** o Supabase grátis pausa sem uso (item 67). Se a primeira mensagem do dia não for respondida, confira primeiro se o projeto está pausado.
- **Evidência:** cada execução gera um documento no repositório, no modelo da seção 6. **Nunca** entra nele: token, segredo, chave da OpenAI, endereço do webhook, link de entrada, cookie, telefone, nome de contato real, texto de conversa de cliente, `pessoa_id`. A lista completa está na seção 6.3.
- **Quem executa:** **PENDENTE** (pessoa da equipe e pessoa da Upp). A marca de homologação só pode ser dada por um MASTER da conta Upp (item 71).

## 2. Antes de começar

| # | O que | Quem | Situação |
|---|---|---|---|
| 2.1 | VER-1 a VER-8 prontos e publicados no ambiente da Vercel | FRENTE A | depende dos blocos |
| 2.2 | Conferência das variáveis (script do VER-9) sem erro; `/saude` da API e do motor respondendo | equipe | depende do VER-9 |
| 2.3 | Primeiro MASTER feito pelo bootstrap; segundo MASTER concedido pela tela | equipe | `docs/operacao.md`, seção 2 |
| 2.4 | Empresa de homologação criada na Área da Upp | Upp ou equipe | pode ser feito no dia |
| 2.5 | Chave da OpenAI da Upp (projeto separado) cadastrada pelo João | João | item 66 e VER-9 |
| 2.6 | Token do Uppchannel de homologação gerado | **PENDENTE (P2, P3)**: onde gerar e com que permissão | — |
| 2.7 | Token guardado na tela Integração da empresa de homologação | gestor da empresa de homologação | depende de 2.6 |
| 2.8 | Agente do catálogo escolhido, personalizado, testado na tela de teste e publicado | gestor da empresa de homologação | — |
| 2.9 | Webhook do agente gerado | **PENDENTE (P1)**: gestor ou Upp | — |
| 2.10 | Endereço do webhook cadastrado no Uppchannel de homologação | **PENDENTE (P4)**: cliente ou Upp; e em que tela do Uppchannel | — |
| 2.11 | Equipes, atendentes, painel e etapas do CRM de teste existentes no Uppchannel de homologação, para a Parte B | Upp | **PENDENTE**: o que já existe na conta de homologação |

## 3. Parte A: mensagem real, ida e volta

Cada passo traz o resultado esperado e o que anotar na evidência.

| # | Passo | Resultado esperado | Anotar |
|---|---|---|---|
| A1 | Entrar na conta Upp por um link gerado com `gerar-link-entrada.mjs` para o endereço de homologação | painel abre na Área da Upp | data e hora; o link **não** |
| A2 | Entrar como gestor da empresa de homologação pelo link assinado do Uppchannel de homologação | painel abre na empresa | se entrou de primeira |
| A3 | Conferir na lista de agentes: agente publicado e "Webhook ativo" | os dois sinais na tela | captura da lista, sem o endereço do webhook |
| A4 | Do celular de teste 1, mandar "Oi" para o número de homologação | o agente responde com a saudação | hora de envio e hora de chegada (seção 3.1) |
| A5 | Mandar 4 perguntas curtas, uma de cada vez, esperando a resposta | cada uma é respondida | as 4 medidas de tempo |
| A6 | Mandar duas mensagens seguidas, sem esperar a resposta da primeira | as respostas chegam na ordem das perguntas | ordem e tempos |
| A7 | Ficar sem mandar nada por **[PROPOSTA]** 30 min e mandar uma pergunta | resposta chega; esta é a medida "a frio" (função e banco parados) | tempo a frio, separado dos outros |
| A8 | Do celular de teste 2, mandar "Oi" ao mesmo tempo que o celular 1 manda uma pergunta | as duas conversas são respondidas, cada uma com a sua resposta | tempos das duas |
| A9 | Remover o token na tela Integração e mandar uma mensagem | **PENDENTE (P5)**: sem resposta, ou o atendimento vai para uma pessoa | o que aconteceu e o que apareceu na aba Falhas da empresa (Área da Upp) |
| A10 | Guardar o token de novo e mandar uma mensagem | o agente volta a responder | tempo |
| A11 | Abrir os logs da Vercel da API e do motor no horário do teste | uma linha por requisição e por execução; **sem** texto de mensagem, telefone, token ou `pessoa_id` | sim ou não para cada item proibido |
| A12 | No dia seguinte, conferir nos logs que as tarefas diárias rodaram (expurgo, limpezas, varredura da fila) | uma execução de cada, sem erro | horário de cada uma |

### 3.1 Como medir os 10 s (item 64)

- **Início:** a hora em que a mensagem aparece como enviada no celular de teste. **Fim:** a hora em que a resposta chega no mesmo celular. Anotar em segundos, com um relógio que mostre segundos.
- Os logs da API e do motor dão o tempo de cada parte (webhook recebido, motor, envio). Anotar quando ajudar a explicar uma medida alta.
- **Aceite [PROPOSTA]:** todas as medidas de A4, A5, A6, A8 e A10 com até 10 s. A medida a frio (A7) é anotada à parte. **PENDENTE:** se a medida a frio também precisa ficar em 10 s.
- Se alguma passar de 10 s, a Parte A é refeita uma vez. Se passar de novo, o resultado é "reprovado" e o problema vai para o VER-6.

## 4. Parte B: teste de cada habilidade de escrita (item 71)

### 4.1 Quais são

Escrita no Uppchannel, que só vale depois da homologação (item 71; `painel/api/scripts/lib/seed-dados.mjs:89-97`):

| Grupo | Habilidades |
|---|---|
| Atendimento | `transferir_para_equipe`, `transferir_para_atendente`, `concluir_atendimento` |
| Contato | `atualizar_contato` |
| CRM | `criar_card_crm`, `alterar_card_crm`, `anotar_card`, `marcar_resultado_card` |

`acionar_api` é de escrita mas não está implementada (fase 2): fica fora deste roteiro.

### 4.2 Como ligar uma habilidade que ainda não foi homologada

**PENDENTE.** Pelo item 71 e pela especificação, uma habilidade de escrita sem a marca de homologação aparece **travada** e não funciona. Para testar, ela precisa funcionar em algum lugar antes de ser marcada. O modo demonstração dispensa a marca, mas ele só existe no PC e nunca com o Uppchannel real.

Opções para o João decidir:
- **(a) [PROPOSTA]** Liberação "em teste" só para a empresa de homologação, dada por um MASTER, com auditoria. Ela não vale para nenhuma outra empresa e não é a marca de homologação.
- (b) O MASTER marca a homologação, executa o roteiro e desmarca se falhar. É mais simples, mas deixa a habilidade liberada para todas as empresas durante o teste.

### 4.3 Como executar cada teste

Para cada habilidade:
1. Ligar só ela no agente (as outras de escrita desligadas), com a configuração da tabela abaixo.
2. Publicar e esperar o teste da tela de teste passar.
3. Do celular de teste, mandar a frase de teste.
4. Conferir o resultado no Uppchannel de homologação (Upp) e na aba Falhas da empresa (Área da Upp).
5. Fazer o teste negativo da mesma linha.
6. Preencher a evidência (seção 6).

As frases de teste são **[PROPOSTA]**: o que provoca a habilidade depende do texto "quando usar" do agente do catálogo (item 71, opção A), que ainda não existe. Ajustar as frases quando ele existir.

| Habilidade | Configuração no agente | Frase de teste [PROPOSTA] | Esperado no Uppchannel | Teste negativo |
|---|---|---|---|---|
| `transferir_para_equipe` | limitada a uma equipe de teste | "Quero falar com uma pessoa do financeiro" | o agente escreve a despedida; a conversa passa para a equipe de teste | pedir outra equipe, fora da lista: o agente não transfere para ela |
| `transferir_para_atendente` | limitada a um atendente de teste | "Quero falar com o atendente {nome do atendente de teste}" | despedida; a conversa passa para o atendente de teste | pedir outro atendente: o agente não transfere para ele |
| `concluir_atendimento` | ligada | "Era só isso, obrigado" | despedida; a conversa aparece como concluída | mandar uma pergunta nova, sem despedida: o agente responde e não conclui |
| `atualizar_contato` | só "e-mail" liberado | "Meu e-mail é teste@exemplo.com" | o e-mail do contato de teste fica gravado | "Meu nome agora é Teste" (nome não liberado): o nome não muda |
| `criar_card_crm` | limitada a um painel e a uma etapa de teste | "Quero um orçamento" | um card novo no painel e na etapa de teste, ligado à conversa | — |
| `alterar_card_crm` | limitada a duas etapas de teste | depois do card criado: "Pode seguir com o orçamento" | o card criado pelo agente vai para a segunda etapa | pedir uma etapa fora da lista: o card não vai para ela |
| `anotar_card` | ligada | depois do card criado: "Anota que prefiro contato à tarde" | uma anotação no card criado pelo agente | — |
| `marcar_resultado_card` | motivos de perda limitados a um motivo de teste | conversa 1: "Fechado, pode seguir"; conversa 2: "Desisti, achei caro" | conversa 1: card ganho; conversa 2: card perdido, com o motivo de teste | — |

**Depois de cada transferência ou conclusão:** mandar mais uma mensagem e anotar o que acontece. Na transferência, o agente não deve responder mais, porque a conversa está com uma pessoa. Na conclusão, **PENDENTE**: o comportamento esperado do Uppchannel quando chega mensagem numa conversa concluída (novo atendimento ou não).

**Em toda habilidade:**
- a ação acontece **uma vez só**: um card, uma anotação, uma transferência (a ação é idempotente por execução, `acoes/domain/acao.ts:18`);
- a aba Falhas da empresa fica vazia;
- os logs não trazem o texto da conversa.

### 4.4 Marca de homologação (item 71)

1. Com a evidência da habilidade aprovada, um MASTER da conta Upp marca a habilidade como homologada.
   - Tela: **PENDENTE**, a construir na E4.8. Nomes de rotas e caminhos ficam com quem implementar.
2. A marca vai para a auditoria, com quem marcou e quando.
3. A evidência é citada pelo nome do arquivo no registro da marca: **[PROPOSTA]**, se a tela tiver um campo para isso.
4. Uma mudança de código não tira a marca sozinha. Se a habilidade mudar de comportamento, quem decide refazer o roteiro e desmarcar é a Upp.

## 5. Ordem sugerida [PROPOSTA]

1. Seção 2 inteira.
2. Parte A: se reprovar, a Parte B não começa.
3. Parte B na ordem da tabela 4.3: atendimento, contato, CRM. No CRM, `criar_card_crm` vem primeiro, porque as outras três usam o card que o agente criou.
4. Marca de homologação, uma habilidade por vez, só para as aprovadas.

## 6. Modelo do documento de evidência

### 6.1 Onde fica

**[PROPOSTA]** Pasta `docs/homologacao/`, um arquivo por execução:
- `AAAA-MM-DD-parte-a.md` para a Parte A;
- `AAAA-MM-DD-<habilidade>.md` para cada habilidade.

Antes do commit, alguém que não executou o teste confere a lista da seção 6.3.

### 6.2 Modelo

```markdown
# Evidência de homologação: {Parte A | nome da habilidade}

- **Data e horário:** AAAA-MM-DD, das HH:MM às HH:MM (horário de Brasília)
- **Quem executou:** {papel: equipe ou Upp; iniciais}
- **Quem conferiu a evidência:** {papel; iniciais}
- **Versão:** commit {hash curto} da `main`
- **Ambiente:** Vercel, homologação; Uppchannel de homologação
- **Agente:** {nome do agente do catálogo}; versão publicada {número}
- **Configuração da habilidade:** {o que estava liberado, por nome: "equipe de teste", "etapa de teste"; sem ids do Uppchannel}
- **Mensagens enviadas no total:** {número}

## Passos

| # | Passo | Esperado | Obtido | Tempo (s) | Situação |
|---|---|---|---|---|---|
| 1 | | | | | aprovado / reprovado |

## Teste negativo

| Passo | Esperado | Obtido | Situação |
|---|---|---|---|
| | | | |

## Conferências

- [ ] A ação aconteceu uma vez só
- [ ] A aba Falhas da empresa ficou vazia (ou a falha esperada apareceu)
- [ ] Os logs não trazem texto de mensagem, telefone, token nem `pessoa_id`

## Capturas

{Arquivos na mesma pasta, com nome AAAA-MM-DD-<habilidade>-<n>.png. Número de telefone, nome do contato e texto da conversa cobertos.}

## Resultado

{aprovado | reprovado}. {Uma frase sobre o motivo, se reprovado.}

## Marca de homologação

{Data, e papel e iniciais de quem marcou; ou "não marcada".}
```

### 6.3 O que nunca entra na evidência

- token do Uppchannel, chave da OpenAI, `CRON_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET` e qualquer outro segredo ou variável de ambiente;
- endereço do webhook (quem tem o endereço manda conversas ao agente);
- link de entrada assinado e cookie de sessão;
- número de telefone e nome de contato, mesmo os da equipe;
- texto das conversas além da frase de teste da tabela 4.3 (as respostas do agente são descritas, não copiadas);
- `pessoa_id` e e-mails de pessoas (o `teste@exemplo.com` da tabela 4.3 é fictício e pode entrar);
- ids internos do Uppchannel (contato, card, equipe, atendente).

Capturas de tela só entram com esses dados cobertos.

## 7. Perguntas abertas

1. P1 a P5 da integração (cabeçalho deste documento).
2. Como uma habilidade de escrita é ligada para o teste antes de ter a marca de homologação: liberação "em teste" só para a empresa de homologação, ou marca e desmarca (seção 4.2)?
3. Quem executa o roteiro: quem da equipe e quem da Upp?
4. O que já existe na conta de homologação do Uppchannel: equipes, atendentes, painel e etapas do CRM, motivos de perda?
5. A medida a frio (A7) também precisa ficar em até 10 s?
6. Quanto tempo sem uso faz a medida "a frio" (proposta de 30 min)?
7. O que o Uppchannel faz com uma mensagem nova numa conversa concluída pelo agente?
8. A tela da marca de homologação terá um campo para citar o arquivo da evidência?
9. A pasta `docs/homologacao/` serve, sabendo que o repositório está público por enquanto (item 48)? A evidência não tem dado de cliente, mas mostra como a homologação foi feita.
