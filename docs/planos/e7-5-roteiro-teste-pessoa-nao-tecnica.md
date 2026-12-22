# E7.5: roteiro do teste com pessoa não técnica

> **Atualizado em 22/12/2026 (aprovado pelo João, 06h05).** Teste ainda **não realizado**. Rodar só depois de publicados: habilidades (E4.8 e E4.9), ajustes de tela (E6.1, E7.1, E7.2 e E7.3) e a busca do guia (E8.1). Sem isso, a pessoa trava em pontos que já conhecemos.

> Roteiro escrito pelo Deivity. Dono da E7.5 desde o item 84 das respostas (João, 18/12): o João. Base: DEV-367, seção 3.2 (`docs/especificacoes/dev-367-autonomia-do-cliente.md`), contrato C13 do plano (`docs/plano-v2-joao.md`) e as respostas do João de 18/12 no PR #6.
> **Nenhum dado real de cliente.** A empresa, os produtos e as perguntas do teste são inventados (seção 2).

## 1. Objetivo e participante

Ver se uma pessoa que nunca usou o painel consegue, **sozinha**, escolher um agente, ajustá-lo para uma empresa e publicá-lo. O que interessa é **onde ela trava**: a tela, o termo que não entendeu, o que procurou e não achou.

- **Quem participa:** alguém da Upp que **não conheça o sistema** (João, 18/12). Não pode ser quem desenvolveu, testou ou viu demonstração do painel.
- **Quem conduz:** uma pessoa observa e anota. Se der, uma segunda só anota.
- **Duração:** até 60 minutos, com 10 minutos de conversa no fim.
- **Quando:** é a última task (E7.5). Roda com o painel já com catálogo, tom, saudação, horários, base, habilidades, histórico e guia nas versões da v2.

## 2. Preparação (antes da pessoa chegar)

| Item | Como |
|---|---|
| Empresa de teste | Uma empresa fictícia, **"Padaria Pão de Ontem"** (nome inventado), com o acesso liberado e os dados da empresa publicados. Sem nenhum agente criado. |
| Catálogo | Os 8 agentes publicados: SDR, Vendedor, Financeiro, Recepcionista / Triagem, Suporte, Customer Success, Gestor de Atendimento e Gestor de Relatórios. O esperado para a tarefa 1 é Recepcionista / Triagem, mas anote o que ela escolher e por quê. |
| Quando rodar | **Depois do teste de homologação da transferência**, ou no **modo demonstração**. Transferir e concluir contam como "escrever no Uppchannel" e só são liberadas depois da homologação; no modo demonstração essa trava não vale (João, 18/12). Sem isso, a tarefa 6 não fecha. |
| Entrada | Link de entrada assinado para a empresa de teste, gerado pela Upp (`implantacao/gerar-link.sh` ou o ambiente de homologação). A pessoa já começa dentro do painel. |
| Cartão da empresa | Uma folha impressa com o que a pessoa precisa "saber" da padaria (seção 2.1). É a única fonte dela. |
| Gravação | Tela e áudio gravados **só com o consentimento** da pessoa. A gravação não vai para o repositório. |
| Folha de anotação | Uma cópia da seção 5 por tarefa. |

### 2.1 Cartão da empresa (entregue à pessoa)

> Você trabalha na **Padaria Pão de Ontem**. A padaria quer um atendente virtual no WhatsApp para receber os clientes, tirar dúvidas e passar para a equipe quando precisar.
> - Atendimento da equipe: segunda a sábado, das 7h às 19h. Domingo, das 7h às 12h.
> - Produtos: pão francês, pão de queijo, bolos por encomenda (pedido com 2 dias de antecedência) e café da manhã para empresas.
> - Entrega: só no bairro, pedidos a partir de R$ 30.
> - Pagamento: Pix, cartão e dinheiro.
> - O jeito da padaria falar: simpático e próximo, sem gírias.
> - O agente deve se chamar **Lia**.

## 3. Como conduzir

1. **Antes de começar (5 min).** Explique que quem está sendo testado é o painel, não a pessoa. Peça para ela **pensar em voz alta**: dizer o que procura, o que espera que aconteça e o que achou estranho. Peça o consentimento para gravar.
2. **Durante.** Entregue uma tarefa por vez, em papel, na ordem da seção 4. **Não diga onde clicar nem use os nomes da tela** ("catálogo", "tom", "publicar"): as tarefas falam do objetivo, não do caminho.
3. **Quando a pessoa pede ajuda.** Primeiro devolva a pergunta: "O que você tentaria?". Só dê uma dica se ela estiver parada há **mais de 3 minutos** ou disser que desistiu. Anote a dica, palavra por palavra.
4. **Quando desiste.** Anote onde parou, mostre o caminho e siga para a próxima tarefa, para não perder o resto do teste.
5. **Não corrija nem explique a tela** durante o teste. As explicações ficam para a conversa do fim.

## 4. Tarefas

Cada tarefa diz o que a pessoa recebe no papel, o que conta como concluída e o que observar. As etapas do C13 (identidade, tom, respostas, horários, habilidades, histórico e guia) estão marcadas entre colchetes.

| # | O que a pessoa recebe | Concluída quando | O que observar |
|---|---|---|---|
| 1 | "A padaria quer um atendente que receba os clientes e passe para a equipe quando precisar. Comece um agente para isso e dê o nome Lia." | Agente "Lia" criado a partir de um modelo do catálogo. | Se entende que escolhe um agente pronto e não cria do zero; qual modelo escolhe e por quê; se entende o que é cada modelo. |
| 2 | "Faça a Lia se apresentar do jeito da padaria quando um cliente chega." [identidade] | Saudação preenchida e salva. | Se acha onde fica a saudação; se entende os marcadores `{{nome}}` e `{{empresa}}`; se usa a sugestão pronta. |
| 3 | "A padaria fala de um jeito simpático e próximo. Ajuste isso." [tom] | Tom escolhido e salvo. | Se os nomes dos tons fazem sentido; se percebe o que muda nas sugestões ao trocar o tom. |
| 4 | "Cadastre o horário em que a equipe atende." [horários] | Horário de segunda a sábado e de domingo cadastrado. | Se entende que o agente atende sempre e o horário é o da equipe; como lida com dois horários diferentes na semana. |
| 5 | "A Lia precisa saber dos produtos, da entrega e do pagamento. Passe essas informações para ela." [base] | Base com as informações do cartão, ligada à Lia. | Se encontra onde ensinar o agente; se entende "base de conhecimento"; se percebe que precisa ligar a base à Lia; se acha que arquivo é obrigatório. |
| 6 | "Quando o cliente quiser encomendar um bolo, a Lia deve passar para a equipe." [habilidades] | Habilidade de transferir ligada. | Se entende as opções de sim ou não; se entende quando o agente usa a habilidade; se procura em outra etapa. |
| 7 | "Antes de colocar a Lia para atender, veja como ela responde a um cliente perguntando se vocês entregam no domingo." [respostas] | Conversa de teste feita. | Se acha a conversa de teste; se entende que é uma simulação; se confia no que a Lia respondeu. |
| 8 | "Agora deixe a Lia pronta para atender os clientes de verdade." | Agente publicado. | Se entende o que falta quando a publicação é recusada (pendências); se lê a revisão final ou só rola até o botão; se entende a diferença entre salvar, testar e publicar. |
| 9 | "Mudaram de ideia sobre a saudação. Veja o que foi mudado na Lia e volte a saudação para como estava." [histórico] | Mudança encontrada no histórico e saudação de volta. | Se acha o histórico; se entende o "antes e depois". |
| 10 | "Você ficou com uma dúvida sobre como a Lia passa o cliente para a equipe. Ache a resposta no próprio painel." [guia] | Guia certo aberto. | Onde procura ajuda primeiro; se a busca do guia encontra o que ela digitou. |

## 5. Como anotar onde travou

Uma linha por acontecimento, na hora em que acontece. Exemplo de linha preenchida: `5 | 12:40 | Base | "Base de conhecimento" | Procurou "Produtos" no editor do agente | Travou | Dica: "o que mais tem no menu?"`.

| Campo | O que escrever |
|---|---|
| Tarefa | Número da seção 4. |
| Hora | Minuto da gravação, para achar depois. |
| Tela / etapa | Onde a pessoa estava: lista de agentes, catálogo, editor (qual etapa), base, publicação, histórico, guia. |
| Termo | A palavra ou o rótulo que causou a dúvida, como aparece na tela. |
| O que ela fez ou disse | O que tentou, o que procurou e não achou, a frase dita em voz alta. |
| Gravidade | **Travou** (não seguiu sem ajuda), **Hesitou** (seguiu sozinha, depois de errar ou demorar) ou **Comentou** (seguiu, mas estranhou). |
| Dica | A dica dada, palavra por palavra, ou "nenhuma". |

No fim de cada tarefa, marque também:
- **Resultado:** sozinha, com dica ou não concluiu;
- **Tempo:** em minutos.

## 6. Conversa do fim (10 min)

1. O que foi mais fácil? E o mais difícil?
2. Teve alguma palavra que você não entendeu?
3. Em algum momento você teve medo de estragar alguma coisa?
4. Você colocaria a Lia para atender clientes de verdade agora? Por quê?
5. Se fosse explicar para um colega o que esse painel faz, o que você diria?

## 7. O que sai do teste

- **Resumo por tarefa:** resultado, tempo e os pontos onde travou.
- **Lista para o João (C13):** os pontos de travamento agrupados por etapa (identidade, tom, respostas, horários, habilidades, histórico e guia), com o termo e a frase da pessoa. Cada ponto vira um ajuste ou fica registrado como "não mexer".
- **Lista para a E7.2:** os termos que a pessoa não entendeu, para a revisão da linguagem.
- **Sem dado pessoal:** o resumo não leva o nome da pessoa (ela é "participante 1"). A gravação fica fora do repositório e é apagada depois do resumo.

## 8. Pendente

- Quem é a pessoa do teste.
- Quem conduz e quando acontece.
