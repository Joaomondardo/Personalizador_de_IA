> Documento do Ruda (DEV-367), convertido do .docx original em `docs/referencia/dev-367-autonomia-do-cliente/`.
> **Dados:** o original não traz dado de cliente real, então nada foi trocado.

> **Alinhamento com as decisões de 18/12 (vale sobre o texto abaixo).** O corpo deste arquivo é a conversão fiel do `.docx` do Ruda e não foi alterado. Onde ele diverge, vale este quadro. Fontes: `docs/respostas-luciano-2026-12-17.md` (itens 13, 22, 35, 36, 37 e 44), `docs/plano-v2-joao.md` (C13 e a lista do que não vai para o repositório novo) e `docs/especificacoes/dev-364-habilidades.md`.
>
> **1. A lista não mostra departamento (E7.1, seções 3.1 e 5).** O departamento **não é fixo** no agente do catálogo: depende do **nome da equipe que o cliente dá na plataforma** (itens 22 e 37). Por isso a lista **não mostra departamento** (João, 18/12, na revisão deste PR). Cada item mostra o **nome do agente**, o **modelo do catálogo** de onde ele veio (ex.: "Lia · SDR") e a **situação** (rascunho ou publicado). Onde o texto diz "nome e departamento", leia "nome, modelo do catálogo e situação".
>
> **2. Como o agente nasce (E7.1 e E1.2).** Sem "Novo agente" e **sem limite de vagas** (item 36). O agente nasce quando o cliente **escolhe um modelo no catálogo** ("Escolher no catálogo") e dá um nome; dois do mesmo modelo, pelo **Duplicar**. Feito no PR #4 (`feat/e1-catalogo`), que também tira o contador de vagas.
>
> **3. "Catálogo completo" = todos os modelos publicados (E1.2, seção 3.3).** O cliente vê o catálogo inteiro (item 36), mas só os modelos **publicados**. Financeiro, SDR, SDR consultivo e Recepcionista / Triagem entram; Vendedor, Customer Success, Suporte e Gestor de Atendimento ficam em **rascunho até a Upp validar** (item 35). A empresa continua precisando do **acesso liberado** pela Upp. O critério "retorna o catálogo completo" se lê como "retorna todos os modelos publicados".
>
> **4. Atividade e Conversas (E7.1).** As telas de Conversas e Atividade **ficam fora**: não vão para o repositório novo (plano, "O que não vai para o repositório novo"; confirmado pelo João, 18/12). A E7.1 não precisa tratá-las.
>
> **5. Habilidades num lugar só (E4.8 e E4.9, seções 3.4, 3.5 e 5).** O ponto em aberto da E4.8 está decidido: a P10 foi aprovada (item 13), e as habilidades ficam **só no editor do agente**; a tela do menu sai do cliente. A especificação das duas tasks está em `docs/especificacoes/dev-364-habilidades.md`.
>
> **6. ElevenLabs (E7.4, seção 4).** Está **fora da v2**, registrado como item futuro (item 44). Não vai para a DEV-368.
>
> **7. Teste com pessoa não técnica (E7.5, seção 3.2).** A pessoa do teste é **alguém da Upp que não conheça o sistema** (João, 18/12). O roteiro foi escrito pelo Deivity; a E7.5 agora é do João (item 84). O roteiro inclui as etapas do João, que recebe onde a pessoa travou (plano, C13). A E7.5 é a última task. **PENDENTE:** o roteiro final, para aprovação.

**DEV-367**

# Autonomia do cliente

ESPECIFICAÇÃO FUNCIONAL

Critério 07 do slide: o cliente ajusta sozinho, sem treinamento técnico.

Dificuldade: Média  |  Estimativa informada: 26h  |  Aproximadamente 4,5 dias  |  5 tasks (3 Frontend, 2 Backend)

# 1. Objetivo

Tornar o Personalizador de Agentes Upp simples o suficiente para que uma pessoa sem conhecimento técnico consiga localizar um agente existente, compreender o que pode personalizar e realizar os ajustes necessários sem depender de treinamento ou intervenção da equipe Upp. A autonomia depende tanto da interface quanto da automação das configurações relacionadas às habilidades.

# 2. Escopo da DEV-367

A divisão contempla duas subtarefas próprias e três subtarefas recebidas de outras entregas:

| Subtask | Setor | Entrega |
|---|---|---|
| E7.1 — Lista só com nome e departamento, sem “Novo agente” | Frontend | Entrada simples para personalizar agentes existentes. |
| E7.5 — Teste com uma pessoa não técnica | Validação / Frontend | Teste observado para verificar autonomia real. |
| E1.2 — Regra de disponibilização dos agentes por empresa | Backend | Catálogo completo disponível a todas as empresas na primeira versão. |
| E4.8 — Habilidades com sim ou não que preenchem o comportamento | Frontend | Um único local de habilidades; escolha preenche o comportamento. |
| E4.9 — Habilidade ligada configura o comportamento | Backend | Backend monta o comportamento a partir das habilidades ligadas. |

# 3. Subtarefas detalhadas

## 3.1 E7.1 — Lista só com nome e departamento, sem “Novo agente”

Frontend  |  Dificuldade baixa  |  Estimativa: 3h

### Objetivo

Apresentar os agentes Upp disponíveis para a empresa de forma simples, deixando claro que o cliente escolhe um agente existente para personalizar.

### Requisitos definidos

- A listagem apresenta os agentes existentes e disponíveis para a empresa.
- Exibir nome e departamento (recomendação registrada na task); manter a situação publicado/rascunho, já existente e aprovada.
- Ao selecionar um agente, permitir abrir seu fluxo de personalização.
- Remover o botão “Novo agente”, contador de vagas, filtros técnicos e ações que não são de personalização, como Atividade e Conversas.

### Critérios de aceite propostos

- A tela lista os agentes disponíveis para a empresa.
- Cada item identifica o agente por nome e departamento e mantém o estado publicado/rascunho.
- É possível abrir o agente para personalização.
- Não aparecem “Novo agente”, contador de vagas, filtros técnicos, Atividade ou Conversas nessa tela.

## 3.2 E7.5 — Teste com uma pessoa não técnica

Frontend / validação  |  Dificuldade baixa  |  Estimativa: 5h

### Objetivo

Observar uma pessoa sem conhecimento técnico tentando personalizar um agente sozinha e registrar os pontos em que houver dúvida, erro ou bloqueio.

### Pontos em aberto

- Definir quem será a pessoa participante.
- Definir e aprovar o roteiro final do teste.

### Roteiro-base sugerido (proposta, não decisão aprovada)

- Localizar e escolher um agente já cadastrado.
- Identificar o departamento e compreender a função do agente.
- Percorrer as configurações e identificar o que precisa ser ajustado.
- Ativar ou desativar habilidades e observar se o comportamento correspondente fica configurado.
- Preencher as informações solicitadas para aquele agente.
- Concluir a personalização sem receber instruções técnicas ou ajuda do observador.

### O observador deve registrar

- Etapas em que a pessoa hesitou ou não soube prosseguir.
- Termos, rótulos ou instruções que não foram compreendidos.
- Campos que pareceram desnecessários ou sem contexto.
- Ações que a pessoa tentou realizar, mas não encontrou.
- Se concluiu sem ajuda; caso contrário, em que ponto precisou de intervenção.

### Critério de aceite proposto

O teste é realizado com uma pessoa sem conhecimento técnico sobre agentes ou IA; o percurso e as dificuldades ficam registrados; e o resultado mostra se ela conseguiu escolher um agente, entender seu papel, ajustar as informações pertinentes e concluir sem ajuda.

## 3.3 E1.2 — Regra de disponibilização dos agentes por empresa

Backend  |  Regra funcional já documentada

Na primeira versão, todas as empresas terão acesso a todos os agentes do catálogo Upp. Cada empresa poderá utilizar os agentes disponíveis e criar suas respectivas instâncias. O catálogo é centralizado.

### Versão atual x evolução futura

- Versão atual: catálogo completo disponível para todas as empresas.
- Futuro: cada empresa acessa somente agentes contratados ou liberados especificamente para ela.
- Não implementar agora tela administrativa de liberação/bloqueio, controle por contratação, ativação/desativação por empresa ou fluxo de contratação/cancelamento.

### Critérios de aceite

- A consulta de agentes de uma empresa retorna o catálogo completo na versão atual.
- A regra não simula restrições por contratação que ainda não existem.
- Agente/modelo, instância da empresa e eventual liberação permanecem conceitos distintos.

A regra já está definida em documentação própria. Isso não comprova, por si só, que sua implementação no backend foi verificada ou concluída.

## 3.4 E4.8 — Habilidades com sim ou não que preenchem o comportamento

Frontend  |  Dificuldade baixa  |  Estimativa indicada no mapeamento geral: 3h

### Objetivo

Ao ativar uma habilidade, o comportamento relacionado deve ficar pronto sem o cliente precisar navegar para outra etapa.

### Requisitos definidos

- Manter as opções de sim/não das habilidades, já aprovadas.
- Consolidar as habilidades em um único lugar.
- A escolha deve preencher/configurar o comportamento correspondente.
- Eliminar a duplicidade entre a tela Habilidades do menu e a etapa Habilidades do editor (incluindo “Habilidades ativas” e “Configuração das habilidades de atendimento”).
- O cliente não deve precisar ir à seção Comportamento para completar manualmente a configuração.

### Ponto em aberto

Definir qual dos dois lugares atuais será mantido.

### Critérios de aceite propostos

- Existe apenas um local de configuração de habilidades no fluxo do cliente.
- As opções sim/não permanecem disponíveis.
- Ativar ou desativar uma habilidade atualiza o comportamento correspondente.
- Não é necessário acessar outra etapa para completar manualmente o comportamento associado.

## 3.5 E4.9 — Habilidade ligada configura o comportamento

Backend  |  Dificuldade e estimativa não discriminadas na descrição recebida

### Objetivo e requisitos

O backend deve montar a configuração de comportamento a partir das habilidades ligadas. Deve aproveitar o catálogo de habilidades e ações existente, incluindo transferir para equipe, transferir para atendente e concluir. O cliente não deve precisar escrever manualmente o comportamento depois de ativar uma habilidade.

### Pontos em aberto

A descrição original informa que não há pontos em aberto.

### Critérios de aceite propostos

- O backend identifica as habilidades ativadas na instância.
- A configuração de comportamento é montada de forma consistente com as habilidades.
- A configuração gerada é aplicada à instância correta, sem alterar o modelo central da Upp.
- A desativação de uma habilidade não deixa ativo um comportamento que dependa exclusivamente dela.

A regra para conflitos ou configurações vindas de mais de uma origem deve ser confirmada tecnicamente antes da implementação.

# 4. Fora do escopo desta DEV-367

- E7.2 — Linguagem simples e “UppChannel” em tudo: transferida para DEV-368.
- E7.3 — Integração com explicações: transferida para DEV-368.
- E7.4 — Avaliar integração com ElevenLabs: transferida para DEV-368.
- Criar agentes do zero pelo cliente.
- Restringir o catálogo por contratação nesta versão.
- Reestruturar o personalizador inteiro além do necessário para as subtarefas listadas.

# 5. Dependências e decisões

- E7.1: confirmar apresentação de nome e departamento; a recomendação é exibir ambos.
- E7.5: escolher participante não técnico e aprovar o roteiro.
- E4.8: decidir qual dos dois locais atuais de habilidades será mantido.
- E4.9: alinhar o contrato entre frontend e backend para enviar/receber habilidades e comportamento derivado.
- E1.2: verificar se a regra já documentada está efetivamente aplicada no backend.

# 6. Estimativa e composição

A DEV-367 informa 26h e cinco tasks (três Frontend e duas Backend). E7.1 e E7.5 somam 8h. E4.8 aparece com estimativa de 3h no mapeamento geral; a descrição recebida não discrimina as estimativas de E1.2 e E4.9. Portanto, não é possível reconciliar as 26h com os valores disponíveis. Confirmar a composição com o responsável pelo planejamento.

# 7. Resultado esperado

A empresa consegue visualizar os agentes Upp disponíveis, escolher um agente existente e ajustar habilidades sem configurar manualmente o comportamento relacionado. A regra de catálogo da primeira versão é respeitada. Antes da entrega, uma pessoa sem conhecimento técnico realiza o fluxo sob observação, e as dificuldades ficam registradas.

# 8. Critérios para considerar a DEV-367 concluída

- E7.1 implementada e validada na listagem do cliente.
- E1.2 aplicada no backend ou implementação existente verificada por teste.
- E4.8 implementada após decisão sobre o local único de habilidades.
- E4.9 implementada e integrada ao frontend, com comportamento derivado das habilidades.
- E7.5 executada com participante não técnico, com roteiro e resultados registrados.
- Decisões pendentes resolvidas e critérios de aceite validados.

# 9. Referências utilizadas

- Personalizador de agentes v2: mapeamento e tasks — descrições de E1.2, E4.8, E4.9 e organização das entregas DEV-361 a DEV-368.
- Feedback consolidado — Personalizador de agentes Upp (17/12/2026), especialmente direção do produto, ponto de entrada, habilidades e validação com pessoa não técnica.
- Descrição da DEV-367 fornecida para esta especificação.
