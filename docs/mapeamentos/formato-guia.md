# Formato do guia por tarefa (E8.1)

17/12/2026 · Só formato. **A decisão 7 já foi respondida pelo Luciano (17/12): a v2 tem só o guia escrito, com busca.** O assistente de IA não entra. O conteúdo oficial do guia **não está escrito aqui** e continua **PENDENTE**: o plano manda escrevê-lo por último, com as telas estáveis.

**Fontes:** documento do Ruda (E8.1, "Esqueleto da v2", decisão 7), feedback do Luciano (ponto 12), painel de referência (`docs/referencia/painel_configuracao_ia_uppchannel.html`) e o código antigo, só lido (`painel/web/src/app/_guias/tipos.ts` e `painel/web/src/app/_componentes/Guias.tsx`). O Ruda e o plano citam esses arquivos como `WEB/_guias/` e `WEB/_componentes/`; no repositório antigo ficam dentro de `src/app/`.

> **Mudou em 21/12 (Ruda): o guia do cliente agora segue o "Guia funcional" do Mateus, fiel ao documento.** Cada página do documento é uma tarefa, com texto, capturas de tela, passos, tabelas e quadros de destaque. Isso substitui a regra "só passos, sem blocos" da seção 1. A busca continua por tarefa e agora leva ao trecho (passo, linha de tabela, parágrafo). O formato novo está na **seção 8**; as seções 1 a 6 ficam como registro de como era.

O que o Luciano pediu (ponto 12): o guia atual tem texto demais, é aberto demais e a busca não funciona. Pedido do Ruda (E8.1): guia curto, por tarefa ("como mudar o tom", "como adicionar um documento"), com busca funcionando, um para o cliente e outro para a equipe Upp.

---

## 1. Formato de uma entrada

Uma entrada = uma tarefa. Campos:

| Campo | Regra |
|---|---|
| **Título** | Em forma de pergunta, na voz do cliente ("Como mudar o tom?"). |
| **Sinônimos** | Palavras que o cliente usaria e que não estão no título. Lista curta. **PENDENTE:** quem levanta as palavras reais (sugestão: o teste com pessoa não técnica, E7.5). |
| **Passos** | De 3 a 6, uma ação por passo, texto simples. |
| **Ir para a etapa** | Um link para a etapa do editor onde a tarefa se faz. O painel de referência usa o mesmo padrão: botões "Editar", "Testar" e "Ver histórico" ao lado de cada passo do guia. |
| **Etapa** | A qual etapa do fluxo a entrada pertence. Usada no link e no filtro (seção 3). |
| **Público** | `cliente` ou `equipe Upp` (seção 4). |

Sem blocos de aviso, subtítulos nem listas soltas: o formato antigo permitia isso e foi o que inchou o guia. **(Substituído em 21/12: ver seção 8.)**

Etapas do fluxo do cliente, como o Ruda as lista, com o nome da etapa de regras corrigido (decisão do João, 21/12): Meus agentes, Quem é o agente, Tom de fala, Identidade, Base de conhecimento, Regras, Horários, O que o agente faz, Revisão final e Publicar. Teste, Histórico e Guia rápido ficam sempre na tela. **PENDENTE:** o identificador de cada etapa, que vem do registro de etapas do editor (plano, seção 2), ainda não existe.

## 2. Como a busca funciona

- **Por tarefa, não por guia.** A unidade de busca é a entrada.
- **Ordem de relevância:** 1º acertos no título, 2º nos sinônimos, 3º nos passos. Dentro do mesmo nível, ordem do fluxo. **PENDENTE:** peso exato entre níveis, se quisermos algo além de "título antes de sinônimo antes de passo".
- **Leva ao passo.** O resultado mostra a entrada e destaca o passo em que o termo apareceu; o link "ir para a etapa" vem junto. Se o termo está no título ou nos sinônimos, abre a entrada do início.
- Ignora maiúsculas e acentos (a função `dobrar` do antigo já faz isso e aproveita).
- **Sem resultado:** dizer que não achou e mostrar a lista de tarefas, em vez de tela vazia. O antigo já tem o aviso "Nenhum guia encontrado"; o texto novo é **PENDENTE**.
- Esta busca é por texto, sem IA, e é a única busca da v2. O assistente de IA (E8.2) não entra na v2; o mapeamento dele fica só como registro, em `docs/mapeamentos/assistente-ia.md`.

## 3. Como o guia abre no topo do editor

- O Ruda coloca o **Guia rápido no topo do editor**, ao lado do aviso de ajustes não publicados e do Histórico.
- Ao abrir, o guia chega **já filtrado pela etapa atual**: o cliente em "Tom de fala" vê as tarefas dessa etapa, não o guia inteiro. Isso é a P15 do plano, que **ainda espera resposta do Luciano** (a resposta à decisão 7 não tratou disso; o plano segue tratando como proposta).
- Um controle "ver todas as tarefas" tira o filtro. Texto do controle: **PENDENTE**.
- Fora do editor (página Guias do menu), abre sem filtro.
- Para funcionar, cada entrada precisa do campo **Etapa**, e o editor precisa expor a etapa atual. O segundo ponto depende da fundação e do registro de etapas.

## 4. Versão do cliente e versão da equipe Upp

- O **mesmo formato** serve aos dois. Só muda o conteúdo e o público.
- O antigo já tem as duas páginas, com a mesma estrutura: `(app)/guias` (guias do cliente) e `(upp)/upp/guias` (guias da equipe).
- Cliente: tarefas de personalização. O painel de referência resume em quatro passos (mudar, testar, publicar, voltar atrás).
- Equipe Upp: tarefas da Área da Upp (catálogo de agentes, empresas, perfis, conforme o Ruda). O painel de referência tem um guia separado, com 5 passos.
- **PENDENTE (P15):** se o guia da equipe repete as tarefas do cliente e soma as da Área da Upp, ou é conteúdo à parte. A busca nunca mistura os dois públicos.

## 5. O que reaproveitar do antigo (somente leitura)

**`_guias/tipos.ts`.** Define `Guia { id, titulo, resumo, blocos }`, com `blocos` de cinco tipos (`p`, `titulo`, `passos`, `lista`, `aviso`). É texto simples e serializável do servidor para o cliente: **essa ideia fica**. O formato muda: o guia deixa de ser um texto longo com blocos e vira uma **lista de entradas** (seção 1), e `blocos` sai.

**`_componentes/Guias.tsx`.** Reaproveitável: a página com índice lateral e área de leitura; a função `dobrar` (tira acento e caixa); o estado de "nada encontrado"; o comportamento em tela estreita (índice antes do texto); o uso dos mesmos componentes visuais. Muda: o que a busca compara e o que a tela mostra.

**Por que a busca atual mostra o guia inteiro.** Na prática, três coisas juntas:
1. `textoDoGuia` junta **título, resumo e todo o texto de todos os blocos** de um guia numa só string.
2. A busca faz `dobrar(textoDoGuia(g)).includes(q)`: se a palavra aparece **em qualquer ponto**, o guia inteiro passa no filtro.
3. A tela então desenha **cada guia aprovado por completo** (`g.blocos.map`). Ela não guarda em que bloco ou passo a palavra apareceu, e o link do índice só leva ao início do guia (`href="#id"`).

Resultado: quem busca uma palavra recebe o guia inteiro e tem que procurar de novo dentro dele. E, como `includes` não tem ordem, não existe "mais relevante": os guias aparecem na ordem original. O comentário do código mostra que isso foi **proposital** ("a busca acha 'token' ou 'webhook' mesmo fora do título"), pensado para um guia longo, que é justamente o que o Luciano rejeitou.

**Conteúdo antigo (`cliente.ts`, `upp.ts`).** Não reaproveitar como está: segundo o Ruda, quase tudo descreve o que "não entra" (criar agente, limite de vagas, provedores).

## 6. Exemplos (só para mostrar o formato)

> **EXEMPLO. NÃO É CONTEÚDO OFICIAL.** Os passos usam só o que o documento do Ruda descreve; os nomes de botões e as frases são ilustrativos. O conteúdo real é **PENDENTE** e é escrito por último.

**Exemplo 1**

- **Título:** Como mudar o tom do agente?
- **Sinônimos:** jeito de falar, formal, próximo, técnico, estilo *(ilustrativo)*
- **Etapa:** Tom de fala · **Público:** cliente
- **Passos:**
  1. Abra o agente na lista "Meus agentes".
  2. Vá para a etapa "Tom de fala".
  3. Escolha um dos 6 estilos de tom.
  4. Veja o exemplo de resposta, que aparece sozinho.
  5. Use "Testar antes de publicar", ao lado, para conversar com o agente.
- **Ir para a etapa:** Tom de fala

**Exemplo 2**

- **Título:** Como adicionar um documento à base de conhecimento?
- **Sinônimos:** PDF, arquivo, enviar, material, conteúdo *(ilustrativo)*
- **Etapa:** Base de conhecimento · **Público:** cliente
- **Passos:**
  1. Abra o agente e vá para a etapa "Base de conhecimento".
  2. Veja a lista do que esse agente precisa.
  3. Envie o documento (a base lê PDF e imagem).
  4. Acompanhe a situação do item na lista.
- **Ir para a etapa:** Base de conhecimento

Observação sobre o exemplo 2: o Ruda diz que o que fazer **sem PDF** depende da decisão 4. O exemplo não cobre esse caso.

## 7. Pendências

- Conteúdo final do guia do cliente e da equipe Upp, escrito no fim. O escopo já está decidido (decisão 7: só guia escrito, com busca); falta o texto.
- P15: guia abre filtrado pela etapa atual? Guia da equipe repete as tarefas do cliente?
- Identificadores das etapas (vêm do registro de etapas do editor).
- Lista de sinônimos reais e textos de "nada encontrado" e "ver todas as tarefas".
- Quem revisa cada entrada: o plano diz que cada dono revisa o passo a passo da própria tarefa.

## 8. Formato de 21/12: guia do cliente fiel ao documento do Mateus

**Decisão do Ruda (21/12):** o conteúdo do guia do cliente é o "Guia funcional · Personalizador de Agentes" do Mateus (cópia em `docs/referencia/guia-funcional-cliente-2026-12-21.pdf`), passado para o painel **fiel ao documento**: mesma ordem, mesmo texto, mesmas capturas, tabelas e quadros. Os 2 exemplos da seção 6 saíram (o documento cobre tom de voz na tarefa 5 e envio de documento nas tarefas 8 e 9). **João: isso muda a regra da seção 1** (agora há blocos, subtítulos e quadros), por isso o aviso.

**Onde fica o texto:** o do cliente, em `painel/web/src/app/_guias/tarefas.ts`. O da equipe Upp, na API (`painel/api/src/modulos/guias/domain/guia-upp.ts`), no mesmo formato, e só sai para uma conta da Upp (`GET /upp-guide`). Não leve o texto da Upp para o painel: o que está lá qualquer pessoa baixa, mesmo sem entrar.

**Uma entrada = uma página do documento.** Campos (`painel/web/src/app/_guias/tipos.ts`):

| Campo | Regra |
|---|---|
| **Capítulo** | Opcional (o guia da Upp não tem). A linha acima do título ("Agentes de IA / Objetivo"). A tela mostra antes dela "Tarefa N", a ordem no guia. |
| **Título** | O título da página, como no documento. |
| **Sinônimos** | Palavras que o cliente usaria e que não estão no título. |
| **Blocos** | O conteúdo, na ordem da página: `subtitulo`, `texto`, `imagem` (captura + legenda), `passos` (1 a 6, com subtítulo), `tabela` (2 colunas), `destaque` (quadro verde, com texto ou passos) e `sumario` (a tabela "Quero... / Onde começar", com link para cada tarefa). |
| **Etapa** | Opcional. A etapa do editor da tarefa ("Etapa: X" na página e filtro do Guia rápido). Tarefas gerais (visão geral, lista de agentes, publicação, integração) não têm. |
| **Etapas relacionadas** | Opcional. Outras etapas em que a tarefa aparece no Guia rápido (ex.: "Identidade e Tom" aparece em Identidade e em Tom). |
| **Ir para a etapa** | Opcional. O botão "Ir para" no Guia rápido. |
| **Público** | `cliente` ou `upp`. As 26 tarefas da equipe Upp usam o mesmo formato: um bloco `passos` cada, sem capítulo e sem etapa. |

No texto, `**assim**` é negrito (o mesmo negrito do documento) e `[tarefa 3](criar-agente)` é link para outra tarefa.

**Adaptações do documento para a tela** (o resto é igual ao PDF):
1. "página N" virou link "tarefa N"; a coluna "Página" do sumário virou o link da própria linha.
2. Texto do sumário: "Clique em uma linha para abrir a página. Para voltar, use o link no rodapé." virou "Clique em uma tarefa para abrir. Para voltar, use **Voltar ao sumário** no fim de cada tarefa." Cada tarefa termina com "Voltar ao sumário", como o rodapé do PDF.
3. Tarefa 3, quadro "O seu editor tem menos etapas?": saiu "Em Atendimento geral, a próxima etapa pode ser Identidade." O modelo Atendimento geral está em rascunho desde a migração 0008 e o cliente não o vê.
4. Capa: o subtítulo virou a descrição da página Guias. Data, público e o link "Abrir Uppchannel" do rodapé ficaram de fora.
5. Trechos que não batiam com a tela, corrigidos em 22/12 (o João liberou em 21/12 e aprovou os textos em 21/12):
   - Tarefas 2, 9, 10 e 11: em tela larga o teste já vem aberto, e o botão diz "Ocultar teste".
   - Tarefa 6: o exemplo de horário falava da equipe, mas a tela é a do funcionamento da empresa. Entrou a linha "Horário da equipe".
   - Tarefa 7: "Trabalhar no CRM" virou o nome das quatro habilidades. Entrou o passo do horário da equipe.
   - Tarefa 9: "cartões" virou "cards"; entraram "Usar a revisão mais recente" e o card preenchido na etapa Produtos e serviços.
   - Tarefa 10: a faixa recomendada varia conforme o perfil.
   - Tarefa 11: entrou o passo da revisão e da nota, na janela de publicar.
   - Tarefa 12: a descrição da captura citava a janela Webhook; ela é da tela Integração.
6. Pedido do João de 22/12 (E8.1): entrou a tarefa 8, "Como definir o horário da equipe", que não existe no documento; as seguintes andaram um número (os números do item 5 são os de antes). Saiu a instrução de abrir "Habilidades" no menu lateral, e os textos do cartão, do histórico e do Uppchannel seguem as telas novas. "Webhook" e "token" só entre parênteses.

**Busca (mudou):**
- Ordem: 1º título, 2º sinônimos, 3º conteúdo (qualquer bloco). Dentro do mesmo nível, a ordem do guia (que já é a do fluxo).
- Leva ao trecho: destaca o passo, a linha da tabela, o parágrafo, a legenda ou o quadro em que o termo apareceu, e o índice aponta para ele (`#tarefa-<id>-b<bloco>` ou `-b<bloco>-i<item>`).
- Ignora acento, caixa e a marcação de negrito e link.

**Telas:** tabelas viram blocos (nome da coluna antes do texto) quando o espaço é estreito: celular e Guia rápido. Capturas ficam em `painel/web/src/app/_guias/imagens/` (dados de demonstração, nenhum dado de cliente) e entram no build por import, porque a imagem Docker do painel não copia `public/`.

**Conferência automática** (`conferirTarefas`, testada em `e2e/guia-busca.spec.ts`): id único, pelo menos um bloco, passos de 1 a 6, tabela com linhas, sumário e links que apontam para tarefas que existem, capturas que existem na pasta, etapas que existem no editor. O teste também confere que os "tarefa N" batem com a ordem e que não aparece "Atendimento geral" nem "UppChannel".

**Pendências:**
- Aprovação da Upp do texto do Mateus (as correções do item 5 acima já estão aprovadas).
- As 26 tarefas do guia da equipe Upp foram aprovadas pelo João em 21/12: nada pendente nos textos delas.
- Captura para trocar: `editor-acoes` (em tela larga, o botão agora diz "Ocultar teste"). Não há captura da etapa Horário da equipe nem da revisão antes de publicar.
- Quando uma tela mudar, a captura e o texto da tarefa precisam mudar junto (o teste não confere a imagem contra a tela).
- Guia da equipe Upp, UPP-11 a UPP-14 (21/12): escritas só com o que já está na `main`. **Pendente**, para quando cada tela entrar:
  - UPP-11 (consumo): não há tela com o consumo real por empresa ou por período; o guia cobre a estimativa por mensagem e o limite de leitura de imagens.
  - UPP-12 (auditoria): não há tela da auditoria geral (os registros ficam no banco); o guia cobre o histórico de acessos e o de versões.
  - UPP-13 (diagnóstico): não há tela do rastro de uma conversa nem da saúde do motor; o guia cobre a aba "Falhas".
  - UPP-14 (publicação e recuperação): o guia cobre a revisão por etapa, a comparação e a volta de versões. A checagem de conflito entre regras (DEV-364) está em `feat/checagem-de-conflito`, ainda fora da `main`. Atualizar o servidor e restaurar o banco continuam em `docs/operacao.md`.
