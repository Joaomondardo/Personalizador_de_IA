# Perguntas prioritárias: Personalizador v2 (parte do João)

17/12/2026 · Entregáveis E2, E4, E6 e E8. Os números (P e T) são os do `docs/plano-v2-joao.md`.

As 9 decisões do documento do Ruda não estão repetidas aqui.

---

## 1. Para o Luciano

São 5 perguntas, cada uma muda o código.

### 1.1 Fora do horário de atendimento, o que o agente faz? (P7)

> **Resposta provisória do time (17/12):** vale a opção **(b)**. Fora do horário o agente continua atendendo e não transfere, como já funciona hoje. Com horário vazio, não há restrição. Seguimos assim até o Luciano confirmar; se ele escolher a opção (a), a task de horários volta a mexer no atendimento.

Hoje existem dois comportamentos no histórico do projeto:

- **(a)** O agente **não responde** fora do horário. O sistema envia uma mensagem fixa de "fora do expediente" e não chama a IA. Era assim até 11/12.
- **(b)** O agente **continua atendendo** e só não transfere para uma pessoa. É assim desde 16/12.

> **Divergência com o painel de referência:** no painel do William (`docs/referencia/painel_configuracao_ia_uppchannel.html`), fora do horário o agente responde **só com a mensagem fixa**, que é a opção **(a)**. A resposta provisória do time é a **(b)**. Precisamos que o Luciano diga qual vale.

Precisamos também de:

0. **Formato do horário:** um único horário para todos os dias marcados, como no painel de referência, ou um horário por dia, com mais de uma faixa no mesmo dia, como no sistema antigo?
1. **Horário vazio:** se o agente não tem nenhum horário cadastrado, ele atende **24 horas** ou **não atende nunca**? O código antigo tratava como "não atende nunca", e isso derrubaria um agente esquecido sem horário.
2. **Repetição:** a mensagem fora do expediente vai **uma vez por conversa** ou **a cada mensagem** do contato?
3. **Feriados:** entram na v2?
4. **Fuso:** é sempre o de São Paulo?
5. **Horário da equipe:** a empresa tem hoje um "horário de atendimento da equipe". Ele continua ao lado do horário do agente (por exemplo, o agente atende 24 horas, mas só transfere no horário da equipe)?

### 1.2 Saudação e encerramento: texto exato ou orientação? (P3)

- **(a)** O contato recebe **exatamente** o texto que o cliente escreveu, enviado pelo sistema.
- **(b)** O texto **orienta** o agente, que pode adaptar à conversa.

Também:

1. A saudação vale **só na primeira mensagem** da conversa?
2. O encerramento é enviado **só quando o agente conclui o atendimento**?

### 1.3 Publicar exige teste? (P14)

A spec de 10/12 exigia teste antes de publicar e depois de restaurar uma versão. A versão de 17/12 tirou essa exigência e deixou só um aviso. O documento do Ruda pede "teste antes de publicar qualquer mudança".

- **(a)** O botão Publicar fica bloqueado até o cliente testar a versão atual.
- **(b)** Publicar só mostra um aviso "você ainda não testou".

Vale o mesmo para quem volta a uma versão anterior pelo histórico?

### 1.4 Tela de tom: quantos estilos e o que mais fica nela? (P1 + P2)

A tela atual, que foi elogiada, tem **6 estilos**: profissional, próximo, formal, consultivo, técnico e descontraído. O documento fala em "formal, próximo ou técnico".

1. Ficam os **6** ou só os **3**?
2. A tela tem ainda **"Formato das respostas"** (curtas, médias etc.) e **"Notas de tom"** (texto livre). Eles ficam? O formato se sobrepõe à escolha simples de formatação ("mensagens curtas ou longas") prevista para a etapa de IA.

### 1.5 Sugestões a partir do tom: textos prontos ou IA? (P16)

Ao escolher o tom, o sistema preenche o exemplo de resposta, a saudação e o encerramento.

- **Nossa proposta:** textos prontos, sem custo e sempre iguais. Começamos com **um conjunto por tom** e separamos por departamento depois.
- **Quem escreve esses textos?**

---

## 2. Propostas para confirmar (sim ou não)

Cada item traz a recomendação; basta responder sim ou não.

| # | Proposta | Recomendação |
|---|---|---|
| **P9** | Regras de conduta (liga e desliga), "Outras regras", "temas a evitar" e "sempre mencionar" ficam **numa etapa só**, "Respostas padrão". "Outras regras" fica como **lista de itens curtos** (um por linha), não como um texto grande. | **Sim.** Assim a checagem de regra conflitante funciona toda sem IA: sem custo e com resultado previsível. |
| **P10** | Habilidades ficam **só no editor do agente**, na etapa "O que o agente faz", com sim ou não. A tela "Habilidades" do menu sai para o cliente. | **Sim.** **Onde fica o liga e desliga por empresa:** hoje o gestor do cliente faz isso na tela do menu. Com a saída dela, essa escolha passa para a **Área da Upp → Empresas**, ao lado de "agentes liberados": a Upp define quais habilidades a empresa tem, o perfil limita por agente e o cliente só diz sim ou não em cada agente. O catálogo global continua na Área da Upp. |
| **P4** | A saudação é obrigatória para publicar. | **Sim.** Ela já vem preenchida pela sugestão do tom; o cliente só não pode deixá-la vazia. |
| **P5** | A "apresentação" citada na E2.2 faz parte da saudação, sem campo próprio. A sugestão já vem como "Olá, eu sou {{nome}}, da {{empresa}}…". | **Sim.** Menos um campo. |
| **P6** | Se o cliente editou a saudação e depois troca o tom, o sistema **pergunta antes** de substituir. Se não editou, substitui sozinho. | **Sim.** |
| **P8** | O destino da transferência dos "temas a evitar" é definido pela **Upp no catálogo**. Se o agente não tem transferência liberada, o cliente não consegue adicionar temas a evitar e vê uma explicação. "Sempre mencionar" vale quando o assunto for relacionado, não em toda resposta. | **Sim.** |
| **P11** | A pesquisa de satisfação aparece recolhida, desligada, em todos os agentes que podem concluir atendimento, com uma explicação curta escrita pela Upp. | **Sim.** |
| **P12** | Razão social e CNPJ são cadastrados pela **Upp** (Área da Upp → Empresas); o cliente vê sem editar. Nome fantasia, setor, diferenciais e público continuam editáveis pelo cliente. A empresa sai do editor do agente e vira uma tela própria. | **Sim.** |
| **P13** | O histórico mostra as **versões publicadas**, cada uma com autor, data, nota e o que mudou por parte do agente. O rascunho atual aparece no topo como "não publicado". As alterações salvas uma a uma não aparecem. | **Sim.** Mostrar cada salvamento encheria a tela. |
| **P15** | O guia da equipe Upp é **separado** (tarefas da Área da Upp). Os dois guias abrem já filtrados pela etapa em que a pessoa está. | **Sim.** |
| **P17** | Em "Quem é o agente", o cliente **escolhe o objetivo numa lista** do departamento e pode completar com um texto curto opcional, guiado por perguntas. O limite de tamanho fica a definir. O campo "Comportamento" de hoje some. | **Sim.** |

---

## 3. Para o time

| # | Pergunta |
|---|---|
| **T1** | **Respondida em 17/12:** o João monta a fundação. O plano está em `docs/fundacao.md`. |
| **T4** | **Respondida em 17/12:** migrações em sequência (0001, 0002, 0003…). Antes de criar uma, atualizar a `main`; se duas colidirem, quem entrar por último renumera. |
| **T5** | **Respondida em 17/12:** o atendimento segue como na `main` antiga. Fora do horário o agente continua atendendo e não transfere; a E4.7 não mexe no webhook. Vale como resposta provisória à P7. |
