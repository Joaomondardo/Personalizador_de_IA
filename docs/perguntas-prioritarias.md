# Perguntas prioritárias: Personalizador v2 (parte do João)

17/12/2026 · Entregáveis E2, E4, E6 e E8. Os números (P e T) são os do `docs/plano-v2-joao.md`.

As 9 decisões do documento do Ruda não estão repetidas aqui. O registro completo das respostas do Luciano, com o mapeamento no projeto antigo, está em `docs/respostas-luciano-2026-12-17.md`.

**Premissa (17/12):** a v2 começa do zero, só com clientes novos. Não há dados de produção para migrar.

---

## 1. Respondidas pelo Luciano em 17/12

| # | Pergunta | Resposta |
|---|---|---|
| **P7** | Fora do horário, o que o agente faz? | O agente **sempre atende**, 24 horas. O horário cadastrado é o da **equipe humana** e serve para o agente informar o cliente. Fora dele, o agente responde normalmente; quando encaminha para uma equipe, avisa que o atendimento humano só acontece no horário; quando perguntam, informa. Não é a opção (a) nem a (b) da pergunta original. |
| P7 | Formato do horário | **Por dia**, com **mais de uma faixa** no mesmo dia. A faixa vale de início (inclusive) a fim (exclusive). **Sem feriados** na v2. Fuso: sempre o **horário de Brasília**. |
| P7 | Onde mora e se é obrigatório | **No agente.** Entra na versão publicada: mudar o horário exige publicar. É **obrigatório para publicar**, igual para todos os departamentos. |
| P7 | Mensagem fora do expediente | É **orientação** para o agente, não texto fixo. Ele a usa como base, não repete a mesma resposta na conversa e não volta ao assunto. |
| P7 | Transferência fora do horário | **Acontece**, com aviso. Sem despedida, o sistema **recusa uma vez**. Na segunda tentativa, transfere e envia um **aviso padrão de horário**. O cliente nunca fica sem transferência. Vale só para transferir, não para concluir. |
| P7 | Campo "Horário de atendimento da equipe" (texto livre, na empresa) | **Sai**, sem migração e sem texto de referência na tela. |
| **P3** | Saudação e encerramento: texto exato ou orientação? Quando valem? | **Orientação** para o agente, que usa o texto como base. Não há mensagem fixa e o webhook não muda. A saudação vale **só na primeira mensagem** da conversa; o encerramento, **só quando o atendimento termina**. O **encerramento também é obrigatório para publicar**, como a saudação (4ª rodada). |
| **P14** | Publicar exige teste? | **Não.** Pode publicar sem testar, com um **aviso recomendando testar**. Vale também para a versão restaurada pelo histórico. |
| **P1** | Quantos estilos de tom? | **Os 6** do sistema antigo: profissional, próximo, formal, consultivo, técnico e descontraído. |
| **P16** | Sugestões a partir do tom: quem escreve? | **A Upp aprova os textos.** Podemos propor um rascunho, marcado "RASCUNHO PARA APROVAÇÃO DA UPP". Seguimos com textos prontos, um conjunto por tom. |
| **P12** | Dados da empresa: o que fica e quem edita? | **Cliente e equipe Upp** editam, inclusive **razão social, nome fantasia e CNPJ**. Setor, diferenciais e público-alvo continuam. A tela é própria, "sobre a empresa", **fora do editor do agente**. |
| **Decisão 7** | Guia escrito, assistente de IA ou os dois? | **Só o guia escrito, com busca.** O assistente de IA não entra na v2; o mapeamento fica como registro em `docs/mapeamentos/assistente-ia.md`. |

**4ª rodada do Luciano (17/12):**

| Assunto | Resposta |
|---|---|
| Faixa que passa da meia-noite | Cadastrada em dois dias (ex.: 22:00–24:00 e 00:00–02:00). O fim pode ser "24:00"; 24:00 de um dia e 00:00 do seguinte são contínuos. |
| Faixas sobrepostas no mesmo dia | Juntadas ao salvar, sem erro. |
| Despedida ao concluir | Vale a despedida da ação "concluir atendimento"; sem despedida própria, o encerramento do agente é a base. |
| Restaurar versão da empresa | Gera rascunho; o cliente publica depois. |
| CNPJ | Confere os dígitos verificadores; pode repetir entre empresas (sem unicidade). |

**Decisões do João depois da 4ª rodada** (não são do Luciano): o agente **sempre escreve** a despedida ao concluir, usando o encerramento como base (o sistema nunca envia o encerramento como texto fixo); faixas que só encostam no mesmo dia também são juntadas ao salvar.

O que essas respostas substituem:

- A resposta provisória do time à P7 (T5: "fora do horário o agente não transfere").
- A proposta antiga da P12 ("razão social e CNPJ só pela Upp").
- Três pontos do painel de referência (`docs/referencia/painel_configuracao_ia_uppchannel.html`): a mensagem fixa fora do expediente, o horário único para todos os dias e o teste obrigatório ao restaurar.

---

## 2. Ainda em aberto para o Luciano

### 2.1 Tela de tom: o que mais fica nela? (P2)

A tela tem ainda **"Formato das respostas"** (curtas, médias etc.) e **"Notas de tom"** (texto livre). Eles ficam? O formato se sobrepõe à escolha simples de formatação ("mensagens curtas ou longas") prevista para a etapa de IA.

### 2.2 Saudação e encerramento: quando valem? (resto da P3)

**Respondida na 4ª rodada (17/12):** saudação só na primeira mensagem; encerramento só quando o atendimento termina. Ver a P3 na seção 1.

### 2.3 Guia da equipe Upp e guia por etapa (P15)

1. O guia da equipe Upp cobre as mesmas tarefas do cliente mais as da Área da Upp, ou é outro conteúdo?
2. O guia abre já filtrado pela etapa em que a pessoa está?

A nossa proposta está na seção 4.

### 2.4 Histórico da empresa

Nasceu da decisão do time de dar rascunho e publicação aos dados da empresa (seção 5).

1. A decisão 8 (como agrupar e mostrar o histórico) vale só para os agentes? Para a empresa, propomos mostrar campo a campo: são 6 campos na mesma tela.
2. ~~Voltar a uma versão anterior da empresa gera um rascunho?~~ **Respondida na 4ª rodada (17/12): sim**, gera rascunho, que o cliente publica depois.

---

## 3. Textos que a Upp precisa aprovar

Vamos propor um rascunho único, marcado "RASCUNHO PARA APROVAÇÃO DA UPP". Até a aprovação, todos ficam **PENDENTES** no sistema.

| Texto | Onde aparece | Task |
|---|---|---|
| Exemplo de resposta, saudação e encerramento de cada um dos 6 estilos de tom | Sugestões ao escolher o tom | E2.2 |
| Mensagem fora do expediente (texto padrão) | Orientação para o agente, na etapa de horários | E4.6 |
| Aviso padrão de horário, com até 300 caracteres | Vai ao contato quando o agente transfere fora do horário e, na segunda tentativa, continua sem despedida. Falta decidir se ele mostra o horário da equipe ou só diz que o atendimento humano é no horário | E4.7 |
| Texto da recusa da transferência sem despedida | Fala com o modelo, não com o contato | E4.7 |
| Aviso ao publicar a empresa | Confirmação de publicar. O sentido: "vale para todos os agentes a partir de agora" | E4.11 |
| Instrução "só informe a razão social se perguntarem" | Instrução fixa do sistema para o agente | E4.12 |
| Explicação da pesquisa de satisfação (P11) (Encerrada em 18/12: a pesquisa de satisfação saiu da v2 (decisão do João; ver docs/respostas-luciano-2026-12-17.md, seção 5.2)) | Opção recolhida, na etapa de habilidades | E4.10 |
| Aviso recomendando testar antes de publicar | No botão de publicar e ao restaurar (a E5 decide onde) | E5.1 |

**Já aprovado:** o texto da pendência de empresa nunca publicada, "Publique os dados da empresa antes de publicar o agente."

---

## 4. Propostas para confirmar (sim ou não)

Cada item traz a recomendação; basta responder sim ou não.

| # | Proposta | Recomendação |
|---|---|---|
| **P9** | Regras de conduta (liga e desliga), "Outras regras", "temas a evitar" e "sempre mencionar" ficam **numa etapa só**, "Respostas padrão". "Outras regras" fica como **lista de itens curtos** (um por linha), não como um texto grande. | **Sim.** Assim a checagem de regra conflitante funciona toda sem IA: sem custo e com resultado previsível. |
| **P10** | Habilidades ficam **só no editor do agente**, na etapa "O que o agente faz", com sim ou não. A tela "Habilidades" do menu sai para o cliente. | **Sim.** **Onde fica o liga e desliga por empresa:** hoje o gestor do cliente faz isso na tela do menu. Com a saída dela, essa escolha passa para a **Área da Upp → Empresas**, ao lado de "agentes liberados": a Upp define quais habilidades a empresa tem, o perfil limita por agente e o cliente só diz sim ou não em cada agente. O catálogo global continua na Área da Upp. |
| **P4** | A saudação é obrigatória para publicar. | **Sim.** Ela já vem preenchida pela sugestão do tom; o cliente só não pode deixá-la vazia. |
| **P5** | A "apresentação" citada na E2.2 faz parte da saudação, sem campo próprio. A sugestão já vem como "Olá, eu sou {{nome}}, da {{empresa}}…". | **Sim.** Menos um campo. |
| **P6** | Se o cliente editou a saudação e depois troca o tom, o sistema **pergunta antes** de substituir. Se não editou, substitui sozinho. | **Sim.** |
| **P8** | O destino da transferência dos "temas a evitar" é definido pela **Upp no catálogo**. Se o agente não tem transferência liberada, o cliente não consegue adicionar temas a evitar e vê uma explicação. "Sempre mencionar" vale quando o assunto for relacionado, não em toda resposta. | **Sim.** |
| **P11** (Encerrada em 18/12: a pesquisa de satisfação saiu da v2 (decisão do João; ver docs/respostas-luciano-2026-12-17.md, seção 5.2)) | A pesquisa de satisfação aparece recolhida, desligada, em todos os agentes que podem concluir atendimento, com uma explicação curta escrita pela Upp. | **Sim.** |
| **P13** | O histórico mostra as **versões publicadas**, cada uma com autor, data, nota e o que mudou por parte do agente. O rascunho atual aparece no topo como "não publicado". As alterações salvas uma a uma não aparecem. | **Sim.** Mostrar cada salvamento encheria a tela. |
| **P15** | O guia da equipe Upp é **separado** (tarefas da Área da Upp). Os dois guias abrem já filtrados pela etapa em que a pessoa está. | **Sim.** |
| **P17** | Em "Quem é o agente", o cliente **escolhe o objetivo numa lista** do departamento e pode completar com um texto curto opcional, guiado por perguntas. O limite de tamanho fica a definir. O campo "Comportamento" de hoje some. | **Sim.** |

---

## 5. Decisões do time em 17/12

Não são do Luciano.

| Tema | Decisão |
|---|---|
| **T1** | O João monta a fundação. O plano está em `docs/fundacao.md`. |
| **T4** | Migrações em sequência (0001, 0002, 0003…). Antes de criar uma, atualizar a `main`; se duas colidirem, quem entrar por último renumera. |
| **T5** | **Substituída** pela resposta do Luciano à P7. Continua valendo: o atendimento não tem corte e a task de horários não mexe no webhook. Deixa de valer: "fora do horário o agente não transfere". |
| Nome da empresa | **Razão social** e **Nome fantasia** substituem o campo "nome". |
| Quem edita e publica a empresa | Do lado do cliente, só o **gestor**. E a **equipe Upp**. |
| Publicação da empresa | Os dados da empresa têm **rascunho e publicação próprios**. A publicação vale para **todos os agentes de uma vez** e tem **histórico separado** do histórico dos agentes. |
| Teste e atendimento | A conversa de teste usa o **rascunho** da empresa. O atendimento usa o **publicado**. |
| Publicar um agente | Exige que a empresa tenha sido **publicada ao menos uma vez**. A pendência é bloqueante, com o texto "Publique os dados da empresa antes de publicar o agente." |
| Aviso no editor do agente | Aparece quando a empresa tem alterações não publicadas. Quem edita a empresa vê o aviso **com link** para a tela da empresa; quem não edita vê **sem o link**. |
| Empresa nas instruções do agente | A linha "Empresa:" é o **nome fantasia**. A **razão social** entra no bloco "Dados da empresa" e o agente só a informa se perguntarem. O **CNPJ não entra** nas instruções: fica só no cadastro. |

---

## 6. Para o time (em aberto)

| # | Pergunta |
|---|---|
| **T11** | O horário do agente entra no **manifesto** (contrato painel e motor) como campo opcional. Isso sobe a `versao_contrato` (hoje `1`) ou não? |
| **T12** | Como ficam as tabelas de **rascunho e versões da empresa** (E4.12)? Seguem o modelo das versões dos agentes? |
| **T13** | Em qual etapa da revisão aparece a pendência da empresa nunca publicada, já que a empresa não é etapa do agente? Toca o contrato C3 (T6). |

As demais perguntas ao time (T2, T3 e T6 a T10) continuam na seção 6 do plano.

**Recados que saem destas respostas:**

- **Dono da E5:**
  - Publicar sem teste vale também para a versão restaurada. O aviso recomendando testar é da E5.
  - A conversa de teste usa o rascunho da empresa (hoje lê o cadastro atual).
  - Publicar um agente exige a empresa publicada ao menos uma vez: é uma pendência bloqueante a mais na validação e na revisão final.
  - O editor ganha o aviso de empresa com alterações não publicadas, ao lado do aviso de ajustes não publicados do agente.
- **Dono da E1 e quem mexe no atendimento:** o atendimento não corta fora do horário e o webhook não muda. O motor ganha uma conferência na ferramenta de transferência, e o manifesto ganha o horário do agente.
- **Quem usa o painel de referência:** ele diverge do Luciano em três pontos (fim da seção 1). Vale a resposta do Luciano.
