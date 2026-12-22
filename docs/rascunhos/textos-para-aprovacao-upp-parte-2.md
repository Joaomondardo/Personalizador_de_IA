# RASCUNHO PARA APROVAÇÃO DA UPP (parte 2)

> **Nada neste arquivo é oficial até a Upp aprovar**, menos o que está marcado **[APROVADO]** (seção 2, João, 22/12/2026, 00h04). São propostas para a Upp ler, mudar e aprovar. Nenhum texto daqui deve ir para o produto sem a aprovação.

17/12/2026, decisões do João em 18/12/2026, revisado em 18/12/2026 · Continua o rascunho anterior (`docs/rascunhos/textos-para-aprovacao-upp.md`, chamado aqui de "parte 1"). Traz os textos que ainda estavam pendentes nas especificações.

> **Revisão de 18/12.** Mudanças nas propostas desta parte, para a Upp validar junto:
> - Seção 1: saudações e encerramentos com folga no limite de 119 caracteres, inclusive se a Upp escolher "assistente da {{empresa}}"; encerramentos sem "Obrigado" (o agente pode ter nome feminino); Formal sem "Atendimento concluído"; Profissional sem repetir "ajudar".
> - Seção 2: nota sobre a posição da instrução ("abaixo").
> - Seção 7.1: frase de "Duplicar" de volta na confirmação (a v2 tem "Duplicar", decisão de 18/12).
> - Seção 9 (nova): ajustes em dois textos que já estão na tela "Sobre a empresa" e no histórico do agente.
> - O texto anterior de cada item mudado está no histórico do git (commit `eb2ed1d`).

Como ler:
- Cada seção diz **onde o texto aparece**, **quem lê** e o **texto proposto**.
- Onde o texto é cópia do sistema antigo, está marcado **[CÓPIA DO ANTIGO]**. O que é novo está marcado **[PROPOSTA]**.
- `{{nome}}` é o nome do agente e `{{empresa}}` é o nome fantasia da empresa. Os marcadores ficam guardados no campo e o sistema troca os dois pelos valores reais a cada conversa.
- `{número}` e `{dia}` são espaços que o sistema preenche.
- **Decisão (João):** decisão tomada pelo João em 18/12, que vale para o texto.
- **Dúvida:** marca algo que ainda não foi decidido e de que o texto depende.
- Os caminhos de arquivo e os nomes técnicos estão no fim, no apêndice "Referências técnicas".

---

## 1. Sugestões de saudação e de encerramento por tom

**Onde aparece:** na etapa de identidade do agente. Os campos "Saudação" e "Encerramento" já vêm preenchidos com a sugestão do tom escolhido. O cliente pode editar e pode voltar à sugestão.
**Quem lê:** o cliente, na tela. O agente recebe o texto como **base**: ele não repete o texto palavra por palavra.

O que já está decidido e vale para estes textos:
- A saudação vale só na **primeira mensagem** da conversa. A apresentação do agente faz parte da saudação.
- Nova conversa = novo atendimento no Uppchannel (ver seção 2).
- O encerramento vale só quando o **atendimento termina**.
- A saudação é obrigatória para publicar. O encerramento é opcional (João, 18/12).

| Tom | Saudação [PROPOSTA] | Encerramento [PROPOSTA] |
|---|---|---|
| **Profissional e Acolhedor** | "Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer atender você. Como posso ajudar?" | "Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!" |
| **Natural e Próximo** | "Oi! Aqui é {{nome}}, da {{empresa}}. Me conta, como posso te ajudar?" | "Valeu por falar com a gente! Qualquer coisa, é só chamar." |
| **Formal e Objetivo** | "Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?" | "A {{empresa}} agradece o contato. Até logo." |
| **Consultivo e Persuasivo** | "Olá! Eu sou {{nome}}, da {{empresa}}. Me conta o que você precisa, que eu te ajudo a achar a melhor opção." | "Agradeço a conversa! Se surgir outra dúvida ou se quiser comparar opções, é só chamar." |
| **Técnico e Didático** | "Olá. Sou {{nome}}, da {{empresa}}. Descreva sua dúvida com detalhes e eu explico passo a passo." | "Espero ter explicado tudo com clareza. Se algum passo ficar com dúvida, é só chamar." |
| **Descontraído e Humanizado** | "Oi, tudo bem? Aqui é {{nome}}, da {{empresa}}! Pode mandar, como posso te ajudar?" | "Foi ótimo falar com você! Precisando, é só chamar. Até mais!" |

Os textos são curtos de propósito: o maior tem **106 caracteres** antes de trocar `{{nome}}` e `{{empresa}}` (limite: 119). A folga deixa o cliente acrescentar algumas palavras sem bater no limite.

**Decisão (João):** `{{nome}}` e `{{empresa}}` ficam como marcadores no campo e são trocados **a cada conversa**, quando as instruções do agente são montadas. Mudar o nome do agente ou o nome fantasia atualiza a saudação e o encerramento sozinhos. Como a troca só acontece na conversa, e publicar o agente já exige a empresa publicada, sempre existe um nome fantasia para usar.

**Ajuda do campo, para o cliente entender os marcadores** [PROPOSTA]:

> {{nome}} vira o nome do agente e {{empresa}} vira o nome da empresa em cada conversa. Se você mudar um dos dois, o texto acompanha.

**Para a Upp escolher:** "da {{empresa}}" pode soar estranho com alguns nomes (ex.: nomes que pedem "do"). Alternativa: "Eu sou {{nome}}, assistente da {{empresa}}". Com "assistente", cada saudação ganha 11 caracteres e a maior (Consultivo) fica com **117**: todas continuam dentro dos 119.

---

## 2. Instrução fixa sobre a saudação e o encerramento

**Onde aparece:** nas instruções do agente, fora do bloco que o cliente escreve, logo antes da saudação e do encerramento do cliente.
**Quem lê:** só o agente. O cliente não vê.

**[APROVADO]** pelo João em 22/12/2026, 00h04, como está.

> A saudação e o encerramento abaixo foram escritos pela empresa. Use os dois como base, com as suas palavras e no tom do atendimento. Não copie o texto palavra por palavra se isso deixar a conversa estranha.
>
> Use a saudação só na primeira mensagem da conversa. Não cumprimente de novo nas mensagens seguintes.
>
> Use o encerramento só quando o atendimento terminar.
>
> Quando for concluir o atendimento pela ação "concluir atendimento", escreva sempre a despedida da ação usando o encerramento como base.

**Para implementar:** a instrução diz "a saudação e o encerramento **abaixo**", então ela precisa entrar nas instruções **antes** dos dois textos do cliente. Se a ordem mudar, troque "abaixo" por "desta seção".

**Observação:** esta instrução só vale como pedido ao agente. O sistema não garante que ele obedeça e **nunca** envia o encerramento como texto fixo. A conversa de teste serve para conferir.

**Decisão (João):** nova conversa = **novo atendimento no Uppchannel**. Se o contato abre um atendimento novo, o agente cumprimenta de novo, mesmo que a memória do agente seja por contato.

---

## 3. Pergunta ao trocar o tom com saudação ou encerramento editados

**Onde aparece:** na etapa de tom, quando o cliente escolhe outro tom e já tinha editado a saudação, o encerramento ou os dois.
**Quem lê:** o cliente.

**Decisão (João):** o texto que **não** foi editado troca sozinho pela sugestão do novo tom, sem perguntar. A pergunta aparece só para o texto que o cliente editou.

**Só a saudação foi editada** [PROPOSTA]:

> **Trocar também a saudação?**
> Você editou a saudação deste agente. O encerramento já foi trocado pela sugestão do novo tom.
> Botões: **Usar a sugestão do novo tom** e **Manter a minha saudação**

**Só o encerramento foi editado** [PROPOSTA]:

> **Trocar também o encerramento?**
> Você editou o encerramento deste agente. A saudação já foi trocada pela sugestão do novo tom.
> Botões: **Usar a sugestão do novo tom** e **Manter o meu encerramento**

**Os dois foram editados** [PROPOSTA]:

> **Trocar também a saudação e o encerramento?**
> Você editou a saudação e o encerramento deste agente. O novo tom tem sugestões próprias para esses textos.
> Botões: **Usar as sugestões do novo tom** e **Manter os meus textos**

---

## 4. Pendências de publicação

**Onde aparecem:** na lista do que falta para publicar o agente (revisão final e botão Publicar). Enquanto existirem, o agente não pode ser publicado.
**Quem lê:** o cliente.

| Pendência | Texto antigo | Texto proposto |
|---|---|---|
| Horário da equipe não definido | **[CÓPIA DO ANTIGO]** "Sem faixas de horário, o agente sempre responderá com a mensagem de fora do expediente." (era só um aviso, e com outro sentido; não serve mais) | **[PROPOSTA]** "Cadastre o horário de atendimento da equipe. O agente atende a qualquer hora e usa esse horário para avisar quando a equipe está disponível." |
| Saudação vazia | **[CÓPIA DO ANTIGO]** "Escreva a saudação que o agente usa ao iniciar a conversa." | **[PROPOSTA]** "Escreva a saudação que o agente usa no início da conversa." |
| Encerramento vazio | (não existia) | **Sai (encerramento opcional, João, 18/12).** O texto proposto antes era "Escreva o encerramento que o agente usa quando o atendimento termina." |

---

## 5. Erro de faixa de horário inválida

**Onde aparece:** na etapa de horários, junto da faixa com problema, quando o início não vem antes do fim.
**Quem lê:** o cliente.

**Texto antigo** [CÓPIA DO ANTIGO]:

> A faixa de horário {número} é inválida: o início precisa ser antes do fim.

**Texto proposto** [PROPOSTA]:

> O horário de início precisa ser antes do horário de fim. Se o atendimento passa da meia-noite, cadastre duas faixas: uma até 24:00 e outra a partir de 00:00 no dia seguinte.

O texto aparece ao lado da faixa, então não precisa do número dela.

**Faixas juntadas.** Faixas que se sobrepõem ou que só encostam no mesmo dia **não** dão erro: o sistema junta as duas ao salvar.

**Decisão (João):** mostrar um aviso curto quando isso acontece.

**Aviso de faixas juntadas** [PROPOSTA], aparece depois de salvar, junto do dia:

> As faixas de {dia} se encontravam e foram juntadas em uma só.

---

## 6. Pesquisa de satisfação: sai da v2

**Decisão (João):** a pesquisa de satisfação não faz sentido em nenhum agente e **sai da v2**. O bloco não aparece na tela, o cliente não tem como ligar, e a ação "concluir atendimento" sempre pede ao Uppchannel para **não enviar** a pesquisa.

Por isso esta parte **não propõe** texto de explicação nem rótulos de opções. Os textos do antigo sobre a pesquisa saem da tela.

---

## 7. Histórico de versões: estado vazio e confirmação ao restaurar

### 7.1 Agente

**Onde aparece:** na página de histórico do agente.
**Quem lê:** o cliente. A confirmação aparece só para quem pode restaurar (gestor).

**Estado vazio** [CÓPIA DO ANTIGO], proposta de **manter**:

> **Nenhuma versão publicada ainda**
> Quando você publicar o agente, a primeira versão aparece aqui.

**Confirmação ao restaurar** [CÓPIA DO ANTIGO], proposta de **manter**:

> **Restaurar a versão {número} para o rascunho?**
> A configuração desta versão vai para o rascunho. **Isso não publica nada**: a versão vigente continua atendendo até você publicar de novo.
> Botões: **Restaurar para o rascunho** e **Cancelar**

**Confirmação quando o rascunho atual tem alterações não publicadas** [PROPOSTA], a partir do antigo:

> **Substituir o rascunho atual?**
> O rascunho atual tem alterações que ainda não foram publicadas. Elas serão substituídas pela versão {número} e não poderão ser recuperadas por aqui. Para guardar o rascunho atual, duplique o agente antes.
> Botões: **Substituir o rascunho** e **Cancelar**

**Decisão (18/12):** a v2 tem "Duplicar" no menu do agente (respostas, seção 5.3, item 10). Por isso a frase sobre guardar o rascunho volta, no fim do texto da confirmação acima [PROPOSTA]: "Para guardar o rascunho atual, duplique o agente antes."

Depois de restaurar, vale o aviso já proposto na parte 1, seção 8: "Esta versão voltou como rascunho. Recomendamos testar o agente antes de publicar."

### 7.2 Dados da empresa

**Onde aparece:** no histórico, dentro da tela "Sobre a empresa".
**Quem lê:** o cliente. A confirmação aparece só para quem pode restaurar (gestor do cliente e equipe Upp).

**Estado vazio** [PROPOSTA]:

> **Nenhuma versão publicada ainda**
> Quando você publicar os dados da empresa, a primeira versão aparece aqui.

**Confirmação ao restaurar** [PROPOSTA]:

> **Restaurar a versão {número} dos dados da empresa?**
> Os dados desta versão vão para o rascunho da empresa. **Isso não publica nada**: os agentes continuam usando os dados publicados até você publicar de novo.
> Botões: **Restaurar para o rascunho** e **Cancelar**

**Confirmação quando o rascunho da empresa tem alterações não publicadas** [PROPOSTA]:

> **Substituir o rascunho atual?**
> Os dados da empresa têm alterações que ainda não foram publicadas. Elas serão substituídas pela versão {número} e não poderão ser recuperadas por aqui.
> Botões: **Substituir o rascunho** e **Cancelar**

A empresa não tem conversa de teste própria, então aqui não entra o aviso de testar.

---

## 8. Busca do guia

**Onde aparece:** na busca do guia rápido (página Guias e guia no topo do editor).
**Quem lê:** o cliente e a equipe Upp, cada um no seu guia.

**Nada encontrado.** Textos antigos [CÓPIA DO ANTIGO]: "Nenhum guia encontrado" e "Tente outra palavra ou limpe a busca para ver todos os guias."

Texto proposto [PROPOSTA]:

> **Nenhuma tarefa encontrada**
> Tente outra palavra, ou veja a lista de tarefas abaixo.

Abaixo do texto aparece a lista de tarefas, em vez de uma tela vazia.

**Ver todas as tarefas** [PROPOSTA], rótulo do controle que tira o filtro da etapa atual:

> Ver todas as tarefas

Este controle só existe se a P15 for aprovada (o guia abre já filtrado pela etapa em que o cliente está).

---

## 9. Ajustes em textos que já estão na tela (revisão de 18/12)

Estes textos já estão no produto como provisórios. A proposta muda só a redação; o código ainda usa o texto atual até a Upp aprovar.

**Confirmação de descartar o rascunho da empresa.** Hoje o texto não diz que as alterações se perdem.

| Atual | Proposto [PROPOSTA] |
|---|---|
| **Descartar as alterações não publicadas?** O rascunho volta a ser igual à última versão publicada. | **Descartar as alterações não publicadas?** O rascunho volta a ser igual à última versão publicada. As alterações não publicadas serão perdidas. |

**Aviso depois de restaurar uma versão** (agente e dados da empresa). "Publique para valer" soa informal.

| Atual | Proposto [PROPOSTA] |
|---|---|
| Versão {número} copiada para o rascunho. Nada foi publicado: publique para valer. | Versão {número} copiada para o rascunho. Nada foi publicado: publique para que ela passe a valer. |

---

## 10. Catálogo de agentes (E1.1, E1.2 e E7.1) **PENDENTE**

> **Autor:** Deivity (dono da E1 e da E7.1). **Fonte:** decisões de 18/12 (rodada 6) e respostas do João de 18/12: o catálogo é o perfil de agente; os textos genéricos são rascunhados a partir das fichas do Ruda, **sem nenhum dado de cliente real**, e ficam PENDENTE até a Upp aprovar.
> **Onde está no código:** `painel/api/scripts/lib/seed-dados.mjs` (`DEFINICOES_CATALOGO`). Em produção os 8 modelos nascem **em rascunho** no catálogo; a Upp publica pela tela (aba "Catálogo" do perfil) depois de aprovar. No seed de desenvolvimento entram publicados os 4 aprovados.
> **Obrigatórios:** nome, saudação e horário valem para todos (18/12). Os demais por modelo são **[PROPOSTA]** a partir das colunas "Obrigatório" da matriz do Ruda (`e1-4-matriz-campos-permissoes-agentes-upp.md`).

### 10.1 Os 8 modelos

### Financeiro (entra no catálogo) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Atende dúvidas financeiras: segunda via, títulos, comprovantes e notas. Encaminha à equipe o que precisa de decisão humana.

**Função (só a Upp vê; vai nas instruções):** Você é o agente do Financeiro da empresa. Identifica o contato e a solicitação, responde dúvidas financeiras usando só a base de conhecimento e as ferramentas liberadas, e registra o que o contato enviar. Não negocia valores, não concede desconto nem prazo e não confirma pagamento sem o retorno da ferramenta. O que depende de decisão humana vai para a equipe do Financeiro.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`

**Objetivos que o cliente pode escolher:**

- **Enviar segunda via e tirar dúvidas de cobrança** (`segunda-via`): Ajuda o contato a encontrar boletos, notas e títulos em aberto.
  - Pergunta-guia: Quais documentos o contato costuma pedir?
  - Pergunta-guia: Onde ficam as orientações oficiais de pagamento?
- **Receber comprovantes e registrar solicitações** (`comprovantes`): Recebe comprovantes e passa para a equipe o que precisa de conferência.
  - Pergunta-guia: Quem confere os comprovantes?

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `transferir_para_atendente`, `concluir_atendimento`

### SDR (entra no catálogo) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Recebe interessados, entende o interesse e a região, faz uma qualificação mínima e encaminha à equipe comercial certa.

**Função (só a Upp vê; vai nas instruções):** Você é o SDR da empresa. Recebe o interessado, entende o que ele procura e de onde fala, faz uma qualificação mínima e encaminha para a equipe comercial responsável. Usa só a base de conhecimento para falar de produtos e regiões atendidas. Não inventa preço, estoque nem prazo e não repete perguntas que o contato já respondeu.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`, `objetivo.descricao`

**Objetivos que o cliente pode escolher:**

- **Qualificar e encaminhar interessados** (`qualificar`): Entende o interesse e encaminha para a equipe certa.
  - Pergunta-guia: Que informações separam um interessado pronto para o comercial?
  - Pergunta-guia: Quais regiões ou unidades a empresa atende?
- **Registrar o interessado no CRM** (`registrar-crm`): Cria ou atualiza o card do interessado antes de encaminhar.
  - Pergunta-guia: Em qual etapa do CRM o card deve nascer?

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `criar_card_crm`, `alterar_card_crm`, `anotar_card`

### SDR consultivo (entra no catálogo) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Entende a necessidade, pesquisa produtos na base e qualifica antes de encaminhar ao vendedor. Também faz a triagem de outros assuntos.

**Função (só a Upp vê; vai nas instruções):** Você é o SDR consultivo da empresa. Entende a necessidade do contato, pesquisa produtos e aplicações na base de conhecimento e apresenta no máximo três opções por mensagem. Qualifica antes de encaminhar ao vendedor. Demandas de outros setores vão para a equipe responsável. Não inventa preço, estoque, frete, prazo nem compatibilidade: sem fonte, diz que não sabe e encaminha.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`, `objetivo.descricao`

**Objetivos que o cliente pode escolher:**

- **Entender a necessidade e indicar produtos** (`consultoria`): Pesquisa na base e apresenta opções antes de encaminhar ao vendedor.
  - Pergunta-guia: Quais categorias de produto a empresa vende?
  - Pergunta-guia: Que perguntas ajudam a entender a aplicação?
- **Fazer a triagem de outros assuntos** (`triagem-setores`): Encaminha financeiro, assistência e lojas para a equipe responsável.
  - Pergunta-guia: Quais setores recebem atendimento?

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `transferir_para_atendente`, `criar_card_crm`, `anotar_card`

### Recepcionista / Triagem (entra no catálogo) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Faz o primeiro contato, entende a demanda e encaminha para o setor certo, com uma pergunta por vez.

**Função (só a Upp vê; vai nas instruções):** Você é o agente de recepção da empresa. Faz o primeiro contato, entende a demanda com uma pergunta por vez e encaminha para o setor responsável. Consulta a base de conhecimento antes de responder sobre a empresa. Não cota, não aprova e não promete nada em nome dos setores. Casos urgentes ou pedidos de falar com uma pessoa vão direto para a equipe.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`

**Objetivos que o cliente pode escolher:**

- **Entender a demanda e encaminhar ao setor certo** (`triagem`): Identifica o assunto e transfere para a equipe responsável.
  - Pergunta-guia: Quais setores recebem atendimento e o que cada um resolve?
  - Pergunta-guia: O que conta como urgente?

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `transferir_para_atendente`, `criar_card_crm`

### Vendedor (fica em rascunho) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Conduz o interessado da descoberta até a oferta, com produtos e condições oficiais. Modelo em validação.

**Função (só a Upp vê; vai nas instruções):** Você é o vendedor da empresa. Entende a necessidade, apresenta produtos e condições usando só dados oficiais da base e envia o link de compra só depois de um aceite claro. Não cria desconto nem condição que não esteja na base. Pós-venda, rastreio e problemas de pedido vão para a equipe responsável.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`, `objetivo.descricao`

**Objetivos que o cliente pode escolher:**

- **Conduzir até a compra** (`vender`): Descoberta, apresentação e oferta com condições oficiais.

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `criar_card_crm`, `alterar_card_crm`, `marcar_resultado_card`

### Customer Success (fica em rascunho) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Acompanha o cliente depois da contratação: implantação, uso, dúvidas e riscos. Também cobre o pós-venda. Modelo em validação.

**Função (só a Upp vê; vai nas instruções):** Você é o agente de Customer Success da empresa. Acompanha o cliente depois da contratação, orienta sobre o que foi contratado usando a base de conhecimento e registra feedback. Risco de cancelamento, insatisfação ou conflito vão para a equipe responsável. Não inventa métricas nem promete resultados.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`

**Objetivos que o cliente pode escolher:**

- **Acompanhar a implantação e o uso** (`acompanhar`): Orienta e registra feedback depois da contratação.

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `anotar_card`

### Suporte (fica em rascunho) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Recebe dúvidas e problemas, orienta procedimentos da base e encaminha o que precisa de um técnico. Modelo em validação.

**Função (só a Upp vê; vai nas instruções):** Você é o agente de Suporte da empresa. Entende o problema, coleta o contexto necessário e orienta só procedimentos da base de conhecimento. Nunca pede senha nem código de acesso. O que não estiver na base, ou depender de um técnico, vai para a equipe de suporte. Não promete prazo de solução.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`

**Objetivos que o cliente pode escolher:**

- **Orientar e encaminhar problemas** (`resolver`): Resolve com a base o que for possível e encaminha o resto.

**Habilidades liberadas:** `consultar_base`, `consultar_contato`, `transferir_para_equipe`, `transferir_para_atendente`, `concluir_atendimento`

### Gestor de Atendimento (fica em rascunho) **PENDENTE**

**Descrição (o cliente lê ao escolher):** Apoia a gestão do atendimento com resumos e indicadores disponíveis. Não decide pelo gestor. Modelo em validação.

**Função (só a Upp vê; vai nas instruções):** Você apoia o gestor do atendimento. Resume informações e indicadores que estiverem disponíveis na base de conhecimento e sugere pontos de atenção. Não inventa números nem causas e não toma decisões administrativas: recomenda, e o gestor decide.

**Campos obrigatórios:** `identidade.nome`, `identidade.saudacao`, `horarios.faixas`, `conhecimento.bases`

**Objetivos que o cliente pode escolher:**

- **Resumir a operação** (`resumir`): Resume indicadores disponíveis e aponta pontos de atenção.

**Habilidades liberadas:** `consultar_base`

### 10.2 Textos de tela **PENDENTE**

| Onde | Texto |
|---|---|
| Lista de agentes, botão principal (antes "Novo agente") | Escolher no catálogo |
| Janela de escolha, título | Escolher no catálogo |
| Janela de escolha, descrição | Escolha um agente do catálogo da Upp e dê um nome. Você ajusta o resto no editor. |
| Janela de escolha, rótulo da lista | Agente do catálogo |
| Janela de escolha, erro sem escolha | Escolha um agente do catálogo. |
| Janela de escolha, catálogo vazio | **O catálogo está vazio.** A Upp ainda não publicou agentes no catálogo da sua empresa. Fale com a Upp para começar. |
| Janela de escolha, erro ao carregar | Não foi possível carregar o catálogo de agentes. |
| Lista vazia, descrição | Escolha um agente no catálogo, dê um nome e personalize. Ele só atende clientes depois de publicado. |
| Arquivar (aviso) | Agente arquivado. O histórico foi preservado. |
| Restaurar (aviso) | Agente restaurado. |
| Guia do cliente (substitui "Limite de agentes") | **Escolher um agente no catálogo.** Os agentes nascem do catálogo da Upp. Na lista de agentes, use Escolher no catálogo, escolha o agente e dê um nome. Ele nasce como rascunho e só atende clientes depois de publicado. Não há limite de agentes: escolha no catálogo quantos precisar. Para ter dois agentes do mesmo tipo, por exemplo um para cada equipe, use Duplicar no agente que já existe. Arquivar tira o agente do atendimento sem apagar nada. Restaurar traz o agente de volta. |
| Área da Upp, aba da empresa (antes "Acesso e limite") | Acesso |
| Área da Upp, nova empresa (aviso) | Empresa criada. Quando ela estiver pronta, libere o acesso. |
| Área da Upp, perfil, aba nova | Catálogo |
| Aba Catálogo, situação | **Publicado no catálogo.** Só os agentes publicados aparecem para o cliente escolher. Os agentes que já nasceram deste modelo continuam funcionando se ele voltar para rascunho. |
| Aba Catálogo, obrigatórios | **Campos obrigatórios.** O cliente precisa preencher estes campos para publicar o agente. Nome, saudação e horário valem para todos os agentes. |
| Aba Catálogo, objetivos | **Objetivos que o cliente pode escolher.** O cliente escolhe o objetivo do agente nesta lista. Perguntas-guia e exemplos ajudam a completar: um por linha. |

### 10.3 Pendência de campo obrigatório (E1.4) **PENDENTE**

Aparece na etapa do campo quando um campo marcado como obrigatório no agente do catálogo está vazio. Impede só a publicação: o cliente continua podendo testar. Saudação, horário, objetivo e dados da empresa têm texto próprio (SAU-3, HOR-3, "Quem é o agente" e EMP-5).

| Campo | Texto |
|---|---|
| `identidade.encerramento` | Preencha o encerramento antes de publicar. |
| `regras.conduta` | Preencha as regras de conduta antes de publicar. |
| `regras.cliente` | Preencha as regras da empresa antes de publicar. |
| `habilidades.ativas` | Preencha as habilidades do agente antes de publicar. |
| `conhecimento.bases` | Preencha a base de conhecimento antes de publicar. |
| Qualquer outro campo, sem texto próprio | Falta preencher um campo obrigatório antes de publicar. |

### 10.4 Pendência de card obrigatório da base (E3) **PENDENTE**

Aparece na etapa "Conhecimento" quando um card marcado como obrigatório no agente do catálogo não tem nenhum item pronto nas bases vinculadas. Impede só a publicação: o cliente continua podendo testar. Item ainda em processamento ou com erro não conta.

| Situação | Texto |
|---|---|
| Card com título | Preencha o card "{título do card}" da base antes de publicar. |
| Card sem título | Falta preencher um card obrigatório da base antes de publicar. |

Os títulos, o "para que serve", os campos e os exemplos dos cards dos 4 agentes publicados foram aprovados pelo João em 18/12 e estão em `painel/api/scripts/lib/seed-dados.mjs` (`CARDS_BASE`). Os exemplos são inventados.

## Notas para quem revisa

- **Nome do produto:** a grafia é **"Uppchannel"**, com c minúsculo (confirmada pelo Luciano). Neste arquivo, o produto aparece só em notas e decisões, não em texto que o cliente lê.
- Os nomes de agente e de empresa nos exemplos não aparecem: ficam os marcadores `{{nome}}` e `{{empresa}}`. Nada aqui descreve dados reais de empresa.
- Textos que esta parte **não** traz porque já estão na parte 1: os 6 tons, a orientação de fora do expediente, a instrução de horário, a recusa e o aviso padrão da transferência, os avisos da empresa, o aviso de testar antes de publicar e a instrução da razão social.

---

## Apêndice: Referências técnicas

Para quem for implementar. A Upp não precisa ler esta parte.

**Origem deste rascunho**
- Especificações: `docs/especificacoes/` no branch `docs/joao-especificacoes` (`dev-362-tom.md`, `dev-364-horarios.md`, `dev-364-saudacao-e-pesquisa.md`, `dev-366-historico.md`, `dev-368-guia.md`).
- Decisões: `docs/respostas-luciano-2026-12-17.md` no branch `docs/joao-respostas-luciano` (seções 3, 5.1 e 5.2).
- API conferida na base (`origin/main`); web conferido no antigo (`$HOME\uppia-antigo`, f25a563, somente leitura). Abreviações: `API` = `painel/api/src`, `WEB` = `painel/web/src/app`.

**Seção 1: sugestões por tom**
- Serviço proposto `sugerir(tom, departamento, nomeDoAgente, nomeFantasia)` (plano E2.2; `dev-362-tom.md`). Marcadores `{{nome}}` e `{{empresa}}`.
- Campos `identidade.saudacao` e `identidade.encerramento` (existiam em 5d5ef71, `config-agente.ts:18`; removidos em 8da2381).
- Contagem (revisão de 18/12): a maior sugestão (saudação do tom consultivo) tem 106 caracteres com os marcadores; com "assistente da {{empresa}}", 117. Limite: 119.
- Os campos guardam os marcadores; a troca por nome do agente e nome fantasia **publicado** acontece ao montar as instruções a cada execução (decisão do João), no mesmo ponto em que os dados da empresa entram hoje (`DadosEmpresaPromptUseCase`, base, `API/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts:15`). O teste usa o rascunho da empresa, como já decidido.
- O limite de caracteres desses campos continua em aberto na especificação (`dev-364-saudacao-e-pesquisa.md`, perguntas abertas).

**Seção 2: instrução fixa**
- Nas instruções compiladas, junto das linhas "Saudação ao iniciar a conversa:" e "Encerramento:" (5d5ef71, `prompt-compiler.ts:217-218`). Na base, `compilarPrompt` em `API/modulos/agentes/domain/services/prompt-compiler.ts:519-625`.
- A despedida da ação é o parâmetro `despedida` de "concluir atendimento" (base, `API/modulos/acoes/domain/services/regras-acao.ts:199-202`); a ação não tem despedida configurada (`configConcluirSchema`, `API/compartilhado/domain/config-acoes.ts:161`).

**Seção 4: pendências**
- Nomes propostos: `HORARIO_NAO_DEFINIDO`, `SAUDACAO_OBRIGATORIA` (de 5d5ef71, `validacao-publicacao.ts:130`) e `ENCERRAMENTO_OBRIGATORIO`. Aviso antigo `SEM_HORARIOS` em 5d5ef71, `validacao-publicacao.ts:136-137`.
- Base: `validarPublicacao` em `API/modulos/agentes/domain/services/validacao-publicacao.ts:116`.

**Seção 3: troca de tom**
- O sistema precisa saber se cada texto foi editado (diferente da sugestão do tom atual) para decidir entre trocar sozinho e perguntar.

**Seção 5: faixa inválida**
- Erro `FAIXA_INVALIDA` em 5d5ef71, `validacao-publicacao.ts:134`; regra `faixaValida` nas linhas 113-115 (removida em 203aa7a). Fim "24:00" aceito (4ª rodada); faixas sobrepostas ou que só encostam são juntadas ao salvar (4ª rodada e decisão do João).

**Seção 6: pesquisa de satisfação (sai da v2)**
- O que muda no código: `CSAT_PADRAO = 'NEVER'` **fixo**, sem opção na tela.
- Base: `CSAT_PADRAO` em `API/compartilhado/domain/config-acoes.ts:114` passa a `'NEVER'`. O campo `csat` de `configConcluirSchema` (l.161) deixa de ser aceito do cliente, ou é ignorado (a decidir na implementação). `config.csat ?? CSAT_PADRAO` em `API/modulos/acoes/domain/services/regras-acao.ts:202` passa a usar sempre `'NEVER'`. O envio continua como `csatSurveyRule` em `API/modulos/canais/infrastructure/adapters/uppchannel/mapeamento-uppchannel.ts:117-121`.
- Web (antigo): sai o bloco da pesquisa em `WEB/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx:459-488` (`OPCOES_CSAT` e textos l.473-478) e o `CSAT_PADRAO` de `acoes.ts:35`.
- O efeito real (nenhuma pesquisa enviada) só se confirma com um token real, fora do modo demonstração.

**Seção 7: histórico**
- Antigo: `WEB/(app)/agentes/[id]/versoes/conteudo.tsx`, estado vazio na linha 186, confirmações nas linhas 214-228.
- Base: `POST /agents/:id/versions/:n/restore`; erro `CONFIRMACAO_NECESSARIA` em `API/modulos/agentes/application/use-cases/restaurar-versao.use-case.ts:63`. Rotas da empresa propostas em `dev-364-dados-empresa.md`.

**Seção 8: guia**
- Antigo: `WEB/_componentes/Guias.tsx`, busca na linha 67, textos de nada encontrado nas linhas 70 e 86.

---

## A aplicar nas especificações depois da main

As decisões do João de 18/12 entram só neste rascunho por enquanto. As branches `docs/joao-especificacoes` e `docs/joao-respostas-luciano` estão indo para a `main` e não foram alteradas. Depois que entrarem, aplicar:

1. **Marcadores trocados a cada conversa** (`{{nome}}` e `{{empresa}}` ficam no campo; mudar o nome atualiza sozinho): `docs/especificacoes/dev-362-tom.md` (serviço de sugestões) e `docs/especificacoes/dev-364-saudacao-e-pesquisa.md` (modelo de dados e instruções).
2. **Nova conversa = novo atendimento no Uppchannel** (cumprimenta de novo): `docs/especificacoes/dev-364-saudacao-e-pesquisa.md` (instrução fixa e testes).
3. **Troca de tom:** o texto não editado troca sozinho; a pergunta só para o editado: `docs/especificacoes/dev-362-tom.md` (tela de tom) e `docs/especificacoes/dev-364-saudacao-e-pesquisa.md` (estado Rascunho da tela de identidade).
4. **Aviso de faixas juntadas:** `docs/especificacoes/dev-364-horarios.md` (telas e testes).
5. **Pesquisa de satisfação sai da v2** (bloco some, `CSAT_PADRAO = 'NEVER'` fixo): `docs/especificacoes/dev-364-saudacao-e-pesquisa.md` (E4.10 e E4.13).

Também registrar as cinco decisões em `docs/respostas-luciano-2026-12-17.md`, como decisões do João.

**Revisão de 18/12 (seção 9)**
- Descartar: `painel/web/src/app/_componentes/dados-empresa/textos.ts:70` (`descartarTitulo`) e o texto da linha seguinte.
- Restaurar: `painel/web/src/app/_componentes/dados-empresa/textos.ts:134` (`restaurada`) e `painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx:146`.
