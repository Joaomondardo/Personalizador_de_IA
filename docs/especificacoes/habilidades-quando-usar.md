# "Quando usar" de cada habilidade, por agente do catálogo (E4.8 e E4.9, DEV-364)

> **Aprovado pelo João em 22/12/2026, 00h15** (regras comuns, os 21 textos e "Criar card" no Customer Success). Decisão de base: `docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 71, opção A (um texto por habilidade no agente do catálogo). Especificação: `dev-364-habilidades.md`, seção 4.
> As habilidades de consulta (`consultar_base`, `consultar_contato`, `interpretar_datas`, `ler_atividade_agentes`) mantêm a instrução que já têm.

## 1. Regras comuns

1. **Equipe:** use a equipe escolhida na habilidade. Sem escolha, use a que tiver o nome mais próximo do assunto. Se nenhuma servir, não transfira e diga que vai registrar o pedido.
2. **Atendente:** transfira para uma pessoa específica só quando o contato pedir por ela pelo nome ou já estiver sendo atendido por ela.
3. **CRM:** use o painel e a etapa escolhidos na habilidade. Sem escolha e com mais de um painel, não crie o card.
4. As regras do cliente e as respostas do objetivo valem mais que estes textos.

## 2. Textos

| Agente (chave do seed) | Habilidade | Quando usar |
|---|---|---|
| `catalogo-sdr` | `transferir_para_equipe` | Quando a pessoa responder às perguntas de qualificação e quiser seguir, ou quando pedir uma pessoa. Vai para a equipe comercial. |
| `catalogo-sdr` | `criar_card_crm` | Quando a pessoa mostrar interesse e disser o que procura, antes de transferir. |
| `catalogo-sdr` | `alterar_card_crm` | Quando a qualificação terminar, para a etapa seguinte. |
| `catalogo-sdr` | `anotar_card` | Para guardar um resumo: interesse, prazo e respostas da qualificação. |
| `catalogo-vendedor` | `transferir_para_equipe` | Quando o cliente pedir uma pessoa, quiser uma condição fora da base, ou tratar de pós-venda, entrega ou problema com pedido. |
| `catalogo-vendedor` | `criar_card_crm` | Quando o cliente mostrar interesse real em um produto. |
| `catalogo-vendedor` | `alterar_card_crm` | Quando a conversa avançar, por exemplo ao apresentar a oferta ou enviar o link de compra. |
| `catalogo-vendedor` | `marcar_resultado_card` | Ganho só com a compra confirmada. Perdido só quando o cliente disser que não vai comprar, com o motivo. |
| `catalogo-recepcionista` | `transferir_para_equipe` | Assim que entender o assunto, para o setor responsável. Na dúvida, para o setor que a empresa definiu. Caso urgente ou pedido de falar com uma pessoa vai na hora. |
| `catalogo-recepcionista` | `transferir_para_atendente` | Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável. |
| `catalogo-recepcionista` | `criar_card_crm` | Quando a pessoa pedir orçamento ou proposta, antes de transferir. |
| `catalogo-financeiro` | `transferir_para_equipe` | Quando precisar de conferência, segunda via, negociação ou decisão, depois de reunir os dados. Vai para a equipe do financeiro. |
| `catalogo-financeiro` | `transferir_para_atendente` | Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável. |
| `catalogo-financeiro` | `concluir_atendimento` | Quando a dúvida estiver respondida, nada depender da equipe e o contato confirmar que não precisa de mais nada. |
| `catalogo-suporte` | `transferir_para_equipe` | Quando os passos da base não resolverem, quando depender de um técnico ou quando a pessoa pedir. |
| `catalogo-suporte` | `transferir_para_atendente` | Quando o contato pedir uma pessoa pelo nome. Se ela não estiver na lista, transfira para a equipe responsável. |
| `catalogo-suporte` | `concluir_atendimento` | Quando o contato confirmar que o problema foi resolvido. |
| `catalogo-customer-success` | `transferir_para_equipe` | Quando houver reclamação, risco de cancelamento, conflito ou pedido de falar com uma pessoa. |
| `catalogo-customer-success` | `concluir_atendimento` | Quando o assunto estiver resolvido e o contato confirmar que não precisa de mais nada. |
| `catalogo-customer-success` | `criar_card_crm` (nova neste agente) | Quando houver opinião, reclamação ou pendência para a equipe acompanhar. |
| `catalogo-customer-success` | `anotar_card` | Para completar o card criado na conversa com novas informações. |

## 3. Customer Success: "Anotar" sem "Criar"

O agente só anota em card que ele mesmo criou na conversa (`DETALHE_CARD_INEXISTENTE`, `estrategia-acao.ts`). O perfil do Customer Success traz `anotar_card` ligada e não traz `criar_card_crm`, então a anotação falha sempre. Decidido: incluir `criar_card_crm` como edição (desligada, sugerida) e tirar `anotar_card` dos ativos padrão; ela só é oferecida com "Criar card" ligada.
