# Textos para aprovar

Este arquivo reúne, tela por tela, os textos que o código marcava como PROPOSTA. **O João aprovou em 21/12/2026** (horário de Brasília):

- **20h59:** todos os textos propostos até então (seções 1 a 22, e a primeira parte da seção 27);
- **22h04:** a cota de teste da Upp (seção 27);
- **22h29:** os textos das telas da Upp e a seção 26, e os avisos de edição (seção 27).

Cada seção diz a sua situação logo abaixo do título. **O que ainda não está aprovado está reunido na seção 28** e continua marcado no código. Texto aprovado não muda sem nova aprovação.

Em cada tabela, "Onde aparece" diz o lugar na tela, "Texto aprovado" (ou "Texto proposto", se ainda espera) traz o texto exato (quando o texto é montado, o espaço variável vem entre chaves, por exemplo {nome}) e "Arquivo" traz o caminho a partir da raiz do repositório e a linha aproximada no dia do levantamento.

Nas seções 1 a 21, "Marcas:" lista os números das linhas de `propostas.txt` (as 140 marcas levantadas em 21/12) cobertas por aquela tabela. Quando o mesmo texto aparece em dois arquivos, cada arquivo tinha a sua marca e as duas são contadas. A contagem está na seção 25.

## 1. Escolher no catálogo

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 62.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Diálogo de criar agente, ajuda do campo "Nome do agente" (modelo montado: a dica do modelo escolhido, um espaço e a frase fixa) | {dica do nome} Pode mudar depois. Antes: "O nome que o agente usa ao se apresentar e que aparece na sua lista de agentes. Pode mudar depois." | painel/web/src/app/(app)/agentes/_componentes/ModalCatalogo.tsx:144 |
| Dica do nome para a maioria dos modelos | É o nome que o cliente vê no WhatsApp. | painel/web/src/app/(app)/agentes/[id]/_editor/esteira.ts:62 (DICA_NOME, ~linha 66) |
| Dica do nome para os Gestores (de Atendimento e de Relatórios) | É o nome que aparece quando você conversa com ele. | painel/web/src/app/(app)/agentes/[id]/_editor/esteira.ts:62 (DICA_NOME_GESTOR, ~linha 67) |

## 2. Editor do agente: estrutura, navegação e esteira de criação

**Aprovados pelo João em 21/12/2026, às 20h59.** Exceção: o nome da etapa "Produtos e serviços" continua PENDENTE (seção 23).

Marcas: 1, 2, 3, 4, 5, 6, 7, 8, 53, 54, 55, 56.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Título da etapa 2, SDR | O que o seu SDR precisa conseguir? | painel/web/src/app/(app)/agentes/[id]/_editor/esteira.ts:40 (~linha 45); usado em painel/web/src/app/(app)/agentes/[id]/conteudo.tsx:263 |
| Título da etapa 2, Vendedor | Como o seu Vendedor vende? | esteira.ts:40 (~linha 46) |
| Título da etapa 2, Recepcionista | Para onde a sua Recepcionista encaminha? | esteira.ts:40 (~linha 47) |
| Título da etapa 2, Financeiro | O que o seu Financeiro atende? | esteira.ts:40 (~linha 48) |
| Título da etapa 2, Suporte | Como o seu Suporte ajuda? | esteira.ts:40 (~linha 49) |
| Título da etapa 2, CS | Como o seu CS acompanha os clientes? | esteira.ts:40 (~linha 50) |
| Título da etapa 2, Gestor de Atendimento | O que o seu Gestor acompanha? | esteira.ts:40 (~linha 51) |
| Título da etapa 2, Gestor de Relatórios | Quais relatórios o seu Gestor entrega? | esteira.ts:40 (~linha 52) |
| Título da etapa 2 para modelo fora da esteira (SDR consultivo, Pré-vendas, Atendimento geral); curto "Objetivo" | O que o seu agente precisa conseguir? | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:59 (~linha 60) |
| Descrição da etapa do objetivo | É isso que faz o agente trabalhar do jeito da sua empresa. | vocabulario.ts:59 (~linha 60) |
| Etapa 1: título, nome curto e descrição | Quem é o agente / Quem é / O modelo da Upp que você escolheu e o nome do agente. (antes da descrição: "O modelo da Upp que você escolheu e o que ele precisa conseguir nas conversas.") | vocabulario.ts:56 e :57 (~linha 58) |
| Etapa Identidade: descrição | Como o agente assina as mensagens, como cumprimenta e como se despede. (antes: "O nome do agente, como ele assina as mensagens, como cumprimenta e como se despede.") | vocabulario.ts:62 (~linha 63) |
| Seletor de etapa no celular, etapa sem liberar | {n}. {título da etapa} (bloqueada) | painel/web/src/app/(app)/agentes/[id]/conteudo.tsx:291 (bloco da esteira; texto na linha ~685) |
| Seletor de etapa no celular, etapa com pendências | {n}. {título da etapa} (com pendências) | conteudo.tsx:291 (~linha 685) |
| Aviso sob a lista de etapas, enquanto o agente não foi publicado (modelo; {etapa} é o nome curto da primeira etapa que falta) | Na criação do agente, as etapas abrem em ordem. Conclua “{etapa}” para seguir. | painel/web/src/app/(app)/agentes/[id]/conteudo.tsx:666 |
| Botão do rodapé na última etapa | Testar o agente | conteudo.tsx:694 |
| Motivo quando a pessoa tenta avançar com um item travado (1 item) | Para continuar, resolva o item que falta nesta etapa. Ele está marcado acima. | conteudo.tsx:700 |
| Motivo quando a pessoa tenta avançar com vários itens travados (modelo) | Para continuar, resolva os {n} itens que faltam nesta etapa. Eles estão marcados acima. | conteudo.tsx:700 |
| Título do bloco recolhido de consumo e webhook | Consumo e webhook | conteudo.tsx:478 |
| Aviso do webhook ainda não gerado, quando a pessoa pode gerar | Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente. Gere aqui, pelo botão "Gerar webhook". | conteudo.tsx:481 (~linhas 483 e 497) |
| Aviso do webhook ainda não gerado, quando a pessoa não é gestor | Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente. Peça ao gestor da empresa para gerar o webhook. | conteudo.tsx:481 (~linhas 483 e 497) |
| Link da pendência "empresa ainda não publicada", na lista de pendências gerais | Abrir os dados da empresa | conteudo.tsx:570 |

## 3. Editor do agente, etapa "Quem é" e etapa do objetivo

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 23, 24, 25, 40, 41, 42, 43, 44, 45, 49, 50.

A etapa "Quem é" e a etapa do objetivo usam os títulos da seção 2. Os nomes de exemplo e as dicas do nome estão aqui e na seção 1.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Etapa "Quem é", título do quadro do modelo | Sobre este agente | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaQuem.tsx:25 (~linha 26) |
| Etapa "Quem é", nota do quadro | Este agente é um modelo da Upp. Você ajusta os detalhes nas próximas etapas. | EtapaQuem.tsx:25 (~linha 27) |
| Etapa do objetivo, título e frase | Objetivo do agente / Escolha o que este agente precisa conseguir nas conversas. | EtapaQuem.tsx:25 (~linhas 28 e 29) |
| Rótulo do objetivo já escolhido | Objetivo escolhido | EtapaQuem.tsx:25 (~linha 30) |
| Título do bloco de perguntas | Perguntas sobre o objetivo | EtapaQuem.tsx:25 (~linha 31) |
| Frase do bloco de perguntas | Responda com os botões. As marcadas com * são obrigatórias; nas outras, sem resposta, o agente segue o padrão. | EtapaQuem.tsx:25 (~linha 33) |
| Erro de pergunta obrigatória sem resposta | Responda esta pergunta. Ela é obrigatória para este agente. | EtapaQuem.tsx:25 (~linha 34) |
| Botão de limpar a resposta | Limpar resposta | EtapaQuem.tsx:25 (~linha 35) |
| Opção "Outro" das perguntas de várias opções e pergunta que abre ao marcá-la | Outro / Qual? | EtapaQuem.tsx:36 (~linhas 37 e 38) |
| Título da lista de exemplos do objetivo | Exemplos: | EtapaQuem.tsx:25 (~linha 39) |
| Campo "Nome do agente", texto de exemplo por modelo (modelo: Ex.: {nome}) | SDR: Ex.: Lia. Vendedor: Ex.: Bia. Recepcionista: Ex.: Ana. Financeiro: Ex.: Clara. Suporte: Ex.: Max. CS: Ex.: Lu. Gestor de Atendimento: Ex.: Painel. Gestor de Relatórios: Ex.: Relatórios. Modelo fora da esteira: Ex.: Bia | painel/web/src/app/(app)/agentes/[id]/_editor/esteira.ts:73 (~linhas 77 a 86); uso em EtapaQuem.tsx:67 |
| Campo "Nome do agente", ajuda | É o nome que o cliente vê no WhatsApp. (Gestores: É o nome que aparece quando você conversa com ele.) Com assinatura ligada e nome com caracteres removidos, soma: Os caracteres * _ ~ ` , as quebras de linha e os caracteres invisíveis não aparecem na assinatura. | EtapaQuem.tsx:51 (~linha 52); esteira.ts:62 |
| Pergunta de link, texto de exemplo no campo | https:// | EtapaQuem.tsx:243 |
| Pergunta de link, erro do link inválido (modelo; vem seguido do aviso) | Informe um link completo, começando com http:// ou https://. {mesmo texto}. Enquanto isso, este link não é salvo. | painel/web/src/app/(app)/agentes/[id]/_editor/respostas.ts:64; EtapaQuem.tsx:234 (a linha da marca é o comentário da resposta antiga) |
| Opção "Outro" marcada sem texto, erro | Escreva o que ele também pergunta, ou desmarque "Outro". | respostas.ts:54 |

## 4. Editor do agente, etapa Regras

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 46, 47, 51.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Rótulo do campo de temas | Temas a evitar | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:22 (~linha 23) |
| Rótulo do campo de informações | Sempre mencionar | vocabulario.ts:22 (~linha 24) |
| Ajuda dos temas a evitar | Assuntos que o agente não responde. Quando o contato falar deles, o agente passa o atendimento para uma pessoa da sua equipe. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaRegras.tsx:58 (~linha 73) |
| Ajuda dos temas a evitar quando há destinos (modelo) | Esses assuntos vão para: {destinos}. | EtapaRegras.tsx:58 (~linha 74) |
| Temas a evitar: rótulos | Tema / Adicionar tema / exemplo: Ex.: negociação de dívida | EtapaRegras.tsx:58 (~linha 81) |
| Temas a evitar sem transferência no modelo | Este agente não passa atendimentos para a sua equipe, então não dá para cadastrar temas a evitar. Para isso, fale com a Upp. | EtapaRegras.tsx:58 (~linha 78) |
| Temas a evitar com transferência desligada | Ligue a transferência de atendimento em Habilidades para cadastrar temas a evitar. | EtapaRegras.tsx:58 (~linha 79) |
| Campo "Sempre mencionar": rótulos | Informação / Adicionar informação / exemplo: Ex.: frete grátis para compras acima de R$ 200 | EtapaRegras.tsx:93 (~linha 96) |
| Campo "Sempre mencionar": ajuda | Informações que o agente cita quando o assunto da conversa tiver relação com elas. Ele não repete isso em toda resposta. | EtapaRegras.tsx:93 (~linha 96) |

## 5. Editor do agente, etapa Conhecimento e cards da base

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 19, 20, 21, 26, 27, 28, 29.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Aviso depois de salvar a base criada para o agente (modelo) | Criamos a base "{nome da base}" para este agente. | painel/web/src/app/(app)/agentes/[id]/_editor/CardsDaBase.tsx:64 |
| Dica dos botões do card, sem preenchimento da empresa e com opção de adicionar resposta | Adicionar resposta: você escreve a pergunta e a resposta, e ela fica guardada neste card. | CardsDaBase.tsx:105 (~linha 107) |
| Dica dos botões do card, quando há base vinculada | Adicionar conteúdo: abre a base para enviar texto, PDF, imagem ou link. | CardsDaBase.tsx:105 (~linha 108) |
| Dica dos botões do card preenchido pela empresa | Este card vem da etapa Produtos e serviços. Use Editar para mudar. | CardsDaBase.tsx:105 (~linha 109) |
| Aviso no card preenchido pela empresa | Preenchido na etapa Produtos e serviços | CardsDaBase.tsx:120 |
| Base não vinculável porque tem itens com erro | Esta base tem itens com erro. Abra a base para ver o motivo. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaConhecimento.tsx:141 e :145 |
| Base não vinculável porque ainda processa | Os itens ainda estão sendo processados. Aguarde alguns instantes. | EtapaConhecimento.tsx:141 e :146 |
| Base não vinculável porque está vazia | Adicione pelo menos um item à base antes de vinculá-la. | EtapaConhecimento.tsx:141 e :147 |

Observação: a marca da linha 141 é o cabeçalho dos três textos; as marcas de 145, 146 e 147 repetem a palavra PROPOSTA em cada um. As quatro foram contadas.

## 6. Editor do agente, etapa Horário da equipe

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 33, 57.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Etapa: título, nome curto e descrição | Horário da equipe / Horário / Quando a sua equipe atende. O agente responde a qualquer hora e usa este horário para saber quando pode passar a conversa para a equipe. | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:70 (~linha 71) |
| Título do grupo | Dias e horários de atendimento da equipe | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaHorarioEquipe.tsx:11 (~linha 33) |
| Descrição do grupo | O agente responde a qualquer hora. Este horário só diz quando a sua equipe está disponível para assumir a conversa. Horário de Brasília, sem feriados. Para atender além da meia-noite, cadastre o fim do dia até 24:00 e o começo do dia seguinte. | EtapaHorarioEquipe.tsx:11 (~linha 34) |
| Alerta, título | Este horário não é o da empresa | EtapaHorarioEquipe.tsx:11 (~linha 36) |
| Alerta, texto | O horário de funcionamento da empresa, em "Sobre a empresa", só serve para o agente informar quando vocês abrem. Para decidir se pode transferir, vale só o horário da equipe daqui. | EtapaHorarioEquipe.tsx:11 (~linha 37) |
| Aviso de faixas juntadas, título | Juntamos faixas que se encontravam | EtapaHorarioEquipe.tsx:11 (~linha 46) |
| Aviso de faixas juntadas, texto (modelo) | {dias}: faixas que se sobrepunham ou se encostavam viraram uma só. | EtapaHorarioEquipe.tsx:11 (~linha 47) |
| Estado sem horário | Nenhum horário cadastrado. Sem ele, o agente não pode ser publicado. | EtapaHorarioEquipe.tsx:11 (~linha 51) |
| Botão do estado sem horário | Usar segunda a sexta, das 08:00 às 18:00 | EtapaHorarioEquipe.tsx:11 (~linha 59) |
| Dia sem faixa | Sem atendimento | EtapaHorarioEquipe.tsx:11 (~linha 69) |
| Entre início e fim da faixa; botão de nova faixa | às / Adicionar faixa | EtapaHorarioEquipe.tsx:11 (~linhas 77 e 91) |
| Nomes para leitor de tela (modelos) | {dia}, faixa {n}, início; {dia}, faixa {n}, fim; Remover a faixa {n} de {dia}; Adicionar faixa: {dia} | EtapaHorarioEquipe.tsx:11 (~linhas 76 a 78 e 90) |
| Grupo de fora do horário, título | Fora do horário da equipe | EtapaHorarioEquipe.tsx:11 (~linha 101) |
| Grupo de fora do horário, descrição | Orientação opcional sobre o que o agente diz quando alguém pede para falar com a equipe e ela não está atendendo. É uma orientação para o agente, não um texto enviado palavra por palavra. | EtapaHorarioEquipe.tsx:11 (~linha 101) |
| Campo da orientação: rótulo | Orientação para fora do horário | EtapaHorarioEquipe.tsx:11 (~linha 102) |
| Campo da orientação: sugestão (aparece no texto de exemplo e na ajuda, com "Sugestão: " antes) | Nossa equipe está fora do horário agora e volta a atender no próximo expediente. Enquanto isso, sigo por aqui para ajudar no que der. | EtapaHorarioEquipe.tsx:11 (~linha 12) |
| Erro de orientação longa (modelo) | A orientação tem {n} caracteres e o máximo é 300. Encurte para salvar. | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:160 (sem marca própria; cobre a marca da linha 11) |

## 7. Editor do agente, etapa Habilidades

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 17, 30, 31, 32.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Selo de habilidade sugerida | Sugerida para este agente | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaHabilidades.tsx:72 |
| Alerta de habilidade que precisa do token ligada sem token, texto | Falta guardar o token do Uppchannel em Integração. Sem ele, esta habilidade não funciona nas conversas reais. | EtapaHabilidades.tsx:83 (~linha 85) |
| Alerta de habilidade sem token, link | Abrir Integração | EtapaHabilidades.tsx:83 (~linha 84) |
| Alerta de transferência sem instrução, título (o João já aprovou em 19/12; a marca é só sobre a palavra "regras") | Falta dizer quando transferir | EtapaHabilidades.tsx:90 (~linha 93) |
| Alerta de transferência sem instrução, texto | Ligar esta habilidade não basta: o agente só transfere quando as instruções mandarem. Escreva nas regras quando e para quem transferir. Ex.: "Se o contato pedir orçamento, transfira para a equipe Comercial." | EtapaHabilidades.tsx:90 (~linha 99) |
| Alerta de transferência sem instrução, botão (o mesmo botão aparece ao fim das ações) | Ir para Regras | EtapaHabilidades.tsx:90 (~linha 95); painel/web/src/app/(app)/agentes/[id]/_editor/AcoesHabilidades.tsx:205 (~linha 208) |

## 8. Editor do agente, aviso "Estou ciente"

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 18, 22.

O aviso aparece no fim da etapa quando a pessoa tenta continuar com um campo recomendado vazio. Cada item é "Campo: risco". Os campos e os riscos abaixo estão em `esteira.ts`; os riscos das perguntas opcionais vêm do catálogo (campo `aviso` da pergunta, editado pela Upp).

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Aviso, frase de abertura | Antes de continuar, veja o que pode acontecer com o atendimento: | painel/web/src/app/(app)/agentes/[id]/_editor/AvisoEstouCiente.tsx:8 (~linha 38) |
| Aviso, botão | Estou ciente | AvisoEstouCiente.tsx:8 (~linha 28) |
| Aviso, como resolver (ações; 1 ou várias) | Ou ligue a ação. / Ou ligue as ações. Cada uma que você liga sai do aviso. | AvisoEstouCiente.tsx:8 (~linha 17) |
| Aviso, como resolver (campos; 1 ou vários) | Ou preencha o campo. / Ou preencha os campos. Cada um que você preenche sai do aviso. | AvisoEstouCiente.tsx:8 (~linha 17) |
| Dados da empresa, nomes dos campos | Público-alvo; Diferenciais; Horário de funcionamento e canais; Horário de funcionamento; Canais de contato. Link: Abrir Sobre a empresa | painel/web/src/app/(app)/agentes/[id]/_editor/esteira.ts:1 (~linhas 106 a 110 e 189) |
| Empresa, SDR, público-alvo | Sem isso, seu agente pode não interpretar e qualificar corretamente seus leads. | esteira.ts:1 (~linha 117) |
| Empresa, SDR, diferenciais | Sem isso, ele não tem como dizer por que escolher vocês, e o interessado pode esfriar antes de chegar ao vendedor. | esteira.ts:1 (~linha 118) |
| Empresa, SDR, horário e canais | Se pedirem endereço, telefone ou horário, ele não vai saber responder. | esteira.ts:1 (~linha 119) |
| Empresa, Vendedor, público-alvo | Sem isso, seu agente pode não entender quem é o cliente ideal e oferecer o produto errado. | esteira.ts:1 (~linha 122) |
| Empresa, Vendedor, diferenciais | Sem isso, ele não tem como mostrar por que comprar com vocês, e o "tá caro" fica mais difícil de contornar. | esteira.ts:1 (~linha 123) |
| Empresa, Vendedor, horário e canais | Se o cliente pedir endereço, telefone ou horário da loja, ele não vai saber responder. | esteira.ts:1 (~linha 124) |
| Empresa, Recepcionista, horário | Se perguntarem que horas a empresa abre, ela não vai saber responder. | esteira.ts:1 (~linha 127) |
| Empresa, Recepcionista, canais | Se perguntarem o endereço ou o telefone, ela não vai saber responder. Essas são das perguntas que mais chegam na recepção. | esteira.ts:1 (~linha 128) |
| Empresa, Financeiro, canais | Se o cliente pedir um e-mail para mandar o comprovante ou o endereço da empresa, ele não vai saber responder. | esteira.ts:1 (~linha 131) |
| Empresa, Suporte, canais | Se o cliente pedir outro canal de suporte, como e-mail ou telefone, ele não vai saber responder. | esteira.ts:1 (~linha 134) |
| Empresa, CS, diferenciais | Sem isso, ele não consegue lembrar ao cliente o valor do que ele contratou quando estiver em dúvida se continua. | esteira.ts:1 (~linha 137) |
| Empresa, CS, canais | Se o cliente pedir outro canal, como e-mail ou telefone, ele não vai saber responder. | esteira.ts:1 (~linha 138) |
| Card sem conteúdo, SDR, perguntas frequentes | Ele vai passar para o vendedor dúvidas simples que poderia responder sozinho. | esteira.ts:1 (~linha 175) |
| Card, Vendedor, objeções | Sem respostas aprovadas, ele contorna objeções com argumentos genéricos e pode perder a venda no "vou pensar". | esteira.ts:1 (~linha 177) |
| Card, Vendedor, perguntas frequentes | Ele vai passar para a equipe dúvidas simples que poderia responder sozinho. | esteira.ts:1 (~linha 178) |
| Card, Recepcionista, o que perguntar | Sem isso, ela passa a pessoa só com o assunto, e o setor precisa perguntar o resto. | esteira.ts:1 (~linha 181) |
| Card, Recepcionista, perguntas frequentes | Ela vai passar para um setor dúvidas simples que poderia responder sozinha. | esteira.ts:1 (~linha 182) |
| Card, Financeiro, perguntas frequentes | Ele vai passar para a equipe dúvidas simples que poderia responder sozinho. | esteira.ts:1 (~linha 185) |
| Card, Suporte, perguntas frequentes | Ele vai passar para um técnico dúvidas simples que poderia responder sozinho. | esteira.ts:1 (~linha 187) |
| Card, CS, jeito e cultura | Sem isso, ele atende de um jeito genérico, sem o jeito da sua empresa de cuidar do cliente. | esteira.ts:1 (~linha 189) |
| Card, Gestor de Atendimento, leitura dos números | Sem isso, ele mostra os números sem dizer o que é normal ou preocupante para a sua operação. | esteira.ts:1 (~linha 192) |
| Card, Gestor de Relatórios, leitura dos números | Sem isso, ele pode fechar a semana num dia diferente do seu e contar feriado ou campanha como um dia normal. | esteira.ts:1 (~linha 196) |
| Card, Gestor de Relatórios, uso dos relatórios | Sem isso, ele destaca os números na ordem padrão, e o que a sua reunião precisa pode ficar no meio do relatório. | esteira.ts:1 (~linha 197) |
| Card sem texto próprio (qualquer agente) | Sem isso, o agente responde com menos informação sobre esse assunto. | esteira.ts:1 (~linha 202) |
| Habilidade desligada, geral (Vendedor, Financeiro, Suporte, CS: consultar contato) | Desligado, ele pode pedir de novo o nome de quem já é cliente. | esteira.ts:1 (~linha 213) |
| Habilidade desligada, encerrar conversa (Financeiro, Suporte, CS) | Desligado, conversas já resolvidas ficam abertas na sua fila. | esteira.ts:1 (~linha 214) |
| Habilidade desligada, SDR, consultar contato | Desligado, ele pode perguntar de novo o nome de quem já é contato. | esteira.ts:1 (~linha 217) |
| Habilidade desligada, Vendedor, card no CRM | Desligado, você fica sem registro das vendas e negociações que ele conduziu. | esteira.ts:1 (~linha 218) |
| Habilidade desligada, Recepcionista, consultar contato | Desligado, ela pode perguntar de novo o nome de quem já é cliente. | esteira.ts:1 (~linha 219) |
| Habilidade desligada, Recepcionista, encerrar conversa | Desligado, conversas que não precisaram de setor ficam abertas na sua fila. | esteira.ts:1 (~linha 219) |
| Habilidade desligada, CS, anotar no card | Desligado, a opinião e as pendências do cliente não ficam registradas. | esteira.ts:1 (~linha 222) |

## 9. Editor do agente, etapa Modelo de IA

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 34, 35, 36, 37, 38, 39, 59, 61, 71, 72, 75.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Descrição da etapa Modelo de IA | Quem gera as respostas do agente e o que ele diz quando não consegue responder. | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:74 (~linha 75) |
| Grupo, descrição (cartões por modelo) | Quem gera as respostas do agente. Escolha um e, depois, o quanto ele deve pensar antes de responder. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaIA.tsx:89 (~linha 129) |
| Faixa de custo no cartão do modelo | Custo baixo / Custo médio / Custo alto | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:203 (~linha 204) |
| Cartão do modelo sem chave cadastrada | Sem chave cadastrada. Fale com a Upp. | EtapaIA.tsx:89 (~linha 144) |
| Nenhum modelo liberado (cliente) | A Upp ainda não liberou nenhum modelo de IA para o seu agente. Fale com a Upp. | EtapaIA.tsx:89 (~linha 125) |
| Falha ao carregar os modelos | Não foi possível carregar os modelos de IA. | EtapaIA.tsx:89 (~linha 125) |
| Escolha por faixas, descrição do grupo | Quem gera as respostas do agente. Escolha a faixa que combina com o seu atendimento: a Upp cuida do resto. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaIA.tsx:174 (~linha 207) |
| Faixa recomendada, selo | Recomendado | EtapaIA.tsx:174 (~linha 222) |
| Faixa Econômica: símbolo e frase | $ / Menor custo. Boa para atendimentos simples e de muito volume. | painel/web/src/app/_api/faixas.ts:20 e :23 (~linhas 21 e 25) |
| Faixa Equilibrada: símbolo e frase | $$ / Equilíbrio entre qualidade e custo. Serve para a maioria dos atendimentos. | faixas.ts:20 e :23 (~linhas 21 e 26) |
| Faixa Avançada: símbolo e frase | $$$ / Mais precisa, com custo maior. Para atendimentos que pedem mais cuidado. | faixas.ts:20 e :23 (~linhas 21 e 27) |
| Faixa definida pela Upp (aviso quando o modelo atual não bate com nenhuma faixa) | Configuração definida pela Upp. Escolha uma faixa se quiser trocar. | EtapaIA.tsx:174 (~linha 235) |
| Faixa definida pela Upp (texto fixo quando não pode editar) | Configuração definida pela Upp | EtapaIA.tsx:174 (~linha 232) |
| Faixa mais barata que a recomendada: abertura | Antes de continuar, veja o que pode acontecer com o atendimento: | EtapaIA.tsx:175 (~linha 250) |
| Faixa mais barata: a escolha ainda não vale (modelo) | A faixa {faixa} só passa a valer depois do "Estou ciente". | EtapaIA.tsx:251 |
| Faixa mais barata: risco (modelo) | Modelo de IA: a faixa {faixa} custa menos do que a recomendada para este agente ({recomendada}). As respostas podem ficar menos precisas, e o agente pode errar mais nas conversas difíceis. | EtapaIA.tsx:175 (~linha 254) |
| Faixa mais barata: botões | Estou ciente / Ou / usar a faixa recomendada ({recomendada}) | EtapaIA.tsx:174 (~linhas 241 a 245) |
| Provedor sem lista, para a conta cliente | A Upp ainda não liberou nenhum provedor de IA para a sua empresa. Fale com a Upp. | EtapaIA.tsx:323 |
| Mensagem de problema, ajuda do campo | Se você deixar em branco, volta a mensagem padrão deste modelo: sem mensagem, a pessoa ficaria sem resposta. | EtapaIA.tsx:467 (~linha 468) |
| Sugestão de "bom para" de um modelo, gpt-6.2-sol (custo alto) | Acertou 99% das conversas de teste. Para quando a precisão importa mais que o custo. | painel/web/src/app/_api/sugestoes-modelo.ts:4 (~linha 12) |
| Sugestão de "bom para", gpt-6-luna (custo baixo) | Acertou 98% das conversas de teste, com o menor custo. | sugestoes-modelo.ts:4 (~linha 13) |
| Sugestão de "bom para", gpt-5.6-luna (custo baixo) | Acertou 97% das conversas de teste, com custo baixo. | sugestoes-modelo.ts:4 (~linha 14) |
| Sugestão de "bom para", gpt-6.1-terra (custo médio) | Acertou 88% das conversas de teste e errou mais fatos sobre a empresa. | sugestoes-modelo.ts:4 (~linha 15) |

## 10. Publicar

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 12, 13, 14.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Nota da primeira publicação, já preenchida | Primeira publicação | painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx:47 (~linha 49) |
| Descrição do modal, republicação com webhook (modelo) | Cria a versão {n}. Ela passa a atender os clientes nas próximas mensagens. | ModalPublicar.tsx:77 (~linha 82) |
| Descrição do modal, republicação sem webhook (modelo) | Cria a versão {n}. O agente só atende clientes reais depois que o webhook for gerado. | ModalPublicar.tsx:77 (~linha 80) |
| Descrição do modal, primeira publicação com webhook | Esta é a primeira publicação. Depois dela o agente passa a atender clientes reais. | ModalPublicar.tsx:77 (~linha 85) |
| Descrição do modal, primeira publicação sem webhook | Esta é a primeira publicação. O agente só passa a atender clientes reais depois que o webhook for gerado. | ModalPublicar.tsx:77 (~linha 84) |
| Alerta "Você seguiu sem", título | Você seguiu sem | ModalPublicar.tsx:183 |
| Alerta "Você seguiu sem", item (modelo) | {campo}: {risco} | ModalPublicar.tsx:183 (~linha 188) |
| Alerta "Você seguiu sem", botão (nome acessível: Preencher agora: {campo}) | Preencher agora | ModalPublicar.tsx:183 (~linha 194) |

## 11. Versões

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 9.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Alerta de rascunho alterado por outra pessoa, título | O rascunho mudou | painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx:186 (~linha 189) |
| Alerta, botão | Atualizar a tela | versoes/conteudo.tsx:186 (~linha 189) |
| Alerta, texto | Alguém alterou este agente depois que você abriu esta tela, ou ele foi alterado em outra aba. A versão não foi restaurada e o rascunho continua como estava. Atualize a tela e, se ainda quiser, restaure de novo. | versoes/conteudo.tsx:186 (~linha 190) |

## 12. Teste

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 15, 16.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Botão ao lado de cada motivo que impede o teste (nome acessível: Ir para a etapa {etapa}) | Ir para a etapa | painel/web/src/app/(app)/agentes/[id]/_componentes/PainelTeste.tsx:436 (~linha 438) |
| Painel de situação simulada, título do grupo | Horário do teste | painel/web/src/app/(app)/agentes/[id]/_componentes/SimularSituacao.tsx:80 (~linha 82) |
| Campo de data e hora simulada | Testar como se fosse (horário de Brasília) | SimularSituacao.tsx:80 (~linha 83) |
| Ajuda do campo | Deixe vazio para usar o horário de agora. | SimularSituacao.tsx:80 (~linha 83) |
| Situação da equipe, sem horário cadastrado | Horário da equipe: não cadastrado. | SimularSituacao.tsx:80 (~linha 87) |
| Situação da equipe, dentro do horário | Horário da equipe: dentro do horário. O agente pode transferir normalmente. | SimularSituacao.tsx:80 (~linha 87) |
| Situação da equipe, fora do horário | Horário da equipe: fora do horário. O agente avisa antes de transferir. | SimularSituacao.tsx:80 (~linha 87) |
| Aviso de situação alterada | Alterado. Vale a partir da próxima mensagem que você enviar. | SimularSituacao.tsx:80 (~linha 92) |

## 13. Integração e webhook

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 10, 11, 63, 64.

A frase "Falta gerar o endereço do webhook" e o título "Consumo e webhook" (marcas 3 e 4) estão na seção 2. Aqui ficam o consumo, o webhook e a integração.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Consumo, estimativa (modelo) | Estimativa por mensagem: {n} tokens. É uma estimativa. | painel/web/src/app/(app)/agentes/[id]/_componentes/IndicadorConsumo.tsx:19 (~linha 22) |
| Consumo, quando o modelo não tem contador exato | É uma estimativa aproximada: o modelo escolhido não tem contador exato. | IndicadorConsumo.tsx:19 (~linha 23) |
| Consumo, chave da Upp (modelo; vem depois do texto de "Sem ações...") | O custo vai para a chave de IA da Upp, que a sua empresa usa. | IndicadorConsumo.tsx:34 (~linha 38) |
| Consumo, chave da empresa (já existia) | O custo vai para a chave de IA da sua empresa. | IndicadorConsumo.tsx:34 (~linha 39) |
| Modal do webhook, abertura dos passos | Para o agente receber as conversas: | painel/web/src/app/(app)/agentes/_componentes/ModalWebhookAgente.tsx:156 (~linha 159) |
| Modal do webhook, passo 1 | Copie o endereço do webhook acima. | ModalWebhookAgente.tsx:156 (~linha 161) |
| Modal do webhook, passo 2 | Cadastre o endereço no canal, no Uppchannel. | ModalWebhookAgente.tsx:156 (~linha 162) |
| Integração, passo 1 (só enquanto não há token) | Gere o token no Uppchannel. | painel/web/src/app/(app)/integracao/conteudo.tsx:98 (~linha 102) |
| Integração, passo 2 | Cole o token no campo abaixo e clique em “Guardar token”. | integracao/conteudo.tsx:98 (~linha 103) |
| Integração, passo 3 | Depois de guardado, só os 4 últimos caracteres aparecem. | integracao/conteudo.tsx:98 (~linha 104) |
| Integração, passo 4 | O painel só descobre se o token vale quando o agente tenta responder. | integracao/conteudo.tsx:98 (~linha 105) |

## 14. Sobre a empresa

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99.

Arquivo único: painel/web/src/app/_componentes/dados-empresa/textos.ts. Os textos de horário e canais também têm o mesmo texto na API (seção 18).

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Aviso ao sair com alterações não salvas, título | Sair sem salvar? | textos.ts:78 (~linha 79) |
| Aviso ao sair, texto | Os dados da empresa têm alterações que ainda não foram salvas. Se você sair agora, elas serão perdidas. | textos.ts:80 (~linha 81) |
| Aviso ao sair, botão | Sair sem salvar | textos.ts:82 (~linha 83) |
| Botão Publicar desativado, nada mudou | Não há alterações para publicar: os dados são os mesmos da versão publicada. | textos.ts:88 (~linha 89) |
| Botão Publicar desativado, empresa sem nada salvo | Ainda não há dados para publicar: preencha os campos primeiro. | textos.ts:90 (~linha 91) |
| Horário, título da seção | Horário de funcionamento | textos.ts:153 (~linha 154) |
| Horário, ajuda | Opcional. O agente usa este horário para responder quando a empresa abre e se está aberta agora. Fora do horário, ele continua atendendo. | textos.ts:155 (~linha 156) |
| Horário, estado sem horário | Horário não informado. Se alguém perguntar, o agente diz que não tem essa informação. | textos.ts:157 (~linha 158) |
| Horário, botão que cria o horário | Informar horário | textos.ts:159 (~linha 160) |
| Horário, botão que apaga | Remover horário | textos.ts:161 (~linha 162) |
| Horário, dias | Segunda-feira, Terça-feira, Quarta-feira, Quinta-feira, Sexta-feira, Sábado, Domingo | textos.ts:163 (~linha 164) |
| Horário, opções do dia | Aberto / Fechado | textos.ts:165 (~linhas 166 e 167) |
| Horário, entre início e fim | às | textos.ts:168 (~linha 169) |
| Horário, nome acessível do seletor (modelo) | {dia}, período {n}, início ou fim | textos.ts:170 (~linha 171) |
| Horário, seletor em rolagem | Hora / Minuto / Pronto | textos.ts:172 (~linhas 173 a 175) |
| Horário, botões de período | Adicionar período / Remover o período {n} de {dia} | textos.ts:176 (~linhas 177 e 178) |
| Horário, copiar para outros dias | Copiar para outros dias; Copiar o horário de {dia} para outros dias; Copiar o horário de {dia}; Escolha os dias que vão ficar com o mesmo horário. Lembre de salvar depois.; Copiar; Escolha ao menos um dia. | textos.ts:179 (~linhas 180 a 185) |
| Horário, aviso de fim antes do início | O fim vem antes do início. | textos.ts:186 (~linha 187) |
| Horário, aviso de períodos sobrepostos | O segundo período precisa começar depois do fim do primeiro. | textos.ts:186 (~linha 188) |
| Horário na versão publicada sem horário | Não informado | textos.ts:189 (~linha 190) |
| Canais, título | Canais de contato | textos.ts:194 (~linha 196) |
| Canais, ajuda | Opcional. O agente passa estes canais quando o contato pede um telefone, o endereço ou quer falar com alguém da equipe. Preencha só o que a empresa usa. | textos.ts:194 (~linha 197) |
| Canais, nenhum informado | Nenhum canal informado. | textos.ts:194 (~linha 198) |
| Canais, Instagram inválido | Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra | textos.ts:199 |
| Canais, rótulos | Telefone; WhatsApp; E-mail; Site; Endereço; Rua; Número; Complemento; Bairro; Cidade; UF; CEP; Redes sociais | textos.ts:194 (~linhas 200 a 212) |
| Canais, outras redes (modelos) | Outra rede {n}: nome; Outra rede {n}: link; Remover a outra rede {n}; Adicionar outra rede | textos.ts:194 (~linhas 213 a 216) |

## 15. Provedores

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 65.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Gaveta do provedor, título da seção | Faixas do Modelo de IA | painel/web/src/app/(app)/provedores/_componentes/GavetaProvedor.tsx:187 (~linha 189) |
| Seção, ajuda | O cliente escolhe entre Econômica, Equilibrada e Avançada, sem ver o nome do modelo nem o nível de raciocínio. Aqui você diz para onde cada faixa aponta. A mudança vale para as próximas escolhas; o que já está publicado não muda. | GavetaProvedor.tsx:187 (~linha 191) |
| Seção, interruptor | Escolha por faixas / Desligado, o cliente escolhe entre os modelos oferecidos acima. | GavetaProvedor.tsx:187 (~linha 194) |
| Seção, campo por faixa (modelos) | Modelo da faixa {faixa}; Escolha o modelo; Raciocínio da faixa {faixa}; Escolha o nível | GavetaProvedor.tsx:187 (~linhas 201 a 218) |

## 16. Upp, perfis (abas Geral e Catálogo)

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 66, 67, 68, 69, 70, 136.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Aba Catálogo, cartão dos selos, título | Cartão no catálogo | painel/web/src/app/(upp)/upp/perfis/_componentes/AbaCatalogo.tsx:53 (~linha 54) |
| Cartão dos selos, descrição | Os selos aparecem no cartão do agente quando o cliente escolhe no catálogo. A descrição do cartão fica na aba Geral. | AbaCatalogo.tsx:53 (~linha 54) |
| Cartão dos selos, rótulo e ajuda (modelo) | Selo {n} / Até {3} selos, de até {40} caracteres cada. | AbaCatalogo.tsx:53 (~linha 56) |
| Cartão da situação, título e descrição | Situação no catálogo / Só os agentes publicados aparecem para o cliente escolher. Os agentes que já nasceram deste modelo continuam funcionando se ele voltar para rascunho. | AbaCatalogo.tsx:53 (~linha 63) |
| Interruptor de publicação | Publicado no catálogo / Também depende das empresas liberadas na aba Empresas. (ou, perfil inativo: O perfil está inativo: mesmo publicado, não aparece para o cliente.) | AbaCatalogo.tsx:53 (~linhas 66 e 67) |
| Cartão dos campos obrigatórios | Campos obrigatórios / O cliente precisa preencher estes campos para publicar o agente. Nome, saudação e horário valem para todos os agentes. | AbaCatalogo.tsx:53 (~linha 72) |
| Cartão dos cards da base, título | Cards da base | AbaCatalogo.tsx:149 (~linha 151) |
| Cartão dos cards da base, descrição | Cada card pode ser obrigatório sempre ou só numa condição: uma resposta do passo 2 ou um dos objetivos escolhido. Para publicar, pelo menos um card tem de ser obrigatório, sempre ou com condição. | AbaCatalogo.tsx:149 (~linha 153) |
| Pergunta de várias opções, caixa "Permite Outro" | Permite "Outro" / O cliente vê a opção Outro por último e, ao marcar, escreve até 60 caracteres. Conta para o máximo. | AbaCatalogo.tsx:252 (~linhas 251 e 253) |
| Pergunta de várias opções, quantidade máxima, ajuda | Sem valor, pode marcar todas. O "Outro" conta. / Sem valor, pode marcar todas. | AbaCatalogo.tsx:252 (~linha 261) |
| Permissões, selo da etapa de IA que o cliente não vê | Só a Upp | painel/web/src/app/(upp)/upp/perfis/_componentes/abas-simples.tsx:53 (~linha 55) |
| Condição "obrigatório se": modos | Sem condição / Se uma resposta for… / Se o objetivo for… | painel/web/src/app/(upp)/upp/perfis/_componentes/EditorCondicao.tsx:7 (~linha 12) |
| Condição: respostas de sim ou não | Sim / Não | EditorCondicao.tsx:7 (~linha 13) |
| Condição: seletores e aviso (modelos) | {nome}: pergunta; {nome}: resposta; Escolha a pergunta; Escolha a resposta; Não há pergunta de sim ou não, de escolha ou de várias opções para usar na condição. | EditorCondicao.tsx:7 (~linhas 40 a 106) |
| Exigências do objetivo, opções | Base de conhecimento vinculada / Site da empresa preenchido / Habilidade ligada | EditorCondicao.tsx:7 (~linha 130) |
| Exigências do objetivo, texto | O que este objetivo exige (opcional) / Sem isso preenchido, o agente com este objetivo não publica. Cada item pode valer só quando uma resposta for a escolhida. | EditorCondicao.tsx:7 (~linhas 155 a 162) |
| Exigências, botões e rótulos (modelos) | Exigência {n}; Vale quando; Remover exigência {n}; Adicionar exigência | EditorCondicao.tsx:7 (~linhas 169 a 205) |
| Cards: condição (modelos) | {título}: obrigatório sempre; {título}: obrigatório se | EditorCondicao.tsx:7 (~linhas 233 a 240) |
| Seed do catálogo, Financeiro, título do objetivo | Atender os pedidos do financeiro | painel/api/scripts/lib/seed-dados.mjs:463 (~linha 467) |
| Seed do catálogo, Financeiro, descrição do objetivo | Orienta sobre boletos, notas e comprovantes, reúne os dados e passa para a equipe o que precisa de conferência. | seed-dados.mjs:463 (~linha 467) |

## 17. Entrada no painel

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 100.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Entradas seguidas demais, título | Muitas entradas seguidas | painel/web/src/app/_sessao/PortaEntrada.tsx:192 (~linha 194) |
| Entradas seguidas demais, texto | Aguarde um minuto e abra o painel de novo pelo Uppchannel. | PortaEntrada.tsx:192 (~linha 195) |

## 18. Mensagens da API

**Aprovados pelo João em 21/12/2026, às 20h59.** Exceção: a frase "Preencha o card ... antes de publicar" continua PENDENTE (seção 23).

Marcas: 102, 103, 106, 107, 109, 110, 111, 112, 113, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 135.

As mensagens aparecem na tela do painel (erros de formulário, pendências na publicação, chat de teste). Quando o mesmo texto existe na web (seção 14), cada arquivo tem a sua marca.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Canais da empresa, telefone inválido | Informe o DDD e o número, com 10 ou 11 dígitos. | painel/api/src/compartilhado/domain/canais-empresa.ts:55 (~linha 57) |
| Canais, e-mail inválido | Confira o e-mail. Ex.: contato@empresa.com.br | canais-empresa.ts:55 (~linha 58) |
| Canais, link inválido | Confira o endereço. Ex.: https://www.empresa.com.br | canais-empresa.ts:55 (~linha 59) |
| Canais, Instagram inválido | Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra | canais-empresa.ts:60 (~linha 61) |
| Canais, UF inválida | Use a sigla do estado. Ex.: SP | canais-empresa.ts:55 (~linha 62) |
| Canais, CEP inválido | O CEP tem 8 dígitos. | canais-empresa.ts:55 (~linha 63) |
| Canais, texto longo (modelo) | Use no máximo {n} caracteres. | canais-empresa.ts:55 (~linha 64) |
| Canais, outra rede incompleta | Informe o nome e o link da rede. | canais-empresa.ts:55 (~linha 65) |
| Canais, outras redes demais | Use no máximo 3 outras redes. | canais-empresa.ts:55 (~linha 66) |
| Horário da empresa, formato do início | Use um horário de 00:00 a 23:45, de 15 em 15 minutos. | painel/api/src/compartilhado/domain/horario-empresa.ts:41 (~linha 43) |
| Horário da empresa, formato do fim | Use um horário de 00:15 a 24:00, de 15 em 15 minutos. | horario-empresa.ts:41 (~linha 44) |
| Horário da empresa, fim antes do início | O fim vem antes do início. | horario-empresa.ts:41 (~linha 45) |
| Horário da empresa, dia aberto sem período | Informe ao menos um período ou marque o dia como fechado. | horario-empresa.ts:41 (~linha 46) |
| Horário da empresa, períodos demais | Use no máximo 2 períodos por dia. | horario-empresa.ts:41 (~linha 47) |
| Horário da empresa, períodos sobrepostos | O segundo período precisa começar depois do fim do primeiro. | horario-empresa.ts:41 (~linha 48) |
| Horário da empresa, dias faltando | Informe os sete dias da semana. | horario-empresa.ts:41 (~linha 49) |
| Mensagem de problema, último recurso (o contato recebe quando o agente falha e não há texto) | Desculpe, não consegui responder agora. Pode tentar de novo em alguns minutos? | painel/api/src/compartilhado/domain/mensagem-problema.ts:10 (~linha 13) |
| Consulta ao catálogo indisponível (aparece no chat de teste e no histórico da ação) | A consulta não está disponível agora. | painel/api/src/modulos/acoes/application/estrategias/estrategia-acao.ts:388 (~linha 389) |
| Rascunho desatualizado ao publicar ou restaurar (modelo; {ação} é publicar ou restaurar) | Este agente foi alterado por outra pessoa ou em outra aba. Atualize a tela para ver a versão mais recente antes de {ação}. | painel/api/src/modulos/agentes/application/services/revisao-da-tela.ts:16 (~linha 23) |
| Revisão obrigatória (só para quem chama a API sem a tela) | Não foi possível saber qual versão do rascunho você está vendo. Atualize a tela e tente de novo. | painel/api/src/modulos/agentes/presentation/pipes.ts:25 (~linha 26) |
| Rascunho, link inválido | Informe um link completo, começando com http:// ou https://. | painel/api/src/modulos/agentes/application/use-cases/alterar-rascunho.use-case.ts:36 (~linha 37) |
| Rascunho, limite de faixas do horário da equipe (modelo) | Use no máximo {n} faixas de horário. | alterar-rascunho.use-case.ts:43 (~linha 44) |
| Card obrigatório da base sem preenchimento (modelos; o motivo só entra quando a obrigação vem de uma condição) | Preencha o card "{título}" da base antes de publicar. / Falta preencher um card obrigatório da base antes de publicar. / Ele é obrigatório porque {motivo}. | painel/api/src/modulos/agentes/domain/services/cards-base-publicacao.ts:37 (~linha 36 a 39) |
| Motivo da condição (modelos; entra em "porque") | o objetivo escolhido é "{título}" / a resposta de "{pergunta}" é "{Sim ou Não}" / a resposta de "{pergunta}" é "{opção}" / a resposta de "{pergunta}" inclui "{opção}" | painel/api/src/modulos/perfis/domain/catalogo.ts:346 (~linhas 349 a 356) |
| Título da etapa na lista de pendências | Objetivo do agente | painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts:21 |
| Título da etapa na lista de pendências | Horário da equipe | validacao-publicacao.ts:28 (~linha 27) |
| Pendência: nome em branco | Dê um nome ao agente. É assim que ele se apresenta. | validacao-publicacao.ts:170 |
| Pendência: saudação em branco | Escreva a saudação que o agente usa no início da conversa. | validacao-publicacao.ts:171 (~linha 172) |
| Pendência: empresa nunca publicada | Publique os dados da empresa antes de publicar o agente. | validacao-publicacao.ts:173 (~linha 175) |
| Pendência: sem horário da equipe | Cadastre o horário de atendimento da equipe. O agente atende a qualquer hora e usa esse horário para avisar quando a equipe está disponível. | validacao-publicacao.ts:181 (~linha 183) |
| Pendência: pergunta obrigatória sem resposta (modelo) | Responda "{pergunta}" antes de continuar. É obrigatória porque {motivo}. (ou: É uma informação obrigatória para este agente.) | validacao-publicacao.ts:196 (~linhas 197 a 199) |
| Pendência: temas sem transferência | Os temas a evitar precisam da transferência de atendimento. Ligue a transferência ou apague os temas. | validacao-publicacao.ts:213 (~linha 215) |
| Pendência: objetivo exige base | Este objetivo precisa de uma base de conhecimento. Vincule uma antes de publicar. | validacao-publicacao.ts:218 (~linha 221) |
| Pendência: objetivo exige site | Este objetivo precisa do site da empresa. Preencha o Site em "Sobre a empresa" antes de publicar. | validacao-publicacao.ts:218 (~linha 223) |
| Pendência: objetivo exige habilidade (modelo) | Este objetivo precisa da habilidade "{habilidade}" ligada. Ligue-a antes de publicar. | validacao-publicacao.ts:218 (~linha 225) |
| Aviso: sem mensagem de problema | Sem esta mensagem, a pessoa fica sem resposta quando o agente não consegue responder. | validacao-publicacao.ts:259 (~linha 261) |
| Provedor de IA recusou a chave da Upp (401) | Não conseguimos processar este item agora. A equipe da Upp já foi avisada. | painel/api/src/modulos/conhecimento/infrastructure/chave-recusada.ts:11 (~linha 12) |
| Provedor de IA recusou a chave da Upp (403) | O provedor de IA não liberou este recurso para a chave cadastrada. A equipe da Upp já foi avisada. | chave-recusada.ts:13 (~linha 14) |

## 19. Guia da Upp

**Aprovadas pelo João em 21/12/2026, às 20h59,** com os passos que estão no código.

Marcas: 132.

A marca no topo de `guia-upp.ts` cobre as 19 tarefas abaixo (só para contas da Upp). Os passos de cada tarefa estão logo abaixo do título, no mesmo arquivo, e devem ser lidos lá. As 7 tarefas de UPP-11 a UPP-14 (consumo, auditoria, diagnóstico, publicação e recuperação) entraram depois e já foram aprovadas pelo João em 21/12.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Tarefa 1 | Qual é o caminho de uma mensagem até a resposta do agente? | painel/api/src/modulos/guias/domain/guia-upp.ts:36 |
| Tarefa 2 | Quem pode fazer o quê no painel? | guia-upp.ts:48 |
| Tarefa 3 | Como dar acesso de administrador a uma pessoa da Upp? | guia-upp.ts:59 |
| Tarefa 4 | Como cadastrar uma empresa nova e liberar o acesso? | guia-upp.ts:72 |
| Tarefa 5 | Como fazer a primeira publicação dos dados da empresa? | guia-upp.ts:84 |
| Tarefa 6 | Como criar um modelo de agente? | guia-upp.ts:97 |
| Tarefa 7 | Como definir os objetivos, as perguntas e o que é obrigatório em um modelo? | guia-upp.ts:109 |
| Tarefa 8 | Como publicar um modelo no catálogo e liberar para uma empresa? | guia-upp.ts:122 |
| Tarefa 9 | Como cadastrar um provedor de IA e os modelos? | guia-upp.ts:135 |
| Tarefa 10 | Como saber se a chave do provedor está funcionando? | guia-upp.ts:148 |
| Tarefa 11 | Como guardar o token do Uppchannel de uma empresa e conferir a conexão? | guia-upp.ts:161 |
| Tarefa 12 | Como gerar o webhook de um agente? | guia-upp.ts:174 |
| Tarefa 13 | Como trocar ou revogar o webhook de um agente? | guia-upp.ts:185 |
| Tarefa 14 | Como liberar uma habilidade para as empresas? | guia-upp.ts:199 |
| Tarefa 15 | Como ligar a transferência em um agente, conferir o destino e simular? | guia-upp.ts:211 |
| Tarefa 16 | Como conferir se o conteúdo de uma base foi processado? | guia-upp.ts:224 |
| Tarefa 17 | Como saber qual revisão da base cada agente usa? | guia-upp.ts:236 |
| Tarefa 18 | Como rodar a régua do motor em modo demonstração? | guia-upp.ts:249 |
| Tarefa 19 | O que conferir antes de colocar uma empresa em produção? | guia-upp.ts:262 |

## 20. Texto do prompt do agente

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 114, 115, 116, 118.

São textos que o agente recebe, não que a pessoa lê na tela. O João os aprova como instruções do sistema.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Instrução do horário da equipe (cinco parágrafos, na ordem; o agente só recebe quando tem horário) | Ver o bloco abaixo | painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts:97 (~linha 99) |
| Título do horário de funcionamento da empresa | ### Horário de funcionamento da empresa | prompt-compiler.ts:116 (~linha 118) |
| Instrução do horário da empresa | Ver o bloco abaixo | prompt-compiler.ts:116 (~linha 119) |
| Título dos canais de contato da empresa | ### Canais de contato da empresa | prompt-compiler.ts:122 (~linha 123) |
| Instrução dos canais da empresa | Ver o bloco abaixo | prompt-compiler.ts:122 (~linha 125) |
| Instrução dos temas a evitar | Se o contato falar de um destes assuntos, não trate do assunto: diga com educação que vai passar o atendimento para uma pessoa da equipe e transfira. | prompt-compiler.ts:703 (~linha 708) |
| Instrução de sempre mencionar | Cite estas informações quando o assunto da conversa tiver relação com elas. Não as repita em toda resposta. | prompt-compiler.ts:703 (~linha 709) |

Instrução do horário da equipe, na ordem dos cinco parágrafos:

> O horário acima é o da equipe humana. Você atende sempre, a qualquer hora, inclusive fora desse horário. Compare com a data e a hora atuais, que estão nestas instruções (horário de Brasília).
>
> Fora do horário da equipe, continue respondendo normalmente. Quando for transferir o contato para uma equipe ou atendente, escreva uma despedida curta, de até 300 caracteres, que avise que o atendimento por pessoas só acontece no horário da equipe. Diga o horário de forma resumida (por exemplo, "seg a sex, 8h às 12h e 14h às 18h"), para a despedida caber nos 300 caracteres. Se o contato perguntar sobre o horário de atendimento, informe o horário da equipe.
>
> Use a orientação de fora do expediente como base, com as suas palavras e no tom do atendimento. Nunca repita a mesma resposta na mesma conversa. Em outros assuntos, não volte a falar do horário.
>
> O horário de funcionamento da empresa é outra informação e não decide se a equipe está atendendo: para transferir, vale só o horário da equipe.
>
> Se o horário não permitir saber se a equipe está atendendo agora, trate como dentro do horário.

Instrução do horário da empresa:

> Use este horário para responder quando a empresa abre, quando fecha e se está aberta agora. Para saber se está aberta agora, use a linha "Situação agora" quando ela existir; sem ela, compare com a data e hora atuais deste prompt. Fora do horário, continue atendendo normalmente. Sobre feriados você não tem informação: não invente.

Instrução dos canais da empresa:

> Quando o contato pedir um telefone, WhatsApp, e-mail, site, endereço ou rede social da empresa, ou quiser falar com uma pessoa da equipe por outro canal (por exemplo, com um vendedor), informe o canal adequado desta lista, copiando-o exatamente. Não invente canais que não estão aqui.

## 21. Motor

**Aprovados pelo João em 21/12/2026, às 20h59.**

Marcas: 140.

A marca diz que o PENDENTE é o texto final de cada um: no rascunho da Upp, "PENDENTE" quer dizer pendente de aprovação, e o texto que está no código é o que o rascunho propõe. Por isso está aqui, e não em PENDENTE (seção 23).

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Instrução ao modelo na primeira tentativa de transferir fora do horário da equipe (a transferência é recusada) | A equipe está fora do horário de atendimento agora. Escreva uma despedida curta que avise o contato que o atendimento por pessoas só acontece no horário da equipe, e tente a transferência de novo. | motor/motor/application/ferramentas.py:115 (~linha 117) |
| Aviso enviado ao contato na segunda tentativa, com horário (modelo; {horario} é o horário da equipe resumido) | Vou passar você para a nossa equipe, que atende {horario}. Assim que ela voltar, responde por aqui. | ferramentas.py:115 (~linha 120) |
| Aviso enviado ao contato na segunda tentativa, sem horário | Vou passar você para a nossa equipe. Ela está fora do horário agora, mas responde por aqui assim que voltar. | ferramentas.py:115 (~linha 121) |

## 22. Limites e decisões que não são texto de tela

**Aprovados pelo João em 21/12/2026, às 20h59.**

Cada item abaixo é uma regra, um número ou uma ordem. Não há frase para o usuário ler.

| Decisão | Valor aprovado | Arquivo |
| --- | --- | --- |
| Faixa sugerida ao adicionar a primeira faixa de um dia (horário da equipe) | 08:00 às 18:00 | painel/web/src/app/(app)/agentes/[id]/_editor/horario-equipe.ts:15 |
| Ordem das etapas na esteira de criação | Quem é, Objetivo, Identidade, Tom, Produtos e serviços, Regras, Conhecimento, Horário da equipe, Habilidades, Modelo de IA | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:51 |
| Posição da etapa de IA | A IA fica por último: primeiro o que o agente é e sabe fazer, depois quem responde | vocabulario.ts:73 |
| Quando a etapa do objetivo aparece | Aparece quando há o que decidir nela. Não aparece quando o modelo não tem objetivos (ou o perfil esconde o campo), nem quando o modelo tem um objetivo só, já escolhido e sem perguntas para o cliente | vocabulario.ts:127 |
| Limite de selos do cartão no catálogo (web) | 3 selos, de até 40 caracteres cada | painel/web/src/app/_api/perfis.ts:81 e :90 |
| Limite de selos do cartão no catálogo (API) | 3 selos, de até 40 caracteres cada; a esteira traz de 1 a 2 selos de até 28 caracteres | painel/api/src/modulos/perfis/domain/catalogo.ts:234 |
| Horário da empresa na tela: período para um dia que passa a ficar aberto | 08:00 às 18:00 | painel/web/src/app/_componentes/dados-empresa/horario.ts:23 |
| Horário inicial quando a pessoa decide informar o horário da empresa | Segunda a sexta, 08:00 às 18:00; sábado e domingo fechados | horario.ts:34 |
| Regras do horário da empresa (API) | Cada dia Aberto ou Fechado, até 2 períodos por dia, passos de 15 minutos, fuso America/Sao_Paulo | painel/api/src/compartilhado/domain/horario-empresa.ts:4 |
| Fuso da empresa (API) | America/Sao_Paulo, sem seletor na tela | horario-empresa.ts:12 |
| Fuso da empresa enviado ao motor | Hoje sempre o fuso padrão da empresa (America/Sao_Paulo) | painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts:637 |
| Regras dos canais da empresa (API) | Telefone e WhatsApp brasileiros com DDD, e-mail e site conferidos, endereço em partes, redes Instagram, Facebook, TikTok, LinkedIn e até 3 outras redes (nome e link); limites: e-mail 120, site 200, rede 200, rua 120, número 20, complemento 80, bairro 80, cidade 80, nome da rede 40 | painel/api/src/compartilhado/domain/canais-empresa.ts:3 (limites na linha ~51) |
| Qual mensagem de problema vale | A mensagem do agente vale como está; vazia ou só com espaços, vale o padrão do modelo do agente; sem ele, o texto fixo. Nunca fica sem nada | painel/api/src/compartilhado/domain/mensagem-problema.ts:21 |
| Pergunta obrigatória no catálogo | Sem resposta, o agente não publica e, na criação, a etapa do objetivo não avança; ausente quer dizer opcional | painel/api/src/modulos/perfis/domain/catalogo.ts:55 |

## 23. PENDENTE

Nenhuma das 140 marcas da lista é uma marca "PENDENTE" por si só. Mas quatro marcas PENDENTE estão coladas a marcas PROPOSTA da lista e ainda pedem decisão. Elas não entram na contagem de 140, e eu não escrevi texto no lugar delas.

| O que falta decidir | Onde | Arquivo |
| --- | --- | --- |
| Em que tela do Uppchannel se cadastra o endereço do webhook e quem faz isso (P4). Sem nome de menu até a resposta, então o passo 2 do modal diz só "no canal, no Uppchannel" | Modal do webhook | painel/web/src/app/(app)/agentes/_componentes/ModalWebhookAgente.tsx:157 |
| Onde se gera o token no Uppchannel e quem tem permissão para isso (P2 e P3). Não escrever nome de menu até a resposta | Integração, passos do token | painel/web/src/app/(app)/integracao/conteudo.tsx:99 |
| Se "Produtos e serviços" e "Produtos" ficam como nome da etapa (nomes provisórios, EMP-4 e DEV-364) | Etapa "Produtos e serviços" do editor | painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:65 |
| Aprovação do texto "Preencha o card ... antes de publicar" (rascunho da Upp, parte 2, item 10.4), a mesma mensagem da seção 18 | Pendência de card obrigatório | painel/api/src/modulos/agentes/domain/services/cards-base-publicacao.ts:36 |

## 24. Marcas sem texto identificado

Três marcas são comentários de migração SQL que citam "perguntas PROPOSTA" do seed (Vendedor, Customer Success, Suporte e Gestor de Atendimento), mas a própria migração não traz esses textos e o seed não tem marca PROPOSTA nas perguntas. A migração apenas diz que essas perguntas NÃO entram no banco antes da aprovação. Não há texto para listar aqui. Se o João quiser aprovar as perguntas desses quatro agentes, é preciso apontar o arquivo do seed ou da tela do catálogo onde elas estão.

| Arquivo | Linha |
| --- | --- |
| painel/api/prisma/migrations/0005_perguntas_por_agente/migration.sql | 16 |
| painel/api/prisma/migrations/0007_perguntas_do_catalogo_no_servidor/migration.sql | 10 |
| painel/api/prisma/migrations/0007_perguntas_do_catalogo_no_servidor/migration.sql | 293 |

## 25. Contagem das 140 marcas

| Onde entrou | Marcas |
| --- | --- |
| Em tabela de texto de tela, prompt, API ou motor (seções 1 a 21) | 122 |
| Em "Limites e decisões que não são texto de tela" (seção 22) | 15 |
| Em PENDENTE (seção 23) | 0 (as 4 pendências citadas estão fora da lista de 140) |
| Em "Marcas sem texto identificado" (seção 24) | 3 |
| Soma | 140 |

Marcas que repetem um texto já contado: as marcas de EtapaConhecimento (linhas 141, 145, 146 e 147 cobrem 3 textos), as de EtapaIA 174 e 175 (cobrem o mesmo aviso "Estou ciente"), as de esteira.ts 62 e ModalCatalogo 144 (mesma dica do nome), as de respostas.ts 64 e alterar-rascunho 36 (mesmo texto de link), as de textos.ts 186 e horario-empresa 41 (mesmos avisos de horário) e textos.ts 199 e canais-empresa 60 (mesmo aviso do Instagram). Cada uma foi contada uma vez por marca.

## 26. Área da Upp: agentes do cliente (DEV-361, entrega 10)

**Aprovados pelo João em 21/12/2026, às 22h29.**

Textos que só a Upp lê, acrescentados depois do levantamento das 140 marcas (não entram na contagem da seção 25). X é o nome do cliente.

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Abas da empresa | Agentes (nova) / Webhooks (antes: Agentes e webhooks) | painel/web/src/app/(upp)/upp/empresas/[id]/conteudo.tsx |
| Faixa fixa no editor e no histórico | Você está editando um agente do cliente X. O cliente vê suas alterações como "Equipe Upp". | painel/web/src/app/(upp)/upp/empresas/_componentes/TelaDoCliente.tsx |
| Lista, botão de criar | Novo agente | painel/web/src/app/(app)/agentes/conteudo.tsx |
| Lista, vazia | Este cliente ainda não tem nenhum agente | painel/web/src/app/(app)/agentes/conteudo.tsx |
| Lista, acesso desligado | O acesso do cliente X está desligado. Os agentes continuam na lista, mas não dá para criar, duplicar, reativar nem publicar. Um administrador da Upp libera na aba Acesso. | painel/web/src/app/(app)/agentes/conteudo.tsx |
| Catálogo sem modelo | Nenhum modelo está liberado para o cliente X. Um administrador da Upp pode liberar em Perfis. | painel/web/src/app/(app)/agentes/_componentes/ModalCatalogo.tsx |
| Arquivar, título | Arquivar o agente A do cliente X? | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Arquivar, agente no ar | Este agente está no ar. Ele para de responder agora, inclusive nas conversas em andamento. O histórico e as versões ficam guardados. | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Arquivar, agente fora do ar | Este agente não está no ar: nenhuma conversa é afetada. O histórico fica guardado. | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Reativar, título e botão | Reativar o agente A do cliente X? / Reativar agente | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Reativar, com versão publicada | Ele volta ao ar agora, com a versão N. | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Reativar, sem versão | Ele volta como rascunho e só atende depois de publicado. | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Reativar, sucesso | Agente reativado. | painel/web/src/app/(app)/agentes/_componentes/arquivar.tsx |
| Agente arquivado, por que não publica | Reative o agente para poder publicar. | painel/web/src/app/(app)/agentes/[id]/conteudo.tsx |
| Agente sem webhook, administrador | Gere o endereço na aba Webhooks desta empresa. (botão: Abrir Webhooks) | painel/web/src/app/(app)/agentes/_componentes/AvisoSemWebhook.tsx |
| Agente sem webhook, equipe | Peça a um administrador da Upp para gerar o endereço na aba Webhooks. | painel/web/src/app/(app)/agentes/_componentes/AvisoSemWebhook.tsx |
| Etapas, campos ocultos | O cliente não vê este campo: C. / O cliente não vê estes campos: C, D. | painel/web/src/app/(app)/agentes/[id]/conteudo.tsx |
| Textos que falam com o cliente | "sua empresa" e "sua equipe" viram "empresa do cliente" e "equipe do cliente" | painel/web/src/app/(app)/agentes/_componentes/ambiente.tsx |
| Token do Uppchannel | Falta o cliente guardar o token... / Peça ao cliente para conferir o token... | painel/web/src/app/(app)/agentes/_componentes/usarSemTokenUppchannel.ts |
| Modelo de IA sem chave | Sem chave cadastrada. Um administrador da Upp cadastra em Provedores. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaIA.tsx |
| Produtos e serviços, link | na aba Dados da empresa. Abrir os dados da empresa | painel/web/src/app/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx |
| Produtos e serviços, equipe | Só o cliente ou um administrador da Upp altera os produtos e serviços. | painel/web/src/app/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx |
| Card de produtos já na base, botão | Abrir a base | painel/web/src/app/(app)/agentes/[id]/_editor/CardsDaBase.tsx |
| Base com revisão recém-escolhida | O rascunho já usa a revisão N. Publique para valer nas conversas. | painel/web/src/app/(app)/agentes/[id]/_editor/EtapaConhecimento.tsx |
| Publicar, título | Publicar no cliente X? | painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx |
| Publicar, ajuda da nota | O cliente lê esta nota. Não escreva nomes da equipe. | painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx |
| Publicar, sem teste | Esta configuração ainda não foi testada no chat de teste. Dá para publicar mesmo assim. | painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx |
| Histórico, restaurar | Restaurar a versão N no cliente X? A versão volta inteira, inclusive os campos que o cliente não vê. | painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx |
| Histórico, rascunho com alterações | Substituir o rascunho atual no cliente X? | painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx |

## 27. Textos aprovados que não estavam na lista das 140 marcas

Propostos até 20h59 de 21/12, **aprovados pelo João em 21/12/2026, às 20h59.** O texto por extenso está no arquivo do código e, quando há, na especificação:

| O que | Texto por extenso | Arquivo |
| --- | --- | --- |
| Produtos e serviços na base (DEV-363) | dev-363-produtos-na-base.md, seções 4.6 e 7 | AbaProdutos.tsx, CardsDaBase.tsx, EtapaConhecimento.tsx, SobreAEmpresa.tsx, GavetaTexto.tsx, ImpactoDaBase.tsx, versoes/conteudo.tsx e empresa/conteudo.tsx (telas); previa-corte.ts, erros.ts, trava-produtos-na-base.ts, copiar-produtos-para-base.use-case.ts, alterar-conhecimento.use-case.ts e alterar-dados-empresa.use-case.ts (API) |
| Comparador por etapa e revisão antes de publicar (DEV-366) | No código | ResumoPorEtapa.tsx, RevisaoFinal.tsx, versoes/conteudo.tsx |
| Registro do que foi feito em cada empresa (DEV-361, entrega 7) | No código | QuadroRegistro.tsx, dados-empresa/textos.ts, linha-do-registro.ts |
| Recusas para quem é da Upp (DEV-361, seção 6) | No código | erros-do-agente.ts |
| Leitura de imagem, conexão que cai | A conexão com a IA caiu no meio da leitura deste arquivo. Envie o arquivo de novo. | conhecimento/domain/tipos.ts |
| Link ainda não salvo | Link ainda não salvo / As últimas alterações não foram salvas. Confira o erro no formulário e tente de novo. | agentes/[id]/conteudo.tsx, useRascunho.ts |
| Etapa Horário, objetivo que dispensa o horário | No código | EtapaHorarioEquipe.tsx |

**Aprovado pelo João em 21/12/2026, às 22h04:**

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Teste do agente pela Upp, cota esgotada | A cota de 200 mensagens de teste da Upp nesta empresa acabou. Ela volta amanhã. | enviar-mensagem-teste.use-case.ts |

**Aprovados pelo João em 21/12/2026, às 22h29:**

| Onde aparece | Texto aprovado | Arquivo |
| --- | --- | --- |
| Editor, última alteração | Última alteração: Equipe Upp, hoje às 16:48 (ou Cliente; ontem às 23:59; em 20/12/2026 às 08:05) | UltimaAlteracao.tsx |
| Publicar pela Upp, alterações do cliente | Este rascunho tem alterações feitas pelo cliente que ainda não foram publicadas. Ao publicar, elas também vão ao ar. | AvisoAlteracoesDoCliente.tsx |
| Testar base pela Upp, perguntas que restam | Restam N perguntas da Upp hoje nesta empresa / Resta 1 pergunta da Upp hoje nesta empresa | TestarBase.tsx |
| Testar base pela Upp, cota separada | Estas perguntas não gastam a cota do cliente. | TestarBase.tsx |
| Testar base pela Upp, cota esgotada | A cota de 100 perguntas de teste de base da Upp nesta empresa acabou. Ela volta amanhã. | testar-base.use-case.ts |
| Testar base pela Upp, sem chave | A Upp não tem uma chave de IA ativa para testar a base. Um administrador da Upp pode cadastrar em Provedores. | testar-base.use-case.ts |
| Testar base pela Upp, motor antigo | O teste da base ainda não está disponível neste servidor. O motor precisa ser atualizado. | TestarBase.tsx |

As 7 tarefas de UPP-11 a UPP-14 do guia da Upp e as correções do guia do cliente também foram aprovadas em 21/12.

## 28. O que continua marcado no código

**Propostas ainda sem aprovação confirmada (marca PROPOSTA):**

| O que falta | Onde |
| --- | --- |
| Perguntas de Vendedor, Customer Success, Suporte e Gestor de Atendimento (seção 24) | Citadas nas migrações 0005 e 0007 (já aplicadas, não mudam) e nos testes delas |
| O objetivo na etapa "Quem é o agente" (seção 29) | _editor/EtapaQuem.tsx |
| Cenários e base de tons da régua (`origem: "PROPOSTA"`; é dado que a régua lê, não comentário) | regua/cenarios/_tons (4 arquivos) e regua/bases/aurora-tons-fatos.json |
| Instrução sem encerramento, 1º parágrafo (SAU-4): "A saudação abaixo foi escrita pela empresa. Use-a como base, com as suas palavras e no tom do atendimento. Não copie o texto palavra por palavra se isso deixar a conversa estranha." | prompt-compiler.ts (`INSTRUCAO_SAUDACAO`) |
| Instrução só com encerramento, 1º parágrafo (SAU-4, só no teste de um rascunho sem saudação): "O encerramento abaixo foi escrito pela empresa. Use-o como base, com as suas palavras e no tom do atendimento. Não copie o texto palavra por palavra se isso deixar a conversa estranha." | prompt-compiler.ts (`INSTRUCAO_SO_ENCERRAMENTO`) |
| Nome da empresa quando não chega ao motor (SAU-4): "nossa empresa" | prompt-compiler.ts (`NOME_EMPRESA_NEUTRO`), dados_empresa.py |
| Nome do agente em rascunho sem nome, só no teste (SAU-4): "assistente virtual" | prompt-compiler.ts (`NOME_AGENTE_NEUTRO`) |

**PENDENTE:**

| O que falta | Onde |
| --- | --- |
| Em que tela do Uppchannel se cadastra o endereço do webhook, e quem faz (P4) | ModalWebhookAgente.tsx |
| Onde se gera o token no Uppchannel, e quem pode (P2 e P3) | integracao/conteudo.tsx |
| Nome da etapa "Produtos e serviços" / "Produtos" | _editor/vocabulario.ts |
| Frase e link provisórios da etapa Produtos e serviços | _editor/SobreAEmpresa.tsx |
| Se a equipe (UPP) também edita os produtos e serviços | _editor/SobreAEmpresa.tsx |
| "Preencha o card ... antes de publicar" (rascunho parte 2, 10.4) | cards-base-publicacao.ts |
| Rótulos dos campos na mensagem genérica de obrigatório (rascunho parte 2, seção 10) | obrigatorios-publicacao.ts |
| Exemplos de resposta e sugestões de saudação e encerramento de cada tom | tons.ts, sugestoes-tom.ts, config-padrao.ts, textos-tom-identidade.ts |
| Instrução da razão social no prompt (rascunho parte 1, seção 9) | prompt-compiler.ts |
| Confirmação de descartar o rascunho dos dados da empresa, e os textos marcados [RASCUNHO] | dados-empresa/textos.ts |
| Textos da página Guias (busca, índice, filtro, guia vazio) | _guias/textos.ts |
| Se o nome vazio trava o passo 1 na criação | agentes/[id]/conteudo.tsx |
| Permissão de `problemas.mensagem` no perfil | perfis/domain/campos.ts |

## 29. Objetivo na etapa "Quem é o agente" (DEV-364, E4.1)

**Aprovado pelo João em 22/12, 02h23.**

| Onde aparece | Texto | Arquivo |
| --- | --- | --- |
| Etapa 1, "Sobre este agente", nenhum objetivo escolhido | O objetivo é escolhido na próxima etapa. | EtapaQuem.tsx |
| Etapa 1, atalho para a etapa do objetivo, com um objetivo escolhido e mais de um na lista | Trocar o objetivo | EtapaQuem.tsx |
| Etapa 1, o mesmo atalho, sem objetivo escolhido ou com o escolhido fora do catálogo | Escolher o objetivo | EtapaQuem.tsx |

Textos já aprovados que passam a aparecer também na etapa 1: "Objetivo do agente" (rótulo) e "O objetivo escolhido não está mais disponível. Escolha outro objetivo." (a pendência que já existe).

## 30. Tom e identidade numa etapa só (DEV-364, E4.2; pendência G4)

**Aprovado pelo João em 22/12, 00h04** (Gestor de Atendimento e Gestor de Relatórios, igual em todos os tons; `sugestoes-tom.ts`, `seed-dados.mjs` e migração 0023):

| Onde aparece | Texto |
| --- | --- |
| Sugestão de saudação | Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento? |
| Sugestão de encerramento | (vazio) |

**Aprovado pelo João em 22/12, 02h23.**

| Onde aparece | Texto | Arquivo |
| --- | --- | --- |
| Título da etapa (antes: "Identidade" e "Tom de voz") | Como o seu agente se apresenta | vocabulario.ts, rotulos-campos.ts, validacao-publicacao.ts |
| Nome curto da etapa, no menu (antes: "Identidade" e "Tom") | Tom e identidade | vocabulario.ts |
| Descrição da etapa | O jeito de falar do agente, como ele cumprimenta, se despede e assina as mensagens. | vocabulario.ts |
| Título da prévia (antes: "Assim a mensagem sai:") | Prévia das mensagens | textos-tom-identidade.ts |
| Frase sob a prévia | O agente usa estes textos como base e pode variar as palavras em cada conversa. | textos-tom-identidade.ts |
| Aviso quando o nome não cabe no texto | Não cabe: o texto passaria de 150 caracteres. | textos-tom-identidade.ts |
| Guia do cliente, sumário e capítulo da tarefa 5 | Tom e identidade | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, abertura | Na etapa **Tom e identidade**, escolha o estilo das respostas e defina como o agente abre e encerra a conversa. Confira tudo junto na prévia para manter a mesma linguagem do início ao fim. | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, descrição da captura | Campo Saudação da etapa Tom e identidade, com o texto de exemplo, os campos {{nome}} e {{empresa}} e os botões para inserir cada um. | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, passo 1 (só o começo mudou) | Em **Tom e identidade**, escolha um estilo e leia o **Exemplo de resposta**. | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, passo 2 | Revise **Saudação** e **Encerramento**, com até 150 caracteres cada. Os botões **+ nome do agente** e **+ nome da empresa** põem o nome onde está o cursor. | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, passo 3 | Escolha se o agente deve assinar a conversa. Os Gestores não têm essa opção. | _guias/tarefas.ts |
| Guia do cliente, tarefa 5, passo 4 | Leia a **Prévia das mensagens**. Confira se a abertura apresenta o agente uma única vez e se o encerramento combina com o atendimento. O agente usa os textos como base e pode variar as palavras. | _guias/tarefas.ts |
| Guia do cliente, tarefa 2, "Como editar a mensagem de abertura", passo 2 (só o nome da etapa mudou) | Em **Tom e identidade**, edite o campo **Saudação**. | _guias/tarefas.ts |

Os rótulos "+ nome do agente" e "+ nome da empresa" vieram no pedido do João de 22/12. A descrição "Como o agente assina as mensagens, como cumprimenta e como se despede." (aprovada em 21/12) deixou de ser usada. O guia da equipe Upp não cita as etapas Tom e Identidade: nada mudou nele.

## 31. Ajustes dos cards da base (DEV-363, E3.1, 22/12)

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).** A frase "Vincule uma base abaixo para começar a preencher." saiu.

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Introdução dos cards, sem base em uso, para quem pode editar | Este agente ainda não tem uma base em uso. Ao adicionar a primeira resposta ou o primeiro conteúdo, criamos uma para ele. | CardsDaBase.tsx |
| Introdução dos cards, com a base criada ainda sem conteúdo pronto | A base "{nome da base}" entra neste agente assim que o primeiro conteúdo dela ficar pronto. | CardsDaBase.tsx |
| Botão "Adicionar conteúdo" sem base, enquanto cria e abre | Abrindo... | CardsDaBase.tsx |
| Descrição gravada na base criada pelo editor (antes: "Criada pelo editor do agente para guardar as respostas dos cards.") | Criada pelo editor do agente {nome do agente} para guardar o conteúdo dos cards. | baseDoAgente.ts |
| Selo do card, item na fila ou processando | Processando | situacaoDoCard.ts |
| Selo do card, item com erro e nenhum pronto | Erro no conteúdo | situacaoDoCard.ts |
| Aviso no card com item em erro (o link "Abrir base" já existia) | 1 item deste card deu erro na base "{nome da base}". / {N} itens deste card deram erro na base "{nome da base}". | CardsDaBase.tsx |
| O mesmo link, para leitor de tela | Abrir base {nome da base} no card {título do card} | CardsDaBase.tsx |
| Tela da base aberta pelo card, base ainda fora do agente | Esta base entra no agente assim que o primeiro conteúdo ficar pronto. | CardEmFoco.tsx |
| Tela da base, quando ela entra no agente | Esta base já está no agente {nome do agente}. | CardEmFoco.tsx |
| Tela da base, quando não foi possível vincular (com "Tentar de novo" / "Tentando...") | Não foi possível colocar esta base no agente. O conteúdo está salvo. {motivo da API} | CardEmFoco.tsx |
| Guia do cliente, tarefa 9, "Como liberar os itens obrigatórios", passo 2 | Se houver cards obrigatórios, abra **Como preencher** em cada um. Use **Adicionar resposta** para registrar a pergunta e a orientação correspondente, ou **Adicionar conteúdo** para enviar texto, PDF, imagem ou link. Se o agente ainda não tiver uma base, o painel cria uma. Se o card mostrar **Erro no conteúdo**, clique em **Abrir base** e leia o motivo. Se aparecer **Usar a revisão**, clique para o agente usar o que mudou na base. (o final do passo não mudou) | _guias/tarefas.ts |
| Guia do cliente, tarefa 9, "O agente ainda usa informações antigas?" | Cada mudança cria uma revisão da base. A resposta dada por **Adicionar resposta** já vale no rascunho do agente aberto. Para o que mudou na tela da base, escolha **Usar a revisão** com o número novo em Conhecimento. Depois, confira as respostas e publique o agente novamente. | _guias/tarefas.ts |

## 32. Em quais agentes cada base é usada (DEV-363, E3.2, 22/12)

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).** As frases de situação ("revisão 1, publicada" e as outras) já estavam aprovadas e não mudaram. Tudo aparece para o cliente e para a Upp na área do cliente.

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Tela da base, título da seção | Agentes que usam esta base | AgentesDaBase.tsx |
| Seção, selo do agente com revisão antiga no rascunho ou na versão publicada | Revisão antiga | AgentesDaBase.tsx |
| Seção, para quem pode editar, quando há revisão antiga | A revisão atual é a {N}. Para um agente passar a usá-la, abra o agente, escolha essa revisão em Conhecimento e publique. | AgentesDaBase.tsx |
| Seção, a leitura falhou (com "Tentar de novo" / "Tentando...") | Não foi possível conferir quais agentes usam esta base. | AgentesDaBase.tsx |
| Seção de base arquivada e janela "Arquivar esta base?", sem agente | Nenhum agente usa esta base. | AgentesDaBase.tsx |
| Seção de base arquivada e janela de arquivar, quando há agente publicado com a base | Agente já publicado com esta base continua respondendo com ela, mesmo arquivada. | AgentesDaBase.tsx |
| Janela "Arquivar esta base?", antes dos nomes | 1 agente usa esta base: / {N} agentes usam esta base: | AgentesDaBase.tsx |
| Janela "Arquivar esta base?", a leitura falhou | Não foi possível conferir quais agentes usam esta base. Você ainda pode arquivá-la. | AgentesDaBase.tsx |
| Lista de bases, no cartão | Nenhum agente usa / Usada por 1 agente / Usada por {N} agentes | bases/conteudo.tsx |
| Guia do cliente, tarefa "Como criar uma base e inserir conteúdo", fim do primeiro parágrafo | Se já houver uma base sobre o mesmo assunto, abra a base e confira a lista **Agentes que usam esta base** antes de editar. | _guias/tarefas.ts |

## 33. Habilidade ligada configura o comportamento (DEV-364, E4.8 e E4.9, 22/12)

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).** Já aprovados, e por isso fora da tabela: os 21 textos e as 4 regras comuns (`habilidades-quando-usar.md`) e os textos do pedido do João de 22/12, 06h05 ("Quando o agente usa:", "Equipe agora: em atendimento.", "Equipe agora: fora do horário.", os dois avisos da Área da Upp e a troca de "token" por "chave de acesso" nas telas do cliente).

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Instruções do agente, seção do horário da equipe | Para saber se a equipe está atendendo neste momento, use a linha "Equipe agora", que o sistema calcula e mostra em "Data e hora". Não faça essa conta. | prompt-compiler.ts |
| Instruções do agente, seção do horário da equipe | Se a linha "Equipe agora" não aparecer, trate como dentro do horário. | prompt-compiler.ts |
| Instruções do agente, regra das ações, quando alguma habilidade tem texto no catálogo | (só o trecho sobre o id mudou) pelo NOME, seguindo as regras abaixo e o que as instruções pedem; | prompt-compiler.ts |
| Instruções do agente, linha de cada ação com texto no catálogo | {o que a habilidade faz} Quando usar: {texto do catálogo} {de onde sai o id e o tamanho da despedida}. São as frases de antes, sem o "SOMENTE quando as instruções mandarem". | prompt-compiler.ts |
| Definição das ferramentas de transferir (o modelo lê) | Use só nas situações que as instruções do agente indicam. | ferramentas.py |
| Definição das listas do Uppchannel (o modelo lê) | Passe em busca o nome que você procura (parte do nome basta). | ferramentas.py |
| Etapa Habilidades, habilidade ligada sem texto no catálogo | Quando o agente usa: Quando as suas regras pedirem. | AcoesHabilidades.tsx |
| Etapa Habilidades, "Mover", "Anotar" e "Marcar resultado" sem "Criar card" | Para usar, ligue antes "Criar card no CRM". | EtapaHabilidades.tsx |
| O mesmo, quando a Upp não liberou "Criar card" neste agente | Precisa de "Criar card no CRM", que não está liberada neste agente. Fale com a Upp. | EtapaHabilidades.tsx |
| Recusa da API ao ligar uma delas sem "Criar card" | Ligue antes "Criar card no CRM": esta habilidade só funciona no card que o próprio agente criou. | alterar-rascunho.use-case.ts |
| Área da Upp, Perfis, aba Habilidades, explicação | Em "Quando o agente usa", diga em que situação o agente usa a habilidade. O cliente lê o texto, e ele passa a valer quando o agente for publicado de novo. Sem texto, as habilidades de consulta seguem a instrução padrão, e as outras só são usadas quando as regras do cliente pedirem. | abas-simples.tsx |
| Área da Upp, Perfis, aba Habilidades, rótulo do campo | Quando o agente usa: {nome da habilidade} | abas-simples.tsx |
| Área da Upp, Perfis, erros do campo | Use no máximo 500 caracteres. / Chave de habilidade inválida. | quando-usar.ts |
| Área da Upp, Perfis, botão do aviso de modelo sem empresa | Abrir Empresas | perfis/[id]/conteudo.tsx |
| Guia da Upp, publicar um modelo, passo novo no fim | Se o perfil mostrar o aviso de que nenhuma empresa consegue ver o modelo, falta liberar alguma na aba "Empresas". | guia-upp.ts |
| Guia da Upp, cadastrar um provedor, segunda frase do passo das faixas | Se mudar depois, os agentes que já existem não mudam de modelo. | guia-upp.ts |
| Guia da Upp, liberar uma habilidade, passo novo | Em "Quando o agente usa", escreva em que situação o agente usa a habilidade. O cliente lê esse texto, e ele vale quando o agente for publicado de novo. | guia-upp.ts |
| Guia da Upp, ligar a transferência, passo 4 (trocado) | Leia "Quando o agente usa", logo abaixo da habilidade. Para mudar a condição neste agente, escreva na etapa "Regras" quando e para quem transferir. | guia-upp.ts |

## 34. Histórico, lista de agentes, horário da equipe e guia (E6.1, E7.1, E4.6 e E8.1, 22/12)

Vieram prontos no pedido do João de 22/12: "Mudou: ...", "Primeira publicação", "Ver o que mudou", "Não publicado", "Escolha, personalize e publique os agentes que atendem os clientes da sua empresa.", "Falta ligar ao Uppchannel", "Ligar ao Uppchannel", "Pronto para receber mensagens", "Chave de acesso do Uppchannel", "Copiar para outros dias", "Usar o texto sugerido" e o título "Como definir o horário da equipe".

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).**

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Histórico do agente e da empresa, nome do item no topo, com alterações não publicadas | Rascunho | ResumoPorEtapa.tsx |
| Histórico do agente, botão do rascunho | Abrir o editor | versoes/conteudo.tsx |
| Histórico, versão ou rascunho em que só mudou algo que a pessoa não vê, ou só a ordem dos itens | Nenhuma mudança nos campos que você pode ver. | ResumoPorEtapa.tsx |
| Histórico do agente, enquanto lê o rascunho | Vendo o que mudou... | versoes/conteudo.tsx |
| Histórico do agente, a leitura do rascunho falhou | Não foi possível ver o que mudou no rascunho. | versoes/conteudo.tsx |
| Histórico da empresa, comparação de versões iguais | As duas versões são iguais. | dados-empresa/textos.ts |
| Lista de agentes do cliente, cartão sem a chave de acesso (antes: "Publicado, mas as respostas não chegam ao cliente: falta o token do Uppchannel.") | As respostas não chegam: falta a chave de acesso do Uppchannel. | agentes/conteudo.tsx |
| Lista de agentes do cliente, aviso no alto da página (antes: "Falta guardar o token do Uppchannel em Integração. Sem ele, ...") | Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais. | agentes/conteudo.tsx |
| Horário da equipe, janela de copiar | Escolha os dias que vão ficar com o mesmo horário. O horário que eles têm hoje será trocado. | EtapaHorarioEquipe.tsx |
| Horário da equipe, título da confirmação do texto sugerido | Trocar o seu texto pelo sugerido? | EtapaHorarioEquipe.tsx |
| Horário da equipe, confirmação do texto sugerido | O texto que você escreveu será trocado por este: "{texto sugerido}" | EtapaHorarioEquipe.tsx |
| Horário da equipe, botão da confirmação | Trocar o texto | EtapaHorarioEquipe.tsx |

Guia do cliente (`_guias/tarefas.ts`). As tarefas depois da 7 andaram um número.

| Onde aparece | Texto proposto |
| --- | --- |
| Tarefa 1, sumário, linha nova | Definir o horário da equipe / Horário da equipe |
| Tarefa 1, sumário, última linha | Agentes e Integração |
| Tarefa 2, abertura (só a segunda frase mudou) | Confira o nome e o modelo no cartão antes de editar. |
| Tarefa 2, depois da imagem (só a segunda frase mudou) | Se você já tem um agente, clique no nome dele para abrir o editor. O cartão mostra só o que pede ação, como alterações não publicadas. |
| Tarefa 2, tabela, Publicado | O agente tem uma versão em uso. O número e a data ficam em Histórico de versões, no menu de três pontos. |
| Tarefa 2, tabela, Falta ligar ao Uppchannel | O agente ainda não recebe mensagens. Veja como ligar na tarefa 13. |
| Tarefa 2, tabela, Falta a chave de acesso do Uppchannel | As respostas do agente não chegam ao cliente. O gestor da conta guarda a chave em Integração. |
| Tarefa 2, última frase | O menu de três pontos do cartão reúne Histórico de versões, Ligar ao Uppchannel, Duplicar e Arquivar. |
| Tarefa 6, tabela, Horário da equipe (acréscimo) | Veja a tarefa 8. |
| Tarefa 7, abertura (só o fim mudou) | Para encaminhar um atendimento, confira a habilidade, o destino, a instrução do agente e o horário da equipe. |
| Tarefa 7, passo 1 (o passo do menu lateral saiu) | No editor do agente, abra a etapa **Habilidades**. Ligue **Transferir para equipe** e confira quais equipes podem receber a conversa. Para uma pessoa específica, confira **Transferir para atendente**. |
| Tarefa 7, passo 3 (só o fim mudou) | O passo a passo está na tarefa 8. |
| Tarefa 8, abertura | O **horário da equipe** diz quando as pessoas da sua empresa podem assumir uma conversa. O agente responde a qualquer hora. Fora desse horário, ele avisa o cliente antes de transferir. |
| Tarefa 8, título dos passos | Como cadastrar os dias e as horas |
| Tarefa 8, passo 1 | No editor do agente, abra a etapa **Horário da equipe**. |
| Tarefa 8, passo 2 | Se ainda não houver horário, use **Usar segunda a sexta, das 08:00 às 18:00**. Ou use **Adicionar faixa** no dia que você quer. |
| Tarefa 8, passo 3 | Clique na hora para mudar o início ou o fim. Se a equipe para no almoço, use **Adicionar faixa** e deixe uma faixa antes e outra depois. |
| Tarefa 8, passo 4 | Para repetir o horário, use **Copiar para outros dias**, marque os dias e clique em **Copiar**. O horário que eles tinham é trocado. |
| Tarefa 8, passo 5 | Em **Orientação para fora do horário**, diga o que o agente deve explicar quando a equipe não está. **Usar o texto sugerido** preenche o campo para você. |
| Tarefa 8, tabela, título e colunas | Qual é a diferença entre os dois horários? / Horário / Para que serve |
| Tarefa 8, tabela, Horário da equipe | Fica no editor e vale só para aquele agente. Diz quando ele pode passar a conversa para uma pessoa. |
| Tarefa 8, tabela, Horário de funcionamento | Fica em Sobre a empresa e vale para todos os agentes. Serve para responder quando a empresa abre. Veja a tarefa 6. |
| Tarefa 8, quadro | Quando o novo horário começa a valer? O painel salva sozinho no rascunho. O agente em atendimento só usa o novo horário depois que você clicar em **Publicar**. |
| Tarefa 12, passo 5 (só a primeira frase mudou) | Em **Mais ações**, abra **Histórico de versões** e confira o número e a data da versão nova. |
| Tarefa 12, tabela, Histórico de versões (acréscimo) | Cada versão diz o que mudou. O rascunho com alterações aparece no topo, com o selo Não publicado. |
| Tarefa 12, tabela, Ver o que mudou | Compara a versão com a anterior e mostra como cada campo era e como ficou. |
| Tarefa 13, abertura | O agente precisa de duas ligações. O **endereço do agente (webhook)** é por onde o Uppchannel entrega as mensagens. A **chave de acesso do Uppchannel (token)** permite que as respostas voltem ao cliente. Confira o sentido da falha antes de alterar a integração. |
| Tarefa 13, descrição da captura | Aviso da tela Integração sobre quem gera o endereço de cada agente. |
| Tarefa 13, O agente não recebe mensagens | Confira se há uma versão publicada. Se o cartão do agente mostrar Falta ligar ao Uppchannel, o gestor da conta abre os três pontos, escolhe Ligar ao Uppchannel, gera o endereço (webhook) e o cadastra no canal, no Uppchannel. Quando o aviso some, o agente está pronto para receber mensagens. |
| Tarefa 13, A resposta não chega ao cliente | Em Integração, confira se a chave de acesso (token) está guardada. O painel só descobre se ela vale quando o agente tenta responder. |
| Tarefa 13, A transferência não acontece | No editor do agente, confira a etapa Habilidades, a equipe permitida e a instrução em Regras. |
| Tarefa 13, pedido de ajuda, passo 2 (só o fim mudou) | Nas capturas, esconda os dados de contatos, a chave de acesso (token) e o endereço do agente (webhook). |
| Tarefa 13, quadro | A chave de acesso do Uppchannel (token) permite o envio das respostas. Se precisar trocá-la, procure o gestor da sua conta. Não envie a chave ao suporte nem a remova para testar a conexão. |

## 35. Integração e linguagem do cliente (E7.2 e E7.3, 22/12)

**Aprovados no pedido de 22/12:** o título "O que está ligado", "Enviar respostas", "Receber mensagens", "Testar ligação", as três respostas do teste e as trocas de palavras (Pronto para receber mensagens, Falta ligar ao Uppchannel, Gerar endereço de ligação, Endereço de ligação, Chave de acesso do Uppchannel, Ligação com o Uppchannel).

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).**

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Quadro, selo de "Enviar respostas" | Chave de acesso guardada / Falta a chave de acesso | OQueEstaLigado.tsx |
| Quadro, sem chave (o final muda com quem lê) | Sem a chave, as respostas dos agentes não chegam aos seus clientes. Guarde a chave no quadro abaixo. / Peça ao gestor da empresa para guardar a chave. | OQueEstaLigado.tsx |
| Quadro, botão durante o teste | Testando... | OQueEstaLigado.tsx |
| Quadro, sem agente publicado (com o link "Abrir Agentes") | Nenhum agente publicado. Só um agente publicado recebe mensagens. | OQueEstaLigado.tsx |
| Quadro, para quem só lê | Peça ao gestor da empresa para ligar o que falta. | OQueEstaLigado.tsx |
| Quadro, com mais de 10 agentes | Falta ligar 1 de {total} agentes publicados. / Faltam ligar {N} de {total} agentes publicados. / Os {total} agentes publicados estão prontos. | OQueEstaLigado.tsx |
| Quadro, botão do agente já ligado | Ver endereço | OQueEstaLigado.tsx |
| Quadro, falha ao ler os agentes (e o texto do leitor de tela enquanto lê) | Não foi possível carregar os agentes publicados. / Carregando os agentes publicados | OQueEstaLigado.tsx |
| Teste sem chave guardada (mensagem da API) | Guarde a chave de acesso do Uppchannel antes de testar a ligação. | testar-ligacao.use-case.ts |
| Teste repetido demais (mensagem da API) | Você já testou a ligação várias vezes. Aguarde um minuto e tente de novo. | testar-ligacao.use-case.ts |
| Integração, descrição do quadro da chave | Permite que os agentes enviem as respostas pelo Uppchannel. Fica guardada cifrada e nunca aparece de novo na tela. | integracao/conteudo.tsx |
| Integração, final da chave | A chave guardada termina em {4 últimos} | integracao/conteudo.tsx |
| Integração, com chave (no lugar de "só descobre se ele é válido quando o agente tenta...") | Para saber se a chave vale, clique em "Testar ligação". Se o Uppchannel recusar, gere outra e guarde aqui. | integracao/conteudo.tsx |
| Integração, campo e ajudas | Nova chave de acesso do Uppchannel / Preencha só se quiser trocar a chave atual. / Cole a chave que você gerou no Uppchannel. | integracao/conteudo.tsx |
| Integração, botões | Guardar chave / Trocar chave / Remover chave | integracao/conteudo.tsx |
| Integração, chave curta demais | Informe a chave de acesso do Uppchannel (pelo menos 8 caracteres). | integracao/conteudo.tsx |
| Integração, avisos de sucesso | Chave de acesso do Uppchannel guardada. / trocada. / removida. | integracao/conteudo.tsx |
| Integração, janela de remover | Remover a chave de acesso do Uppchannel? Os agentes deixam de conseguir enviar respostas pelo Uppchannel até você guardar uma chave nova. | integracao/conteudo.tsx |
| Passo a passo da chave | 1. Gere a chave de acesso (no Uppchannel, "token"): em Ajustes > Integrações, abra “Integração via API”, clique em “Configurar” e depois em “Novo”. 2. Cole a chave no campo abaixo e clique em "Guardar chave". 3. Depois de guardada, só os 4 últimos caracteres aparecem. 4. Em "O que está ligado", clique em "Testar ligação" para saber se a chave vale. | integracao/textos.ts |
| Quadro "Como receber mensagens" (no lugar do aviso que mandava ao menu do cartão) | 1. Publique o agente. 2. Em "O que está ligado", clique em "Gerar endereço de ligação". 3. Copie o endereço. 4. Cadastre o endereço no canal (no Uppchannel, "webhook"): em Apps > Chatbot, abra o chatbot do canal e cole o endereço no passo que envia as mensagens. | integracao/textos.ts |
| Janela do endereço, título | Endereço de ligação do agente {nome} | ModalWebhookAgente.tsx |
| Janela do endereço, passos | 1. Copie o endereço de ligação acima. 2. Cadastre o endereço no canal (no Uppchannel, "webhook"): em Apps > Chatbot, abra o chatbot do canal e cole o endereço no passo que envia as mensagens. | integracao/textos.ts |
| Janela do endereço, ainda sem endereço | Este agente ainda não tem endereço de ligação. Gere o endereço para ligar o agente ao Uppchannel. / Este agente ainda não tem endereço de ligação. Peça ao gestor da empresa para gerar. | ModalWebhookAgente.tsx |
| Janela do endereço, demais frases | Endereço de ligação gerado. / Carregando o endereço de ligação... / Trocar o endereço de ligação? / Você não tem permissão para ver o endereço de ligação deste agente. | ModalWebhookAgente.tsx |
| Aviso do editor, sem endereço | Falta gerar o endereço de ligação, que é por onde o Uppchannel envia as mensagens ao agente. Gere aqui, pelo botão "Gerar endereço de ligação". / Peça ao gestor da empresa para gerar o endereço de ligação. | AvisoSemWebhook.tsx |
| Editor, bloco "Ligação com o Uppchannel" | Ver endereço de ligação / Em Integração você vê o que está ligado. (com o link "Abrir Integração") | agentes/[id]/conteudo.tsx |
| Avisos de falta da chave (editor, lista e janela de publicar) | Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais. / Publicado, mas as respostas não chegam ao cliente: falta a chave de acesso do Uppchannel. | usarSemTokenUppchannel.ts |
| Falha ao ler listas do Uppchannel, no cliente (só o final muda) | Confira a chave de acesso em Integração e tente de novo. | usarSemTokenUppchannel.ts |
| Janela de publicar, sem endereço | O agente só atende clientes reais depois que for ligado ao Uppchannel. / O agente só passa a atender clientes reais depois que for ligado ao Uppchannel. | ModalPublicar.tsx |
| Janela de publicar, na Área da Upp (a frase de antes, sem o final que citava um menu que a Upp não tem) | O endereço do webhook ainda não foi gerado: o agente só responderá conversas reais depois disso. | ModalPublicar.tsx |
| Aviso da API, sem endereço | Falta ligar ao Uppchannel: o agente só responde conversas reais depois disso. Em Integração, clique em "Gerar endereço de ligação". | validacao-publicacao.ts |
| Recusas da API a quem não é gestor | Só o gestor da empresa gera o endereço de ligação do agente. / Só o gestor da empresa vê o endereço de ligação. | webhooks-agente e consultar-webhook-agente |
| Guia da Upp, UPP-06, passos 2, 3 e 4 (o passo "Envie uma mensagem real..." saiu) | Abra "Integração" e cole o token em "Chave de acesso do Uppchannel". / Clique em "Guardar chave". Depois disso, só os 4 últimos caracteres aparecem. / Na mesma tela, clique em "Testar ligação" para saber se o token vale. | guia-upp.ts |
| Guia da Upp, UPP-11, passo 1 (o consumo saiu da conta do cliente) | Em "Empresas", abra a empresa, vá para a aba "Agentes" e abra o agente. | guia-upp.ts |

**Caminhos no Uppchannel:** completados em 22/12 (docs/mapeamentos/caminhos-no-uppchannel.md).

## 36. Acertos da junção do lote 4 (22/12)

**Aprovado em 22/12, 06h15 (o João delegou a aprovação ao revisor).** São frases que ficaram diferentes entre as telas quando as entregas se juntaram, e os últimos lugares em que o cliente ainda lia "token" fora do passo a passo.

| Onde aparece | Texto proposto | Arquivo |
| --- | --- | --- |
| Editor (Formatação) e histórico do agente, nome do campo (antes: "Limite de tokens por mensagem") | Limite de tamanho por mensagem | vocabulario.ts e rotulos-campos.ts |
| Editor (Formatação), campo do número (antes: "Limite de tokens") | Tamanho máximo | EtapaFormatacao.tsx |
| Histórico do agente, valor do campo (antes: "Limite de {N} tokens") | Limite de {N} | vocabulario.ts e rotulos-campos.ts |
| Testar base, rodapé da resposta, para o cliente | (saiu o trecho "Tokens: {N} de entrada, {N} de saída."; a Upp continua vendo) | TestarBase.tsx |
| Guia do cliente, tarefa 13, abertura (só a segunda frase mudou) | O **endereço de ligação (webhook)** é por onde o Uppchannel entrega as mensagens. | _guias/tarefas.ts |
| Guia do cliente, tarefa 13, legenda da captura | O gestor da sua empresa ou a Upp pode gerar o endereço de ligação do agente. | _guias/tarefas.ts |
| Guia do cliente, tarefa 13, O agente não recebe mensagens (só o trecho do endereço mudou) | gera o endereço de ligação (webhook) e o cadastra no canal, no Uppchannel. | _guias/tarefas.ts |
| Guia do cliente, tarefa 13, A resposta não chega ao cliente | Em Integração, confira se a chave de acesso (token) está guardada. Depois, clique em Testar ligação para saber se ela vale. | _guias/tarefas.ts |
| Guia do cliente, tarefa 13, pedido de ajuda, passo 2 (só o fim mudou) | a chave de acesso (token) e o endereço de ligação (webhook). | _guias/tarefas.ts |
