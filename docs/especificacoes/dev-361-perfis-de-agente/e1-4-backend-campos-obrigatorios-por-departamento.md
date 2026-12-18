> Documento do Ruda (DEV-361/DEV-363), convertido do .docx original em `docs/referencia/`.
> **Dados fictícios:** nomes de clientes, agentes, produtos, cidades, endereços, telefones, links e IDs foram trocados por dados inventados, porque este repositório é público. A estrutura e as regras dos prompts foram mantidas.

> **Alinhamento com as decisões de 18/12 (vale sobre o texto abaixo).** O corpo deste arquivo é a conversão fiel do `.docx` do Ruda e não foi alterado. Onde ele diverge, vale este quadro. Fonte: João, "Personalizador de agentes v2: onde estamos em 18/12", seção "Decisões de 18/12 (rodada 6)"; ids da lista C2 (`docs/contratos/c2-lista-de-ids.md`, na `main`).
>
> **1. Sem departamento fixo.** Os obrigatórios são definidos **por agente do catálogo** (E1.1), não por departamento. O departamento depende do nome da equipe que o cliente dá. Onde o texto diz "por departamento", leia "por agente".
>
> **2. Obrigatórios para todos os agentes:**
> - `identidade.nome`: nome do agente (já existe, `NOME_OBRIGATORIO`).
> - `identidade.saudacao`: saudação (`SAUDACAO_OBRIGATORIA`).
> - `horarios.faixas`: horário da equipe, igual para todos os agentes (`HORARIO_NAO_DEFINIDO`).
>
> **3. Opcional:** `identidade.encerramento`. Sem encerramento, a linha não entra nas instruções do agente e não há pendência.
>
> **4. Ids: os da lista C2, não os ids em inglês da seção 3.1.**
>
> | Id em inglês (seção 3.1 e 5) | Id que vale | Observação |
> |---|---|---|
> | `name` | `identidade.nome` | obrigatório |
> | `greeting` | `identidade.saudacao` | obrigatório |
> | `closing` | `identidade.encerramento` | **opcional** |
> | `business_hours` | `horarios.faixas` | obrigatório |
> | `away_message` | `horarios.mensagemFora` | não obrigatório: tem texto padrão |
> | `company` | dados da empresa (`empresa.nomeFantasia`) | não é campo do agente: os dados são pedidos uma vez só, em "Sobre a empresa". A pendência é `EMPRESA_NAO_PUBLICADA` |
> | `context` | dados da empresa (`empresa.setor`, `empresa.diferenciais`, `empresa.publicoAlvo`) | idem |
> | `products_services` | **pendente** (E3, contrato C6) | onde ficam "Produtos e serviços" ainda é decisão do dono da E3 |
> | `commercial_rules` | **pendente** | sem id na C2; entra no mapa do agente quando o catálogo (E1.1) for definido |
>
> **5. Formato da resposta:** em vez do `{ valid, missing_fields }` da seção 5, usar o formato que a base já tem (`PendenciaPublicacao`, com `etapa`, `campo`, `codigo`, `mensagem` e bloqueio), como propõe o contrato C3 (`docs/contratos/contratos-joao-com-outras-tasks.md`, seção 2).
>
> **6. Em aberto:** o conteúdo mínimo da base de conhecimento por agente (E3.3) e os campos específicos de cada agente (seção 3.2), que saem do catálogo (E1.1).

**ESPECIFICAÇÃO FUNCIONAL**

# E1.4 — Campos obrigatórios  
por departamento

Backend · Personalizador de IA Uppchannel+

| **Projeto** | Personalizador de Agentes Upp | **Etapa** | E1.4 |
|---|---|---|---|
| **Tipo** | Backend / Regras de negócio | **Status** | Especificação inicial |

# 1. Objetivo

Implementar no backend um mecanismo centralizado de validação que determine quais informações são obrigatórias para a configuração de um agente, considerando o departamento ao qual ele pertence. A validação deverá ocorrer no servidor e ser utilizada como condição para permitir a publicação do agente.

# 2. Escopo da E1.4

Esta etapa contempla:

- Identificação do departamento associado ao agente.
- Definição configurável dos campos obrigatórios por departamento.
- Validação dos campos comuns e dos campos específicos.
- Retorno estruturado dos campos pendentes.
- Bloqueio da publicação enquanto houver campos obrigatórios não preenchidos.
- Testes automatizados das regras de validação.
- Documentação do contrato que será consumido pelo frontend em uma etapa posterior.

Fora do escopo desta etapa: desenvolvimento de telas ou alterações de layout do frontend. A interface será especificada e implementada posteriormente, consumindo as regras e respostas do backend.

# 3. Campos comuns e específicos

## 3.1 Campos comuns identificados no Personalizador

O protótipo do Personalizador apresenta campos como nome do agente, empresa, saudação, encerramento, contexto, horários de atendimento e mensagem fora do expediente. A presença desses campos no protótipo não determina, por si só, que todos sejam obrigatórios em todos os departamentos.

| Identificador proposto | Descrição |
|---|---|
| name | Nome do agente |
| company | Empresa |
| greeting | Saudação |
| closing | Encerramento |
| context | Contexto da empresa |
| business_hours | Horários de funcionamento |
| away_message | Mensagem fora do expediente |

## 3.2 Campos específicos — proposta inicial

A tabela abaixo é uma hipótese de trabalho para orientar o levantamento. Os campos e departamentos precisam ser confirmados com os responsáveis pelo produto antes de serem tratados como regra definitiva.

| Departamento | Campos específicos propostos |
|---|---|
| Atendimento | Canais de atendimento; procedimentos; critérios de direcionamento. |
| Vendas | Produtos e serviços; informações comerciais; condições e regras de negociação. |
| Financeiro | Processos de cobrança; meios e condições de pagamento; regras financeiras. |
| Suporte | Produtos atendidos; procedimentos técnicos; critérios de escalonamento. |

# 4. Regras de negócio

- Cada departamento deve possuir uma configuração própria de campos obrigatórios.
- Campos comuns podem ser reutilizados entre diferentes departamentos.
- Campos específicos só devem ser exigidos quando fizerem sentido para o departamento correspondente.
- A obrigatoriedade deve ser determinada no backend, sem depender da validação visual do frontend.
- O backend deve informar quais campos estão ausentes, usando identificadores estáveis.
- A publicação do agente deve ser recusada quando existir ao menos um campo obrigatório pendente.
- A configuração das regras deve ser centralizada e permitir manutenção sem duplicar lógica por agente.
- A validação deve considerar valores efetivamente preenchidos; campos vazios ou compostos apenas por espaços devem ser tratados como ausentes.

# 5. Contrato esperado do backend

Exemplo ilustrativo de configuração de campos para um agente do departamento de Vendas:

{  
  "department": "vendas",  
  "required_fields": [  
    "name",  
    "company",  
    "greeting",  
    "closing",  
    "products_services",  
    "commercial_rules"  
  ]  
}

Exemplo ilustrativo de retorno quando existem campos pendentes:

{  
  "valid": false,  
  "missing_fields": [  
    "products_services",  
    "commercial_rules"  
  ],  
  "message": "Existem campos obrigatórios pendentes."  
}

Os nomes dos campos, o formato final do contrato e os códigos de erro devem ser alinhados à arquitetura e aos padrões já utilizados no backend da Upp.

# 6. Fluxo de validação esperado

- Receber a solicitação de validação ou publicação do agente.
- Identificar o departamento e o perfil associado ao agente.
- Carregar a configuração de campos obrigatórios aplicável.
- Verificar os campos comuns e específicos contra os dados persistidos ou enviados.
- Montar a lista de campos ausentes.
- Se houver pendências, retornar validação negativa e impedir a publicação.
- Se não houver pendências, permitir que o fluxo de publicação prossiga.

# 7. Critérios de aceite

- ☐ O backend identifica corretamente o departamento do agente.
- ☐ Existe configuração de obrigatoriedade separada por departamento.
- ☐ Campos comuns são validados conforme a regra aprovada.
- ☐ Campos específicos são exigidos somente nos departamentos correspondentes.
- ☐ O departamento de Vendas exige as informações de produtos/serviços definidas como obrigatórias na configuração aprovada.
- ☐ A resposta identifica os campos ausentes por identificador.
- ☐ A publicação é bloqueada quando há campos obrigatórios pendentes.
- ☐ A publicação pode prosseguir quando todos os campos obrigatórios estão válidos.
- ☐ Há testes cobrindo sucesso, ausência de campos, departamento desconhecido e configuração inexistente.
- ☐ O contrato de resposta está documentado para integração futura com o frontend.

# 8. Dependências e decisões pendentes

A implementação definitiva depende da confirmação da matriz de departamentos e campos. Os exemplos desta especificação não devem ser cadastrados como regras de produção antes dessa validação.

- Confirmar a lista oficial de departamentos e perfis existentes na E1.1.
- Confirmar quais campos são obrigatórios, opcionais ou condicionais em cada departamento.
- Confirmar se existem exceções por agente ou por empresa.
- Confirmar o comportamento esperado para departamentos sem configuração cadastrada.
- Alinhar os identificadores dos campos e o formato de resposta aos padrões do backend atual.

# 9. Entregáveis da E1.4

- Modelo/configuração de campos obrigatórios por departamento.
- Serviço ou camada de validação no backend.
- Integração da validação ao fluxo de publicação.
- Respostas padronizadas para sucesso e pendências.
- Testes automatizados.
- Documentação técnica do contrato para o frontend futuro.

# 10. Resultado esperado

Ao concluir a E1.4, o Personalizador deverá contar com uma validação centralizada no backend, capaz de aplicar exigências diferentes conforme o departamento do agente, apontar precisamente o que falta e impedir a publicação de configurações incompletas. A solução deverá ser extensível para novos departamentos e perfis.
