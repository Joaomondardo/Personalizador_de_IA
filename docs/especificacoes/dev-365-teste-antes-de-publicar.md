> Documento do Ruda (DEV-365), convertido do .docx original em `docs/referencia/dev-365-teste-antes-de-publicar/`.
> **Dados:** o original não traz dado de cliente real, então nada foi trocado.

> **Alinhamento com as decisões de 18/12 (vale sobre o texto abaixo).** O corpo deste arquivo é a conversão fiel do `.docx` do Ruda e não foi alterado. Onde ele diverge, vale este quadro. Fontes: `docs/respostas-luciano-2026-12-17.md` (seção 4, P14; seção 5.3; seção 5.4, itens 37, 38 e 41); contratos C3, C8 e C10 (`docs/contratos/contratos-joao-com-outras-tasks.md`, seções 2, 3, 4 e 6); ids da lista C2 (`docs/contratos/c2-lista-de-ids.md`). O que não está decidido está marcado **PENDENTE**; sugestão está marcada **[PROPOSTA]**.
>
> **1. Faixas de IA (E5.2 e E5.3; decisão 3 respondida).** São **três faixas**: melhor = **GPT-6.2 Sol**; intermediária = **GPT-6.1 Terra**; mais barata = **GPT-6 Luna**, que é o **padrão** (João, 18/12; respostas, seção 5.4, item 41). Isso fecha "duas opções ou três faixas" e o que é "Luna" (seções 3.2, 3.3 e 4). O catálogo `painel/web/src/app/_api/modelos-openai.ts` ainda lista a família GPT-5.6 e muda na E5.3, com os ids conferidos no console da OpenAI. A explicação de qualidade e custo para o cliente está em `docs/rascunhos/textos-para-aprovacao-upp-parte-3.md`, seção 4 (rascunho para a Upp). **PENDENTE:** o id do campo que guarda a faixa (**[PROPOSTA]** `ia.faixa`, com os valores `melhor`, `intermediaria` e `economica`; o dono do C2 aprova).
>
> **2. Obrigatórios por agente, não por departamento (E1.4, seção 3.5).** O departamento **não é fixo** e sai do agente do catálogo; os campos obrigatórios são definidos **por agente do catálogo** (João, 18/12; seção 5.4, item 37). Onde o texto diz "por departamento", leia "por agente". Obrigatórios para todos os agentes: nome, saudação e horário; o encerramento é opcional (item 38). Ver o quadro da E1.4 em `docs/especificacoes/dev-361-perfis-de-agente/e1-4-backend-campos-obrigatorios-por-departamento.md`.
>
> **3. Formato `bloqueia` (contrato C3).** A pendência usa o `PendenciaPublicacao` da base com o campo `bloqueia` no lugar do booleano `bloqueante`: `"publicacao"` (impede só publicar) ou `"teste_e_publicacao"` (impede os dois). Saudação, horário e empresa nunca publicada bloqueiam **só a publicação**: o cliente testa à vontade (posição do João, 18/12; o Deivity adotou o formato para a E1.4). `podeTestar` olha só as `"teste_e_publicacao"`. **PENDENTE:** como representar um aviso que não bloqueia nada (sem o campo ou `"nada"`).
>
> **4. Publicar sem testar (E5.1).** Pode publicar sem testar, com um **aviso recomendando testar antes**, também depois de restaurar uma versão (Luciano, seção 4, P14). "Somente então publique" (seção 1) é recomendação, não trava. Texto do aviso: rascunho parte 1, seção 8.
>
> **5. Horário simulado (contrato C8).** O horário simulado do teste (`agoraSimulado`) vale **também para a transferência** fora do horário da equipe (recusa da transferência sem despedida e aviso padrão na 2ª tentativa), e o teste **mostra se o horário simulado está dentro ou fora** do horário da equipe.
>
> **6. Rascunho da empresa deixa o agente "não testado" (contrato C8, seção 6.1).** A conversa de teste usa o **rascunho** da empresa e o atendimento usa o publicado. Mudar o rascunho da empresa marca o teste do agente como **desatualizado** (o indicador de "testada" volta a "não testado"). Hoje o indicador compara só a identidade de comportamento do agente, que não inclui a empresa. **PENDENTE:** como implementar (ex.: somar à identidade a revisão do rascunho da empresa).
>
> **7. Comparação por etapa, também na revisão final (contrato C10; decisão 8).** A revisão final (E5.1) e o histórico usam **a mesma função de resumo por etapa**, `resumo(parte, config)`, com o formato `{ parte, rotulo, mudancas: [{ campo, rotulo, de, para, resumo }] }`. O histórico mostra, **agrupado pelas etapas do editor**, só o que mudou, com antes e depois, quem mudou e quando (João, 18/12; seção 5.4, item 45). A revisão final mostra o resumo de cada etapa da configuração atual, com "Editar" levando à etapa. **PENDENTE:** se os rótulos e os resumos vêm da API ou do web.
>
> **8. O que acontece com cada campo que o cliente vê hoje na etapa "IA e formatação" (E5.2 e E5.4).** Hoje a etapa tem os campos de `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts:201` (rótulos em `ROTULO_CAMPO`, l.6-32; telas em `EtapaIA.tsx` e `EtapaFormatacao.tsx`). A formatação usa o **padrão da Upp para o canal** (decisão de 18/12).
>
> | O que o cliente vê hoje | Id (C2) | Destino |
> |---|---|---|
> | Provedor de IA | `ia.provedorId` | **some** da tela; resolvido pela faixa (E5.3) |
> | Modelo | `ia.modelo` | **vira escolha simples**: as três faixas do item 1 |
> | Nível de raciocínio | `ia.esforco` | **some**; fica com a Upp. **PENDENTE:** definido por faixa ou por agente do catálogo |
> | Temperatura / nível de criatividade | `ia.temperatura` | **some**; fica com a Upp. **PENDENTE:** onde a Upp define |
> | Instruções adicionais | `ia.instrucoes` | **some** da tela do cliente. **PENDENTE:** se a Upp ainda usa o campo ou se ele sai de vez |
> | Teto de consumo por atendimento | `ia.tetoTokens` | **some**; fica com a Upp. **PENDENTE:** onde a Upp define |
> | Modelo de formatação | `formatacao.modelo` | **some**; padrão da Upp para o canal. A pendência `FORMATACAO_MODELO_OBRIGATORIO` não pode aparecer ao cliente (pergunta C11 do plano); hoje o avaliador já resolve o modelo quando o cliente não pode editar o campo (`avaliador-agente.ts:106-113`) |
> | Instruções de formatação | `formatacao.instrucoes` | **some**; padrão da Upp para o canal |
> | Limite de tokens por mensagem | `formatacao.limiteTokens` | **some**; padrão da Upp para o canal |
> | (novo) Mensagens curtas ou longas | — | **PENDENTE:** se existe essa escolha simples (seção 3.4) |
> | Simular tempo de digitação | `ia.envio` | **PENDENTE** (some, fica com a Upp ou vira escolha simples) |
> | Memória da conversa | `memoria.modo` | **PENDENTE** (idem) |
> | Mensagem quando há um problema | `problemas.mensagem` | **PENDENTE** (idem) |
>
> **PENDENTE:** o nome da etapa depois disso, e se ela continua existindo só com a escolha da faixa. Os ids que saem da tela continuam na configuração, preenchidos pelos padrões da Upp, até a E5 decidir o contrário (C2, seção 2.1).

**ESPECIFICAÇÃO FUNCIONAL**

# DEV-365 — Teste antes de publicar

Personalizador de Agentes Upp  |  Frontend e Backend

| **Projeto** | Personalizador de Agentes | **Entregável** | DEV-365 / E5 |
|---|---|---|---|
| **Dificuldade** | Média | **Estimativa informada** | 24h · aproximadamente 4 dias |
| **Escopo** | 5 subtarefas | **Critério** | Critério 05 do Desafio 2 |

# 1. Objetivo

Permitir que o cliente personalize um agente Upp, teste seu comportamento durante os ajustes, revise as configurações em uma tela de resumo e somente então publique as alterações. A entrega também simplifica a escolha de inteligência artificial e remove a configuração técnica de formatação da experiência do cliente.

Regra central: o cliente deve ter a oportunidade de testar e revisar antes de publicar qualquer mudança. As configurações técnicas de modelos e formatação permanecem sob controle da Upp, salvo uma escolha simples que venha a ser aprovada.

# 2. Divisão das subtarefas

| **ID** | **Subtarefa** | **Setor** | **Dificuldade** | **Estimativa** |
|---|---|---|---|---|
| E5.1 | Teste ao lado, revisão final e publicar | Frontend | Média | 8h |
| E5.2 | Escolha de IA simplificada | Frontend | Baixa | 3h |
| E5.3 | Faixas de IA definidas pela Upp | Backend | Média | 5h |
| E5.4 | Formatação sem configuração para o cliente | Frontend | Baixa | 2h |
| E1.4 | Campos obrigatórios por departamento (DEV-361) | Backend | Conforme DEV-361 | Não informada |

Nota de estimativa: E5.1 a E5.4 somam 18h. A task informa 24h no total e inclui a E1.4 na divisão equilibrada, mas não discrimina a estimativa da E1.4. Confirmar a composição das 24h antes de fechar o planejamento.

# 3. Detalhamento funcional

## 3.1 E5.1 — Teste ao lado, revisão final e publicar

Frontend · Média · 8h

Objetivo: permitir que o cliente converse com o agente enquanto ajusta a configuração, revise todas as etapas em uma tela de resumo e publique somente depois dessa revisão.

Já existe e deve ser preservado:

- Conversa de teste ao lado do editor.
- Botão Publicar.
- Aviso de alterações não publicadas.

O que falta:

- Tela de revisão final com resumo das configurações, organizado por etapa.
- Ação Editar em cada etapa/seção, permitindo retornar ao ponto correspondente.
- Ação de publicação a partir da revisão final.

Fluxo esperado:

- Cliente altera as configurações do agente.
- Cliente testa o agente na conversa de teste ao lado do editor.
- Cliente acessa a revisão final.
- O sistema apresenta o resumo das configurações por etapa.
- Cliente pode editar uma etapa ou confirmar a revisão.
- Cliente publica as alterações.

Critérios de aceite derivados do objetivo:

- A conversa de teste permanece acessível durante a personalização.
- Existe uma revisão final antes da publicação.
- A revisão apresenta resumo organizado por etapa.
- Cada seção permite retornar à edição correspondente.
- O aviso de alterações não publicadas continua identificando mudanças pendentes.

Referência visual indicada na task: painel do William.

## 3.2 E5.2 — Escolha de IA simplificada

Frontend · Baixa · 3h

Objetivo: substituir a seleção técnica de provedor, modelo e parâmetros por uma escolha simples, explicada em qualidade e custo, ou ocultar a escolha e utilizar o padrão da Upp.

Não deve permanecer disponível ao cliente:

- Provedor e modelo técnico.
- Nível de raciocínio.
- Temperatura.
- Instruções extras.
- Teto de tokens.

Alternativas: oferecer opções simples de qualidade/custo sem revelar modelos internos; ou não exibir escolha e aplicar automaticamente o padrão da Upp.

Decisões pendentes:

- Definir duas opções ou três faixas (melhor, intermediária e mais barata).
- Esclarecer o significado e o tratamento de “Luna” (decisão 3 do mapeamento).

Critérios de aceite:

- A interface não expõe seleção técnica de provedor, modelo ou parâmetros.
- Se houver escolha, os rótulos são compreensíveis para cliente não técnico.
- A opção escolhida é compatível com o contrato definido para o backend.

## 3.3 E5.3 — Faixas de IA definidas pela Upp

Backend · Média · 5h

Objetivo: permitir que a Upp associe modelos internos a cada opção simples apresentada ao cliente e que o agente utilize o padrão da Upp quando nenhuma opção for selecionada.

Base existente: cadastro de provedores e modelos no backend, indicado como reaproveitável.

Responsabilidades esperadas:

- Manter a associação entre a opção simples e a configuração técnica correspondente.
- Resolver a opção escolhida para a configuração interna correta.
- Aplicar o padrão da Upp quando o cliente não fizer escolha.
- Não permitir que o cliente selecione diretamente provedor, modelo ou parâmetros técnicos.

Decisões pendentes: quais modelos serão associados às opções e quantas faixas serão disponibilizadas, em alinhamento com E5.2.

Critérios de aceite:

- Cada opção aprovada resolve para uma configuração de IA definida pela Upp.
- A ausência de escolha resulta no padrão configurado pela Upp.
- A interface não precisa enviar provedor ou modelo técnico.

## 3.4 E5.4 — Formatação sem configuração para o cliente

Frontend · Baixa · 2h

Objetivo: remover a tela técnica de formatação da experiência do cliente e aplicar o padrão de formatação da Upp para o canal.

Não deve permanecer configurável pelo cliente: modelo de formatação, instruções de formatação e limite de tokens.

Decisão pendente: definir se haverá uma escolha simples, por exemplo, mensagens curtas ou longas. Se não houver escolha, o backend aplica diretamente o padrão da Upp.

Critérios de aceite:

- A tela de configuração técnica de formatação não aparece no fluxo do cliente.
- O agente utiliza o padrão definido pela Upp para o canal.
- Se houver escolha simples, ela não expõe parâmetros técnicos.

## 3.5 E1.4 — Campos obrigatórios por departamento (DEV-361)

Subtarefa incorporada à divisão equilibrada da DEV-365, mas especificada originalmente na DEV-361.

Objetivo: implementar no backend uma validação centralizada que determine quais informações são obrigatórias para a configuração de um agente, considerando seu departamento.

Escopo:

- Identificar o departamento associado ao agente.
- Manter configuração de obrigatoriedade por departamento.
- Validar campos comuns e específicos.
- Retornar estruturadamente os campos pendentes.
- Bloquear publicação enquanto houver campos obrigatórios não preenchidos.
- Permitir publicação quando todos os campos obrigatórios estiverem válidos.
- Criar testes automatizados e documentar o contrato consumido pelo frontend.

Atenção: a matriz de campos por departamento é uma proposta de trabalho e depende de confirmação dos responsáveis. Não transformar exemplos em regras de produção sem validação.

Critérios de aceite descritos na especificação E1.4:

- Backend identifica corretamente o departamento.
- Existe configuração de obrigatoriedade separada por departamento.
- Campos comuns e específicos são validados conforme regras aprovadas.
- A resposta identifica campos ausentes por identificador.
- Publicação é bloqueada com pendências e permitida quando tudo está válido.
- Há testes para sucesso, ausência de campos, departamento desconhecido e configuração inexistente.
- O contrato de resposta está documentado para integração com frontend.

# 4. Dependências e decisões em aberto

- Decisão 3: duas opções ou três faixas de IA e definição do que é “Luna” (E5.2 e E5.3).
- Escolha dos modelos internos associados a cada faixa (E5.3).
- Definição sobre oferecer uma escolha simples de comprimento das mensagens (E5.4).
- Confirmação da matriz de campos obrigatórios por departamento e eventuais exceções (E1.4).
- Confirmação da estimativa atribuída à E1.4 dentro das 24h totais.

# 5. Cuidados de escopo

- Não expor ao cliente seleção técnica de provedor, modelo ou parâmetros de IA.
- Não manter a tela atual de formatação técnica no fluxo do cliente.
- Não assumir modelos, faixas ou significado de “Luna” sem decisão aprovada.
- Não transformar campos sugeridos na E1.4 em obrigatoriedade definitiva sem validação.
- A E3.4 (API externa de conhecimento) fica para depois do entregável, conforme alinhamento de execução.

# 6. Resultado esperado

Ao concluir a DEV-365, o cliente deverá conseguir personalizar e testar o agente, revisar as alterações em uma tela consolidada e publicar após essa revisão. A experiência não deverá expor configurações técnicas de IA ou formatação. A Upp controlará os modelos e padrões internos, e a validação do backend impedirá a publicação quando houver campos obrigatórios pendentes.

# 7. Sequência sugerida para execução

As subtarefas serão compreendidas e executadas separadamente. A sequência abaixo é uma sugestão de organização, não uma dependência técnica confirmada:

- E1.4 — compreender e validar as regras de obrigatoriedade por departamento.
- E5.3 — definir o mapeamento das faixas de IA no backend, após decisão dos modelos/faixas.
- E5.2 — simplificar a interface de escolha de IA conforme a decisão aprovada.
- E5.4 — retirar a configuração técnica de formatação e aplicar o padrão da Upp.
- E5.1 — completar a revisão final e o fluxo de publicação, preservando o teste ao lado do editor.

Documento de trabalho — sujeito à validação técnica e às decisões pendentes indicadas.
