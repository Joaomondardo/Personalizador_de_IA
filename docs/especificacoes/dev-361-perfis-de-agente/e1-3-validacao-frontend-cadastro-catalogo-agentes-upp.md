> Documento do Ruda (DEV-361/DEV-363), convertido do .docx original em `docs/referencia/`.
> **Dados fictícios:** nomes de clientes, agentes, produtos, cidades, endereços, telefones, links e IDs foram trocados por dados inventados, porque este repositório é público. A estrutura e as regras dos prompts foram mantidas.

**E1.3**

# Área da Upp — Cadastro do catálogo de agentes

*Especificação do frontend e roteiro para validar o que foi desenvolvido*

# 1. Objetivo da E1.3

Criar, na área administrativa da equipe Upp, a experiência de cadastro e edição dos agentes que compõem o catálogo central. Para cada agente, a Upp define departamento, função, objetivos permitidos, campos liberados e obrigatórios, limites, regras de segurança, integrações, condições de transferência para uma pessoa e quais informações o cliente poderá alterar.

A E1.3 é uma tarefa de FRONTEND. O foco deste documento é especificar e validar a interface administrativa. A implementação das regras de obrigatoriedade no backend pertence à E1.4.

# 2. Direção funcional que não pode ser perdida

- O produto é um personalizador de agentes Upp já cadastrados. O cliente escolhe um agente existente e personaliza o que estiver liberado; não cria um agente do zero.
- A equipe Upp controla a definição-base do agente e os limites de personalização.
- O cliente só deve visualizar e alterar os campos autorizados pela configuração da Upp.
- A interface deve evitar pedir a mesma informação duas vezes, especialmente perfil/função e comportamento.
- A experiência do cliente precisa ser compreensível para alguém sem conhecimento técnico.
- Na primeira versão, conforme decisão tomada no projeto, todas as empresas terão acesso a todos os agentes cadastrados no catálogo. Não implementar bloqueio por contratação nesta etapa.

# 3. O que já existe e deve ser validado

O mapeamento do projeto registra como já existentes e aprovadas as telas de Perfis: uma listagem e uma tela de detalhe com nível de permissão por campo (oculto, leitura ou edição). O critério 01 do projeto é ter perfis cadastrados pela Upp com campos liberados por perfil. Portanto, a validação deve confirmar se essas telas realmente cobrem o comportamento esperado, e não apenas se existem visualmente.

| **Área existente** | **O que conferir** |
|---|---|
| Lista de Perfis | Mostra os perfis cadastrados; permite localizar e abrir um perfil; deixa claro qual perfil está sendo administrado. |
| Detalhe do Perfil | Exibe os dados do perfil e os campos associados; permite definir o nível de acesso de cada campo. |
| Permissão por campo | Permite marcar cada campo como oculto, somente leitura ou edição. |
| Limites | Deixa claro que regras e limites definidos pela Upp não podem ser ampliados pelo cliente. |

# 4. Estrutura funcional que a área da Upp precisa cobrir

| **Seção do cadastro** | **Informações e comportamento esperado** |
|---|---|
| Identificação do agente | Nome do agente, departamento e função. Departamento e função definidos pela Upp. |
| Objetivos permitidos | Lista de objetivos válidos para aquele departamento. O objetivo selecionável deve pertencer ao departamento; não aceitar objetivo incompatível. |
| Campos e permissões | Relação dos campos que compõem a configuração do agente e permissão individual: oculto, leitura ou edição pelo cliente. |
| Campos obrigatórios | Indicação dos campos que o cliente precisa preencher para aquele agente. A matriz definitiva por departamento depende da decisão 2 e da E1.4; não inventar obrigatoriedade no front. |
| Limites e regras de segurança | Regras que o cliente não pode remover ou alterar de modo a comprometer o agente. |
| Integrações | Integrações associadas ao agente, com identificação clara do que está conectado/previsto. Não exibir credenciais ou segredos ao cliente. |
| Transferência para pessoa | Condições em que o agente deve transferir o atendimento e destino aplicável, quando definido. |
| Campos editáveis pelo cliente | Definição explícita do que o cliente poderá ajustar na instância do agente. |

# 5. Comportamento das permissões por campo

| **Nível** | **Como deve aparecer para o cliente** | **Regra** |
|---|---|---|
| Edição | Campo visível e habilitado para alteração. | Cliente pode alterar somente o valor da própria instância. |
| Somente leitura | Campo visível, mas desabilitado, com indicação de que é gerenciado pela Upp. | Cliente consulta, mas não altera. |
| Oculto | Campo não aparece na experiência do cliente. | Informação interna da configuração Upp; não deve ser exposta à interface do cliente. |

A escolha da permissão deve ser feita pela equipe Upp no detalhe do perfil/agente. A interface precisa mostrar claramente qual nível está selecionado em cada campo. A proteção real deve ser aplicada também no backend; esconder ou desabilitar um controle no navegador não é segurança suficiente.

# 6. Checklist de validação do frontend

## 6.1 Navegação e listagem

**☐**  A área administrativa da equipe Upp é identificável e separada da experiência do cliente.

**☐**  Existe uma listagem dos perfis/agentes administrados pela Upp.

**☐**  É possível abrir um item da lista e visualizar seu detalhe.

**☐**  A lista identifica claramente o agente/perfil e seu departamento.

**☐**  Não há ação apresentada ao cliente para criar agente do zero.

## 6.2 Cadastro e edição

**☐**  O formulário permite informar/editar o nome do agente.

**☐**  O departamento é selecionado de uma lista controlada, não digitado livremente sem validação.

**☐**  A função do agente fica clara e é definida pela Upp.

**☐**  Os objetivos permitidos são associados ao departamento correto.

**☐**  A interface impede ou sinaliza objetivo que não pertence ao departamento selecionado.

**☐**  É possível visualizar e editar as regras, limites, integrações e condições de transferência previstos para o perfil.

**☐**  Alterações não salvas são sinalizadas antes de sair da tela.

**☐**  Salvar apresenta retorno de sucesso ou erro; não simula persistência.

## 6.3 Permissões e campos

**☐**  Cada campo relevante possui uma permissão definida: oculto, somente leitura ou edição.

**☐**  A seleção de permissão é inequívoca e fácil de entender.

**☐**  Campos somente leitura aparecem desabilitados na visão do cliente.

**☐**  Campos ocultos não aparecem na visão do cliente.

**☐**  Campos editáveis aparecem habilitados na visão do cliente.

**☐**  A permissão definida no perfil é refletida no personalizador do cliente.

**☐**  Não existe duplicidade de informação entre perfil/função e comportamento.

## 6.4 Campos obrigatórios

**☐**  A interface permite identificar quais campos são obrigatórios para o agente.

**☐**  A obrigatoriedade não é aplicada igualmente a todos os departamentos sem justificativa.

**☐**  Produtos e serviços são tratados como conteúdo da base de conhecimento e obrigatórios para agentes vendedores, conforme regra a confirmar na matriz final.

**☐**  Horários são obrigatórios quando necessários para o agente, não indiscriminadamente para todos.

**☐**  Os campos obrigatórios ainda não definidos ficam marcados como pendentes, em vez de serem inventados.

## 6.5 Regras de produto e primeira versão

**☐**  A equipe Upp define a base; o cliente ajusta apenas o que foi liberado.

**☐**  Todas as empresas visualizam o catálogo completo na primeira versão, conforme decisão E1.2 já tomada.

**☐**  Não existe bloqueio de agentes baseado em contratação nesta versão.

**☐**  Não existe cadastro livre de novos agentes pelo cliente.

**☐**  Os dados internos de segurança e integração não são expostos indevidamente.

# 7. O que não deve ser considerado aprovado só por estar no protótipo

- Dados fictícios, nomes de empresas de exemplo e agentes demonstrativos.
- Lista final de agentes, nomes e departamentos: o mapeamento aponta pendência de confirmação do inventário completo.
- Matriz final de campos obrigatórios por departamento: está vinculada à decisão 2 e à E1.4.
- Qualquer tela, botão ou ação que não esteja ligada a uma regra de negócio confirmada.
- Persistência em localStorage ou comportamento demonstrativo como se fosse integração real com backend.

# 8. Critérios de aceite da E1.3

**☐**  A equipe Upp consegue localizar e abrir os perfis/agentes do catálogo.

**☐**  Consegue configurar departamento, função e objetivos permitidos.

**☐**  Consegue definir quais campos o cliente pode editar, consultar ou não visualizar.

**☐**  Consegue consultar e configurar limites, regras, integrações e transferência para pessoa.

**☐**  A configuração diferencia campos obrigatórios e permissões, sem confundir os dois conceitos.

**☐**  A visão do cliente respeita as permissões definidas pela Upp.

**☐**  O fluxo não solicita duas vezes a mesma informação de perfil/comportamento.

**☐**  A interface está preparada para consumir a matriz de obrigatoriedade definida pela E1.4.

**☐**  A validação é feita com dados reais ou contratos definidos, e não apenas com dados estáticos de demonstração.

# 9. Dependências e pontos em aberto

| **Ponto** | **Situação** |
|---|---|
| Inventário completo de agentes e departamentos | Pendente de confirmação; o material cita 6 agentes de atendimento, 2 de gestão e agentes de pré-vendas. |
| Campos obrigatórios por departamento | Pendente da decisão 2 e da implementação/regra da E1.4. |
| Detalhamento de cada integração | Precisa ser alinhado ao inventário técnico real. |
| Condições e destinos de transferência | Precisam ser definidos por agente quando aplicável. |
| Validação de segurança no servidor | Não pode depender somente do frontend. |

# 10. Separação entre E1.3 e E1.4

| **E1.3 — Frontend** | **E1.4 — Backend** |
|---|---|
| Tela administrativa para cadastrar/editar catálogo e perfis. | Regra que determina os campos obrigatórios por departamento/agente. |
| Interface para configurar permissões por campo. | Validação server-side dos campos preenchidos. |
| Exibir de forma clara campos obrigatórios configurados. | Impedir publicação se houver pendências e retornar quais são. |
| Preparar a interface para consumir a matriz de obrigatoriedade. | Persistir e aplicar a matriz de obrigatoriedade. |

# 11. Referências utilizadas

Este documento foi elaborado com base em “Personalizador de agentes v2 mapeamento e tasks.pdf”, especialmente as seções E1.1, E1.2, E1.3 e E1.4, e em “feedback-consolidado-personalizador-upp.pdf”, especialmente os tópicos sobre direção do produto, agentes disponíveis, campos obrigatórios, departamento, identidade, comportamento e validação com pessoa sem conhecimento técnico.

O material de mapeamento registra que a E1.3 é uma tarefa de frontend; que o cadastro do catálogo deve permitir à equipe Upp administrar departamento, função, objetivos permitidos, campos liberados e obrigatórios; e que as telas de Perfis (lista e detalhe com nível por campo) já existem e foram aprovadas. A matriz de obrigatoriedade por departamento permanece em aberto e pertence à E1.4.

Este documento é um roteiro funcional para validar a E1.3. Ele não declara que o protótipo HTML atual foi aprovado por Luciano nem substitui a validação do inventário e das regras pendentes.
