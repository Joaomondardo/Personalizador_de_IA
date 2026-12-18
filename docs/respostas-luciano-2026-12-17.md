# Respostas do Luciano: 17/12/2026

Registro das respostas (duas rodadas no mesmo dia), por task, para a outra máquina incorporar ao `docs/plano-v2-joao.md` e ao `docs/perguntas-prioritarias.md`. Este arquivo **não** altera nenhum dos dois.

O que está entre aspas ou marcado "Luciano" é resposta dele. O que está marcado **Mapeamento** vem da leitura do projeto antigo (`$HOME\uppia-antigo`, somente leitura, `main`, commit f25a563). O que nenhuma das duas fontes responde está como **PENDENTE**.

Caminhos abreviados: `API` = `painel/api/src`, `WEB` = `painel/web/src/app`, `MOTOR` = `motor/motor`, tudo dentro do projeto antigo.

---

## 1. Horários (P7, decisão 2) → E4.6 e E4.7

### O que o Luciano respondeu

- O agente **sempre atende**, 24 horas, 7 dias por semana. Não existe "agente fora do ar".
- O horário cadastrado é o **horário de atendimento da equipe humana** e serve para o agente **informar o cliente**.
- **Formato:** horário **por dia**, com **mais de uma faixa** no mesmo dia (modelo: `EtapaHorarios`, commit 5d5ef71). **Feriados ficam fora da v2.**
- O horário da equipe é **obrigatório para publicar**.
- **Fora do horário da equipe** o agente responde normalmente. Quando **encaminhar** o cliente para uma equipe, avisa que o atendimento humano só acontece no horário. Quando o cliente **perguntar** sobre horário, informa também.
- A "mensagem fora do expediente" é uma **orientação para o agente**, não um texto fixo. Ele a usa como base e **nunca repete a mesma resposta na mesma conversa**. Em outros assuntos, não volta a falar do horário.
- **Isso substitui a resposta provisória da T5.** O encaminhamento acontece, com o aviso. (Também resolve a divergência com o painel de referência: nem a opção (a) nem a (b) da P7; vale a descrita acima.)
- **Agentes antigos sem horário:** continuam atendendo e só não têm o aviso até o horário ser cadastrado.

**Segunda rodada (17/12):**

- **Fuso:** sempre **horário de Brasília**. O `FUSO_FIXO` do antigo (`America/Sao_Paulo`, `prompt-compiler.ts:120-121`) continua.
- O horário vale **igual para todos os departamentos**. Deixa de ser interpretação: não há mapa por departamento para o horário.
- **O horário mora no agente.** Entra na **versão publicada**; mudar o horário **exige publicar**.
- O campo antigo **"Horário de atendimento da equipe"** (texto livre, nos dados da empresa) **sai** quando entrar o horário estruturado.
- **Aviso na transferência:** o sistema passa a **exigir a despedida** quando a transferência acontece **fora do horário da equipe**.

### Efeito nas tasks

- **E4.6 (tela) e E4.7 (motor):** saem da condição "resposta provisória". A obrigatoriedade do horário da equipe para publicar **deixa de estar bloqueada**, e vale para todos os departamentos (a decisão 2 não muda isso).
- **Horário no agente:** é um campo novo da configuração do agente (rascunho, versão, hash, diferença do histórico E6.2 e revisão final da E5). Como entra na versão, **alterar exige publicar**; ao contrário dos dados da empresa, que o motor troca a cada execução.
- O motor **não** corta nem bloqueia o atendimento. Só o texto das instruções muda.
- Na regra antiga (`dentroDoHorario`, 5d5ef71), faixas vazias deixavam o agente "sempre fora". Isso **não se repete**: sem horário, não há aviso e o agente atende.
- O modelo de tela e de dados é o `EtapaHorarios` do 5d5ef71 (fuso, faixas por dia, várias faixas por dia, opção "Sem atendimento").

### Mapeamento no projeto antigo: o aviso cabe só nas instruções e no bloco de informações atuais?

**Sim, cabe, sem mexer no webhook.** Dois pontos já existem hoje e mostram o caminho:

| O quê | Onde | Observação |
|---|---|---|
| Instrução fixa do sistema que acompanha o horário: `INSTRUCAO_HORARIO_ATENDIMENTO` | `API/modulos/agentes/domain/services/prompt-compiler.ts:72-77` | Vai **fora** do bloco delimitado e só aparece quando há horário. O texto atual manda **NÃO transferir** fora do horário, o **contrário** do que o Luciano decidiu. **Precisa ser reescrito.** O comentário do código diz que mudar o texto muda o comportamento de todos os agentes publicados com marcador. |
| Linha "Horário de atendimento da equipe: …" no bloco "Dados da empresa" | `prompt-compiler.ts:499-516` (a linha em `:510`, a instrução anexada em `:515`) | Hoje vem de um texto livre da empresa (`horarioAtendimento`, `:184-185`). |
| Bloco "INFORMAÇÕES ATUAIS" (dados da empresa e data e hora) | `prompt-compiler.ts:609-616` (marcadores em `:56` e `:64`) | O prompt compilado é estático; o motor troca os marcadores a cada execução. |
| Troca dos marcadores no motor | `MOTOR/application/executar_agente.py:323-324`; `MOTOR/domain/dados_empresa.py:13,36`; `MOTOR/domain/datas.py:32-57` | A data, a hora e o dia da semana chegam ao modelo, então ele consegue comparar com o horário. |
| Fuso | `prompt-compiler.ts:120-121` e `:453` | Hoje fixo em `America/Sao_Paulo`. |
| Webhook | `API/modulos/atendimento/domain/atendimento.ts:68` e `…/processar-mensagem.use-case.ts:283` | `fora_horario` existe só como **categoria e rótulo**. Em todo o `painel/api/src` essa palavra só aparece nesses dois lugares fora dos testes, ou seja, nada emite essa categoria nem corta o atendimento. **Não há o que mudar no webhook.** |

O que **muda** para a v2 (não é decisão do Luciano, é consequência):
1. **Reescrever `INSTRUCAO_HORARIO_ATENDIMENTO`** com as regras do Luciano: atende sempre; avisa ao encaminhar; informa quando perguntarem; usa a "mensagem fora do expediente" como base; não repete na mesma conversa; não volta ao assunto.
2. **A fonte do horário sai do texto livre da empresa** e passa a ser o horário estruturado (dias e faixas) e a mensagem. Esse conteúdo entra no mesmo bloco, escrito em texto para o modelo.
3. O que o cliente escreve (a mensagem fora do expediente) entra **entre delimitadores como dado, nunca como ordem** (`prompt-compiler.ts:46`). Por isso a instrução fixa do sistema precisa dizer ao agente para usar esse texto como base. Só assim "orientação" funciona.
4. **Limite conhecido:** o comentário do código diz "não há trava de sistema: depende de o modelo obedecer". "Nunca repetir na mesma conversa" e "não voltar ao assunto" valem **só por instrução**. Confirmar na conversa de teste (E5).

### Mapeamento: a ação de transferência tem mensagem própria?

**Sim, tem, mas quem escreve é o agente, não o sistema.** A ação tem o parâmetro **`despedida`**: "mensagem curta de despedida ao contato, até 300 caracteres. Enviada antes da transferência".

- Definição: `MOTOR/application/ferramentas.py:580-582` (transferência genérica) e `:625-631` (por equipe e por atendente). Limite: `LIMITE_DESPEDIDA = 300` em `:89`; recusa acima disso em `:90` e `:603-604`. O compilador repete o limite em `prompt-compiler.ts:149-150`.
- A despedida é **opcional** (`:605-606`: só vai se não estiver vazia).
- A descrição da ferramenta manda o modelo escrever "uma despedida curta" e, se der certo, **"não escreva mais nada depois"** (`ferramentas.py:152-160`).

Consequência: o aviso "o atendimento humano só acontece no horário" **precisa ir dentro da despedida**, porque nada sai depois da transferência. A instrução reescrita (item 1 acima) tem de dizer isso. O sistema não garante: depende do agente. Não existe mensagem fixa de transferência no motor.
**Decidido na segunda rodada:** fora do horário da equipe a despedida passa a ser **obrigatória**. Como fazer está na seção seguinte.

### Como exigir a despedida fora do horário (mapeamento, sem implementar)

**Padrão a seguir.** `DETALHE_DESPEDIDA_LONGA` (`MOTOR/application/ferramentas.py:90`) é conferido **antes** de chamar o gateway, nas três entradas de transferência: `_transferir_atendimento` (`:603-604`), `_transferir_atendimento_antigo` (`:613`, versões publicadas antes de 14/12/2026) e `_transferir_para` (`:652`, usada por equipe e atendente). Ele devolve `_recusa_local(...)` (`:576-578`): o gateway **não é chamado**, **nenhuma ação é registrada** e **a tentativa não é gasta**, ou seja, o agente pode chamar de novo corrigido (`:103-104`). O texto da recusa fala com o modelo ("Escreva uma despedida mais curta") e vem com `AVISO_ACAO_NAO_REALIZADA` (`:65-68`), que impede o agente de dizer ao cliente que transferiu.

**Como ficaria** (proposta, nada implementado):
1. Uma constante nova ao lado de `:90`, no mesmo estilo. **PENDENTE:** o texto, que é do mesmo tipo do `DETALHE_DESPEDIDA_LONGA` (instrução ao modelo, não ao cliente). Deve dizer que a transferência está fora do horário da equipe e pedir uma despedida que avise que o atendimento humano só acontece no horário.
2. Nas três entradas, **depois** da conferência do tamanho e **antes** de `_acao_pelo_gateway`: se a despedida está vazia **e** o momento está fora do horário, `return self._recusa_local(<constante nova>)`. Com a despedida preenchida, segue como hoje.
3. O motor **só confere que há despedida**, não que ela fale do horário. Não há como verificar o conteúdo; a instrução reescrita (seção anterior) é quem pede o aviso. **PENDENTE:** se isso basta para o Luciano.

**De onde o motor saberia que está fora do horário.** Hoje, **de lugar nenhum**: o motor só conhece o fuso e a hora.
- A ferramenta já tem a hora e o fuso: `self._agora()` (`:343`), `self._manifesto.fuso` (`MOTOR/domain/tipos.py:137`) e, na conversa de teste, `self._entrada.agora` quando `modo == MODO_TESTE` (`ferramentas.py:926-927`, a ferramenta de data usa exatamente isso com `descrever_momento` de `MOTOR/domain/datas.py:19-29`). O horário simulado do teste (C8 da E5) já tem caminho.
- **Falta o horário.** O caminho natural é o **manifesto**, gravado pelo painel no snapshot da versão publicada (`API/modulos/agentes/domain/services/prompt-compiler.ts:436-470`; lido pelo motor em `MOTOR/domain/tipos.py:124-260`). Como o horário passa a morar no agente e entra na versão, ele vai junto no manifesto, **como campo opcional** (o manifesto já faz isso: "só quando…" em `prompt-compiler.ts:454-459`, e `tipos.py` usa valor padrão quando o campo falta).
- **Sem o campo no manifesto, o motor não recusa nada.** Isso casa com a resposta do Luciano: agente antigo ou sem horário cadastrado atende, sem aviso e sem exigência.
- **O motor não lê o horário da empresa** (`tenants.horario_atendimento`): ele é um texto livre, que o motor não entende.
- Isso muda o **contrato painel e motor** (`contrato/README.md:131` e `contrato/manifesto-exemplo.json:27` mostram o manifesto). **PENDENTE:** se o campo novo sobe `versao_contrato` (hoje `1`, `prompt-compiler.ts:439`) ou entra como opcional sem subir. Decisão da fundação.
- A conferência "dentro ou fora" (por dia da semana, várias faixas por dia, fuso de Brasília) é uma função nova, do estilo do `dentroDoHorario` do 5d5ef71. Regra de borda do antigo: a faixa vale como [início, fim). **PENDENTE:** confirmar. Sem faixas no dia, é **fora**; sem horário nenhum no agente, **sem aviso** (decisão do Luciano).

**Riscos**
- **Recusa sem limite.** A recusa local não conta nas correções (`MAX_CORRECOES_POR_ACAO = 3`, `:107`: o contador só sobe em recusa do gateway, `:548-550`). Se o agente insistir em não escrever despedida, a transferência não acontece e a execução só termina pelos limites gerais (tempo e teto). Vale **contar** essa recusa também. **PENDENTE:** decisão de quem implementar.
- **Cliente sem transferência.** Fora do horário, o cliente pode não ser transferido por falha do agente. Hoje o `DETALHE_ACAO_JA_TENTADA` (`:105`) fecha o assunto em silêncio; aqui o aviso ao cliente seria "ainda não foi possível". **PENDENTE:** o Luciano aceita esse comportamento?
- **Concluir atendimento** também aceita despedida (`ACOES_QUE_ENCERRAM`, `:509`). A resposta vale **só para transferência**; concluir **não** entra.

### Migração: o campo antigo "Horário de atendimento da equipe" (mapeamento)

O campo sai quando entrar o horário estruturado. O que existe hoje no antigo e o que precisa migrar ou avisar:

**Onde o campo existe**
- Banco: `tenants.horario_atendimento`, texto, padrão vazio, migração `0038_horario_atendimento` (`painel/api/prisma/migrations/0038_horario_atendimento/migration.sql:3`; `schema.prisma:76`).
- API: módulo `empresas/` (`domain/empresa.ts:14`, `domain/repositories/empresa-repositorio.ts:24`, `domain/services/regras-empresa.ts:7,9`, `presentation/schemas/empresas.schema.ts:37`, `serializadores.ts:17,34`, repositório `:29`). Rotas `GET` e `PATCH /tenants/:id/dados` e `/tenants/atual/dados` (`docs/features/acesso-e-empresas.md:55-60`). O limite é 1.000 caracteres.
- Prompt: `prompt-compiler.ts:185,501,510` e `API/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts:17`. A instrução `INSTRUCAO_HORARIO_ATENDIMENTO` só aparece quando o campo está preenchido (`:515`).
- Tela: `WEB/_componentes/FormularioDadosEmpresa.tsx:15,35,182-183` (campo opcional "Horário de atendimento da equipe"), `WEB/_api/empresas.ts:11,34,46,49` e `WEB/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx:15`.
- Dados iniciais: `painel/api/scripts/lib/seed-dados.mjs:27` e `painel/api/scripts/seed.mjs:38-40`.
- Teste de aceite: `scripts/aceite/empresas.test.mjs:156-166`.
- Documentação: `docs/architecture.md:52`, `docs/features/acesso-e-empresas.md:55-60,80`, `docs/operacao.md:122`.

**O que precisa migrar ou avisar**
1. **Quem usa o texto hoje.** Toda empresa com `horario_atendimento` preenchido tem o agente publicado com a instrução de horário (e o bloco com o texto) ativa. Quando o campo sair, essa instrução **some** para esses agentes, que passam a ser "agente sem horário": atendem sem aviso. Isso casa com a resposta do Luciano, mas é **perda silenciosa** de comportamento. **PENDENTE:** o Luciano ou a Upp querem avisar essas empresas?
2. **Levantar a lista** de empresas com o campo preenchido (consulta ao banco, que **não** foi feita aqui, sem acesso). O seed de exemplo tem "Segunda a sexta, das 8h às 18h" (`seed-dados.mjs:27`). Isso é dado de exemplo.
3. **Conversão automática de texto livre para faixas por dia: não recomendada.** O texto é livre (até 1.000 caracteres) e pode dizer "Seg a sex 8h às 18h, sáb até meio-dia, exceto feriados". Converter errado põe um horário falso no agente. **PENDENTE:** o que fazer com o texto antigo (opções: ignorar; mostrar o texto antigo ao lado da tela nova para a pessoa copiar; ou migrar à mão pela Upp). O Luciano não disse.
4. **O texto antigo não pode simplesmente ficar escondido** na coluna: o agente publicado com o marcador de dados da empresa (`MARCADOR_DADOS_EMPRESA`) continua lendo a empresa a cada execução (`executar_agente.py:323-324`). Versões já publicadas **antes** da v2 continuam trazendo a instrução fixa antiga. Se a coluna for esvaziada ou removida, elas passam a atender sem aviso; se ficar, continuam mandando **não transferir** (texto antigo, `:72-77`), o **contrário** da decisão. **PENDENTE:** decidir o destino das versões já publicadas.
5. **Cliente e Upp editam esse campo hoje** (`CAMPOS_DADOS_CLIENTE` inclui `horarioAtendimento`, `regras-empresa.ts:9`). A remoção tira o campo do cliente e da Upp. O horário novo é editado por quem edita o agente (o cliente, na etapa Horários).
6. **Remoção da coluna.** O plano de migrações do time (`docs/migracoes.md`) decide como remover; não tratei aqui. **PENDENTE:** a coluna sai de vez ou fica ignorada por um tempo.
7. **API e testes.** Rotas, esquema de validação, serializadores, seed, teste de aceite e documentação listados acima precisam sair juntos.

### Em aberto (o Luciano não respondeu)

- **O horário da equipe na empresa continua?** Respondido: **sai** (ver acima). Fica só o que fazer com os dados antigos (migração, itens 1 a 7).
- **Texto padrão** da mensagem fora do expediente: **PENDENTE** (a Upp escreve).
- **Texto da recusa** da despedida fora do horário: **PENDENTE** (ver "Como exigir a despedida").
- **Contrato painel e motor:** o horário no manifesto sobe a versão do contrato? **PENDENTE** (fundação).

---

## 2. Tom → E2.1 e E2.2

### O que o Luciano respondeu

- **Valem os 6 estilos do sistema antigo.** (Resolve a P1: o painel de referência mostra só 3; ficam os 6.)
- **A Upp aprova os textos.** Podemos propor um rascunho, marcado **"RASCUNHO PARA APROVAÇÃO DA UPP"**.

### Os 6 estilos (Mapeamento)

Arquivo: `WEB/(app)/agentes/[id]/_editor/vocabulario.ts`. Lista em `:283` (`TONS`), rótulos em `:284-291` (`ROTULO_TOM`), descrições em `:292-299` (`DESCRICAO_TOM`).

| # | Chave | Rótulo | Descrição no antigo |
|---|---|---|---|
| 1 | `profissional` | Profissional e Acolhedor | Educado e seguro, com atenção e cuidado com quem está falando. |
| 2 | `proximo` | Natural e Próximo | Simpático e natural, como uma conversa do dia a dia. |
| 3 | `formal` | Formal e Objetivo | Educado, sem gírias e direto ao ponto. |
| 4 | `consultivo` | Consultivo e Persuasivo | Pergunta para entender a necessidade, orienta e mostra os benefícios, sem pressionar. |
| 5 | `tecnico` | Técnico e Didático | Preciso, com os termos do assunto, explicando passo a passo. |
| 6 | `descontraido` | Descontraído e Humanizado | Leve, informal e caloroso, como uma pessoa conversando. |

A mesma lista aparece em outros dois lugares do antigo: `API/modulos/agentes/domain/services/prompt-compiler.ts:123-130` (o texto de cada tom que vai para o modelo) e `API/modulos/perfis/domain/campos.ts:29` (`PRESETS_TOM`). O plano já pede unificar em uma lista só. O tom padrão do antigo é `proximo` (`config-padrao.ts:11`, segundo o plano; não reconferi).

Esses textos do antigo **não são os aprovados pela Upp**. Servem só de ponto de partida para o rascunho.

### Efeito nas tasks

- **E2.1:** a pergunta P1 está respondida (6 estilos).
- **E2.2:** o mecanismo continua livre; os **textos** (exemplo, saudação, encerramento) seguem como rascunho para aprovação da Upp. O rascunho **não** foi escrito aqui.
- **PENDENTE:** P2 (a tela ainda tem "Formato das respostas" e "Notas de tom"? Ficam?). O Luciano não respondeu.
- Se a saudação e o encerramento forem sugeridos por tom, vale o que está na seção 3.

---

## 3. Saudação e encerramento (E4.3, P3) → E4.2 e E4.3

### O que o Luciano respondeu

- É **orientação para o agente**, que usa o texto **como base**. **Não é mensagem fixa.**

### Efeito nas tasks

- **E4.3:** fica na forma do documento do Ruda: o motor recebe os textos nas instruções. **O webhook não muda** e o sistema não envia mensagem própria. Isso fecha a P3.
- O texto do cliente entra como dado delimitado (ver seção 1, item 3): a instrução fixa deve dizer ao agente para usá-lo como base.
- A mesma observação sobre "limite do modelo obedecer" vale: não há como garantir que a saudação saia sempre igual. É o esperado, pois a resposta é orientação.
- **Ainda em aberto, sem resposta do Luciano:** a saudação vale só na primeira mensagem? O encerramento vale só quando o agente conclui o atendimento? (partes da P3). **PENDENTE.**
- P4, P5 e P6 já têm resposta registrada em `docs/perguntas-prioritarias.md`, dada pelo time; **não** foram respondidas pelo Luciano.

---

## 4. Publicação (P14) → E5.1, E6.1 e E6.2

### O que o Luciano respondeu

- **Pode publicar sem testar**, com um **aviso recomendando testar antes**.
- Vale também para a **versão restaurada** (E6).
- **O dono da E5 precisa ser avisado.**

### Efeito nas tasks

- **E6.2:** a dúvida "a exigência de teste depois de restaurar depende de P14" está resolvida: **não há exigência**, só o aviso. O comentário de `API/modulos/agentes/application/use-cases/restaurar-versao.use-case.ts` ("o teste volta a ser exigido") continua **contradizendo** isso e deve ser corrigido por quem mexer lá (o plano registra a contradição).
- **E5.1 (outro dono):** o aviso recomendando testar é da E5. **Precisa avisar o dono da E5.** Isso é um recado para o time; este arquivo não o envia.
- **Divergência com o painel de referência:** o painel do William diz que a versão restaurada "precisa ser testada e publicada". A resposta do Luciano manda o contrário; **vale a do Luciano**.
- **PENDENTE:** o texto do aviso e onde ele aparece (a E5 decide; sugestão: no botão de publicar e ao restaurar).

---

## 5. Guia (decisão 7) → E8.1 e E8.2

### O que o Luciano respondeu

- **Só o guia escrito, com busca.**
- **O assistente de IA (E8.2) não entra na v2.** O mapeamento fica no branch `docs/joao-mapeamento-assistente` como registro.

### Efeito nas tasks

- **E8.2:** **encerrada como registro.** O mapeamento está em `docs/mapeamentos/assistente-ia.md`, **apenas** no branch `docs/joao-mapeamento-assistente` (commit b5f0e79). Não está no branch atual nem na `main`.
- **E8.1:** o escopo fica decidido: guia por tarefa, com busca, sem IA. O formato está em `docs/mapeamentos/formato-guia.md`, no branch `docs/joao-formato-guia` (commit 23e4f26). Esse arquivo ainda cita a decisão 7 como aberta e o assistente como assunto à parte; precisa de ajuste de redação quando for incorporado. O conteúdo da busca por texto (sem IA) não muda.
- **Ainda PENDENTE:** o **conteúdo** final do guia. Ele continua sendo escrito por último, com as telas estáveis. Também P15 (o guia abre já filtrado pela etapa atual? o da equipe Upp repete as tarefas do cliente?).

---

## 6. Minhas tasks: livres e bloqueadas depois destas respostas

Entregáveis E2, E4, E6 e E8, conforme `docs/plano-v2-joao.md`.

### Livres

| Task | Situação |
|---|---|
| **E2.1** Tela de tom | Livre. P1 respondida (6 estilos). Só P2 (Formato e Notas de tom) em aberto. |
| **E2.2** Sugestões a partir do tom | Livre para o mecanismo, só por tom. Textos como rascunho "RASCUNHO PARA APROVAÇÃO DA UPP". Separar por departamento depende da E1.1. |
| **E4.2** Identidade | Livre depois da E2.2. |
| **E4.3** Saudação e encerramento | Livre: orientação ao agente, sem mensagem fixa e sem mexer no webhook. |
| **E4.6** Horários (tela) | **Passa a livre**, inclusive a obrigatoriedade para publicar, igual para todos os departamentos. Por dia, várias faixas, sem feriados, fuso de Brasília, horário no agente (mudar exige publicar). Pendente: texto padrão da mensagem fora do expediente. |
| **E4.7** Horários no motor | **Livre**, sem webhook. Reescrever `INSTRUCAO_HORARIO_ATENDIMENTO`, trocar a fonte do horário (do texto da empresa para o horário do agente na versão) e exigir a despedida na transferência fora do horário. Depende do contrato C8 da E5 (horário simulado) e de acrescentar o horário ao manifesto (contrato painel e motor). |
| **E4.10** Pesquisa de satisfação (mecanismo) | Livre. O texto da explicação vem da Upp (P11). |
| **E4.11** Dados cadastrais (3 campos) | Livre. Retirar "Produtos e serviços" espera a E3 (T8). **Também sai o campo "Horário de atendimento da equipe"** do formulário da empresa, junto com a entrada do horário estruturado (ver migração na seção 1). |
| **E4.12** Dados cadastrais (sem CNPJA) | Livre sem CNPJA. Também retira `horarioAtendimento` do módulo `empresas/` quando entrar o horário no agente. |
| **E4.13** Pesquisa desligada por padrão | Livre. |
| **E6.1** e **E6.2** (estrutura) | Livres: estrutura e diferença por parte. **Passa a valer sem exigir teste** ao restaurar (só aviso). |
| **E8.1** Guia (formato e busca) | Livre. Escopo decidido (só guia escrito, com busca). |

### Bloqueadas

| Task | Motivo |
|---|---|
| **E4.1** "Quem é o agente" | Depende do contrato da E1.1 e da decisão 1 (lista de agentes e departamentos). Nome da etapa em aberto (P17). |
| **E4.4** Respostas padrão | Decisão 9 (quais regras e ações o cliente pode adicionar). |
| **E4.5** Validação de regras conflitantes | Decisão 9 (como detectar conflito). |
| **E4.8** Habilidades com sim ou não | Depende do contrato da E1.1. Qual dos dois lugares fica (P10). |
| **E4.9** Habilidade preenche o comportamento | Depende da E1.1 e da décima decisão (habilidades de escrita no UppChannel, sem validação com token real). |
| **E4.11** (retirar produtos e serviços da empresa) | Espera a E3 ter o lugar novo (T8, C6). |
| **Retirada do campo antigo de horário** (E4.11, E4.12) | Só depois de o horário estruturado estar publicável no agente. Destino dos dados e das versões já publicadas: **PENDENTE** (ver migração na seção 1). |
| **Texto da recusa da despedida e contrato do manifesto** (E4.7) | Texto e decisão de versão do contrato **PENDENTES**; não travam a tela (E4.6), travam o fechamento da E4.7. |
| **E4.11 e E4.12** (consulta pela CNPJA) | Decisão 5. |
| **E6.1 e E6.2** (agrupamento e exibição finais) | Decisão 8. A parte "base" depende da E3 (C5). |
| **E8.1** (conteúdo final do guia) | Escrito por último, com as telas estáveis. |

### Encerrada

| Task | Situação |
|---|---|
| **E8.2** Assistente de IA | Fora da v2 por decisão do Luciano. O mapeamento fica só como registro no branch `docs/joao-mapeamento-assistente`. |

---

## 7. Avisos para o time

1. **Dono da E5:** publicar sem teste vale também para versão restaurada; o aviso recomendando testar é da E5 (P14).
2. **Dono da E1 e quem mexe no atendimento:** o atendimento **não** corta fora do horário e a E4.7 **não** mexe no webhook (T5 substituída). O motor ganha uma conferência na ferramenta de transferência e o manifesto ganha o horário do agente (mudança de contrato painel e motor).
3. **Quem faz a fundação e o banco:** o campo `tenants.horario_atendimento` (migração 0038) sai quando entrar o horário no agente; ver a migração na seção 1.
4. **Painel de referência:** ele diverge do Luciano em dois pontos, a mensagem fixa fora do expediente e a exigência de teste ao restaurar. Vale a resposta do Luciano.
5. **Plano e perguntas:** a incorporação em `docs/plano-v2-joao.md` e `docs/perguntas-prioritarias.md` é da outra máquina. Linhas afetadas: T5, P1, P3, P7, P14, decisão 7, E2.1, E2.2, E4.3, E4.6, E4.7, E4.11, E4.12, E6.2, E8.2.
