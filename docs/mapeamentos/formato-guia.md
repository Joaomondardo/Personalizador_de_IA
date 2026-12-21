# Formato do guia por tarefa (E8.1)

17/12/2026 · Só formato. **A decisão 7 já foi respondida pelo Luciano (17/12): a v2 tem só o guia escrito, com busca.** O assistente de IA não entra. O conteúdo oficial do guia **não está escrito aqui** e continua **PENDENTE**: o plano manda escrevê-lo por último, com as telas estáveis.

**Fontes:** documento do Ruda (E8.1, "Esqueleto da v2", decisão 7), feedback do Luciano (ponto 12), painel de referência (`docs/referencia/painel_configuracao_ia_uppchannel.html`) e o código antigo, só lido (`painel/web/src/app/_guias/tipos.ts` e `painel/web/src/app/_componentes/Guias.tsx`). O Ruda e o plano citam esses arquivos como `WEB/_guias/` e `WEB/_componentes/`; no repositório antigo ficam dentro de `src/app/`.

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

Sem blocos de aviso, subtítulos nem listas soltas: o formato antigo permitia isso e foi o que inchou o guia.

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
