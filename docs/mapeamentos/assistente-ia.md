# Mapeamento: assistente de IA da personalização (E8.2)

17/12/2026 · Só mapeamento. Nada foi construído.

> **Situação (17/12/2026): o assistente de IA não entra na v2.** O Luciano respondeu a decisão 7: a v2 tem só o guia escrito, com busca (ver `docs/respostas-luciano-2026-12-17.md`, seção 5). Este arquivo fica **como registro**, para o caso de o assunto voltar. O texto abaixo é o mapeamento original, escrito antes da resposta; onde ele diz "PENDENTE (decisão 7)" ou "o Luciano precisa decidir", leia como "não se aplica à v2".

> **Atualização (22/12/2026):** o guia já existe e está no ar (12 tarefas do cliente e 26 da Upp). Onde o texto abaixo diz que ele ainda não existe, vale esta linha.

**Fontes:** documento do Ruda (`docs/referencia/Personalizador_de_agentes_v2_mapeamento_e_tasks.pdf`, E8.1, E8.2 e decisão 7), feedback do Luciano (`docs/referencia/feedback-consolidado-personalizador-upp.pdf`, pontos 12 e 15.7) e o motor antigo, lido sem alterar (`motor/motor/application/busca_base.py`, `consultar_base.py` e arquivos que eles usam). O que não está nessas fontes aparece como **PENDENTE**.

---

## 1. Escopo

O Luciano pediu avaliar "um fluxo conectado à IA que ajude o cliente a realizar a personalização" e que quem responde sobre o produto conheça o que o sistema já faz (feedback, ponto 12). O Ruda reduz isso a: um assistente que **tira dúvidas do cliente durante a personalização, usando o guia como fonte** (E8.2).

| Responde | Não responde |
|---|---|
| Dúvidas de uso do personalizador que o guia do cliente cobre (ex.: "como mudar o tom", "como adicionar um documento", os dois exemplos do E8.1). | Qualquer coisa que o guia não diga. Nesse caso diz que não encontrou. |
| Indica em que etapa do fluxo fazer a tarefa. | Funções que o produto não tem, inclusive as que "não entram" na v2 (criar agente do zero, escolher provedor e modelo, formatação, etc.). |
| | Dúvidas sobre a Área da Upp (guia da equipe é separado, P15). |

**PENDENTE (decisão 7):**
- **Preencher configurações a partir do que o cliente conta.** O feedback diz "possivelmente preenchendo as configurações" e que a viabilidade precisa ser mapeada. Este mapeamento cobre **só responder dúvidas**. Preencher exige o assistente **escrever** na configuração do agente: é outro escopo, com outro risco, e não está mapeado aqui.
- Se o assistente atende só o cliente ou também a equipe Upp.
- Se abre já filtrado pela etapa em que o cliente está (relacionado à P15).

## 2. Fonte: só o guia do cliente

- A única fonte é o guia do cliente (E8.1). Nada de documentação externa, conhecimento geral do modelo ou texto escrito à mão dentro do assistente.
- **O guia ainda não existe.** O conteúdo final é escrito por último, quando as telas estiverem estáveis (plano, item 21). O guia atual não serve: o próprio Ruda diz que quase todo o conteúdo antigo descreve o que "não entra". Alimentar o assistente com ele reproduziria o problema do ponto 12.
- Consequência: o assistente só pode ser **testado** depois do guia final. Até lá, só o desenho vale.
- **PENDENTE (decisão 7):** as "fontes oficiais" que o Luciano quer. O Ruda fala só do guia; o feedback (15.7) fala em "fontes oficiais", no plural. Confirmar se há outra além do guia.

## 3. Como evitar que invente funções (ponto 12)

O ponto 12 pede responder "com base nas capacidades reais, sem inventar funções". Proposta, tudo já provado no motor antigo para a base de conhecimento:

1. **Só os trechos do guia.** O pedido ao modelo leva apenas os trechos achados, e o texto do sistema manda usar **somente** esses trechos e **não** usar conhecimento próprio nem completar lacunas (`SISTEMA_RESPOSTA_BASE`, em `domain/resposta_base.py`).
2. **Sem trecho, sem chamada ao modelo.** Se nenhum trecho passa do corte de semelhança, o motor antigo devolve um texto fixo ("Não encontrei nada sobre isso nesta base.") e **nem chama** o modelo. Se o modelo achar que os trechos não bastam, a frase dele é trocada pelo mesmo texto fixo. Para o assistente, o texto fixo é **PENDENTE** (a Upp escreve; não invento).
3. **Texto do sistema fechado.** No antigo, ele não é editável pelo cliente nem vem da requisição.
4. **Guia como único lugar da verdade.** Toda mudança de tela entra no guia (o plano já pede que cada dono revise o passo a passo da própria tarefa). Guia desatualizado gera resposta desatualizada: é o risco principal, não o modelo.
5. **Fora do guia, sair do assistente.** Pergunta sem resposta no guia: texto fixo e caminho humano. **PENDENTE:** qual caminho (contato da equipe Upp?).
6. **Medir antes de liberar.** Montar uma lista de perguntas de teste com a resposta esperada **tirada do guia final**, incluindo perguntas sobre funções que não existem (ex.: "como crio um agente novo?"), e exigir o texto fixo nelas. As perguntas e os critérios de aprovação são **PENDENTES**.

Limite honesto: o motor antigo diz que os marcadores de dado externo **reduzem** o risco de injeção indireta, mas **não o eliminam**. Como a fonte aqui é escrita pela Upp, o risco é menor que com PDF de cliente, mas existe se o guia aceitar texto de terceiros.

## 4. O que reaproveitar do motor antigo (somente leitura)

### 4.1 Busca (`busca_base.py`, `buscar_na_base`)

- Regra única de "quais trechos o modelo vê": gera o vetor da pergunta, busca os trechos mais próximos **por empresa** (`tenant_id` em toda consulta), separa **usados** (acima do corte do modelo de embedding, no máximo 4) de **descartados**, e dá a faixa alta/média/baixa.
- Aproveitável quase inteira. O que muda: o "tenant" é a Upp (o guia é um só, igual para todas as empresas), então a separação por empresa deixa de importar. **PENDENTE:** definir como o guia é guardado (uma base própria da Upp ou arquivo no repositório). Não decidi isso.
- Atenção: os limites de semelhança das faixas são marcados no código como **"PROVISÓRIOS: calibrar com um modelo real"**. Precisam de calibração com o guia final.

### 4.2 Consulta (`consultar_base.py`, `ConsultarBase`)

Uma pergunta, os trechos usados e descartados, e uma resposta. Sem agente, sem memória e sem ferramentas: é o formato certo para um assistente de dúvidas. Já tem:
- **Prazo** (a thread desiste no tempo limite) e **nunca levanta erro**: toda falha vira `status = "falha"` com código curto.
- **Log sem texto**: só ids, contagens e status. Pergunta, resposta, trecho e chave nunca vão para o log. Manter.
- **Resposta cortada** em 800 caracteres, em texto simples, sem Markdown.
- Devolve **consumo** (tokens de entrada e saída, chamadas ao modelo, duração), base do controle de custo.

### 4.3 Modo demonstração

Com `MOTOR_MODO=demonstracao`:
- O embedding é local (`embedding_demo`), a resposta é o **início do trecho mais semelhante** com o prefixo "[Demonstração]" (até 400 caracteres), **sem rede, sem modelo e com consumo zero**. Nenhuma chave é exigida.
- Serve para **construir e testar o fluxo e a tela do assistente sem nenhuma chamada paga**, e para a pessoa não técnica testar (E7.5) sem custo.
- Limite: ele **não responde** de verdade, só devolve um trecho. Não mede qualidade de resposta; isso só se mede com modelo real.

### 4.4 O que **não** serve

- Ferramenta `consultar_base` do agente e `executar_agente.py`: são do agente de atendimento (memória, ações, transferência). O assistente não precisa.
- Provedores com a chave da própria empresa: está em "fora do escopo da v2". A chave do assistente seria da Upp. **PENDENTE:** de onde vem.

## 5. Custo estimado por pergunta e riscos

**Valor em reais ou dólares por pergunta: PENDENTE.** Nenhuma fonte traz preço, e o modelo do assistente não foi escolhido (decisão 3 trata dos modelos dos agentes, não deste). Não estimo número sem fonte. O que dá para afirmar, pelo código antigo, é a **forma** do custo:

| Parte | Chamadas por pergunta | Limite no código antigo |
|---|---|---|
| Embedding da pergunta | 1 (o modelo antigo usa `text-embedding-3-small` da OpenAI) | Pergunta curta |
| Resposta | **0** se nenhum trecho passa do corte; **1** caso contrário | Trechos: até 4, 2.000 caracteres cada e 8.000 no total. Resposta: 800 caracteres. |
| Demonstração | 0 e 0 | Consumo zero |

- O custo por pergunta é **pequeno e limitado** por esses tetos; perguntas sem resposta no guia custam menos.
- **PENDENTE para fechar o número:** modelo de resposta, preço por entrada e saída, tamanho médio dos trechos do guia final, perguntas por cliente por mês, quem paga (Upp ou repassado). O motor antigo devolve o consumo real por consulta; com o guia final e uma amostra pequena dá para medir em vez de estimar.
- O antigo tinha tela de preços, consumo e teto de tokens, que o Ruda manda tirar do cliente. Se o assistente precisar de teto de gasto, fica no back, sem tela. **PENDENTE:** o teto.

**Riscos**

| Risco | Efeito | Mitigação |
|---|---|---|
| Guia desatualizado ou incompleto | Resposta errada com cara de oficial. | Seção 3, itens 4 e 6. |
| Responder sobre função que não existe | Cliente espera algo que o produto não faz (o ponto 12). | Seção 3. |
| Assistente que escreve na configuração | Muda o agente sem o cliente entender. | Fora deste escopo. Só mapear se o Luciano pedir. |
| Calibração do corte de semelhança | Trecho certo descartado ou trecho errado usado. | Calibrar com o guia final. |
| Custo sem teto | Gasto cresce com o uso. | Teto no back. Valor PENDENTE. |
| Dado pessoal do cliente na pergunta | Vai ao provedor do modelo. | **PENDENTE:** regra de privacidade, se a Upp tiver. Manter o log sem texto. |
| Resposta ruim sem ninguém ver | Nunca se descobre. | **PENDENTE:** como o cliente avisa que a resposta não ajudou. |

## 6. O que o Luciano precisa decidir (decisão 7)

1. **Escopo.** O assistente só responde dúvidas a partir do guia, ou também preenche a configuração? (Este mapeamento só cobre o primeiro.)
2. **Fontes oficiais.** Só o guia do cliente (E8.1) ou há mais alguma?
3. **Público.** Só o cliente ou também a equipe Upp, com o guia separado?
4. **Vale construir agora?** O Ruda recomenda não construir na v2 sem a decisão. Se sim: depois do guia final.
5. **Quando não souber.** Qual é o texto e o caminho (contato) que o assistente dá quando o guia não responde.
6. **Custo.** Quem paga e qual o teto. Depende de modelo e preço, ainda **PENDENTES**.

Sem a decisão 7, o que **não bloqueia** e pode seguir: o formato do guia por tarefa e a busca (E8.1, plano item 12).
