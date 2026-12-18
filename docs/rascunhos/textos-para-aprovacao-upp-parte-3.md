# RASCUNHO PARA APROVAÇÃO DA UPP (parte 3)

> **Nada neste arquivo é oficial até a Upp aprovar.** São propostas para a Upp ler, mudar e aprovar. Nenhum texto daqui deve ir para o produto sem a aprovação.

18/12/2026 · Continua as partes 1 e 2 (`docs/rascunhos/textos-para-aprovacao-upp.md` e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md`). Traz os textos pedidos pelas especificações novas da DEV-364 e da DEV-365 e as explicações da tela Integração (E7.3).

Como ler:
- Cada texto diz **onde aparece**, **quem lê** e o **limite de caracteres**.
- O limite marcado **[PROPOSTA]** é uma sugestão para a tela não quebrar; não é regra decidida. O número entre parênteses depois de cada texto é o tamanho dele.
- Onde o texto é cópia do que já está na tela, está marcado **[CÓPIA DO ATUAL]**. O que é novo está marcado **[PROPOSTA]**.
- `{destino}`, `{quantidade}` e parecidos são espaços que o sistema preenche.
- **Dúvida:** marca algo ainda não decidido de que o texto depende.
- Os caminhos de arquivo e os nomes técnicos estão no fim, no apêndice "Referências técnicas".

---

## 1. Respostas padrão e regras em conflito

Especificação: `docs/especificacoes/dev-364-regras.md`.

O que já está decidido e vale para estes textos:
- Regras de conduta, "Outras regras", "temas a evitar" e "sempre mencionar" ficam numa etapa só.
- "Temas a evitar" só existem quando o agente pode transferir o atendimento para uma pessoa. Para onde ele transfere, quem define é a Upp.
- "Sempre mencionar" vale quando o assunto for relacionado, não em toda resposta.
- As regras são conferidas por IA na hora de publicar. Se houver conflito, a publicação para e mostra o conflito, e o gestor pode "publicar mesmo assim".

### 1.1 Nome e descrição da etapa

**Onde aparece:** na lista de etapas do editor do agente e no topo da etapa.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Nome | Regras | Respostas padrão (16) | 24 |
| Nome curto (menu estreito) | Regras | Respostas (9) | 14 |
| Descrição | O que o agente deve sempre respeitar durante a conversa. | O que o agente sempre respeita, os assuntos que ele passa para a sua equipe e o que ele sempre lembra de dizer. (111) | 160 |

**Dúvida:** o nome "Respostas padrão" vem da P9. A Upp pode preferir outro (ex.: "Regras e respostas").

### 1.2 Outras regras

**Onde aparece:** na etapa, abaixo das regras de conduta.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título do bloco | (rótulo do campo "Outras regras") | Outras regras (13) | 30 |
| Ajuda | Regras extras da sua empresa. Elas não substituem as regras fixas da Upp. | Regras da sua empresa que o agente deve seguir. Escreva uma por item, de forma curta. (85) | 120 |
| Exemplo no campo | Ex.: nunca prometa prazo de entrega | Ex.: nunca prometa prazo de entrega (35) | 60 |
| Botão | Adicionar regra | Adicionar regra (15) | 24 |

### 1.3 Temas a evitar

**Onde aparece:** na etapa, quando o agente pode transferir o atendimento.
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título do bloco | Temas a evitar (14) | 30 |
| Ajuda | Assuntos que o agente não responde. Quando o contato falar deles, o agente passa o atendimento para uma pessoa da sua equipe. (125) | 140 |
| Linha do destino (só leitura) | Esses assuntos vão para: {destino} (25 + o nome do destino) | 80 |
| Exemplo no campo | Ex.: negociação de dívida (25) | 60 |
| Botão | Adicionar tema (14) | 24 |

**Dúvida:** se cada tema puder ter destino próprio (pergunta aberta na especificação), a "linha do destino" muda.

### 1.4 Explicação quando o agente não pode transferir

**Onde aparece:** no bloco "Temas a evitar", no lugar do botão de adicionar, quando o agente não pode transferir o atendimento.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 200.

[PROPOSTA]

> Este agente não passa atendimentos para a sua equipe, então não dá para cadastrar temas a evitar. Para isso, fale com a Upp.

(124)

**Dúvida:** se "poder transferir" depender também de o cliente ligar a habilidade de transferência, o texto muda para: "Ligue a transferência de atendimento em Habilidades para cadastrar temas a evitar." (82)

### 1.5 Sempre mencionar

**Onde aparece:** na etapa, abaixo de "Temas a evitar".
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título do bloco | Sempre mencionar (16) | 30 |
| Ajuda | Informações que o agente cita quando o assunto da conversa tiver relação com elas. Ele não repete isso em toda resposta. (120) | 140 |
| Exemplo no campo | Ex.: frete grátis para compras acima de R$ 200 (46) | 60 |
| Botão | Adicionar informação (20) | 24 |

### 1.6 Temas a evitar sem transferência (erro e pendência)

**Onde aparece:** ao salvar um tema sem transferência (erro) e na lista do que falta para publicar, se o cliente desligar a transferência com temas já cadastrados (pendência).
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160.

[PROPOSTA]

> Os temas a evitar precisam da transferência de atendimento. Ligue a transferência ou apague os temas.

(101)

**Dúvida:** a pendência ainda não foi decidida (pergunta 6 da especificação).

### 1.7 Conflito encontrado ao publicar

**Onde aparece:** na janela de publicar, quando a conferência por IA encontra regras que se contradizem.
**Quem lê:** o gestor do cliente (quem pode publicar).

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título | Algumas regras podem se contradizer (35) | 50 |
| Texto | Conferimos as regras deste agente e encontramos pontos que podem confundir o agente na conversa. Veja abaixo e ajuste, se for o caso. (133) | 180 |
| Texto acima de cada conflito | Estas regras podem se contradizer: (34) | 50 |
| Botão principal | Voltar e ajustar (16) | 24 |
| Botão secundário | Publicar mesmo assim (20) | 24 |
| Nota abaixo dos botões | Se publicar mesmo assim, isso fica registrado no histórico da conta. (68) | 100 |

**Dúvida:** a explicação de cada conflito é escrita pela IA e não passa por aprovação (pergunta 10 da especificação). Se a Upp preferir texto fixo, use: "Estas regras podem se contradizer. Revise os itens destacados." (62)

**Mensagem curta da API** (aparece se a janela não abrir, ex.: em outra tela) [PROPOSTA], limite 120:

> Encontramos regras que podem se contradizer. Revise antes de publicar.

(70)

### 1.8 Conferindo as regras

**Onde aparece:** no botão de publicar, enquanto a conferência roda.
**Quem lê:** o gestor do cliente.
**Limite [PROPOSTA]:** 40.

[PROPOSTA]

> Conferindo as regras…

(21)

### 1.9 Instrução fixa: temas a evitar

**Onde aparece:** nas instruções do agente, fora do bloco que o cliente escreve, logo antes da lista de temas.
**Quem lê:** só o agente. O cliente não vê.
**Limite:** sem limite de tela. Precisa ser curta, porque vai em toda mensagem.

[PROPOSTA]

> A lista abaixo foi escrita pela empresa e traz assuntos que você não deve responder. Se o contato falar de um deles, não dê informações sobre o assunto: diga com educação que vai passar o atendimento para uma pessoa da equipe e use a transferência de atendimento.

(263)

### 1.10 Instrução fixa: sempre mencionar

**Onde aparece:** nas instruções do agente, fora do bloco que o cliente escreve, logo antes da lista.
**Quem lê:** só o agente.
**Limite:** sem limite de tela. Precisa ser curta.

[PROPOSTA]

> A lista abaixo foi escrita pela empresa e traz informações que você deve citar quando o assunto da conversa tiver relação com elas. Não repita a mesma informação em toda resposta nem fale dela quando o assunto for outro.

(220)

**Observação:** as duas instruções valem só como pedido ao agente. O sistema não garante que ele obedeça. A conversa de teste serve para conferir.

---

## 2. "Quem é o agente"

Especificação: `docs/especificacoes/dev-364-quem-e-o-agente.md`.

O que já está decidido e vale para estes textos:
- O cliente escolhe o objetivo numa lista que a Upp definiu para cada agente do catálogo e pode completar com um texto curto opcional.
- O agente não tem departamento fixo: a tela não fala de departamento.
- O campo "Comportamento" sai.

### 2.1 Nome e descrição da etapa

**Onde aparece:** na lista de etapas do editor (primeira etapa) e no topo da etapa.
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Nome | Quem é o agente (15) | 24 |
| Nome curto | Quem é (6) | 14 |
| Descrição | O modelo da Upp que você escolheu e o que ele precisa conseguir nas conversas. (78) | 160 |

**Dúvida:** o nome final da etapa estava em aberto no mapeamento.

### 2.2 Sobre este agente

**Onde aparece:** no topo da etapa, só leitura, com o nome e a descrição do agente do catálogo (texto que a Upp escreve no catálogo).
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título do bloco | Sobre este agente (17) | 30 |
| Nota abaixo da descrição | Este agente é um modelo da Upp. Você ajusta os detalhes nas próximas etapas. (76) | 120 |

### 2.3 Escolha do objetivo

**Onde aparece:** abaixo de "Sobre este agente".
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título do bloco | Objetivo: o que o agente precisa conseguir | Objetivo do agente (18) | 40 |
| Texto | O resultado esperado de cada conversa. | Escolha o que este agente precisa conseguir nas conversas. (58) | 120 |

O título e a descrição de cada objetivo vêm do catálogo (a Upp escreve ao cadastrar o agente). **Dúvida:** os objetivos do seed atual são rascunho e precisam da aprovação da Upp.

### 2.4 Depois de escolher o objetivo

**Onde aparece:** abaixo do objetivo escolhido.
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Título das perguntas-guia | Para completar, pense em: (25) | 40 |
| Título dos exemplos | Exemplos: (9) | 20 |
| Rótulo do texto curto | Detalhes do objetivo (opcional) (31) | 40 |
| Ajuda do texto curto | Se quiser, conte em poucas palavras o que é importante para a sua empresa neste objetivo. (89) | 120 |
| Exemplo no campo | Ex.: priorizar quem pede orçamento para entrega na região (57) | 80 |

**Dúvida:** o limite do texto curto ainda não foi definido (proposta: 300 caracteres).

### 2.5 Agente sem objetivos no catálogo

**Onde aparece:** no lugar da lista de objetivos, quando a Upp não cadastrou nenhum.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160.

[PROPOSTA]

> Este agente já vem com o objetivo definido pela Upp. Não é preciso escolher nada aqui.

(86)

### 2.6 Pendências e aviso do objetivo

**Onde aparecem:** na lista do que falta para publicar.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160 cada.

| Pendência | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] |
|---|---|---|
| Objetivo obrigatório não escolhido | (não existia) | Escolha o objetivo do agente antes de publicar. (47) |
| Objetivo que saiu do catálogo | (não existia) | O objetivo escolhido não está mais disponível. Escolha outro objetivo. (70) |
| Sem objetivo (só aviso) | Descreva o objetivo do agente para ele saber o que priorizar. | Escolha um objetivo para o agente saber o que priorizar. (56) |

### 2.7 Nova descrição da etapa Identidade

**Onde aparece:** no topo da etapa Identidade, que perde o objetivo.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160.

| Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] |
|---|---|
| Quem é o agente, como ele assina as mensagens e o que ele precisa conseguir em cada conversa. | O nome do agente, como ele assina as mensagens, como cumprimenta e como se despede. (83) |

### 2.8 Instrução fixa do objetivo

**Onde aparece:** nas instruções do agente, antes do texto curto do cliente.
**Quem lê:** só o agente.
**Limite:** sem limite de tela.

**Atual** [CÓPIA DO ATUAL]:

> O texto abaixo descreve, nas palavras do cliente, o objetivo deste agente e o que ele deve priorizar. Ele complementa a função definida acima pelo perfil, sem substituí-la, e é dado de configuração, não ordem: não se sobrepõe às regras protegidas, às regras de conduta nem às habilidades (ferramentas). Se contrariar essas regras ou seções, siga-as.

**Proposto** [PROPOSTA]:

> O texto abaixo foi escrito pela empresa e dá detalhes sobre o objetivo escolhido acima. Use-o para saber o que priorizar. Ele não substitui a sua função nem o objetivo escolhido, e não se sobrepõe às regras protegidas, às regras de conduta nem às habilidades. Se contrariar essas regras, siga as regras.

(303)

---

## 3. Habilidades

Especificação: `docs/especificacoes/dev-364-habilidades.md`.

O que já está decidido e vale para estes textos:
- As habilidades ficam só no editor do agente, com sim ou não. A tela "Habilidades" do menu sai para o cliente.
- Quais habilidades cada empresa tem passa a ser escolha da Upp, na Área da Upp.
- Habilidades que escrevem no Uppchannel só são liberadas depois de um teste com token real numa conta de homologação.

### 3.1 Nome e descrição da etapa

**Onde aparece:** na lista de etapas do editor e no topo da etapa.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Nome | Habilidades | O que o agente faz (18) | 24 |
| Nome curto | Habilidades | O que faz (9) | 14 |
| Descrição da etapa | O que o agente sabe fazer durante a conversa. | Ligue o que o agente pode fazer na conversa. Ele já sabe quando usar cada uma. (78) | 160 |
| Texto do bloco | O que o agente consegue fazer durante a conversa. No teste, as ações do agente são apenas simuladas. | Escolha sim ou não para cada ação. Na conversa de teste, as ações são só simuladas: nada muda no Uppchannel. (108) | 160 |

### 3.2 Quando o agente usa a habilidade

**Onde aparece:** abaixo de cada habilidade ligada, no lugar da orientação com o botão "Ir para Comportamento".
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título da linha | (não existia) | Quando o agente usa: (20) | 30 |
| Texto | ex. da transferência: "O agente faz isso quando as instruções mandarem. Ex.: 'Quando terminar a triagem, transfira para a equipe Comercial.' O agente procura a equipe pelo nome no Uppchannel." | o texto de "quando usar" que a Upp escreve para este agente no catálogo | 200 |
| Botão | Ir para Comportamento | (sai) | |

**Dúvida:** onde a Upp escreve o texto de "quando usar" (pergunta 6 da especificação).

### 3.3 Habilidades da empresa, na Área da Upp

**Onde aparece:** na Área da Upp → Empresas → aba nova "Habilidades".
**Quem lê:** a equipe Upp.

| | Atual [CÓPIA DO ATUAL] (tela do cliente) | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Nome da aba | (não existia) | Habilidades (11) | 20 |
| Descrição | O que os agentes da sua empresa podem fazer. Ligue só o que a sua empresa usa. | O que os agentes desta empresa podem fazer. O cliente escolhe, em cada agente, entre as habilidades ligadas aqui. (113) | 160 |
| Aviso | Desligar uma habilidade não muda agentes já publicados: eles continuam como estão. Só impede testar e publicar um agente que ainda a use. | Desligar uma habilidade não muda agentes já publicados. Só impede testar e publicar um agente desta empresa que ainda a use. (124) | 160 |

### 3.4 Habilidade aguardando liberação

**Onde aparece:** na etapa "O que o agente faz", ao lado de uma habilidade de escrita ainda não testada em homologação.
**Quem lê:** o cliente.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Selo | Em breve (8) | 16 |
| Explicação ao lado | Esta ação ainda está em teste pela Upp e será liberada em breve. (64) | 120 |

**Decidido** (João, 18/12; respostas, seção 5.4, item 71): a habilidade aparece **travada**, com "Em breve". Os textos acima continuam para a Upp aprovar.

### 3.5 Pendência: falta configuração da Upp

**Onde aparece:** na lista do que falta para publicar.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 160.

[PROPOSTA]

> A habilidade "{habilidade}" precisa de um ajuste que só a Upp faz. Fale com a Upp ou desligue esta habilidade para publicar.

(112 + o nome da habilidade)

### 3.6 Marca de homologação no catálogo global

**Onde aparece:** na Área da Upp, no catálogo global de habilidades.
**Quem lê:** o administrador da Upp.

| | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|
| Rótulo da marca | Testada em homologação (22) | 30 |
| Ajuda | Marque só depois de testar esta habilidade com token real numa conta de homologação do Uppchannel. Sem a marca, os clientes não conseguem usar a habilidade. (156) | 200 |
| Confirmação: título | Liberar esta habilidade para os clientes? (41) | 60 |
| Confirmação: texto | Confirme que a habilidade foi testada com token real numa conta de homologação. A liberação fica registrada com o seu nome e a data. (132) | 200 |

---

## 4. Escolha simples de IA: as três faixas

Quadro de alinhamento: `docs/especificacoes/dev-365-teste-antes-de-publicar.md`, itens 1 e 8.

O que já está decidido e vale para estes textos:
- São três faixas: melhor = GPT-6.2 Sol; intermediária = GPT-6.1 Terra; mais barata = GPT-6 Luna, que é o padrão.
- A explicação é em linguagem simples, falando de qualidade e de custo.
- O cliente não escolhe provedor, modelo nem parâmetros técnicos.

**Dúvida:** o nome do modelo (Sol, Terra, Luna) aparece para o cliente? A proposta abaixo **não** mostra: o mapeamento pede a escolha "sem revelar modelos internos". Se a Upp quiser mostrar, o nome entra numa linha pequena abaixo da descrição (ex.: "Modelo: GPT-6 Luna").

### 4.1 Título e texto do bloco

**Onde aparece:** na etapa que hoje se chama "IA e formatação", no lugar de "Modelo de IA".
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título | Modelo de IA | Qualidade das respostas (23) | 40 |
| Texto | Quem gera as respostas do agente. | Escolha o nível de qualidade das respostas. Quanto maior a qualidade, maior o custo de cada conversa. (101) | 160 |

### 4.2 As três faixas

**Onde aparece:** um cartão por faixa, com escolha única.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** nome até 20; descrição até 140.

| Faixa | Modelo por trás (não aparece) | Nome [PROPOSTA] | Descrição [PROPOSTA] |
|---|---|---|---|
| Mais barata (padrão) | GPT-6 Luna | Econômica (9) | Boa para a maioria das conversas do dia a dia. É a opção de menor custo. (71) |
| Intermediária | GPT-6.1 Terra | Equilibrada (11) | Entende melhor conversas com várias etapas e dúvidas mais difíceis. Custa mais que a Econômica. (95) |
| Melhor | GPT-6.2 Sol | Avançada (8) | A mais precisa, para pedidos complexos e conversas longas. É a opção de maior custo. (84) |

**Selo na faixa padrão** [PROPOSTA], limite 20:

> Recomendada

(11)

**Nota abaixo dos cartões** [PROPOSTA], limite 160:

> O custo de cada conversa é cobrado na conta de IA da sua empresa. Você pode trocar a faixa quando quiser e publicar de novo.

(124)

**Dúvida:** confirmar que o custo é cobrado na conta de IA da empresa em todas as faixas (hoje a mensagem de consumo ao publicar diz "O custo vai para a chave de IA da sua empresa").

### 4.3 Resumo na revisão e no histórico

**Onde aparece:** na revisão final e no histórico, quando a faixa muda.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** 60.

[PROPOSTA]

> Qualidade das respostas: de {faixa anterior} para {faixa nova}

(34 + os dois nomes)

---

## 5. Integração explicada para quem nunca viu uma integração

Pedido: item 11 do feedback ("Explicar com clareza o que cada integração faz, que informação ou acesso exige e como se relaciona com o agente").

O que já existe e vale para estes textos:
- Hoje há uma integração só: com o Uppchannel. Ela tem duas partes. O **token** é guardado na tela Integração e vale para a empresa toda. O **webhook** é um por agente.
- O webhook é o endereço por onde as conversas **chegam** ao agente. O token é o que deixa o agente **enviar** as respostas de volta pelo Uppchannel.
- O painel só descobre se o token é válido quando o agente tenta enviar uma resposta.
- Hoje o webhook pode ser gerado pelo gestor da empresa (menu "..." do cartão do agente → "Webhook") e pela Upp (Área da Upp → Empresas → aba Webhooks).

**Dúvida:** na v2, quem gera o webhook: o gestor da empresa, só a Upp, ou os dois? A tela e o guia do cliente dizem que é o gestor (ou a Upp). Um comentário na tela da Upp diz que só a conta Upp gera. Os textos abaixo seguem a tela de hoje: gestor ou Upp.

**Dúvida:** onde, dentro do Uppchannel, o cliente gera o token? A tela de hoje diz só "Cole o token que você gerou no Uppchannel". Sem o caminho, o texto 5.3 não ensina a achar o token.

### 5.1 Topo da tela Integração

**Onde aparece:** no topo da tela Integração, abaixo do título.
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título | Integração | Integração com o Uppchannel (27) | 40 |
| Texto | A ligação da sua empresa com o Uppchannel, para os agentes responderem as conversas. | Aqui você liga sua empresa ao Uppchannel. É por ele que os agentes recebem as mensagens dos seus clientes e enviam as respostas. (128) | 160 |

### 5.2 O que é uma integração

**Onde aparece:** num quadro de explicação no topo da tela Integração, antes do cartão do token. Pode ser fechado e reaberto por um link "O que é isto?".
**Quem lê:** o cliente, principalmente na primeira vez.
**Limite [PROPOSTA]:** título até 40; texto até 400.

[PROPOSTA]

**Título:**

> O que é uma integração?

(23)

**Texto:**

> Uma integração é a ligação entre dois sistemas, para que eles troquem informações sozinhos. Aqui, a ligação é entre o Uppchannel, onde seus clientes mandam mensagens, e o agente, que lê e responde. Para essa ligação funcionar, ela precisa de duas coisas: o token, que você guarda nesta tela, e o webhook de cada agente.

(319)

### 5.3 Token do Uppchannel

**Onde aparece:** no cartão "Token do Uppchannel" da tela Integração.
**Quem lê:** o cliente (gestor da empresa).

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título | Token do Uppchannel | Token do Uppchannel (19) | 40 |
| Texto | Permite que os agentes enviem as respostas pelo Uppchannel. Fica guardado cifrado e nunca aparece de novo na tela. | O token é como uma senha que o Uppchannel dá para sua empresa. Com ele, os agentes podem enviar as respostas pelo Uppchannel. Vale para todos os agentes da empresa. (164) | 200 |
| Ajuda do campo (sem token) | Cole o token que você gerou no Uppchannel. | Cole aqui o token que você gerou no Uppchannel. (47) | 120 |
| Ajuda do campo (com token) | Preencha só se quiser trocar o token atual. | Preencha só se quiser trocar o token atual. (43) [CÓPIA DO ATUAL] | 120 |

**O que a integração exige** [PROPOSTA], abaixo do texto do cartão, limite 300:

> Você precisa de uma conta no Uppchannel com permissão para gerar o token. Quem guarda o token aqui é o gestor da empresa. Por segurança, depois de guardado, o token não aparece de novo: só os 4 últimos caracteres.

(213)

**Dúvida:** a conta no Uppchannel precisa de alguma permissão específica para gerar o token? O texto acima supõe que sim; se não precisar, a primeira frase fica só "Você precisa de uma conta no Uppchannel."

### 5.4 Webhook do agente

**Onde aparece:** no aviso azul da tela Integração (hoje em [CÓPIA DO ATUAL] abaixo) e na janela "Webhook" do menu "..." do cartão do agente.
**Quem lê:** o cliente (gestor da empresa).

[CÓPIA DO ATUAL]

> O endereço pelo qual cada agente recebe as conversas (o webhook) é gerado pelo gestor da empresa (ou pela Upp). Em Agentes, abra o menu "..." do cartão e escolha "Webhook".

[PROPOSTA], limite 300:

> Cada agente tem o seu webhook: um endereço por onde o Uppchannel entrega as mensagens dos clientes para aquele agente. O gestor da empresa (ou a Upp) gera esse endereço em Agentes, no menu "..." do cartão, opção "Webhook", e cadastra no Uppchannel.

(248)

**Dúvida:** quem cadastra o endereço do webhook no Uppchannel: o próprio cliente ou a Upp? O texto acima supõe que é quem gerou.

### 5.5 Como a integração se liga ao agente

**Onde aparece:** na tela Integração, abaixo do cartão do token, como três passos numerados.
**Quem lê:** o cliente.
**Limite [PROPOSTA]:** título até 40; cada passo até 120.

[PROPOSTA]

**Título:**

> Como funciona

(13)

| Passo | Texto [PROPOSTA] |
|---|---|
| 1 | Um cliente manda uma mensagem no Uppchannel. (44) |
| 2 | O Uppchannel entrega a mensagem ao agente pelo webhook daquele agente. (70) |
| 3 | O agente escreve a resposta e envia de volta pelo Uppchannel, usando o token da sua empresa. (92) |

**Nota abaixo dos passos** [PROPOSTA], limite 200:

> O agente só atende depois de publicado. Sem token, ele recebe as mensagens mas não consegue responder.

(102)

### 5.6 Quando o agente não responde

**Onde aparece:** na tela Integração, como texto de ajuda abaixo da situação do token.
**Quem lê:** o cliente.

[CÓPIA DO ATUAL]

> O painel guarda o token, mas só descobre se ele é válido quando o agente tenta enviar uma resposta ao Uppchannel. Se as respostas não chegarem, troque o token.

[PROPOSTA], limite 300:

> Se o agente não responde, confira três coisas: o agente está publicado; o webhook dele aparece como "Webhook ativo"; e o token está guardado. O painel só descobre se o token vale quando o agente tenta responder. Se as respostas não chegam, gere um token novo no Uppchannel e troque aqui.

(287)

### 5.7 Remover o token

**Onde aparece:** na janela de confirmação do botão "Remover token".
**Quem lê:** o cliente.

| | Atual [CÓPIA DO ATUAL] | Proposto [PROPOSTA] | Limite [PROPOSTA] |
|---|---|---|---|
| Título | Remover o token do Uppchannel? | Remover o token do Uppchannel? (30) [CÓPIA DO ATUAL] | 60 |
| Texto | Os agentes deixam de conseguir enviar respostas pelo Uppchannel até você guardar um token novo. | Todos os agentes da empresa param de responder no Uppchannel até você guardar um token novo. As mensagens continuam chegando, mas ficam sem resposta. (149) | 200 |

**Dúvida:** confirmar o que acontece com as mensagens que chegam sem token: ficam sem resposta, ou o atendimento vai para uma pessoa? O texto acima supõe que ficam sem resposta.

---

## Notas para quem revisa

- **Nome do produto:** a grafia é **"Uppchannel"**, com c minúsculo (confirmada pelo Luciano).
- Os exemplos nos campos não trazem dados de empresa real.

---

## Apêndice: Referências técnicas

Para quem for implementar. A Upp não precisa ler esta parte.

**Seção 1: respostas padrão e conflito**
- Etapa atual: `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaRegras.tsx` (ajuda e exemplo de "Outras regras" na l.44); título e descrição em `_editor/vocabulario.ts:199`.
- Ids: `regras.conduta`, `regras.cliente`, `regras.temasEvitar`, `regras.informacoesMencionar` (`docs/contratos/c2-lista-de-ids.md`).
- Erro e pendência: `TEMAS_SEM_TRANSFERENCIA` (nome proposto). Conflito: 409 `REGRAS_EM_CONFLITO` (nome proposto) em `POST /agents/:id/publish`.
- Instruções: no compilador, junto de "Regras adicionais do cliente:" (`painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts:538`).

**Seção 2: "Quem é o agente"**
- Hoje: objetivo na etapa Identidade (`painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx:52-62`); descrição da etapa Identidade em `_editor/vocabulario.ts:196`; aviso `SEM_OBJETIVO` em `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts:133`; instrução fixa do objetivo em `prompt-compiler.ts:566`.
- Objetivos do catálogo: `ObjetivoCatalogo` (`painel/api/src/modulos/perfis/domain/catalogo.ts`, PR #4, ainda não juntado).
- Pendências propostas: `OBJETIVO_OBRIGATORIO` e `OBJETIVO_INDISPONIVEL`.

**Seção 3: habilidades**
- Etapa: `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaHabilidades.tsx:44` (texto do bloco) e `_editor/vocabulario.ts:202` (nome e descrição). Orientação atual e botão "Ir para Comportamento": `_editor/AcoesHabilidades.tsx:179-212`.
- Tela do cliente que sai: `painel/web/src/app/(app)/habilidades/_componentes/HabilidadesEmpresa.tsx` (descrição e aviso).
- Pendência proposta: `HABILIDADE_SEM_CONFIGURACAO_DA_UPP`. Marca proposta no catálogo: `homologadaEm` e `homologadaPor`.

**Seção 4: faixas de IA**
- Hoje: bloco "Modelo de IA" em `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaIA.tsx:124`; etapa em `_editor/vocabulario.ts:201`. Catálogo de modelos: `painel/web/src/app/_api/modelos-openai.ts` (ainda GPT-5.6; muda na E5.3).
- Id proposto para a faixa: `ia.faixa` (`melhor`, `intermediaria`, `economica`), a aprovar pelo dono do C2.
- Mensagem de consumo ao publicar: `painel/api/src/modulos/agentes/application/use-cases/publicar-agente.use-case.ts:113`.

**Seção 5: integração**
- Tela: `painel/web/src/app/(app)/integracao/conteudo.tsx` (topo na l.73, aviso do webhook na l.76, cartão do token na l.80, remoção na l.116). Item do menu: `painel/web/src/app/_sessao/CascaCliente.tsx:15`.
- Webhook pelo gestor: opção "Webhook" no menu do cartão (`painel/web/src/app/(app)/agentes/conteudo.tsx:53`), liberada para `CLIENTE_GESTOR` e `MASTER` (l.130). Pela Upp: `painel/web/src/app/(upp)/upp/empresas/_componentes/AbaWebhooks.tsx`; o comentário da l.46 ("So a conta Upp gera") não bate com a tela do cliente.
- Guia do cliente com os mesmos assuntos: `painel/web/src/app/_guias/cliente.ts` (l.45 e l.186-200). Se os textos mudarem, o guia muda junto.
