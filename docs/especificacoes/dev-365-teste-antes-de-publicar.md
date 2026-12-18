> Documento do Ruda (DEV-365), convertido do .docx original em `docs/referencia/dev-365-teste-antes-de-publicar/`.
> **Dados:** o original não traz dado de cliente real, então nada foi trocado.

> **Alinhamento com as decisões de 18/12 (vale sobre o texto abaixo).** O corpo deste arquivo é a conversão fiel do `.docx` do Ruda e não foi alterado. Onde ele diverge, vale este quadro. Fonte: João, "Personalizador de agentes v2: onde estamos em 18/12", seção "Decisões de 18/12 (rodada 6)"; registro em `docs/respostas-luciano-2026-12-17.md`, itens 37, 38, 40 e 41.
>
> **1. Faixas de IA (E5.2 e E5.3; seções 3.2, 3.3, 4 e 5): decididas, não estão mais em aberto.** São **três faixas**:
>
> | Faixa | Modelo |
> |---|---|
> | Melhor | GPT-6.2 Sol |
> | Intermediária | GPT-6.1 Terra |
> | Mais barata | GPT-6 Luna (o padrão de hoje) |
>
> "Luna" é o modelo da faixa mais barata. O catálogo de modelos do painel (`painel/web/src/app/_api/modelos-openai.ts`) muda na E5.3, com os ids conferidos no console da OpenAI.
>
> **2. Campos obrigatórios (E1.4; seções 3.5, 4, 5 e 7): por agente do catálogo, não por departamento.** O departamento não é fixo: depende do nome da equipe que o cliente dá. Onde o texto diz "por departamento", leia "por agente do catálogo".
> - Cada agente do catálogo guarda a lista dos seus obrigatórios, com os ids da lista C2 (`docs/contratos/c2-lista-de-ids.md`).
> - Valem para todos os agentes: `identidade.nome`, `identidade.saudacao` e `horarios.faixas`. O `identidade.encerramento` é opcional.
> - As pendências saem no formato `PendenciaPublicacao` do contrato C3, com o campo `bloqueia` (`publicacao` ou `teste_e_publicacao`). Saudação e horário vazios bloqueiam só a publicação, e o teste continua possível.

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
