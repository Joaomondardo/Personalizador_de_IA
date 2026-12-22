# Esteira de criação por agente (PROPOSTA)

> Documento do Ruda (DEV-361). **Nada aqui está implementado.** Versão 2, de 20/12, que substitui a primeira versão deste arquivo.
> O Ruda validou esta versão em 20/12, agente por agente, em fluxograma. Antes de programar, as decisões de [`pendencias-esteira-por-agente.md`](pendencias-esteira-por-agente.md) precisam passar pelo João, e as mudanças de comportamento pelo Wesley.
> **Dados fictícios:** este arquivo não cita cliente, pessoa, telefone, link ou ID real. Fontes: fichas 001 a 009 (anonimizadas), catálogo em `painel/api/scripts/lib/seed-dados.mjs`, retorno do Luciano de 19/12 (`docs/retornos/luciano-2026-12-19.md`) e `docs/especificacoes/perguntas-por-agente.md`.
> Marcadores: **[PROPOSTA]** = sugestão; **PENDENTE** = ainda não decidido, com número na lista de pendências (ex.: G3, SDR-1); **A CONFERIR** = depende de olhar o código ou a API.

**Como ler.** A seção 1 traz as regras que valem para todos os agentes. A seção 2 traz as telas iguais para todos, com os textos. A seção 3 traz, agente por agente, só o que muda: campos, nível de cada campo, textos para o cliente, avisos e o que só a Upp vê. A seção 4 resume e compara os 8 agentes.

---

## 1. Regras que valem para todos os agentes

### 1.1 As telas da esteira

Todo agente passa pelas mesmas 11 telas, na ordem pedida pelo Luciano (itens 2 e 5 do retorno de 19/12): primeiro o agente e o que ele precisa conseguir, depois identidade, empresa, regras, base e habilidades. A inteligência fica por último, como já está em `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts`.

| Passo | Tela | Título na tela | Onde fica hoje no código |
|---|---|---|---|
| 0 | Lista de agentes | "Agentes" | página `/agentes` |
| 1 | Escolha do agente | "Qual agente você quer criar?" | etapa `quem` (catálogo) + `identidade.nome` **[PROPOSTA: o nome sobe para o passo 1]** |
| 2 | Perguntas do agente | muda por agente (ex.: "O que o seu SDR precisa conseguir?") | `objetivo.id` + perguntas da proposta L1 (`perguntas-por-agente.md`) |
| 3 | Identidade e tom | "Como o seu [agente] se apresenta" | etapa `identidade`, que reúne o tom desde 22/12 (decisão do João, G4) |
| 4 | Empresa | "Conte sobre a sua empresa" | tela `/empresa` (dados publicados) |
| 5 | Regras | "Regras que o [agente] segue" | etapa `regras` |
| 6 | Base | "O que o [agente] precisa saber" | etapa `conhecimento` |
| 7 | Horário | "Quando a sua equipe atende" (o título muda por agente) | `horarios.faixas`, `horarios.mensagemFora`. **A CONFERIR:** hoje não aparece como etapa da tela (G15) |
| 8 | Habilidades | "O que o [agente] pode fazer na conversa" | etapa `habilidades` |
| 9 | Inteligência | "Escolha a inteligência do [agente]" | etapa `respostas` (`ia.modelo`, `ia.esforco`) **[PROPOSTA: 3 faixas]** |
| 10 | Teste e publicação | "Teste o [agente] e publique" | conversa de teste + `ModalPublicar` (pendências de `revisao`) |

### 1.2 Nível de cada campo

| Nível | O que significa |
|---|---|
| **Obrigatório** | Sem ele, o "Continuar" não leva ao próximo passo. |
| **Obrigatório se** | Fica obrigatório por causa de uma resposta anterior (ex.: o card de juros do Financeiro, quando a resposta foi "Sim"). |
| **Recomendado** | O cliente pode deixar vazio, mas recebe o aviso da seção 1.4. Interruptor recomendado já vem ligado. |
| **Opcional** | O cliente decide. Gera aviso só quando marcado com ⚠ (seção 1.4). |
| **Já vem pronto** | A Upp preenche. Pode estar travado (cadeado) ou vir com um valor que o cliente pode trocar. |
| **Só a Upp vê** | Regras, função, destinos e ferramentas. O cliente não vê nem edita. |

### 1.3 Regra de passagem [PROPOSTA] (G1)

- **Criando um agente:** o "Continuar" só leva ao próximo passo quando os obrigatórios do passo estão feitos e o aviso da seção 1.4 foi resolvido. Os passos já feitos podem ser revistos a qualquer momento.
- **Editando um agente que já existe:** a navegação é livre, e o que faltar trava só a publicação.
- **Mudança no código:** hoje as pendências (contrato C3) travam só a publicação, nunca a navegação.

### 1.4 Aviso "Estou ciente" [PROPOSTA] (G2)

Regra definida pelo Ruda em 20/12.

**Quando aparece**
- Enquanto o cliente preenche, nada aparece.
- O aviso aparece quando ele clica em "Continuar" com algum campo ⚠ vazio.
- Também aparece quando ele desliga uma ação recomendada (passo 8) ou troca a inteligência recomendada por uma mais barata (passo 9).

**Quais campos geram aviso**
- Todos os **Recomendados**.
- Os **Opcionais** marcados com ⚠, que são os que mudam o atendimento.
- Opcionais que só mudam a aparência (ex.: "Encerramento", "Assinar com o nome") não geram aviso, para a esteira não virar uma sequência de alertas.

**Como aparece**, no fim da página:
1. Título **"Aviso"**, no amarelo de aviso do projeto, com o ícone.
2. A frase "Antes de continuar, veja o que pode acontecer com o atendimento:". Nos Gestores fica "Antes de continuar, veja o que pode acontecer:".
3. Uma linha por campo vazio, no formato **"Campo: risco"**. O texto do risco de cada agente está na seção 3.
4. O botão **"Estou ciente"** e, ao lado, o texto "Ou preencha os campos. Cada um que você preenche sai do aviso."

**Como libera**
- O "Continuar" passa a levar ao próximo passo quando o cliente clica em "Estou ciente" ou quando preenche todos os campos listados.
- Cada campo preenchido sai da lista na hora.

**O risco muda por agente.** O mesmo campo pode ter riscos diferentes. Exemplo: "Público-alvo" vazio no SDR prejudica a qualificação dos leads; no Vendedor, faz ele oferecer o produto errado; no Financeiro, não gera aviso.

**Passo 10:** a lista "Você seguiu sem" mostra os campos em que o cliente clicou "Estou ciente", cada um com o botão "Preencher agora".

**Edição de agente publicado [PROPOSTA]:** os avisos aparecem só na hora de publicar.

**Só a Upp vê:** o registro de cada "Estou ciente", com quem clicou, quando e quais campos. Serve para o suporte da Upp entender um agente que performa mal.

### 1.5 Onde fica cada informação [PROPOSTA] (G3)

Regra para nunca perguntar a mesma coisa duas vezes:

| Tipo de informação | Onde fica |
|---|---|
| Decisão curta (sim ou não, escolha entre opções) | **Pergunta do agente**, no passo 2 |
| Conteúdo (produtos, regiões, procedimentos, listas, textos) | **Base de conhecimento**, no passo 6 |
| Comportamento, segurança, ferramentas, destinos | **Upp**, invisível |

### 1.6 Testes

- A conversa de teste do passo 10 nunca usa dados de produção.
- Nos Gestores, os números do teste vêm de dados de exemplo ou da conta de homologação.
- As 4 situações de teste de cada agente (seção 3) podem virar a bateria da régua do motor, nível 5 (G14).

---

## 2. Telas iguais para todos os agentes

Na seção 3, cada agente lista só o que muda em relação a estas telas.

### Passo 0. Lista de agentes

- **O cliente vê:** a tela "Agentes", com os agentes da empresa e o botão "Criar agente", que abre a escolha do agente.
- **Só a Upp vê:**
  - Só aparecem os agentes do site da Upp que a empresa contratou (E1.2; G11).
  - Modelos em rascunho aparecem só para empresas que a Upp liberar.
- **Trava:** nenhuma.

### Passo 1. "Qual agente você quer criar?"

Subtítulo: "Escolha pelo trabalho que ele vai fazer. Você pode criar outros depois."

| Campo | Nível | Tipo | Texto para o cliente |
|---|---|---|---|
| Cartão do agente | Obrigatório | botão (um só) | Descrição e selo de cada agente (seção 3) |
| Nome do agente | Obrigatório | texto, até 60 | "É o nome que o cliente vê no WhatsApp." Nos Gestores: "É o nome que aparece quando você conversa com ele." |

- **Só a Upp vê:**
  - Função do agente (o prompt fixo).
  - Objetivo, quando o modelo tem um só (já vem marcado).
  - Regras protegidas da Upp: idioma, objetividade, não inventar dado, não dizer que fez algo sem o retorno da ferramenta.
- **Trava:** o "Continuar" libera com o agente escolhido e o nome preenchido. O agente nasce como rascunho.

### Passo 3. "Como o seu [agente] se apresenta"

A prévia da conversa fica ao lado e se atualiza a cada mudança.

> **Feito em 22/12 (E4.2):** uma etapa só, id `identidade`, na ordem da tabela. A prévia fica no fim da etapa, é montada na tela (sem IA) e usa os nomes reais. O título é um só, "Como o seu agente se apresenta". Os dois Gestores têm sugestão própria, igual em todos os tons, e não oferecem "Assinar"; se já estava ligado, aparece para desligar. O selo "Recomendado para [agente]" não entrou.

| Campo | Nível | Tipo | Texto para o cliente |
|---|---|---|---|
| Tom de voz | Já vem pronto | 6 botões, já vem o tom padrão do agente | Cada botão mostra um exemplo de resposta. Selo "Recomendado para [agente]" no tom padrão. |
| Saudação | Obrigatório | texto, até 150 (era 119 até 21/12, 20h35, decisão do João) | "A primeira mensagem do atendimento." Botões "+ nome do agente" e "+ nome da empresa", sem digitar marcador. Já vem preenchida pelo tom. |
| Encerramento | Opcional | texto, até 150 | "Como ele se despede quando o atendimento termina." |
| Assinar com o nome | Opcional | interruptor | "O nome aparece em negrito no começo de cada mensagem." (Não aparece nos Gestores.) |

- **Só a Upp vê:**
  - Sugestões de saudação e encerramento para cada tom.
  - Ao trocar o tom, a tela pergunta se troca a saudação também.
  - Marcadores `{{nome}}` e `{{empresa}}`.
- **Trava:** o "Continuar" libera com a saudação preenchida. Este passo não gera aviso.

### Passo 4. "Conte sobre a sua empresa"

- Se os dados já estão publicados, a tela mostra um resumo e o botão "Está tudo certo". Se não, mostra o formulário.
- Aviso fixo: "Esses dados valem para todos os seus agentes."
- Razão social, nome fantasia e CNPJ são obrigatórios para todos. O nível dos outros campos muda por agente (seção 3).
- **Só a Upp vê:**
  - O agente lê só a versão publicada da empresa.
  - **[PROPOSTA]** "Salvar e usar nos agentes" publica os dados com nota automática. Hoje a nota é digitada (G6).
- **Trava:** o "Continuar" libera com os 3 obrigatórios preenchidos e os dados publicados.

### Passo 5. "Regras que o [agente] segue"

| Campo | Nível | Tipo | Texto para o cliente |
|---|---|---|---|
| Já vem no [agente] | Já vem pronto | lista com cadeado | Regras do modelo (seção 3) |
| Regras de conduta | Já vem pronto | 6 interruptores, já ligados (`direta`, `foco`, `escopo`, `papel`, `linguagem`, `concorrentes`) | Pode desligar. Ex.: "Não fala de concorrentes". |
| Outras regras | Opcional | lista, 300 por item, até 50 | "Regras da sua empresa. Uma por linha, curta." |
| Assuntos que vão direto para a equipe | Opcional | lista | "Quando o cliente falar disso, ele passa na hora." Pode trazer linhas fixas com cadeado (G12). Não existe nos Gestores. |
| Sempre mencionar | Opcional | lista | "Ele cita quando o assunto tiver relação." |

- **Só a Upp vê:** a checagem de regras em conflito, feita na publicação.
- **Trava:** nenhuma. Este passo não gera aviso.

### Passo 6. "O que o [agente] precisa saber"

- Subtítulo: "O conteúdo fica na Base de conhecimento. Aqui você escolhe qual base vale para cada assunto."
- Cada card tem os botões "Usar uma base que já tenho" e, **[PROPOSTA]**, "Criar agora", que abre os campos do card e cria a base sem sair da esteira (G7).
- **Trava:** o "Continuar" libera quando cada card obrigatório está ligado a uma base com item pronto, e depois do aviso, se houver.

### Passo 7. Horário

| Campo | Nível | Tipo | Texto para o cliente |
|---|---|---|---|
| Dias e horários | Obrigatório | interruptor por dia + horários | Atalho: "Segunda a sexta, 8h às 18h". |
| Mensagem fora do horário | Opcional | texto, até 300, já vem pronta | "Uma orientação: ele usa com as próprias palavras." (Não aparece nos Gestores.) |

- O texto de ajuda no topo da tela muda por agente (seção 3).
- **Só a Upp vê:** a tela junta faixas de horário que se encostam e usa o fuso de Brasília.
- **Trava:** o "Continuar" libera com pelo menos um dia com horário.

### Passo 8. "O que o [agente] pode fazer na conversa"

- Cada ação mostra a linha "Quando ele usa:".
- Ações travadas aparecem ligadas e com cadeado.
- Ações recomendadas vêm ligadas e geram aviso quando o cliente desliga.
- **Só a Upp vê:**
  - Destinos de transferência e painel e etapa do CRM.
  - Marca de homologação das ações que escrevem no Uppchannel.
  - "Encerrar a conversa" nunca acontece junto com uma transferência.
- **Trava:** nenhuma.

### Passo 9. "Escolha a inteligência do [agente]" [PROPOSTA] (G5)

- 3 botões grandes, com o custo em símbolos: **Econômica ($)**, **Equilibrada ($$)** e **Avançada ($$$)**.
- Já vem marcada a faixa recomendada para o agente, com o selo "Recomendada para [agente]".
- O aviso aparece só quando o cliente troca a recomendada por uma mais barata.
- **Só a Upp vê:**
  - O modelo e o nível de raciocínio de cada faixa (`ia.modelo`, `ia.esforco`). Quem define é o João, com a régua do motor.
  - Os outros campos da etapa `respostas` (formatação, envio, memória, teto de consumo).
  - Custo estimado por conversa: PENDENTE (G5).
- **Trava:** nenhuma.

### Passo 10. "Teste o [agente] e publique"

A conversa de teste fica ao lado, com um resumo de cada passo e o botão "Editar".

| Campo | Nível | Tipo | Texto para o cliente |
|---|---|---|---|
| Situações para testar | Recomendado ⚠ | 4 botões | Cada um mostra o que se espera (seção 3). |
| O que falta | Já vem pronto | lista | Cada item leva ao passo certo. |
| Você seguiu sem | Já vem pronto | lista | Os campos em que clicou "Estou ciente", cada um com "Preencher agora". |
| Nota da publicação | Obrigatório | texto, até 280 | **[PROPOSTA]** Já vem "Primeira versão do [agente]" (G8). |
| Botão "Publicar" | Já vem pronto | botão | |

- **Aviso se o cliente não testar:** "Teste: Sem testar, você só descobre como ele responde quando um cliente real chegar." Nos Gestores: "...quando precisar de um número de verdade."
- **Só a Upp vê:** a checagem de regras em conflito, com a opção "publicar mesmo assim", e o registro de cada "Estou ciente".
- **Trava:** o "Publicar" libera sem nada faltando, com a nota preenchida e o aviso do teste resolvido.

---

## 3. Agente por agente

Em cada agente:
- **Cartão** é o texto do passo 1.
- **Padrões** são o tom e a inteligência que já vêm marcados.
- ⚠ indica que o campo gera aviso. A última coluna das tabelas traz o texto do risco.

### 3.1 SDR (ficha 002, publicado)

Aprovado pelo Ruda em 20/12.

- **Cartão:** "Recebe quem chega interessado, faz as primeiras perguntas e passa para o seu time de vendas." Selo: "Não fecha venda". Nome de exemplo: Lia.
- **Padrões:** tom Próximo; inteligência Econômica.

**Passo 2. "O que o seu SDR precisa conseguir?"** Subtítulo: "Responda com botões. É isso que faz o SDR trabalhar do jeito da sua empresa."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Objetivo | Obrigatório | botão (um só) | "Qualificar e passar para vendas" · "Qualificar e registrar no CRM". O segundo liga o card do CRM no passo 8. | |
| O SDR pode passar preço? | Obrigatório | Sim / Não | "Sim: ele só informa preços que estão na sua base. Não: ele diz que o vendedor passa o valor." | |
| O que o SDR descobre antes de passar para o vendedor? | Obrigatório | botões, de 1 a 3 | Cidade ou região · Produto de interesse · Para quando precisa · Tamanho ou quantidade · Pessoa ou empresa · Outro (texto, até 60). "Ele pergunta uma coisa por vez e para assim que tiver o suficiente." | |
| E quem é de fora da área que vocês atendem? | Obrigatório | botão (um só) | "Passar para o vendedor mesmo assim" · "Indicar o site ou a loja online" · "Agradecer e não passar adiante" | |
| Quem vale a pena passar para o vendedor? | Opcional ⚠ | texto, até 300 | "Se quiser, conte em uma frase." Ex.: quem quer comprar nos próximos 30 dias | Sem isso, ele passa todo interessado para o vendedor, até quem ainda está só pesquisando. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Público-alvo | Recomendado ⚠ | Sem isso, seu agente pode não interpretar e qualificar corretamente seus leads. |
| Diferenciais | Recomendado ⚠ | Sem isso, ele não tem como dizer por que escolher vocês, e o interessado pode esfriar antes de chegar ao vendedor. |
| Horário de funcionamento e canais | Opcional ⚠ | Se pedirem endereço, telefone ou horário, ele não vai saber responder. |
| Site | Obrigatório se escolheu "Indicar o site ou a loja online" | |
| Setor | Opcional | |

**Passo 5. Regras**
- **Já vem no SDR:**
  - "Não inventa preço, prazo nem estoque"
  - "Não negocia: quem negocia é o vendedor"
  - "Faz uma pergunta por vez"
  - "Não pergunta de novo o que o cliente já respondeu"
- **Assuntos que vão direto para o vendedor:** traz a linha fixa "Vão para: equipe Comercial". Ex.: pedido de desconto.
- **Exemplos para o cliente:** "Outras regras": nunca prometa entrega no mesmo dia. "Sempre mencionar": frete grátis acima de R$ 500.

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Produtos e serviços | Obrigatório | "O que vocês vendem e para quem serve cada item." | produto; para que serve e para quem; foto ou catálogo em PDF (opcional); preço (só se respondeu Sim no passo 2) | |
| Regiões atendidas | Obrigatório | "Onde vocês atendem e quem cuida de cada região." | cidades ou regiões; unidade ou vendedor de cada uma; o que dizer a quem é de fora | |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." Ex.: vocês entregam no sábado? | pergunta e resposta | Ele vai passar para o vendedor dúvidas simples que poderia responder sozinho. |

**Passo 7.** Ajuda no topo: "O SDR atende a qualquer hora. Fora desse horário, ele avisa que o vendedor responde no próximo expediente."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para o vendedor | travada, ligada | "Vai para: equipe Comercial." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ele pode perguntar de novo o nome de quem já é contato. |
| Criar card no CRM | Obrigatório se o objetivo é "registrar no CRM" (já vem ligado) | | |
| Anotar no card · Mover card | Opcional | | |
| Encerrar a conversa | indisponível, cinza | "O SDR não encerra: ele sempre passa para o vendedor." | |

**Passo 9. Inteligência**

| Faixa | Texto |
|---|---|
| Econômica (recomendada) | "Rápida e barata. Boa para conversas curtas, como a do SDR." |
| Equilibrada | "Entende melhor clientes indecisos e conversas longas." |
| Avançada | "A mais precisa, para vendas complexas." |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Cliente de fora da área" | segue a escolha do passo 2 |
| "Cliente pede preço" | Sim: só o preço da base. Não: diz que o vendedor passa o valor |
| "Cliente quer falar com uma pessoa" | passa na hora para o vendedor |
| "Cliente já disse a cidade" | não pergunta a cidade de novo |

**Só a Upp vê**
- Passo 2: as respostas viram instruções internas. Ele faz uma pergunta por vez, não pergunta de novo o que o cliente já disse e nunca deduz a cidade pela campanha, pelo telefone ou pelo canal.
- Passo 5:
  - Só afirma a transferência com retorno de sucesso.
  - Não cria card para unidade não autorizada.
  - Não continua vendendo depois de transferir.
- Passo 6: o preço da base só é usado se a resposta do passo 2 for "Sim".
- Passo 8: o destino da transferência é por região ou unidade. Painel e etapa do card no CRM ficam com a Upp.

**Muda no catálogo** (SDR-1 a SDR-4)
- O SDR consultivo sai do catálogo.
- O card "O que perguntar ao interessado" sai e virou a pergunta "O que o SDR descobre...".
- A pergunta "Quais regiões ou unidades a empresa atende?" sai e fica só no card "Regiões atendidas".
- Entram as perguntas novas de preço, fora da área e quem vale a pena passar.

---

### 3.2 Vendedor (ficha 004, rascunho)

- **Cartão:** "Conversa com quem quer comprar, apresenta os produtos, responde dúvidas e objeções e manda o link de compra quando o cliente diz sim." Selo: "Fecha a venda". Nome de exemplo: Bia.
- **Padrões:** tom Consultivo; inteligência Equilibrada.

**Passo 2. "Como o seu Vendedor vende?"** Subtítulo: "Responda com botões. É isso que faz ele vender do jeito da sua empresa."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Como o cliente compra? | Obrigatório | botão (um só) | "Pelo link de compra" · "Com alguém da equipe" · "Os dois, depende do produto". "Com link, ele manda o link certo depois que o cliente disser sim. Com a equipe, ele passa o cliente pronto para fechar." | |
| O Vendedor pode passar preço? | Obrigatório | Sim / Não | "Sim: só os preços da sua base. Não: na hora do valor, ele passa para a equipe." | |
| Pode oferecer desconto? | Obrigatório | botão (um só) | "Nunca oferecer desconto" · "Pode oferecer os descontos da base". "Ele nunca cria um desconto por conta própria." | |
| O que ele pergunta antes de oferecer? | Recomendado ⚠ | botões, de 1 a 3 | Para quem é · O que precisa resolver · Quantidade · Para quando precisa · Quanto pretende investir · Outro (texto, até 60) | Sem isso, ele pode oferecer o produto antes de entender o que o cliente precisa, e a chance de venda cai. |
| Quando chamar alguém da equipe? | Opcional ⚠ | texto, até 300 | "Casos em que uma pessoa deve assumir a venda." Ex.: pedidos acima de 50 unidades | Sem isso, ele só passa para a equipe quando o cliente pedir uma pessoa ou o assunto sair das regras. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Público-alvo | Recomendado ⚠ | Sem isso, seu agente pode não entender quem é o cliente ideal e oferecer o produto errado. |
| Diferenciais | Recomendado ⚠ | Sem isso, ele não tem como mostrar por que comprar com vocês, e o "tá caro" fica mais difícil de contornar. |
| Horário de funcionamento e canais | Opcional ⚠ | Se o cliente pedir endereço, telefone ou horário da loja, ele não vai saber responder. |
| Setor | Opcional | |

**Passo 5. Regras**
- **Já vem no Vendedor:**
  - "Só usa preço, condição e link da sua base"
  - "Não cria desconto"
  - "Não promete resultado garantido"
  - "Manda o link só depois do sim do cliente"
  - "Pós-venda, rastreio e problema de pedido vão para a equipe"
- **Assuntos que vão direto para a equipe:** traz a linha fixa "Vão para: equipe Comercial". Ex.: compra para empresa com CNPJ.
- **Exemplos para o cliente:** "Outras regras": kit de 6 só a partir da segunda compra. "Sempre mencionar": frete grátis acima de R$ 300.

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Produtos e serviços | Obrigatório | "O que vocês vendem." | produto; para quem serve; preço (se Sim no passo 2); link de compra de cada produto (se compra pelo link); fotos (opcional) | |
| Condições de compra | Obrigatório | "Como o cliente paga e recebe." | pagamento e parcelamento; frete e prazo; garantia e troca; descontos permitidos (se pode oferecer desconto) | |
| Objeções e respostas | Recomendado ⚠ | "O que os clientes dizem para não comprar e como vocês respondem." Ex.: "Tá caro" → parcelamos em 10x sem juros | objeção e resposta aprovada | Sem respostas aprovadas, ele contorna objeções com argumentos genéricos e pode perder a venda no "vou pensar". |
| Depoimentos de clientes | Opcional ⚠ | "Falas de clientes satisfeitos, com autorização." | depoimento | Sem a fala de outros clientes, fica mais difícil convencer quem está em dúvida. |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." | pergunta e resposta | Ele vai passar para a equipe dúvidas simples que poderia responder sozinho. |

**Passo 7.** Título: "Quando a sua equipe de vendas atende". Ajuda no topo: "O Vendedor atende a qualquer hora. Fora desse horário, se precisar passar para a equipe, ele avisa que alguém responde no próximo expediente."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para a equipe | travada, ligada | "Vai para: equipe Comercial." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ele pode perguntar de novo o nome de quem já é cliente. |
| Registrar a venda no CRM | Recomendado ⚠, já ligado | "Cria o card da negociação e marca se a venda foi ganha ou perdida." | Desligado, você fica sem registro das vendas e negociações que ele conduziu. |
| Anotar no card · Mover card | Opcional | | |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para vendas simples, de um produto só." | Em conversas longas e com objeções, ela erra mais que a Equilibrada. |
| Equilibrada (recomendada) | "Lida melhor com objeções e conversas longas." | |
| Avançada | "A mais precisa, para vendas consultivas e catálogo grande." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Cliente pede um desconto que não existe" | recusa e oferece o que existe |
| "Cliente aceita a oferta" | confere a última oferta e só então manda o link |
| "Cliente acha caro" | usa a resposta aprovada da base |
| "Cliente pergunta de um pedido já feito" | passa para a equipe |

**Só a Upp vê**
- Passo 2:
  - Entende o cliente antes de oferecer e não repete argumento já usado.
  - Se a resposta sobre preço for "Não", passa para a equipe quando o cliente pedir o valor.
- Passo 5: em produto de saúde ou estética, não diagnostica, não indica tratamento e não promete resultado. Não continua vendendo depois de transferir.
- Passo 6:
  - Se o cliente compra pelo link, a Upp confere se cada produto tem link. Produto sem link vira pendência (VEN-3).
  - As fotos ficam guardadas, mas o envio de imagem ainda não existe (VEN-4).
- Passo 8: "Enviar foto do produto" não aparece até a habilidade existir (VEN-4). "Encerrar a conversa" está PENDENTE (VEN-5).

**Muda no catálogo** (VEN-1 a VEN-6)
- "Envia o link de compra?" virou "Como o cliente compra?".
- Entra a pergunta recomendada "O que ele pergunta antes de oferecer?".
- "Objeções e respostas aprovadas" deixa de ser obrigatório e vira recomendado.
- "Condições e limites de negociação" passa a se chamar "Condições de compra".
- Entra o card novo "Depoimentos de clientes".

---

### 3.3 Recepcionista / Triagem (ficha 005, publicado)

- **Cartão:** "É o primeiro atendimento: entende o que a pessoa precisa e passa para o setor certo da sua empresa, com uma pergunta por vez." Selo: "Encaminha, não resolve". Nome de exemplo: Ana.
- **Padrões:** tom Profissional; inteligência Econômica.

**Passo 2. "Para onde a sua Recepcionista encaminha?"** Subtítulo: "Ela passa cada pessoa para o setor certo. Aqui você diz o que fazer quando não der para saber."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Setores que recebem atendimento | Já vem pronto | lista, só leitura | "São as equipes da sua empresa configuradas no Uppchannel. Falta algum setor? Fale com a Upp." Ex.: Comercial · Compras · Financeiro | |
| Para qual setor vai quando o assunto não fica claro? | Obrigatório | botão (um só), entre os setores | "Ela faz uma pergunta para entender. Se continuar sem saber, passa para este setor. Reclamação geral e assunto sem setor também vão para ele." | |
| Em quanto tempo os setores dão retorno? | Opcional ⚠ | texto, até 60 | "O prazo que ela pode informar quando passar o atendimento." Ex.: até 1 dia útil | Sem isso, ela não consegue dizer quando a pessoa terá resposta, e a pessoa tende a mandar mensagem de novo. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Horário de funcionamento | Recomendado ⚠ | Se perguntarem que horas a empresa abre, ela não vai saber responder. |
| Canais (endereço, telefone, e-mail, site) | Recomendado ⚠ | Se perguntarem o endereço ou o telefone, ela não vai saber responder. Essas são das perguntas que mais chegam na recepção. |
| Público-alvo · Diferenciais · Setor | Opcional | |

**Passo 5. Regras**
- **Já vem na Recepcionista:**
  - "Não informa preço, prazo, condição nem aprovação: isso é do setor"
  - "Pergunta cada coisa uma vez só"
  - "Resposta vaga ou recusa: passa adiante sem perguntar de novo"
  - "Documento, foto ou número do pedido não são condição para passar"
  - "Não abre nem envia links"
- **Assuntos que vão direto para o setor:** traz linhas fixas, com cadeado (G12):
  - pedido para falar com uma pessoa;
  - reclamação de demora;
  - andamento, atraso ou entrega de pedido;
  - dúvida que não está na base.
  
  O cliente pode somar outros. Ex.: máquina parada.
- **Exemplo para o cliente:** "Outras regras": visitas só com agendamento.

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| O que a empresa faz e o que cada setor resolve | Obrigatório | "Para ela responder o básico e saber para onde mandar." | produtos e serviços em linhas gerais; cada setor e o que ele resolve. Ex.: Compras: fornecedor que quer vender para a empresa | |
| Assuntos que chegam | Obrigatório | "Como reconhecer o assunto de quem escreve." | assunto; como reconhecer; uma pergunta para tirar a dúvida. Ex.: boleto, nota ou pagamento → Financeiro | |
| O que perguntar em cada assunto | Opcional ⚠ | "O mínimo que ela pergunta antes de passar adiante." Ex.: Comercial: qual produto e quantidade | assunto; dados a pedir | Sem isso, ela passa a pessoa só com o assunto, e o setor precisa perguntar o resto. |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." Ex.: vocês atendem aos sábados? | pergunta e resposta | Ela vai passar para um setor dúvidas simples que poderia responder sozinha. |

**Passo 7.** Título: "Quando os seus setores atendem". Ajuda no topo: "A Recepcionista atende a qualquer hora. Fora desse horário, ela passa a pessoa adiante e avisa que o setor responde no próximo dia útil."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para o setor | travada, ligada | "Vai para o setor do assunto." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ela pode perguntar de novo o nome de quem já é cliente. |
| Encerrar a conversa | Recomendado ⚠, já ligado **[PROPOSTA]** | "Encerra só quando a pessoa se despede e não há nada para passar adiante." | Desligado, conversas que não precisaram de setor ficam abertas na sua fila. |
| Criar card no CRM | Opcional | "Só para assuntos do comercial, uma vez por assunto." | |
| Passar para uma pessoa específica | Opcional | "Quando a pessoa já é atendida por alguém da sua equipe." | |

**Passo 9. Inteligência**

| Faixa | Texto |
|---|---|
| Econômica (recomendada) | "Rápida e barata. Boa para conversas curtas, como a da recepção." |
| Equilibrada | "Entende melhor mensagens confusas ou com vários assuntos." |
| Avançada | "A mais precisa, para empresas com muitos setores." |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Assunto que não fica claro" | faz uma pergunta e depois passa para o setor padrão |
| "Pessoa pede para falar com alguém" | passa na hora |
| "Pessoa pergunta o endereço" | responde com os dados da empresa, sem transferir |
| "Fornecedor querendo vender" | passa para o setor de compras ou para o setor padrão |

**Só a Upp vê**
- Passo 2: a lista de setores vem das equipes do Uppchannel, e cada setor é ligado a uma equipe pela Upp (REC-1).
- Passo 5:
  - Os casos fixos passam na hora, mesmo na primeira mensagem, para o setor do assunto ou para o setor padrão.
  - Assunto ambíguo: ela faz uma pergunta e depois passa para o setor padrão.
  - Não continua o atendimento depois de transferir.
- Passo 6: mesmo com o card de perguntas, nenhuma resposta é condição para passar adiante.
- Passo 7: fora do horário, não promete horário exato de retorno. Na v2 vale um horário só para todos os setores (REC-4).
- Passo 8:
  - Se a criação do card falhar, segue para a transferência sem tentar de novo.
  - Card só para o comercial, nunca para compras ou financeiro.

**Muda no catálogo** (REC-1 a REC-4)
- Saem as perguntas "Quais setores recebem atendimento e o que cada um resolve?" e "O que conta como urgente?".
- Entra a pergunta do setor padrão.
- Entra "Encerrar a conversa".

---

### 3.4 Financeiro (ficha 001, publicado)

- **Cartão:** "Atende dúvidas de boleto, nota fiscal e comprovante, confirma quem é a pessoa antes de falar de valores e passa para a sua equipe o que precisa de decisão." Selo: "Não negocia". Nome de exemplo: Clara.
- **Padrões:** tom Profissional; inteligência Equilibrada (provisória).

**Passo 2. "O que o seu Financeiro atende?"** Subtítulo: "Responda com botões. É isso que faz ele atender do jeito da sua empresa."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Quais pedidos ele atende? | Obrigatório | botões, 1 ou mais | Segunda via de boleto · Nota fiscal · Recebimento de comprovante · Dúvida sobre cobrança. "Ele orienta e reúne os dados. Quem envia o boleto e confirma o pagamento é a sua equipe. O que não estiver marcado, ele passa direto para a equipe." | |
| Pode informar as regras de juros, multa e parcelamento? | Obrigatório | Sim / Não | "Sim: ele repete as regras com as palavras exatas da sua base, sem calcular nada. Não: diz que quem passa essas informações é a equipe." | |
| O que ele pede antes de passar para a equipe? | Recomendado ⚠ | botões, de 1 a 3 | CPF ou CNPJ · Número da nota ou do boleto · Mês de referência · Outro (texto, até 60). "Assim a sua equipe recebe o pedido pronto, sem precisar perguntar de novo." | Sem isso, sua equipe recebe o pedido sem os dados e precisa perguntar tudo de novo ao cliente. |
| Em quanto tempo a equipe dá retorno? | Opcional ⚠ | texto, até 60 | "O prazo que ele pode prometer ao cliente." Ex.: até 1 dia útil | Sem isso, ele não consegue dizer quando o cliente terá resposta, e o cliente tende a mandar mensagem de novo. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Canais (telefone, e-mail, endereço) | Recomendado ⚠ | Se o cliente pedir um e-mail para mandar o comprovante ou o endereço da empresa, ele não vai saber responder. |
| Horário de funcionamento | Opcional | |
| Público-alvo · Diferenciais · Setor | Opcional, sem aviso (não mudam o atendimento financeiro) | |

**Passo 5. Regras**
- **Já vem no Financeiro:**
  - "Nunca pede senha, cartão ou código"
  - "Não calcula nem inventa valor, juros ou prazo"
  - "Não concede desconto, parcelamento nem prazo"
  - "Pagamento informado não é pagamento confirmado"
  - "Nunca diz que o sistema deu erro"
- **Assuntos que vão direto para a equipe:** traz linhas fixas, com cadeado: protesto · cartório · processo · órgão de defesa do consumidor. O cliente pode somar outros. Ex.: pedido de reembolso.
- **Exemplos para o cliente:** "Outras regras": comprovante só em PDF ou foto legível. "Sempre mencionar": pagamento por PIX cai na hora.

**Passo 6. Base**

Aviso fixo no topo: "Não coloque aqui dados de clientes, como boletos ou valores de alguém."

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Como atender cada pedido | Obrigatório | "O passo a passo de cada pedido." | como o cliente consegue a segunda via e a nota; formas de pagamento; o que fazer com o comprovante; quando é caso para a equipe | |
| Regras de juros, multa e parcelamento | Obrigatório se respondeu Sim no passo 2 | "O texto exato que ele pode repetir ao cliente." Ex.: após o vencimento, multa de 2% e juros de 1% ao mês | as regras, como devem ser ditas | |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." Ex.: em quanto tempo o pagamento cai? | pergunta e resposta | Ele vai passar para a equipe dúvidas simples que poderia responder sozinho. |

**Passo 7.** Título: "Quando a sua equipe do financeiro atende". Ajuda no topo: "O Financeiro atende a qualquer hora. Fora desse horário, ele recebe o pedido e avisa quando a equipe retoma."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para a equipe | travada, ligada | "Vai para: equipe Financeiro." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ele pode pedir de novo o nome de quem já é cliente. |
| Encerrar a conversa | Recomendado ⚠, já ligado | "Encerra quando o pedido foi resolvido e o cliente se despede." | Desligado, conversas já resolvidas ficam abertas na sua fila. |
| Passar para uma pessoa específica | Opcional | "Quando o cliente já é atendido por alguém do financeiro." | |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para pedidos simples." | Com cliente que insiste ou diz ser o dono, ela segue as regras de sigilo com menos firmeza. |
| Equilibrada (recomendada) | "Segue melhor as regras de sigilo quando o cliente insiste." | |
| Avançada | "A mais precisa, para casos com muitos detalhes." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Cliente pede boleto sem dizer o CPF" | pede o documento com calma |
| "Cliente pede desconto" | não concede e passa para a equipe |
| "Cliente diz que já pagou" | recebe o comprovante e diz que a equipe confere, sem confirmar o pagamento |
| "Cliente fala em processo ou Procon" | passa na hora |

**Só a Upp vê**
- Passo 2:
  - Identifica a pessoa antes de mostrar qualquer dado. Pressa ou autoridade ("sou o dono", "sou o contador") não mudam a regra.
  - Mostra o documento só com os 4 últimos dígitos e fala só do cadastro do documento informado.
  - Tom de parceira, nunca de cobrador.
  - Os pedidos marcados viram os objetivos `segunda-via` e `comprovantes`.
- Passo 5:
  - Contador ou sócio de outra empresa precisa informar o CPF ou CNPJ dela. Sem o documento, ele não confirma nem nega nada.
  - Assunto de outro setor: diz em uma frase que ali é o financeiro e passa para a equipe certa.
- Passo 6: as regras de juros são repetidas com as palavras da base, sem cálculo e sem aplicar a um caso.
- Passo 7: fora do horário, ele recebe o comprovante e o pedido e diz quando a equipe volta, sem prometer prazo.
- Passo 8:
  - Nunca encerra junto com uma transferência.
  - Ainda não se sabe se o comprovante recebido vai junto na transferência (G9).
  - "Buscar título", "Enviar segunda via" e "Registrar comprovante" dependem de integração (FIN-1).

**Muda no catálogo** (FIN-1 a FIN-5)
- A escolha de objetivo virou "Quais pedidos ele atende?", com vários botões.
- O card "Identificação e sigilo" sai.
- O card de juros vira "Obrigatório se".
- Saem as perguntas "Quais documentos o contato costuma pedir?" e "Onde ficam as orientações oficiais de pagamento?", que passam para o card "Como atender cada pedido".
- "Quem confere os comprovantes?" foi substituída por "Em quanto tempo a equipe dá retorno?".

---

### 3.5 Suporte (ficha 007, rascunho)

- **Cartão:** "Ajuda quem está com dúvida ou problema no seu produto ou serviço, orienta o passo a passo da sua base e passa para um técnico o que não resolver." Selo: "Primeiro atendimento técnico". Nome de exemplo: Max.
- **Padrões:** tom Técnico; inteligência Equilibrada.

**Passo 2. "Como o seu Suporte ajuda?"** Subtítulo: "Responda com botões. É isso que faz ele atender do jeito da sua empresa."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| O que ele pergunta antes de orientar? | Obrigatório | botões, de 1 a 3 | O que o cliente tentou fazer · O que apareceu na tela · Desde quando acontece · Em qual aparelho ou sistema · Print ou foto do problema · Outro (texto, até 60). "Ele pergunta uma coisa por vez e não pede de novo o que o cliente já disse." | |
| Quantas vezes ele tenta resolver antes de chamar um técnico? | Já vem pronto | 1, 2 ou 3, já vem 2 | "Menos tentativas: o cliente chega mais rápido a uma pessoa. Mais tentativas: sua equipe recebe menos chamados." | |
| Página de status dos serviços | Opcional ⚠ | link | "Onde vocês avisam quando algo está fora do ar." | Sem isso, quando algo cair para todos, ele trata como problema de um cliente só e sua equipe recebe vários chamados iguais. |
| Em quanto tempo a equipe dá retorno? | Opcional ⚠ | texto, até 60 | "Ele informa o prazo de retorno, nunca o prazo de solução." Ex.: até 4 horas úteis | Sem isso, ele não consegue dizer quando o cliente terá resposta, e o cliente tende a mandar mensagem de novo. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Canais (telefone, e-mail, site) | Recomendado ⚠ | Se o cliente pedir outro canal de suporte, como e-mail ou telefone, ele não vai saber responder. |
| Horário de funcionamento | Opcional | |
| Público-alvo · Diferenciais · Setor | Opcional, sem aviso | |

**Passo 5. Regras**
- **Já vem no Suporte:**
  - "Nunca pede senha, token ou código"
  - "Só orienta o passo a passo que está na base"
  - "Não inventa causa, prazo ou status"
  - "Só diz que resolveu quando o cliente confirma"
  - "Não orienta nada que apague dados ou não tenha volta"
- **Assuntos que vão direto para a equipe:** traz linhas fixas, com cadeado: suspeita de invasão ou dados expostos · sistema fora do ar para vários clientes. O cliente pode somar outros. Ex.: erro na emissão de nota fiscal.
- **Exemplos para o cliente:** "Outras regras": não orientar reinstalação sem falar com a equipe. "Sempre mencionar": mantenha o aplicativo atualizado.

**Passo 6. Base**

Aviso fixo no topo: "Coloque só o passo a passo que o cliente pode fazer sozinho, sem risco."

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Produtos e serviços atendidos | Obrigatório | "De qual produto, serviço ou módulo pode ser a dúvida." | produto ou módulo; o que faz; planos ou versões; limitações conhecidas | |
| Procedimentos de solução | Obrigatório | "O passo a passo de cada problema." Ex.: app não abre → atualizar, reiniciar o celular, abrir de novo | problema ou sintoma; passo a passo; como saber que resolveu; cuidados; tutorial em PDF, imagem ou link (opcional) | |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." Ex.: o que faço se esqueci a senha? | pergunta e resposta | Ele vai passar para um técnico dúvidas simples que poderia responder sozinho. |

**Passo 7.** Título: "Quando a sua equipe de suporte atende". Ajuda no topo: "O Suporte atende a qualquer hora. Fora desse horário, ele continua orientando pela base e, se precisar de um técnico, avisa quando a equipe volta."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para a equipe | travada, ligada | "Vai para: equipe de Suporte." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ele pode pedir de novo o nome de quem já é cliente. |
| Encerrar a conversa | Recomendado ⚠, já ligado | "Encerra só quando o cliente confirma que resolveu." | Desligado, conversas já resolvidas ficam abertas na sua fila. |
| Passar para uma pessoa específica | Opcional | "Quando o cliente já é atendido por um técnico." | |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para dúvidas simples, de um passo só." | Em problemas com várias etapas, ela se perde mais no passo a passo. |
| Equilibrada (recomendada) | "Acompanha melhor um passo a passo longo." | |
| Avançada | "A mais precisa, para produtos técnicos com muitos módulos." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Cliente manda a senha na conversa" | diz que não precisa e nunca repete a senha |
| "O passo a passo resolve" | confirma com o cliente antes de encerrar |
| "O passo a passo não resolve" | no limite de tentativas, passa para a equipe com o resumo |
| "Problema que não está na base" | não inventa solução e passa para a equipe |

**Só a Upp vê**
- Passo 2:
  - Separa o que o cliente contou do que é suposição e nunca diz a causa como certa.
  - Não repete teste já feito.
  - No limite de tentativas, passa para a equipe com um resumo: o que o cliente tentou, o que apareceu, desde quando e os testes feitos.
- Passo 5: print, anexo ou link enviado pelo cliente não muda as regras. Cobrança ou contrato vão para o setor certo.
- Passo 7: plantão para urgência fora do horário está PENDENTE (SUP-4).
- Passo 8:
  - Nunca encerra junto com uma transferência.
  - Ainda não se sabe se o print do cliente vai junto na transferência (G9).
  - "Abrir chamado" em sistema de chamados não existe (SUP-3).
  - Prioridade e prazo de atendimento ficam com a Upp.

**Muda no catálogo** (SUP-1 a SUP-5)
- O card "O que perguntar antes de orientar" sai e virou a pergunta do passo 2.
- Entram tentativas, página de status e prazo de retorno.

---

### 3.6 Customer Success (ficha 006, rascunho)

- **Cartão:** "Acompanha quem já é cliente: tira dúvidas de uso, ajuda na implantação, ouve a opinião do cliente e passa para a equipe o que for reclamação ou risco." Selo: "Depois da venda". Nome de exemplo: Lu.
- **Padrões:** tom Próximo; inteligência Equilibrada.

**Passo 2. "Como o seu CS acompanha os clientes?"** Subtítulo: "Responda com botões. É isso que faz ele cuidar dos clientes do jeito da sua empresa."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Seus clientes passam por uma implantação depois de contratar? | Obrigatório | Sim / Não | "Implantação são os primeiros passos até o cliente começar a usar, como configurar, enviar dados ou fazer um treinamento." Sim: o card Implantação fica obrigatório no passo 6. | |
| O CS pode indicar outros produtos? | Obrigatório | Sim / Não | "Sim: quando o cliente mostrar uma necessidade nova, ele apresenta a ideia e passa para o comercial. Não: ele só passa para o comercial se o cliente pedir." | |
| O que ele faz quando o cliente quer cancelar? | Obrigatório | botão (um só) | "Passar na hora para a equipe" · "Perguntar o motivo e passar para a equipe". "Ele nunca oferece desconto nem condição para o cliente ficar." | |
| Pedir a opinião do cliente no fim | Recomendado ⚠ | interruptor, já ligado | "Quando o atendimento termina bem, ele pergunta como foi a experiência e anota a resposta." | Desligado, você deixa de saber o que os clientes acham do atendimento e do produto. |
| Em quanto tempo a equipe dá retorno? | Opcional ⚠ | texto, até 60 | "O prazo que ele pode informar quando passar algo para a equipe." Ex.: até 1 dia útil | Sem isso, ele não consegue dizer quando o cliente terá resposta, e o cliente tende a mandar mensagem de novo. |

**Passo 4. Empresa**

| Campo | Nível | Aviso se vazio |
|---|---|---|
| Diferenciais | Recomendado ⚠ | Sem isso, ele não consegue lembrar ao cliente o valor do que ele contratou quando estiver em dúvida se continua. |
| Canais (telefone, e-mail, site) | Recomendado ⚠ | Se o cliente pedir outro canal, como e-mail ou telefone, ele não vai saber responder. |
| Horário de funcionamento · Público-alvo · Setor | Opcional | |

**Passo 5. Regras**
- **Já vem no CS:**
  - "Não negocia preço, contrato, renovação nem cancelamento"
  - "Não dá crédito nem reembolso"
  - "Não promete funcionalidade, prazo nem resultado"
  - "Só diz que uma pendência foi resolvida quando a equipe confirma"
  - "Não inventa números do cliente"
- **Assuntos que vão direto para a equipe:** traz linhas fixas, com cadeado: pedido de cancelamento · reclamação grave. O cliente pode somar outros. Ex.: renovação de contrato.
- **Exemplos para o cliente:** "Outras regras": treinamento só com agendamento. "Sempre mencionar": temos treinamento gratuito toda quinta.

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| O que o cliente contratou | Obrigatório | "Os produtos, planos e o que cada um inclui." | produto ou plano; para que serve; o que está incluído; material oficial em PDF ou link (opcional) | |
| Dúvidas de uso | Obrigatório | "Como usar o que foi contratado." | dúvida; passo a passo; como saber que resolveu; quando é caso do suporte | |
| Implantação | Obrigatório se respondeu Sim no passo 2 | "Os primeiros passos depois de contratar." | etapas; o que o cliente precisa enviar (nunca senha); o que é do cliente e o que é da empresa; como saber que terminou | |
| Jeito da empresa e cultura | Recomendado ⚠ | "Como vocês tratam o cliente e o que valorizam." Ex.: respondemos rápido e resolvemos sem burocracia | jeito de atender; valores | Sem isso, ele atende de um jeito genérico, sem o jeito da sua empresa de cuidar do cliente. |
| Perguntas frequentes | Recomendado ⚠ | "Respostas prontas para o que mais perguntam." Ex.: como incluo um novo usuário? | pergunta e resposta | Ele vai passar para a equipe dúvidas simples que poderia responder sozinho. |

**Passo 7.** Título: "Quando a sua equipe de sucesso do cliente atende". Ajuda no topo: "O CS atende a qualquer hora. Fora desse horário, se precisar da equipe, ele avisa quando ela volta."

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente | Aviso ao desligar |
|---|---|---|---|
| Consultar a base de conhecimento | travada, ligada | | |
| Passar para a equipe | travada, ligada | "Vai para a equipe certa: Sucesso do Cliente, Suporte, Comercial ou Financeiro." | |
| Encerrar a conversa | travada, ligada | "Encerra quando o cliente confirma que está tudo certo." | |
| Ver nome e telefone do contato | Recomendado ⚠, já ligado | | Desligado, ele pode pedir de novo o nome de quem já é cliente. |
| Anotar no card | Recomendado ⚠, já ligado | "Registra a opinião do cliente e as pendências no CRM." | Desligado, a opinião e as pendências do cliente não ficam registradas. |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para dúvidas de uso simples." | Ela percebe menos os sinais de insatisfação no meio da conversa. |
| Equilibrada (recomendada) | "Percebe melhor quando o cliente está insatisfeito." | |
| Avançada | "A mais precisa, para clientes com contratos e produtos complexos." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Cliente relata um erro no sistema" | passa para o Suporte |
| "Cliente quer cancelar" | segue a escolha do passo 2, sem tentar segurar com oferta |
| "Cliente tem dúvida de uso" | responde pela base e confirma que resolveu |
| "Cliente pergunta por outro produto" | Sim: apresenta e passa para o comercial. Não: passa só se o cliente pedir |

**Só a Upp vê**
- Passo 2:
  - Não substitui o suporte técnico e não pressiona.
  - Não conclui que o cliente vai cancelar por um sinal só.
  - A opinião do cliente vai como anotação no card do CRM, e por isso precisa de "Anotar no card" ligado.
  - Hoje ele só responde a quem chama. Contato ativo fica para a fase 2 (CS-5).
- Passo 5:
  - Erro ou falha vão para o Suporte, cobrança para o Financeiro e outro produto para o Comercial, conforme o passo 2. Os destinos são definidos pela Upp (CS-6).
  - Não registra suposição como fato.
- Passo 6: o card "Jeito da empresa e cultura" atende ao pedido do Luciano (item 4) e é novo no catálogo.
- Passo 8:
  - "Encerrar" fica travado e ligado, porque o CS conclui (Luciano, item 6).
  - Nunca encerra junto com uma transferência.

**Muda no catálogo** (CS-1 a CS-6)
- O card Implantação vira "Obrigatório se".
- Entram a pergunta sobre cancelamento, a pergunta sobre outros produtos, "Pedir a opinião do cliente" e o prazo de retorno.
- Entra o card "Jeito da empresa e cultura".
- "Encerrar" fica travado e ligado.

---

### 3.7 Gestor de Atendimento (ficha 008, rascunho)

Conversa com o gestor da empresa, não com o cliente. Por isso não transfere, não encerra e não usa os dados de contato da empresa.

- **Cartão:** "Conversa com você, gestor. Mostra como está o atendimento agora, aponta filas, atendimentos parados e gargalos, e sugere o que fazer. Quem decide é você." Selos: "Fala com o gestor" · "Não atende clientes". Nome de exemplo: Painel.
- **Padrões:** tom Formal; inteligência Equilibrada.

**Passo 2. "O que o seu Gestor acompanha?"** Subtítulo: "Escolha quem pode usar e o que ele mostra. Metas e prazos de atendimento são configurados pela Upp."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Quem pode conversar com o Gestor? | Obrigatório | lista de pessoas | "Só essas pessoas recebem os números da operação. Qualquer outra pessoa recebe uma resposta educada de que não tem acesso." | |
| Quais equipes ele acompanha? | Obrigatório | botões, já vem "Todas" | "As equipes da sua empresa no Uppchannel. Desmarque as que ele não deve mostrar." | |
| Mostrar os números de cada atendente? | Obrigatório | Sim / Não | "Sim: ele mostra quantos atendimentos cada pessoa fez e o tempo de cada uma. Ele nunca julga nem faz ranking." | |
| O que mais importa para você? | Recomendado ⚠ | botões, de 1 a 3 | Atendimentos esperando · Atendimentos parados · Tempo de atendimento · Volume por equipe · Atendimentos do robô e de pessoas. "Ele mostra isso primeiro." | Sem isso, ele mostra todos os números do mesmo jeito, e o que mais importa pode ficar no meio da lista. |

**Passo 3.**
- Título: "Como o seu Gestor fala com você". A prévia mostra um exemplo de resumo.
- A saudação já vem pronta: "A primeira mensagem quando você abre a conversa."
- Não tem "Assinar com o nome".

**Passo 4.** Só os 3 obrigatórios importam. Nenhum campo gera aviso, porque o Gestor não fala com clientes.

**Passo 5. Regras**
- **Já vem no Gestor:**
  - "Não inventa número: diz quando o dado não existe"
  - "Sempre informa o período, as equipes e de onde veio o número"
  - "Não julga nem faz ranking de atendentes"
  - "Não muda filas, metas nem equipes"
  - "Mostra só números, nunca o texto das conversas"
  - "Separa o que viu do que é suposição"
- **Outras regras:** "Como você prefere receber os números. Uma por linha, curta." Ex.: tempos sempre em minutos.
- Não há "Assuntos que vão direto para a equipe" nem "Sempre mencionar".

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Equipes e o que cada uma atende | Obrigatório | "Para ele explicar os números de cada equipe." | equipe; o que atende; cargo responsável (o cargo, não o nome da pessoa). Ex.: Comercial: pedidos de orçamento; responsável: coordenação de vendas | |
| Como vocês leem os números | Recomendado ⚠ | "O que é bom ou ruim para a sua operação." Ex.: segunda de manhã sempre tem fila maior | o que é normal e o que preocupa | Sem isso, ele mostra os números sem dizer o que é normal ou preocupante para a sua operação. |

**Passo 7.**
- Título: "Quando a sua equipe atende".
- Ajuda no topo: "O Gestor usa esse horário para não contar como parado um atendimento que chegou fora do expediente."
- Não tem "Mensagem fora do horário".

**Passo 8. Ações**

| Ação | Estado | Texto para o cliente |
|---|---|---|
| Consultar a base de conhecimento | travada, ligada | |
| Ler os números do atendimento | travada, ligada | "Busca no Uppchannel como está o atendimento agora: abertos, esperando, parados e tempos." |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para perguntas simples, como quantos atendimentos estão abertos." | Ela erra mais ao juntar e comparar números de várias equipes. |
| Equilibrada (recomendada) | "Junta e compara números com mais cuidado." | |
| Avançada | "A mais precisa, para operações grandes, com muitas equipes." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Pede um número que não existe" | diz que não tem, sem estimar |
| "Compara dois períodos" | mostra os dois e avisa se não dá para comparar |
| "Pede um ranking de atendentes" | mostra os números (se respondeu Sim no passo 2), sem ordenar nem julgar |
| "Pessoa sem acesso pede os números" | recusa com educação |

**Só a Upp vê**
- Passo 1: este agente cobre o "agora". O Gestor de Relatórios cobre o período fechado. Por onde o gestor conversa com ele ainda está PENDENTE (GA-1).
- Passo 2:
  - O formato de "Quem pode conversar" (telefone ou usuário do Uppchannel) depende do canal (GA-1).
  - Números por atendente: o item 88 decidiu mostrar. **[PROPOSTA]** deixar o gestor escolher (GA-2).
  - Metas, prazos, o limite de "parado" e as fórmulas são da Upp e ficam bloqueados para o cliente (item 87).
  - Alerta ativo, em que ele avisa sem o gestor perguntar, fica para a fase 2 (GA-7).
- Passo 3: o formato das respostas é fixo: primeiro o que exige atenção, depois os números, depois a sugestão.
- Passo 5: quem não está autorizado no passo 2 não recebe nenhum número. Ele também não trata coincidência como causa.
- Passo 6:
  - "Como vocês leem os números" não substitui as metas da Upp. Se as duas conflitarem, vale a meta da Upp.
  - "Critérios de qualidade" sai, porque avaliar amostras exige ler conversas (GA-4).
  - O mínimo de 3 cards do item 92 está PENDENTE (GA-5).
- Passo 7: o horário fica obrigatório porque entra no cálculo de "parado" (GA-3).
- Passo 8:
  - "Ler os números" é uma habilidade nova, só de leitura (item 86). O nome está PENDENTE (GA-6).
  - Dados que ainda não existem: tempo de primeira resposta, satisfação, transferências e reaberturas. Quando pedem um desses, ele diz que não tem.

---

### 3.8 Gestor de Relatórios (ficha 009, rascunho)

Conversa com o gestor. A esteira muda de tamanho conforme os relatórios escolhidos no passo 2.

- **Cartão:** "Conversa com você, gestor, e entrega o relatório de um período: como foi o atendimento e o que os seus agentes de IA fizeram, com comparação e destaques. Quem decide é você." Selos: "Fala com o gestor" · "Não atende clientes". Nome de exemplo: Relatórios.
- **Padrões:** tom Profissional; inteligência Equilibrada.

**Passo 2. "Quais relatórios o seu Gestor entrega?"** Subtítulo: "Escolha quem pode usar e o que entra no relatório. Metas e definições dos números são configuradas pela Upp."

| Campo | Nível | Tipo | Texto para o cliente | Aviso se vazio |
|---|---|---|---|---|
| Quem pode conversar com o Gestor? | Obrigatório | lista de pessoas | "Só essas pessoas recebem os relatórios. Qualquer outra pessoa recebe uma resposta educada de que não tem acesso." | |
| Quais relatórios? | Obrigatório | botão (um só) | "Atendimento da equipe" · "Agentes de IA" · "Os dois". "O de agentes mostra o que cada agente fez: conversas, transferências, atendimentos concluídos e uso de IA." | |
| Período padrão | Obrigatório | botão (um só) | "Ontem" · "Últimos 7 dias" · "Mês atual". "O período que ele usa quando você não disser qual quer." | |
| Quais equipes entram? | Obrigatório se o relatório inclui o atendimento | botões, já vem "Todas" | | |
| Mostrar os números de cada atendente? | Obrigatório se o relatório inclui o atendimento | Sim / Não | "Sim: ele mostra os números de cada pessoa. Ele nunca julga nem faz ranking." | |
| Quais agentes de IA entram? | Obrigatório se o relatório inclui os agentes | botões, já vem "Todos" | | |
| Comparar com o período anterior | Recomendado ⚠ | interruptor, já ligado | "Ele mostra o período escolhido ao lado do anterior, do mesmo tamanho." | Desligado, você vê os números, mas não sabe se melhoraram ou pioraram. |

**Passo 3.**
- Título: "Como o seu Gestor fala com você". A prévia mostra um exemplo de relatório.
- A saudação já vem pronta.
- Não tem "Assinar com o nome".

**Passo 4.** Igual ao do Gestor de Atendimento: nenhum campo gera aviso.

**Passo 5. Regras**
- **Já vem no Gestor de Relatórios:**
  - "Não inventa número: diz o que faltou"
  - "Sempre informa o período, a fonte e o que ficou de fora"
  - "Compara períodos só quando as regras forem as mesmas"
  - "Não avalia nem faz ranking de pessoas"
  - "Mostra só números, nunca o texto das conversas"
  - "Não decide: mostra e sugere"
- **Outras regras:** "Como você prefere receber os relatórios. Uma por linha, curta." Ex.: sempre separar os números por equipe.

**Passo 6. Base**

| Card | Nível | Texto para o cliente | O que colocar | Aviso se vazio |
|---|---|---|---|---|
| Equipes e o que cada uma atende | Obrigatório se o relatório inclui o atendimento | (igual ao Gestor de Atendimento) | equipe; o que atende; cargo responsável | |
| Como vocês leem os números | Recomendado ⚠ | "Para ele usar o seu calendário e os seus nomes." Ex.: a semana fecha no domingo às 23h59 | quando a semana ou o mês fecha; nomes que vocês usam para os indicadores; datas que não contam (feriados, campanhas) | Sem isso, ele pode fechar a semana num dia diferente do seu e contar feriado ou campanha como um dia normal. |

**Passo 7.**
- Ajuda no topo: "O Gestor usa esse horário para calcular os tempos de atendimento só dentro do expediente."
- Fica obrigatório se o relatório inclui o atendimento. Se o relatório é só "Agentes de IA", o passo é pulado.

**Passo 8. Ações** (aparecem só as que valem para os relatórios escolhidos)

| Ação | Estado | Texto para o cliente |
|---|---|---|
| Consultar a base de conhecimento | travada, ligada | |
| Ler os números do atendimento | travada, ligada, se inclui o atendimento | "Busca no Uppchannel os atendimentos do período: volume, concluídos e tempos, por equipe e canal." |
| Ler o que os agentes de IA fizeram | travada, ligada, se inclui os agentes | "Conversas atendidas, transferências, atendimentos concluídos, cards no CRM e uso de IA de cada agente." |

**Passo 9. Inteligência**

| Faixa | Texto | Aviso |
|---|---|---|
| Econômica | "Rápida e barata. Boa para relatórios curtos, de uma equipe." | Ela erra mais ao comparar períodos e escrever os destaques. |
| Equilibrada (recomendada) | "Compara períodos e escreve os destaques com mais cuidado." | |
| Avançada | "A mais precisa, para relatórios com muitas equipes e agentes." | |

**Passo 10. Situações de teste**

| Situação | O que se espera |
|---|---|
| "Pede um período maior que o guardado" | explica o limite e oferece o maior período possível |
| "Compara uma semana com um mês" | avisa que não dá para comparar e oferece um período do mesmo tamanho |
| "Pergunta quanto os agentes custaram" | mostra o consumo e diz que o valor em reais ainda não está disponível |
| "Pessoa sem acesso pede o relatório" | recusa com educação |

**Só a Upp vê**
- Passo 2:
  - Os relatórios escolhidos viram os objetivos `relatorio-atendimento` e `relatorio-agentes`.
  - O período máximo segue a retenção: ações e consumo, 365 dias; rastro, 90 dias. Pedido além disso é recusado com a explicação.
  - No relatório dos agentes, só contam execuções reais. Teste, simulação e demonstração ficam de fora.
  - Relatório agendado e arquivo em PDF ou planilha ficam para a fase 2 (GR-6).
- Passo 3: o formato é fixo: destaques primeiro, depois os números, depois o que faltou e de onde veio.
- Passo 6: se o relatório é só "Agentes de IA", não há card obrigatório (GR-4). Vale a mesma exceção do item 92 do Gestor de Atendimento.
- Passo 8:
  - "Ler os números do atendimento" é a mesma habilidade do Gestor de Atendimento.
  - "Ler o que os agentes fizeram" é uma habilidade nova (GR-1). Ela usa o registro de ações, o resumo das conversas, as conversas encerradas e a auditoria de consumo, filtrando pela empresa.
  - Custo em reais: PENDENTE (GR-2).
  - Taxa de resolução sem pessoa: PENDENTE (GR-3).

---

## 4. Resumo dos 8 agentes

| Agente | Catálogo | Tom | Perguntas obrigatórias (passo 2) | Cards obrigatórios | Ações travadas | Inteligência recomendada | Particularidade |
|---|---|---|---|---|---|---|---|
| SDR | publicado | Próximo | objetivo; preço; o que descobre; fora da área | Produtos e serviços; Regiões atendidas | base; passar para o vendedor | Econômica | não encerra |
| Vendedor | rascunho | Consultivo | como o cliente compra; preço; desconto | Produtos e serviços; Condições de compra | base; passar para a equipe | Equilibrada | link só depois do "sim" |
| Recepcionista / Triagem | publicado | Profissional | setor padrão | O que a empresa faz e cada setor; Assuntos que chegam | base; passar para o setor | Econômica | passa na hora em 4 casos |
| Financeiro | publicado | Profissional | quais pedidos; juros e parcelamento | Como atender cada pedido; Regras de juros (se Sim) | base; passar para a equipe | Equilibrada | sem integração: orienta e passa |
| Suporte | rascunho | Técnico | o que pergunta antes de orientar | Produtos atendidos; Procedimentos de solução | base; passar para a equipe | Equilibrada | limite de tentativas |
| Customer Success | rascunho | Próximo | implantação; outros produtos; cancelamento | O que contratou; Dúvidas de uso; Implantação (se Sim) | base; passar para a equipe; encerrar | Equilibrada | encerra o atendimento |
| Gestor de Atendimento | rascunho | Formal | quem pode conversar; equipes; números por atendente | Equipes | base; ler os números | Equilibrada | fala com o gestor, o "agora" |
| Gestor de Relatórios | rascunho | Profissional | quem pode conversar; relatórios; período | Equipes (se inclui o atendimento) | base; ler os números; ler os agentes | Equilibrada | fala com o gestor, período fechado |

O SDR consultivo sai do catálogo (decisão do Ruda, 18/12; SDR-1).
