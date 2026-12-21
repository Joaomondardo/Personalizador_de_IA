# Perguntas por agente (Frente P)

**Implementado na branch `feat/perguntas-por-agente`, aguardando revisão.** Origem: retorno do Luciano de 19/12/2026 ([resumo](../retornos/luciano-2026-12-19.md)), itens 3 e 4. Decisões do João de 20/12/2026.

## O que mudou

Cada pergunta-guia de um objetivo virou um campo próprio na etapa "Quem é o agente". O cliente só vê as perguntas do objetivo que escolheu.

- A **Upp** define, no catálogo (aba "Catálogo" do perfil), as perguntas de cada objetivo: texto, tipo, limite do texto curto e opções da escolha. O cliente só responde.
- Três tipos: **texto curto** (limite padrão de 300 caracteres, de 1 a 1000 se a Upp quiser), **sim ou não** e **escolha** (de 2 a 10 opções da Upp). Até 10 perguntas por objetivo.
- **Nenhuma pergunta é obrigatória** para publicar. Sem resposta, vale o comportamento de antes.
- No sim ou não, a Upp pode escrever o que o agente passa a fazer em cada resposta (`instrucaoSim` e `instrucaoNao`). Esse texto fica só do lado da Upp: a API não o entrega ao cliente.
- **"Detalhes do objetivo" saiu do produto** (tela, API, compilador do prompt, régua).

## Como as respostas chegam ao agente

O compilador ganhou a seção **"Respostas do cliente sobre o objetivo"**, logo depois do objetivo escolhido. Cada resposta vira uma linha `- {pergunta} Resposta: {valor}` dentro do delimitador de texto do cliente. As orientações da Upp para o sim ou não vão depois, fora do delimitador. Resposta vazia não gera linha. Resposta de pergunta que saiu do catálogo, de opção que a Upp tirou ou de outro objetivo é ignorada.

Trocar de objetivo leva as respostas das perguntas com o mesmo identificador e descarta as outras.

## Pergunta "O agente pode passar preço?"

Sim ou não, id `passa-preco`, nos objetivos comerciais: SDR (qualificar e registrar no CRM), SDR consultivo (consultoria) e Vendedor. O SDR consultivo continua no catálogo com a pergunta de preço (decisão do João de 20/12: a SDR-1 da Ruda foi rejeitada). Fora da triagem de setores do SDR consultivo, que não fala de produto.

- **Sim:** informa só preços que estão na base de conhecimento; se o preço pedido não estiver lá, não inventa e diz que a equipe comercial passa o valor.
- **Não:** diz que a equipe comercial passa o valor e encaminha o contato.
- Nos dois casos continua proibido inventar preço. Sem resposta, vale o comportamento de antes.

## Perguntas por objetivo (seed)

Mantidas do catálogo anterior: Financeiro (3), SDR (interessado pronto), SDR consultivo (aplicação e setores), Recepcionista (setores e urgência). **Saíram** (decisão do Claude, vetável): "Em qual etapa do CRM o card deve nascer?" (as etapas são de cada empresa e a habilidade de CRM já pede) e "Quais categorias de produto a empresa vende?" (já vem de "Produtos e serviços"). **Saiu também** (decisão do João de 20/12): "Quais regiões ou unidades a empresa atende?" do SDR. Essa informação fica só no card "Regiões atendidas" (G3 e SDR-3).

**PROPOSTA de texto, aguardando aprovação da Upp** (máximo de 3 por objetivo, linguagem de leigo):

| Agente | Objetivo | Pergunta | Tipo |
|---|---|---|---|
| Vendedor | Conduzir até a compra | O que o agente deve fazer quando o contato aceita comprar? | Texto curto |
| Vendedor | Conduzir até a compra | Que tipo de cliente a empresa mais quer atender? | Texto curto |
| Vendedor | Conduzir até a compra | O que o agente nunca deve prometer ou conceder? | Texto curto |
| Customer Success | Acompanhar a implantação e o uso | Que informações da empresa o cliente novo precisa conhecer? | Texto curto |
| Customer Success | Acompanhar a implantação e o uso | Como você descreve a cultura e o jeito de atender da empresa? | Texto curto |
| Customer Success | Acompanhar a implantação e o uso | Quando o agente deve chamar uma pessoa da equipe? | Texto curto |
| Suporte | Orientar e encaminhar problemas | Quais são os problemas que os clientes mais relatam? | Texto curto |
| Suporte | Orientar e encaminhar problemas | O agente pode pedir foto ou print da tela ao cliente? | Sim ou não |
| Suporte | Orientar e encaminhar problemas | Quando o problema deve ir para uma pessoa da equipe? | Texto curto |
| Gestor de Atendimento | Resumir a operação | Quais números você quer acompanhar? | Texto curto |
| Gestor de Atendimento | Resumir a operação | Qual período o resumo costuma cobrir? | Escolha: Do dia, Da semana, Do mês |
| Gestor de Atendimento | Resumir a operação | O que deve chamar a sua atenção? | Texto curto |

## Dados que já existem

Ver a migração `0005_perguntas_por_agente` (só dados): o texto de "Detalhes do objetivo" vai para o **início** das regras do cliente, sem perda; versões publicadas e testes gravados são imutáveis e não mudam (o prompt publicado continua com o texto onde estava); `perguntasGuia` vira perguntas de texto curto (`pergunta-1`, `pergunta-2`...); as permissões de `objetivo.descricao` passam para `objetivo.id` e `objetivo.respostas`. Detalhes no PR.

Ver também a migração `0007_perguntas_do_catalogo_no_servidor` (só dados, Frente C): nos perfis do catálogo que já estavam no servidor, as perguntas `pergunta-N` passam a ser as do seed. Financeiro e Recepcionista / Triagem só trocam os ids; no SDR saem as perguntas de regiões e de etapa do CRM e entra a de preço; no SDR consultivo sai a de categorias de produto e entra a de preço; o Vendedor recebe só a de preço. A migração só altera o perfil em que as perguntas ainda são exatamente as que a 0005 gerou: se a Upp já editou alguma, o perfil fica como está. A resposta já gravada de uma pergunta que ficou vai para o id novo; a de uma pergunta que saiu fica no rascunho, sem uso. Os textos PROPOSTA da tabela acima não são gravados.

## Opções com id, "Outro" e link (PR T1, João, 21/12/2026)

- Cada opção de "escolha" e "várias opções" é `{ id, texto }`. A Upp troca o texto na aba Catálogo e o id fica; opção nova ganha um id que nunca foi usado. O catálogo antigo (opções só com texto) é lido com os ids `op-1`, `op-2`... na ordem.
- A resposta guarda o **id**: `"op-2"` na escolha; `["op-1", "op-3"]` nas várias opções. Resposta gravada antes trazia o texto da opção: é lida do mesmo jeito (primeiro pelo id, depois pelo texto) e vira id na próxima gravação. Opção que a Upp removeu deixa de contar; na obrigatória, volta a pendência `PERGUNTA_OBRIGATORIA`.
- O prompt usa sempre o texto de hoje da opção. O hash do rascunho e a identidade do teste são calculados sobre o texto, então a troca do texto pelo id não muda nenhum dos dois.
- **"Outro"** (`permiteOutro`, só em várias opções): última opção da lista; marcada, abre um campo de até 60 caracteres. Vai na lista como `"outro:<texto>"`, conta para o máximo e, no prompt, entra o texto digitado, como as respostas de texto. Marcado e vazio não conta. Ligado nas 4 perguntas em que a esteira traz "Outro (texto, até 60)": SDR, Vendedor, Financeiro e Suporte.
- **Link** (tipo `link`): só endereço com http:// ou https:// e domínio válido, até 300 caracteres; a mesma conferência do Site da empresa e do link da base de conhecimento (`compartilhado/domain/link.ts`). Inválido: a API recusa com 400 em `objetivo.respostas` (`LINK_INVALIDO`). Resposta antiga que não é link não é apagada: aparece com o erro e não entra no prompt. A "Página de status dos serviços (link)" do Suporte é desse tipo.
- Migração `0010_respostas_pelo_id_da_opcao` (só dados): opções do catálogo com id, "Outro" e link nas perguntas que estão como a 0008 gravou, e respostas guardadas pelo texto levadas para o id quando o texto bate. Não toca versões publicadas, testes gravados nem revisões; uma versão antiga restaurada tem as respostas convertidas ao voltar para o rascunho.

## "Obrigatório se" (PR T2, G13 opção (a), João, 21/12/2026)

- Pergunta opcional pode ter `obrigatoriaSe: { pergunta, resposta }`: vira obrigatória quando outra pergunta do mesmo objetivo tem a resposta dada (para "Sim ou não", `true` ou `false`; para escolha, o id da opção). Sem E/OU.
- Card da base pode ter `obrigatorioSe`, com a mesma condição ou com `{ objetivos: [...] }` (obrigatório quando um desses objetivos é o escolhido). O card com condição fica com `obrigatorio: false`.
- O objetivo pode ter `exige: [{ campo, se? }]`, com `campo` em `conhecimento.bases`, `empresa.site` ou `habilidade:<chave>`. Sem `se`, vale sempre que o objetivo é o escolhido. Pendência nova `EXIGENCIA_DO_OBJETIVO`, que bloqueia só a publicação.
- A API resolve tudo na validação (`/validation`), a cada gravação do rascunho; a tela só mostra o resultado. Condição falsa: o item volta ao nível que tinha, sem pendência. O agente publicado não muda: a pendência aparece na próxima publicação.
- A Upp configura na aba Catálogo: "Obrigatória se" em cada pergunta opcional, "O que este objetivo exige para publicar" em cada objetivo e "Obrigatório sempre" ou "Obrigatório se" em cada card da base.
- Migração `0011_obrigatorio_se_do_catalogo` (só dados): liga as condições da esteira no Financeiro, no Customer Success, no Gestor de Relatórios e no SDR, só nos itens que estão como as migrações anteriores gravaram.

## Em aberto

1. Aprovação da Upp dos textos PROPOSTA acima.
2. Os catálogos que já estão no servidor não recebem as perguntas PROPOSTA pelo seed (o seed não sobrescreve perfil existente) nem pelas migrações (a 0005 e a 0007 não gravam texto PROPOSTA; a 0007 levou só o que já estava decidido). Depois da aprovação, a Upp as cadastra pela aba "Catálogo", ou o João pede outra migração de dados.
3. "Pré-vendas" e "Atendimento geral" saem do catálogo do cliente (G17, opção a: a Upp os marca como rascunho no servidor). O seed deles fica sem objetivos. Feito no servidor pela migração `0008_catalogo_da_esteira_por_agente` (PR #48), que os deixa em RASCUNHO; numa instalação nova eles também nascem em RASCUNHO.
4. Perguntas em tela própria (G4) e Modelo de IA em 3 faixas (G5) não fazem parte desta frente: vão para uma frente nova depois do #39 e do #40.
