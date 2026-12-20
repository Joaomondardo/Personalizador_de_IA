# DEV-361: Perfis de agente (documentos do Ruda)

Mapeamento de como a Upp monta os agentes: as etapas E1.2 a E1.4 e as fichas dos agentes que já existem ou que estão sendo propostos. A base de conhecimento dos oito agentes (DEV-363) está em [`../dev-363-base-de-conhecimento.md`](../dev-363-base-de-conhecimento.md).

Os `.docx` originais ficam em [`docs/referencia/dev-361-perfis-de-agente/`](../../referencia/dev-361-perfis-de-agente/) e [`docs/referencia/dev-363-base-de-conhecimento/`](../../referencia/dev-363-base-de-conhecimento/). Os `.md` desta pasta foram gerados a partir deles.

> **Dados fictícios.** Este repositório é público. Por isso trocamos, nas fichas e nos documentos que citam essas fichas, os nomes de clientes, agentes e produtos, as cidades, os endereços, os telefones, os e-mails, os links e os IDs internos por dados inventados. A estrutura dos prompts, as regras e os fluxos ficaram como vieram.

> **Decisões de 18/12.** Os dois arquivos da E1.4 abrem com um quadro "Alinhamento com as decisões de 18/12", que vale sobre o texto original: obrigatórios por agente (não por departamento), saudação e horário obrigatórios para todos, encerramento opcional e ids da lista C2. O catálogo entra com Financeiro, SDR, SDR consultivo e Recepcionista/Triagem; Vendedor, Customer Success, Suporte e Gestor de Atendimento ficam como rascunho até validar.

## Etapas

| Documento | Assunto |
|---|---|
| [E1.2](e1-2-regra-disponibilizacao-agentes-upp.md) | Regra de disponibilização dos agentes por empresa |
| [E1.3](e1-3-validacao-frontend-cadastro-catalogo-agentes-upp.md) | Validação do frontend do cadastro e do catálogo de agentes |
| [E1.4 (backend)](e1-4-backend-campos-obrigatorios-por-departamento.md) | Campos obrigatórios por departamento no backend |
| [E1.4 (matriz)](e1-4-matriz-campos-permissoes-agentes-upp.md) | Matriz de campos e permissões dos agentes |
| [Esteira por agente](esteira-por-agente.md) | Telas da criação de cada um dos 8 agentes: campos, obrigatórios, recomendados, opcionais, avisos "Estou ciente" e o que só a Upp vê (PROPOSTA, versão 2) |
| [Pendências da esteira](pendencias-esteira-por-agente.md) | O que decidir com o João antes de programar a esteira, por agente, e as mudanças de comportamento para o Wesley |

## Fichas dos agentes

| Ficha | Agente (fictício) | Tipo |
|---|---|---|
| [001](ficha-001-clara-alfa-gas-financeiro.md) | Clara, da Alfa Gás | Financeiro (agente real, cliente anonimizado) |
| [002](ficha-002-sdr-beta-colchoes.md) | SDR da Beta Colchões | SDR / pré-vendas (agente real, cliente anonimizado) |
| [003](ficha-003-livia-omega-ferramentas-sdr.md) | Lívia, da Ômega Ferramentas | SDR com triagem (agente real, cliente anonimizado) |
| [004](ficha-004-bianca-vida-leve-vendedor.md) | Bianca, da Vida Leve | Vendedor (agente real, cliente anonimizado) |
| [005](ficha-005-teo-sigma-industria-recepcionista.md) | Téo, da Sigma Indústria | Recepção / triagem (agente real, cliente anonimizado) |
| [006](ficha-006-customer-success-upp.md) | Customer Success | Proposta da Upp (sem cliente) |
| [007](ficha-007-suporte-upp.md) | Suporte | Proposta da Upp (sem cliente) |
| [008](ficha-008-gestor-de-atendimento-upp.md) | Gestor de Atendimento | Proposta da Upp (sem cliente) |
| [009](ficha-009-gestor-de-relatorios-upp.md) | Gestor de Relatórios | Proposta da Upp (sem cliente) |
