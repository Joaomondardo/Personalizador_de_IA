# Respostas do Luciano: 17/12/2026

Registro das respostas (nove rodadas no mesmo dia; a oitava é decisão do time, não do Luciano; a nona é a 4ª rodada de respostas do Luciano, seção 5.2), por task, para a outra máquina incorporar ao `docs/plano-v2-joao.md` e ao `docs/perguntas-prioritarias.md`. Este arquivo **não** altera nenhum dos dois.

> **Incorporado em 17/12/2026 (rodadas 1 a 8) e 18/12/2026 (seção 5.2, 4ª rodada e decisões do João)**, na `main`, ao `docs/plano-v2-joao.md` e ao `docs/perguntas-prioritarias.md`. A dúvida da seção 1 sobre a coluna `tenants.horario_atendimento` está respondida: ela **está** no banco limpo da fundação (`0001_inicial`, porque veio com o sistema antigo) e sai na E4.12, por migração nova.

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

**Terceira rodada (17/12):**

- **A v2 começa do zero, só com clientes novos.** Não há dados de produção para migrar nem versões antigas publicadas.
  - O campo antigo "Horário de atendimento da equipe" **sai sem migração** e **sem texto de referência na tela**.
  - **Some o risco** das versões publicadas com a instrução antiga ("não transfira"). A frase "agentes antigos sem horário continuam atendendo" da primeira rodada fica sem objeto: todo agente novo já nasce na regra nova.
- **Recusa por falta de despedida fora do horário: recusa UMA vez.** Na segunda tentativa sem despedida, **transfere mesmo assim** e o **sistema envia um aviso padrão de horário**. O texto é **PENDENTE** e entra no rascunho para aprovação da Upp. **O cliente nunca fica sem transferência.**
- **Borda da faixa: [início, fim)**, como no antigo.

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
| Instrução fixa do sistema que acompanha o horário: `INSTRUCAO_HORARIO_ATENDIMENTO` | `API/modulos/agentes/domain/services/prompt-compiler.ts:72-77` | Vai **fora** do bloco delimitado e só aparece quando há horário. O texto atual manda **NÃO transferir** fora do horário, o **contrário** do que o Luciano decidiu. **Precisa ser reescrito.** Como a v2 começa do zero, não há agente publicado com o texto antigo. |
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

**Decisão final:** fora do horário da equipe, a transferência **sem despedida é recusada uma vez**. Na **segunda** tentativa sem despedida, o sistema **transfere** e envia um **aviso padrão de horário**. O cliente nunca fica sem transferência. (Isso substitui a versão anterior deste item, que recusava sem limite.)

**Padrão a seguir.** `DETALHE_DESPEDIDA_LONGA` (`MOTOR/application/ferramentas.py:90`) é conferido **antes** de chamar o gateway, nas três entradas de transferência: `_transferir_atendimento` (`:603-604`), `_transferir_atendimento_antigo` (`:613`, formato anterior a 14/12/2026) e `_transferir_para` (`:652`, equipe e atendente). Ele devolve `_recusa_local(...)` (`:576-578`): o gateway **não é chamado**, **nenhuma ação é registrada** e **a tentativa não é gasta**, então o agente pode chamar de novo (`:103-104`). O texto da recusa fala com o modelo e vem com `AVISO_ACAO_NAO_REALIZADA` (`:65-68`), que impede o agente de dizer ao cliente que transferiu.

**Como ficaria** (proposta, nada implementado):
1. **Primeira tentativa sem despedida, fora do horário:** `_recusa_local(<constante nova>)`, ao lado de `:90`, depois da conferência do tamanho e antes de `_acao_pelo_gateway`. O texto fala com o modelo: diz que a transferência está fora do horário da equipe e pede uma despedida que avise que o atendimento humano só acontece no horário. **PENDENTE:** o texto (do mesmo tipo do `DETALHE_DESPEDIDA_LONGA`; entra no rascunho para aprovação da Upp).
2. **Segunda tentativa sem despedida:** o motor **não recusa**. Preenche o campo `despedida` com o **aviso padrão** e chama o gateway como hoje. O caminho já existe: a despedida é um parâmetro da ação, "enviada antes da transferência" (`:582`, `:604-606`), então **não é preciso mensagem nova nem mexer no webhook**.
3. **Contagem de "uma vez".** A recusa local **não** conta hoje: `correcoes` só sobe em recusa do gateway (`:548-550`, `MAX_CORRECOES_POR_ACAO = 3` em `:107`). É preciso um contador próprio dessa recusa, por execução, para a transferência (as três entradas dividem a mesma ação, `_ja_tentada(TRANSFERIR_ATENDIMENTO)`, `:647`). **PENDENTE:** reaproveitar o dicionário `correcoes` (`:351`, `:364`) com outra chave ou criar um campo; é detalhe de implementação.
4. **Tamanho do aviso padrão:** a despedida tem limite de 300 caracteres e o gateway recusa acima disso (`:88-89`). O texto padrão precisa caber.
5. **Teste:** na conversa de teste o canal nunca é chamado (`:509-511`, `:531`), então o aviso padrão aparece só como resultado simulado. O horário simulado do teste (C8 da E5) vale para saber se está fora do horário.

**O aviso padrão não é a "mensagem fora do expediente".** Aquela é orientação para o agente (o agente a reescreve). Este é **texto fixo do sistema**, só para o caso em que o agente não escreveu despedida. **PENDENTE:** o texto, e se ele mostra o horário da equipe (o sistema teria de montar a frase a partir das faixas) ou só diz que o atendimento humano é no horário.

**De onde o motor saberia que está fora do horário.** Hoje, **de lugar nenhum**: o motor só conhece o fuso e a hora.
- A ferramenta já tem a hora e o fuso: `self._agora()` (`:343`), `self._manifesto.fuso` (`MOTOR/domain/tipos.py:137`) e, na conversa de teste, `self._entrada.agora` quando `modo == MODO_TESTE` (`ferramentas.py:926-927`; a ferramenta de data usa isso com `descrever_momento`, `MOTOR/domain/datas.py:19-29`).
- **Falta o horário.** O caminho natural é o **manifesto**, gravado pelo painel no snapshot da versão publicada (`API/modulos/agentes/domain/services/prompt-compiler.ts:436-470`; lido pelo motor em `MOTOR/domain/tipos.py:124-260`). Como o horário mora no agente e entra na versão, ele vai no manifesto como **campo opcional** (o manifesto já faz isso: "só quando…", `prompt-compiler.ts:454-459`, e `tipos.py` usa valor padrão quando o campo falta).
- **Sem o campo ou sem faixas cadastradas, o motor não recusa nada.** (Pela regra do Luciano, sem horário não há aviso.)
- O motor **não** lê o horário da empresa (`tenants.horario_atendimento`): é texto livre.
- Isso muda o **contrato painel e motor** (`contrato/README.md:131`, `contrato/manifesto-exemplo.json:27`). **PENDENTE:** se o campo novo sobe `versao_contrato` (hoje `1`, `prompt-compiler.ts:439`) ou entra como opcional sem subir. Decisão da fundação.
- A conferência "dentro ou fora" (dia da semana, várias faixas, fuso de Brasília) é uma função nova, do estilo do `dentroDoHorario` do 5d5ef71. **Borda decidida: [início, fim)**. Dia sem faixa conta como fora.

**Riscos**
- **O aviso padrão não passa pelo tom do agente.** Ele só entra quando a despedida continua vazia na segunda tentativa, mas chega ao cliente como texto fixo. É o preço de "nunca ficar sem transferência".
- **Concluir atendimento** também aceita despedida (`ACOES_QUE_ENCERRAM`, `:509`). A decisão vale **só para transferência**; concluir **não** entra.

### Retirada do campo antigo "Horário de atendimento da equipe" (sem migração)

Como a v2 começa do zero e só com clientes novos, o campo **sai sem migração, sem conversão de texto e sem texto de referência na tela**. Não há dado de produção, nem versão publicada com a instrução antiga. Os itens de migração e aviso levantados na rodada anterior (lista de empresas, conversão do texto livre, destino de versões publicadas) **deixam de existir**.

O que sobra é **não trazer** o campo para a v2 e **tirar** do código o que o usa (mapeamento do antigo, lista para a retirada):
- Banco: `tenants.horario_atendimento` (migração `0038_horario_atendimento`, `painel/api/prisma/migrations/0038_horario_atendimento/migration.sql:3`; `schema.prisma:76`). **PENDENTE:** `docs/fundacao.md` e `docs/migracoes.md` não citam a 0038; conferir com a outra máquina se a coluna entra no banco limpo da fundação. Se entrar, sai junto com a E4.12.
- API (módulo `empresas/`): `domain/empresa.ts:14`, `domain/repositories/empresa-repositorio.ts:24`, `domain/services/regras-empresa.ts:7,9`, `presentation/schemas/empresas.schema.ts:37`, `serializadores.ts:17,34`, repositório `:29`; rotas `GET` e `PATCH /tenants/:id/dados` e `/tenants/atual/dados`.
- Prompt: `prompt-compiler.ts:185,501,510` e `API/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts:17`. A instrução `INSTRUCAO_HORARIO_ATENDIMENTO` (`:72-77`) é reescrita para o horário do agente (seção 1) e deixa de depender desse campo.
- Tela: `WEB/_componentes/FormularioDadosEmpresa.tsx:15,35,182-183`, `WEB/_api/empresas.ts:11,34,46,49`, `WEB/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx:15`.
- Dados iniciais e testes: `painel/api/scripts/lib/seed-dados.mjs:27`, `painel/api/scripts/seed.mjs:38-40`, `scripts/aceite/empresas.test.mjs:156-166`.
- Documentação: `docs/architecture.md:52`, `docs/features/acesso-e-empresas.md:55-60,80`, `docs/operacao.md:122`.

### Em aberto

- **Texto padrão** da mensagem fora do expediente (orientação ao agente): **PENDENTE** (a Upp escreve).
- **Texto da recusa** da despedida fora do horário (fala com o modelo): **PENDENTE**.
- **Aviso padrão de horário** enviado na segunda tentativa: **PENDENTE**, no rascunho "RASCUNHO PARA APROVAÇÃO DA UPP".
- **Contrato painel e motor:** o horário no manifesto sobe a versão do contrato? **PENDENTE** (fundação).
- **A coluna 0038 entra no banco limpo da fundação?** **PENDENTE** (conferir com a outra máquina).
- **Resolvidos nesta seção** (saíram dos pendentes): fuso, horário igual para todos os departamentos, onde o horário mora, destino do campo antigo, migração, versões antigas publicadas, quantas vezes recusar a transferência, borda da faixa.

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
- **Resolvido na 4ª rodada (seção 5.2):** a saudação vale só na primeira mensagem da conversa; o encerramento vale só quando o atendimento termina, e é obrigatório para publicar.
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

## 5.1. Dados da empresa (P12) → E4.11 e E4.12

### O que o Luciano respondeu

- Os dados da empresa podem ser editados **pelo cliente e pela equipe Upp**.
- **CNPJ, razão social e nome fantasia:** o cliente **também edita** (cliente e equipe Upp). **Isso muda em relação ao antigo**, onde o nome da empresa era só da Upp.
- **Setor, diferenciais e público-alvo continuam** nos dados da empresa.
- Os dados da empresa ficam numa **tela própria, "sobre a empresa"**, e **saem do editor do agente**.

### Efeito nas tasks

- **E4.11 (tela):** a tela da empresa passa a ser **própria**, fora do editor, com razão social, nome fantasia, CNPJ, setor, diferenciais e público-alvo. Sem horário (seção 1) e sem "Produtos e serviços" (a E3 recebe).
- **E4.12 (API):** o cliente passa a poder gravar os três dados cadastrais. Hoje a API recusa (403, `CAMPO_BLOQUEADO`) o que não está na lista do cliente.
- Saem da lista de PENDENTES: quem edita, se o cliente edita os três dados, se setor, diferenciais e público continuam, e se a empresa sai do editor.
- **Bloqueios que restam em E4.11:** retirar "Produtos e serviços" espera a E3 ter o lugar novo (T8, C6); a consulta pela CNPJA espera a decisão 5.

### O que muda no antigo (mapeamento, com arquivo e linha)

Caminhos abreviados: `API` = `painel/api/src`, `WEB` = `painel/web/src/app`, no projeto antigo.

**1. A regra "o nome só pela Upp"** está em três lugares:
- `API/modulos/empresas/domain/services/regras-empresa.ts:6-9`. `CAMPOS_DADOS_EMPRESA` tem todos os campos (`:7`) e `CAMPOS_DADOS_CLIENTE` tem **tudo menos o nome** (`:9`); o comentário de `:6` diz isso.
- `regras-empresa.ts:26-32`, `validarCamposEditaveis`: se o campo não está na lista do cliente, a API devolve 403 `CAMPO_BLOQUEADO` ("Este campo só pode ser alterado pela Upp."). É chamada em `API/modulos/empresas/application/use-cases/alterar-dados-empresa.use-case.ts` (importada em `:8`, usada depois do teste de papel e de empresa).
- `WEB/_componentes/FormularioDadosEmpresa.tsx`: a propriedade `editarNome` (`:21`, comentário em `:20`: "a conta cliente não") esconde o campo "Nome da empresa" (`:165-167`) e o ignora no salvar (`:98`) e no "sujo" (`:66`). O formulário do cliente não passa `editarNome`.
- Documentação: `docs/features/acesso-e-empresas.md:60` ("o nome é da Upp, `CAMPO_BLOQUEADO`, 403").
- **Muda na v2:** `razaoSocial`, `nomeFantasia` e `cnpj` entram nos dois conjuntos (cliente e Upp). O campo `nome` atual deixa de existir como campo próprio. A linha `Empresa: ...` do prompt (`prompt-compiler.ts:507`) passa a usar o nome fantasia (decisão abaixo).
- **Quem é "o cliente":** só o papel `CLIENTE_GESTOR`, como hoje (`alterar-dados-empresa.use-case.ts`, teste de papel logo após `:24`). Decisão do time, abaixo.

**2. Onde os dados da empresa aparecem dentro do editor do agente** (o que sai):
- `WEB/(app)/agentes/[id]/_editor/vocabulario.ts:194`: a etapa `{ id: 'empresa', titulo: 'Sobre a empresa', … }` é a primeira da lista de etapas, e `:242` a torna **sempre visível** (`etapaVisivel`).
- `WEB/(app)/agentes/[id]/conteudo.tsx:28` (importa `SobreAEmpresa`), `:206` (etapa inicial cai em `'empresa'`), `:469` (`<SobreAEmpresa somenteLeitura={arquivado} />`), `:518` e `:558` (a etapa não gera pendências nem conteúdo próprio).
- `WEB/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx:10`: o comentário diz que é o **único lugar do painel onde os dados são editados**. Usa `FormularioDadosEmpresa` com `autoSalvar` e `semCartao` (`:32-38`), lendo e gravando `GET` e `PATCH /tenants/atual/dados` (`WEB/_api/empresas.ts:52-53`).
- A Upp edita por outra rota, `PATCH /tenants/:id/dados` (`WEB/_api/empresas.ts:58`; `API/modulos/empresas/presentation/controllers/empresas.controller.ts:92-94`), na Área da Upp (`WEB/(upp)/upp/empresas/[id]/conteudo.tsx`).
- **Muda na v2:** a etapa "Sobre a empresa" sai da lista do editor e a tela vira uma página própria. O componente `FormularioDadosEmpresa` é reaproveitável; o que muda é onde ele aparece e que os três dados novos aparecem para o cliente.
- **Efeito que muda:** no antigo, a mudança vale na hora e sem publicar (`vocabulario.ts:194`, `alterar-dados-empresa.use-case.ts:19-23`). Na v2 isso **não vale mais**: ver a decisão do time e o mapeamento abaixo. O texto da etapa antiga **não** pode ser reaproveitado.

### Decisões do time (17/12; não são do Luciano)

- Os dados da empresa têm **dois campos de nome: Razão social e Nome fantasia**. Eles **substituem o campo "nome" atual**. (Saiu dos pendentes: destino do `nome`.)
- Do lado do cliente, **só o gestor edita** os dados da empresa, como no antigo. (Saiu dos pendentes: quem é "o cliente".)
- **Mudanças nos dados da empresa só valem depois de publicar.** A tela da empresa tem **rascunho e publicação próprios**, que valem **para todos os agentes de uma vez**, com **histórico separado** do histórico dos agentes.

### Decisões do time, segunda parte (17/12; não são do Luciano)

- **Quem publica a empresa:** quem edita, o **gestor do cliente** e a **equipe Upp**.
- **A conversa de teste usa o rascunho da empresa.**
- **Publicar um agente exige que a empresa tenha sido publicada pelo menos uma vez.**
- **O editor do agente mostra um aviso simples** quando a empresa tem alterações não publicadas, com **link para a tela da empresa**.
- **Ao publicar a empresa, aviso** de que vale para todos os agentes a partir de agora. **O texto final entra no rascunho para aprovação da Upp** (PENDENTE; esta frase é só o sentido, não o texto).
- **Linha "Empresa:" das instruções:** o **nome fantasia**. **A razão social entra no bloco "Dados da empresa"**; o agente **só informa se o cliente perguntar**. **O CNPJ NÃO entra nas instruções do agente: fica só no cadastro** (correção posterior do time; a versão anterior deste item dizia que o CNPJ também entrava).
- **Pendência "empresa nunca publicada":** aparece **na validação de publicação do agente**, como **bloqueante**, com o texto **já aprovado**: "Publique os dados da empresa antes de publicar o agente."
- **Quem não edita a empresa vê o aviso de alterações não publicadas, sem o link.** Quem edita (gestor do cliente e equipe Upp) vê o aviso com o link.

**Mapeamento no antigo dessas decisões** (nada implementado):
- **Publicar agente exige empresa publicada.** A conferência de publicação é a validação por etapa: `API/modulos/agentes/domain/services/validacao-publicacao.ts:116` (`validarPublicacao`) e o bloqueio em `publicar-agente.use-case.ts:87-88` (`PUBLICACAO_BLOQUEADA`, "Resolva as pendências do agente antes de publicar"). A condição nova é uma pendência **bloqueante** a mais, com o texto aprovado "Publique os dados da empresa antes de publicar o agente." Ela precisa de um fato novo na entrada da validação (empresa publicada: sim ou não) e de um lugar para aparecer. Como a empresa não é parte do agente, isso toca o contrato C3 (cada parte com as próprias pendências, T6). O texto está **decidido**. **PENDENTE (só de desenho, não bloqueia):** em qual etapa da tela de revisão ela é listada, já que a empresa não é etapa do agente (a função `etapaDoCampo` está em `validacao-publicacao.ts:90`).
- **Aviso no editor do agente.** O editor já tem o aviso de ajustes não publicados do agente (E5.1). O aviso da empresa é **outro**, separado, com link para a tela da empresa (rota própria, fora do editor). Para saber se há rascunho não publicado, o editor precisa de uma leitura nova do estado da empresa (rascunho diferente do publicado). **Decidido:** quem edita vê o aviso com o link para a tela da empresa; quem **não** edita vê o aviso **sem** o link.
- **Teste usa o rascunho.** Em `enviar-mensagem-teste.use-case.ts:129`, `dadosEmpresaParaExecucao` hoje lê o cadastro; passa a ler o **rascunho** da empresa no teste e o **publicado** no atendimento. O motor continua recebendo só texto. Contrato C8 da E5.
- **Linha `Empresa:` e bloco "Dados da empresa".** Em `prompt-compiler.ts:504-511` o bloco monta `Empresa: ${empresa.nome}` (`:507`), setor, produtos, diferenciais e horário. Na v2: `Empresa:` = nome fantasia; entra a linha de **razão social**; o **CNPJ não entra** (fica só no cadastro); saem `produtos` (E3) e horário (seção 1). Setor, diferenciais e público-alvo ficam. "O agente só informa a razão social se o cliente perguntar" é **instrução ao modelo**, não trava: precisa de uma frase fixa do sistema, fora do bloco delimitado, no estilo de `INSTRUCAO_HORARIO_ATENDIMENTO` (`:72-77`). O texto dessa frase está no rascunho de textos para a Upp (branch `docs/joao-rascunho-textos`). Como o CNPJ não vai ao prompt, **não há o risco de o agente repeti-lo** e **não há caso de teste do CNPJ** para a E5.
- **Aviso ao publicar a empresa.** Texto a aprovar pela Upp, no mesmo rascunho dos outros textos pendentes (tom, saudação, aviso padrão de horário). Aparece na confirmação de publicar, na tela da empresa.

### O que isso muda no antigo (mapeamento; nada implementado)

Caminhos abreviados: `API` = `painel/api/src`, `WEB` = `painel/web/src/app`, `MOTOR` = `motor/motor`.

**Como é hoje: a mudança vale na hora.**
- A tela salva sozinha: `SobreAEmpresa.tsx:10` (comentário "único lugar onde são editados") e `:32-38` (`autoSalvar`); o efeito de salvar automático está em `WEB/_componentes/FormularioDadosEmpresa.tsx:136-147`.
- A rota grava direto na linha da empresa: `PATCH /tenants/atual/dados` (`WEB/_api/empresas.ts:53`; `API/modulos/empresas/presentation/controllers/empresas.controller.ts:57`) e `PATCH /tenants/:id/dados` (Upp, `empresas.controller.ts:92-94`; `empresas.ts:58`), ambas por `alterar-dados-empresa.use-case.ts`. Não há rascunho nem versão da empresa: só as colunas do `Tenant` (`painel/api/prisma/schema.prisma:64-101`). A auditoria guarda só o nome do campo, nunca o valor (`docs/features/acesso-e-empresas.md:80`), então **não existe histórico de valores** hoje.
- Cada mensagem lê o cadastro **na hora**: `DadosEmpresaPromptUseCase` (`API/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts:17`, "lê a cada chamada: nada fica em cache") é chamado por `processar-mensagem.use-case.ts:140` (atendimento) e `enviar-mensagem-teste.use-case.ts:129` (teste), via `AgentesApi.dadosEmpresaParaExecucao` (`agentes.api.ts:74`, `agentes-api.service.ts:49`).
- O texto sai pronto de `montarDadosEmpresaDoPrompt` (`prompt-compiler.ts:499-516`: bloco "Dados da empresa" e público-alvo, mais o `### Contato atual`) e vai ao motor na entrada da execução (`API/modulos/execucao/domain/execucao.ts:22`; `MOTOR/domain/tipos.py:81-82`). O motor só troca os marcadores (`MOTOR/application/executar_agente.py:323-324`, `MOTOR/domain/dados_empresa.py:36`). **O motor não conhece o cadastro: só recebe texto.**
- As versões e o hash dos agentes **não** mudam quando a empresa muda (comentário de `alterar-dados-empresa.use-case.ts:19-23`).

**Como o motor passaria a ler os dados publicados**
- **O motor não muda.** Ele continua recebendo o texto formatado na entrada, como hoje. A mudança é **no painel**: `DadosEmpresaPromptUseCase` passa a montar o texto a partir da **versão publicada** da empresa, e não da linha editável.
- **Não** se deve gravar os dados da empresa dentro da versão de cada agente: a publicação da empresa tem de valer para **todos os agentes de uma vez**, sem republicar um por um. Por isso a leitura continua sendo **em tempo de execução**, só que da versão publicada.
- A subseção `### Contato atual` (nome e telefone de quem está falando, `prompt-compiler.ts:473` e `:515`) **continua ao vivo**: é do contato, não da empresa, e não passa por publicação.
- **Empresa nunca publicada:** o motor já aceita "sem dados": a seção inteira some (`dados_empresa.py:36-45`) e o público-alvo cai no texto padrão (`SEM_PUBLICO_ALVO`, `prompt-compiler.ts:69`). Com a decisão abaixo, **um agente só é publicado depois de a empresa ter sido publicada ao menos uma vez**, então esse caso só ocorre em teste.
- **Teste:** `enviar-mensagem-teste.use-case.ts:129` lê hoje o cadastro atual. **Decidido:** a conversa de teste usa o **rascunho** da empresa (ver abaixo). O atendimento de verdade usa só o publicado.

**O que muda nas telas e na API**
- **E4.11:** o `autoSalvar` sai e entra rascunho com botão Publicar, indicador de alterações não publicadas e aviso do que a publicação atinge (todos os agentes). A tela fica **própria**, fora do editor, como já decidido.
- **E4.12:** as rotas de edição passam a gravar o **rascunho**; nova ação **publicar**; nova leitura da versão publicada para o atendimento e o teste. O modelo de dados é novo (rascunho e versões da empresa, separados de `AgentVersion` e `DraftRevision`, `schema.prisma:225,251`). **PENDENTE:** o desenho das tabelas (do time e da fundação); o padrão de versão dos agentes pode servir de modelo, sem reuso de código garantido.
- **Quem publica:** quem edita: o gestor do cliente e a equipe Upp (decisão do time, abaixo).
- **O horário** sai dos dados da empresa (seção 1), então a publicação da empresa **não** leva horário.
- **Linha do prompt `Empresa: ...`:** passa a ser o **nome fantasia** (decisão do time, abaixo).

**Impacto na E6 (histórico da empresa)**
- **Histórico novo e separado.** O histórico atual é por agente: página `WEB/(app)/agentes/[id]/versoes/page.tsx` e `conteudo.tsx`, diferença em `API/modulos/agentes/domain/services/comparar-configs.ts` (por `CAMPOS_PERMISSAO`) e rotas em `agentes.controller.ts:163-191`. Nada disso conhece a empresa. A empresa precisa do **seu próprio** histórico, e o histórico dos agentes **não** mostra mudança da empresa.
- **Task nova na E6** (proposta; a outra máquina decide a numeração): histórico da empresa, com lista de versões publicadas, o que mudou (campo, antes e depois) e "voltar a esta versão". O plano só tem E6.1 e E6.2, ambas por agente.
- **Poucos campos:** são 5 a 6 campos (razão social, nome fantasia, CNPJ, setor, diferenciais, público-alvo), todos na mesma tela. O agrupamento "por parte do agente" (decisão 8) **não se aplica** a eles: o histórico da empresa pode ser campo a campo. **PENDENTE:** o Luciano ou o time confirmarem que a decisão 8 cobre só os agentes.
- **Restaurar:** voltar a uma versão da empresa **gera um rascunho**, que precisa ser publicado. Não altera o que está no ar. **Confirmado pelo Luciano na 4ª rodada (seção 5.2).**
- **Reuso:** a função de resumo "o que mudou" planejada para o histórico do agente (plano, E6.1) pode servir aos campos da empresa, se for escrita genérica. O registro de partes do agente (`partes.ts`, contrato C2) **não** inclui a empresa.
- **Aviso no editor do agente:** decidido (abaixo). O aviso "alterações não publicadas" do agente (E5) ganha um segundo aviso, o da empresa.
- **Teste de publicação:** a P14 (publicar sem testar, com aviso) vale para agentes. Para a empresa não há conversa de teste própria; o aviso da publicação é o descrito abaixo.

---

## 5.2. Quarta rodada do Luciano (17/12)

### O que o Luciano respondeu

1. **Faixa que passa da meia-noite:** cadastrar em dois dias (ex.: 22:00–24:00 num dia e 00:00–02:00 no seguinte). Consequência: o fim pode ser "24:00"; o agente trata 24:00 de um dia e 00:00 do dia seguinte como contínuos.
2. **Faixas sobrepostas no mesmo dia:** juntar (ao salvar, sem erro).
3. **Saudação** vale só na primeira mensagem da conversa; o **encerramento** vale só quando o atendimento termina.
4. **O encerramento é obrigatório para publicar**, como a saudação (pendência bloqueante; vem preenchido pela sugestão do tom).
5. **Ao concluir o atendimento**, vale a despedida da ação "concluir atendimento". Quando a ação não tiver despedida própria, o encerramento do agente é a base (confirmado pelo João).
6. **Restaurar versão da empresa** vira rascunho; o cliente publica depois.
7. **CNPJ:** conferir os dígitos verificadores; pode repetir entre empresas (sem unicidade).

### Decisões do João (17/12, depois da 4ª rodada; não são do Luciano)

- **Despedida ao concluir:** o agente **sempre escreve** a despedida usando o encerramento como base; o sistema **nunca** envia o encerramento como texto fixo. Detalha a resposta 5: a despedida da ação é o texto que o agente escreve ao chamar "concluir atendimento" (a ação não tem despedida configurada), e o encerramento é a base desse texto.
- **Faixas que só encostam** no mesmo dia (ex.: 08:00–12:00 e 12:00–14:00) **também são juntadas ao salvar** (viram 08:00–14:00), como as sobrepostas.

Depois, em 18/12, sobre o rascunho de textos parte 2 (`docs/rascunhos/textos-para-aprovacao-upp-parte-2.md`):

- **Marcadores na saudação e no encerramento:** `{{nome}}` e `{{empresa}}` ficam como marcadores no campo e são trocados a cada conversa, quando as instruções do agente são montadas. Se o nome do agente ou da empresa mudar, o texto acompanha sozinho. Sai a dúvida "qual nome usar antes de a empresa publicar" (rascunho parte 2, seção 1).
- **Nova conversa = novo atendimento no Uppchannel:** a cada novo atendimento o agente cumprimenta de novo; "primeira mensagem da conversa" quer dizer a primeira mensagem do atendimento (rascunho parte 2, seção 2).
- **Troca de tom:** o texto que o cliente não editou troca sozinho para a sugestão do tom novo; a pergunta aparece só para o texto editado (rascunho parte 2, seção 3).
- **Faixas juntadas:** quando o sistema junta faixas ao salvar, a tela mostra um aviso curto (texto proposto: "As faixas de {dia} se encontravam e foram juntadas em uma só."; rascunho parte 2, seção 5).
- **Pesquisa de satisfação sai da v2:** sem bloco na tela e sem opção; concluir o atendimento manda sempre `NEVER` (`CSAT_PADRAO` fixo). A P11 deixa de existir (rascunho parte 2, seção 6).

### Efeito nas tasks

- **E4.6 (tela de horários):** a faixa aceita fim "24:00"; a regra "início antes do fim" continua, com 24:00 como o maior fim possível. Faixa que passa da meia-noite é cadastrada em dois dias. Faixas sobrepostas no mesmo dia são juntadas ao salvar, sem erro; as que só encostam também (decisão do João). Saem as perguntas sobre meia-noite e sobreposição.
- **E4.7 (horários no motor):** a conta dentro/fora trata 24:00 de um dia e 00:00 do dia seguinte como contínuos (quem fala às 23:59 e às 00:01 está no mesmo período de atendimento). Borda continua `[início, fim)`.
- **E4.2 e E4.3 (saudação e encerramento):** a instrução fixa diz ao agente para usar a saudação só na primeira mensagem e o encerramento só quando o atendimento termina. **Encerramento passa a obrigatório** (pendência bloqueante, nome proposto `ENCERRAMENTO_OBRIGATORIO`), já preenchido pela sugestão do tom (E2.2). Fecha o resto da P3.
- **E4.3 com a ação "concluir atendimento":** o agente sempre escreve a despedida da ação usando o encerramento como base; o sistema nunca envia o encerramento como texto fixo (decisão do João). Fecha a pergunta sobre precedência.
- **Histórico da empresa (E6):** restaurar gera rascunho; sai o PENDENTE da seção 5.1.
- **E4.11 e E4.12 (CNPJ):** validação com dígitos verificadores; **sem** índice único de CNPJ entre empresas.
- **E2.2 e E4.3 (marcadores e troca de tom, decisões do João de 18/12):** as sugestões usam `{{nome}}` e `{{empresa}}`, trocados a cada conversa; ao trocar de tom, só o texto editado pergunta. Saudação vale na primeira mensagem de cada atendimento novo no Uppchannel.
- **E4.6 (faixas juntadas, decisão do João de 18/12):** aviso curto na tela quando faixas são juntadas; não bloqueia salvar nem publicar.
- **E4.10 e E4.13 (pesquisa de satisfação, decisão do João de 18/12):** saem da v2. Concluir manda sempre `NEVER`; a P11 deixa de existir.

---

## 5.3. Decisões do João, 18/12 (rodada 5)

**Fonte de todos os itens desta seção:** João, 18/12. Não são do Luciano; algumas respondem perguntas que estavam com ele ou com o time. Os itens 18 a 23 vieram depois, no mesmo dia, e completam os itens 1, 4, 9, 11, 13, 15 e 17. Os itens 24 a 33 vieram em seguida, com EMP-2 e EMP-3 já na `main`.

### Decisões

| # | Tema | Decisão | Pergunta que fecha |
|---|---|---|---|
| 1 | Horário no manifesto (T11) | O `horario` entra no manifesto como **campo opcional, sem subir a `versao_contrato`**. Horário malformado: o motor **ignora e registra no log**, e o agente continua atendendo sem o aviso. Quem atualiza `contrato/`: item 21. | T11; `dev-364-horarios.md`, pergunta 2; contrato C8 |
| 2 | Tabelas da empresa (T12) | As tabelas de rascunho e versões da empresa **seguem o modelo das versões dos agentes**. | T12 |
| 3 | Descartar rascunho da empresa | **Existe** "descartar rascunho": volta ao publicado. | `dev-364-dados-empresa.md`, pergunta 2 |
| 4 | Nome da conta | O nome da conta no login e nas listas é o **nome fantasia publicado**; antes da 1ª publicação, o **nome do cadastro atual**. O que é esse nome: item 18. | `dev-364-dados-empresa.md`, pergunta 3 |
| 5 | Dois gestores editando a empresa | O segundo a salvar recebe **aviso e recusa** ("os dados mudaram, recarregue"). | `dev-364-dados-empresa.md`, pergunta 4 |
| 6 | Paginação do histórico | **Sem paginação** na lista de versões. | `dev-366-historico.md`, pergunta 4 |
| 7 | Formato do histórico da empresa | O histórico da empresa **segue o mesmo formato do histórico do agente** (decisão 8). | `perguntas-prioritarias.md`, seção 2.4, item 1 |
| 8 | Testes de tela | **Playwright**, como na etapa 4, com **capturas no roteiro**. | `dev-364-horarios.md`, pergunta 3 |
| 9 | Limite da saudação e do encerramento | **119 caracteres** cada. **Decisão substituída: o João passou o limite para 150 caracteres em 21/12, às 20h35** (vale o `dev-364-saudacao-e-pesquisa.md`). Como o limite vale e como se conta: item 20. | `dev-364-saudacao-e-pesquisa.md`, pergunta 1 |
| 10 | "Duplicar" | A v2 **tem "Duplicar"** no menu do agente: a frase sobre guardar o rascunho **volta** na confirmação de restaurar (rascunho parte 2, seção 7.1). | rascunho parte 2, seção 7.1 |
| 11 | P2 | "Formato das respostas" e "Notas de tom" **saem da tela de tom**. Saem também da configuração: item 19. | P2 |
| 12 | P15 | O guia **abre filtrado pela etapa atual**; o guia da Upp é **separado**. | P15 |
| 13 | P8, P9, P10, P13 e P17 | **Aprovadas** (as propostas de `perguntas-prioritarias.md`, seção 4). A P9 vale pela estrutura; a justificativa "sem IA" foi trocada (item 23). | P8, P9, P10, P13, P17 |
| 14 | Decisão 5 | **Sem CNPJA**; os dados da empresa são preenchidos à mão. | decisão 5 |
| 15 | Decisão 9 | O conflito de regras é **checado com IA ao publicar**. Em desenvolvimento, só no modo demonstração, **sem chamada paga**. O que o cliente adiciona: item 23. | decisão 9 (como detectar conflito) |
| 16 | Décima decisão | Habilidades que **escrevem no Uppchannel** só são liberadas **depois de um teste com token real numa conta de homologação**. | décima decisão |
| 17 | Decisão 1 (catálogo de agentes) | Ver a tabela abaixo. Departamentos: item 22. | decisão 1 |
| 18 | `Tenant.nome` | `Tenant.nome` **fica**: é o **nome interno da conta**, definido pela Upp na criação. É o nome mostrado **até a 1ª publicação** dos dados da empresa; **depois vale o nome fantasia publicado**. | conferência "nome da conta antes da 1ª publicação" (abaixo); resto da pergunta 3 de `dev-364-dados-empresa.md` |
| 19 | P2, na configuração | "Formato das respostas" e "Notas de tom" saem **também da configuração do agente**: `tom.formato` e `tom.notas` **deixam de existir**, não só na tela. | conferência da P2 (abaixo); resto da pergunta 1 de `dev-362-tom.md` |
| 20 | Limite da saudação e do encerramento | Os 119 caracteres são **fixos para todos os agentes** (não vêm do perfil) e contam o **texto como escrito**: `{{nome}}` conta 8 caracteres. | resto da pergunta 1 de `dev-364-saudacao-e-pesquisa.md` |
| 21 | T11, última parte | Quem atualiza `contrato/` com o campo `horario` é **o João**, no mesmo trabalho do HOR-5. | T11 (última parte); contrato C8 |
| 22 | Decisão 1, departamentos | O departamento **não é fixo no catálogo**: depende do **nome da equipe que o cliente dá na plataforma**. Os 5 agentes do catálogo ficam **sem departamento fixo** (SDR, Suporte e Pós-venda incluídos). Saem os "PREENCHER". | departamentos "PREENCHER" da decisão 1 |
| 23 | Decisão 9 e P9 | O cliente adiciona por conta própria **"Outras regras"** (itens curtos), **"temas a evitar"** (quando a transferência está liberada, como na P8) e **"sempre mencionar"**. A **P9 vale pela estrutura** (etapa única, itens curtos). A checagem de conflito é **com IA ao publicar** (decisão 9), **não sem IA** como dizia a justificativa da P9: essa justificativa foi trocada. | decisão 9 (primeira parte: o que o cliente adiciona); conferência P9 × decisão 9 |
| 24 | EMP-2 e EMP-3 | **Feitos e na `main`** (commits ea12cb7 e 34e0f8e; registro em `docs/dados-empresa-emp2-emp3.md`). | situação de EMP-2 e EMP-3 |
| 25 | Descartar sem versão publicada | Descartar o rascunho da empresa sem nada publicado responde **409 `SEM_VERSAO_PUBLICADA`**. | proposta do registro de EMP-2 e EMP-3 |
| 26 | Auditoria do descarte | O evento de auditoria do descarte é **`empresa.rascunho_descartado`**. | proposta do registro |
| 27 | Lista de versões da empresa | A lista de versões **não traz o conteúdo** de cada versão; ver o conteúdo fica para a DEV-366. | proposta do registro |
| 28 | Nome fantasia de empresa nova | O nome fantasia de uma empresa nova **nasce vazio**. | proposta do registro |
| 29 | Linha "Empresa:" das instruções | Usa o **nome interno** da conta **até o EMP-4**. | (sem pergunta anterior) |
| 30 | Campo de horário na tela atual | O campo de horário **sai já** da tela atual de dados da empresa. | pendência do registro (a tela ainda mostrava o campo) |
| 31 | P17, lista de objetivos | A lista de objetivos vem do **agente do catálogo**: cada agente tem a sua, definida pela Upp. **Não** vem do departamento. | conferência "P17 e departamento" (abaixo) |
| 32 | Decisão 9, conflito encontrado | Se a IA achar regras em conflito ao publicar, **a publicação é bloqueada**. Ajustado pelo item 34: o bloqueio não é definitivo. | conferência "Decisão 9, conflito encontrado" (abaixo) |
| 34 | Decisão 9, publicar mesmo assim | Se a IA apontar conflito de regras ao publicar, **a publicação para e mostra o conflito**, mas **o gestor pode confirmar e "publicar mesmo assim"**. A confirmação **fica registrada na auditoria**. | pergunta em aberto do item 32 ("Se a IA errar, existe um jeito de liberar?") |
| 33 | `Tenant.nome` depois da criação | **Só a Upp** pode mudar o nome interno depois de criada a conta, como a rota já faz; **o cliente não mexe**. | conferência "`Tenant.nome` depois da criação" (abaixo) |

**Decisão 1, catálogo de agentes:**

| Agente | Departamento | Descrição |
|---|---|---|
| SDR | sem departamento fixo (item 22) | (não informada nesta rodada) |
| Suporte | sem departamento fixo (item 22) | (não informada nesta rodada) |
| Pós-venda | sem departamento fixo (item 22) | (não informada nesta rodada) |
| Financeiro | sem departamento fixo (item 22) | Automatiza cobranças preventivas, envia boletos e segundas vias e orienta sobre pagamentos para reduzir a inadimplência. |
| Recepcionista / Triagem | sem departamento fixo (item 22) | Atende o contato inicial (mensagem ou telefone), organiza agendamentos e direciona ao setor correto. |

O departamento depende do nome da equipe que o cliente dá na plataforma (item 22). Na primeira versão desta tabela, SDR e Pós-venda estavam em "Comercial", Suporte em "Atendimento ao cliente", e Financeiro e Recepcionista / Triagem em "PREENCHER"; isso deixou de valer.

### O que fica em aberto ou precisa de conferência

Fechadas pelos itens 18 a 23: o destino de `tom.formato` e `tom.notas` (P2), a P9 × a decisão 9, a primeira parte da decisão 9, o `Tenant.nome` depois da 1ª publicação e os departamentos "PREENCHER".

Ficam para conferir:

- **Departamento (item 22):** qual é a plataforma e por qual campo o nome da equipe chega ao painel: **a conferir** com o dono da E1.1. Hoje a base só conhece as equipes do Uppchannel (`painel/api/src/modulos/canais/`). O C1 do plano (seção 3) traz `departamento` no agente do catálogo, o que não combina mais com o item 22.

Fechadas pelos itens 31 a 33: a "lista do departamento" da P17 (a lista é do agente do catálogo), o que acontece quando a IA acha conflito (bloqueia) e quem muda `Tenant.nome` depois da criação (só a Upp).

Fechada pelo item 34: a pergunta "Se a IA errar, existe um jeito de liberar (por exemplo, a Upp publicar mesmo assim)?". Quem libera é o gestor, confirmando na hora de publicar, com registro na auditoria.

### Efeito nas tasks

- **E4.7 e contrato C8:** `horario` opcional no manifesto, `versao_contrato` continua `1`; malformado = ignorado com log, sem aviso e sem recusa. Fecha a T11, menos quem atualiza `contrato/` (item 21). Libera o lado do motor do HOR-5; o lado do painel ainda espera HOR-3.
- **E4.12 e histórico da empresa:** tabelas no molde de `agent_versions`; "descartar rascunho" existe; nome da conta = nome fantasia publicado (antes, o do cadastro); edição concorrente recusada para o segundo a salvar. Fecha a T12 e as perguntas 2, 3 e 4 de `dev-364-dados-empresa.md`.
- **E4.11 e E4.12 (CNPJA):** sem consulta pela CNPJA; preenchimento manual. Sai o bloqueio da decisão 5. Em E4.11 resta só a E3 (produtos e serviços, T8 e C6).
- **E6 (histórico):** sem paginação; a empresa segue o formato do agente. P13 aprovada. O agrupamento final continua com a decisão 8.
- **E4.3:** limite de 119 caracteres para a saudação e para o encerramento.
- **E6 (tela de versões):** a frase sobre "Duplicar" volta na confirmação de restaurar.
- **E2.1:** "Formato das respostas" e "Notas de tom" saem da tela de tom (P2).
- **E8.1:** o guia abre filtrado pela etapa atual; o guia da Upp é separado (P15).
- **E4.1:** decisão 1 e P17 respondidas; continua dependendo do contrato da E1.1 (C1).
- **E4.4 e E4.5:** P8 e P9 aprovadas; decisão 9 respondida (conflito com IA ao publicar, só demonstração em desenvolvimento). Ainda sem especificação.
- **E4.8:** P10 aprovada; continua dependendo da E1.1.
- **E4.9:** décima decisão respondida (liberação só depois do teste com token real em homologação); continua dependendo da E1.1.
- **Testes de tela de todas as tasks:** Playwright com capturas no roteiro, em `painel/web/e2e/` (`docs/fundacao.md`, etapa 4).
- **E4.12 (item 18):** `Tenant.nome` continua como nome interno da conta, definido pela Upp na criação. Login e listas mostram esse nome até a 1ª publicação dos dados da empresa e o nome fantasia publicado depois. Fecha a conferência de EMP-2 sobre o `Tenant.nome` depois da 1ª publicação.
- **E2.1 (item 19):** `tom.formato` e `tom.notas` saem da configuração do agente: ids, validação, instruções ("Formato das respostas" e "Notas de tom"), estimativa de consumo e hash. Em `tom` fica só `preset`.
- **E4.3 (item 20):** limite fixo de 119 caracteres para todos os agentes, fora dos limites do perfil, contado no texto como escrito (`{{nome}}` conta 8).
- **E4.7 e contrato C8 (item 21):** o João documenta o `horario` em `contrato/` no HOR-5. Fecha a última parte da T11.
- **E4.1 e E2.2 (item 22):** os agentes do catálogo não têm departamento fixo. As sugestões de tom continuam só por tom (o `departamento` segue sem efeito).
- **E4.4 e E4.5 (item 23):** o cliente adiciona "Outras regras" (itens curtos), "temas a evitar" (só com a transferência liberada, P8) e "sempre mencionar", numa etapa só (P9). O conflito é checado com IA ao publicar, não ao salvar e sem IA como o plano previa (E4.4 e E4.5). Nenhuma decisão pendente; falta a especificação.
- **E4.12 (itens 24 a 30 e 33):** EMP-2 e EMP-3 feitos. Valem como decididos: 409 `SEM_VERSAO_PUBLICADA` ao descartar sem nada publicado; evento `empresa.rascunho_descartado`; lista de versões sem o conteúdo; nome fantasia de empresa nova vazio; linha "Empresa:" com o nome interno até o EMP-4; campo de horário fora da tela atual desde já; só a Upp muda o nome interno.
- **Histórico da empresa (item 27):** a lista e o restaurar já existem (EMP-3). Ver o conteúdo de uma versão e comparar versões são da DEV-366 e podem começar.
- **E4.1 (item 31):** a lista de objetivos é do agente do catálogo, definida pela Upp. Continua dependendo do C1 da E1.1.
- **E4.5 (itens 32 e 34):** se a IA apontar conflito, a publicação para e mostra o conflito, mas o gestor pode confirmar e "publicar mesmo assim"; a confirmação fica registrada na auditoria. Nenhuma pergunta aberta.

---

## 5.4. Decisões do João, 18/12 (rodada 6)

**Fonte de todos os itens desta seção:** João, 18/12. Não são do Luciano. A numeração continua a da seção 5.3.

### Decisões

35. **Catálogo de agentes** (fonte: João, 18/12). Valem os **8 agentes das fichas do Ruda**, que são **modelos genéricos**. **Financeiro, SDR, SDR consultivo e Recepcionista / Triagem** entram. **Vendedor, Customer Success, Suporte e Gestor de Atendimento** ficam como **rascunho até a Upp validar**. O "Pós-venda" da lista anterior é o **Customer Success**. Substitui a lista de 5 agentes da rodada 5 (seção 5.3, item 17, decisão 1).
36. **E1.2** (fonte: João, 18/12). O cliente **vê o catálogo inteiro**, escolhe um agente e personaliza. **Sem "Novo agente"** e **sem limite de vagas**.
37. **Departamento** (fonte: João, 18/12). **Não é fixo** para os clientes (confirma o item 22). Os **campos obrigatórios são definidos por agente do catálogo**, não por departamento.
38. **Obrigatórios** (fonte: João, 18/12). **Saudação e horário** são obrigatórios para **todos os agentes**. O **encerramento passa a ser OPCIONAL** (muda a 4ª rodada, resposta 4, seção 5.2): sem encerramento, a linha dele **não entra** nas instruções do agente.
39. **Dados da empresa** (fonte: João, 18/12). **Nome, razão social e descrição** são pedidos **uma vez só**, em "Sobre a empresa". Agentes e base **reaproveitam** de lá.
40. **Ids dos campos** (fonte: João, 18/12). Vale o padrão da **lista C2** (`docs/contratos/c2-lista-de-ids.md`), **não** os ids em inglês da E1.4 do Ruda. **O João é o dono do C2** (fecha a T2 do plano).
41. **Decisão 3, faixas de IA** (fonte: João, 18/12). **Três faixas:** melhor = **GPT-6.2 Sol**; intermediária = **GPT-6.1 Terra**; mais barata = **GPT-6 Luna** (o padrão de hoje). O catálogo em `painel/web/src/app/_api/modelos-openai.ts` ainda lista a família GPT-5.6; ele muda na **E5.3**, com os ids conferidos no console da OpenAI. O código **não** muda agora.
42. **Decisão 4, base** (fonte: João, 18/12). Base em **cards com campos**; arquivo é **só complemento, nunca obrigatório**. A **API de conhecimento do cliente fica fora da v2**, registrada como item futuro.
43. **Base: publicar e ativar** (fonte: João, 18/12). **Não são ações separadas.** Na v2, a base publicada vale para os agentes vinculados.
44. **Decisão 6, ElevenLabs** (fonte: João, 18/12). **Fora da v2**, registrado como item futuro.
45. **Decisão 8, histórico** (fonte: João, 18/12). Histórico **agrupado pelas etapas do editor**, mostrando **só o que mudou**, com **antes e depois**, **quem mudou e quando**. A empresa segue o mesmo formato.
46. **Gestor de Atendimento** (fonte: João, 18/12). Vai **coletar os dados da operação**. Fontes no Uppchannel (HelenaCRM, `api.wts.chat`):
    - **Confirmado:** 18 eventos de webhook (atendimento novo, atualizado e concluído; mensagens recebidas, enviadas e atualizadas; contatos e etiquetas; cards do CRM, etapas e notas; pagamentos; modelos de mensagem); rota de listagem de atendimentos com filtros e paginação; no nosso webhook já chegam situação do atendimento, atendente, equipe e UTM.
    - **Fechado pela sondagem só de leitura de 18/12** (conta de homologação; só nomes e tipos, nenhum valor; pedido do João). A API **não** devolve indicadores calculados: `GET /chat/v1/session` e `/chat/v2/session` devolvem os atendimentos um a um, em lista paginada, e **o painel calcula**. Campos de data: `createdAt`, `startAt`, `endAt`, `firstResponseAt`, `lastInteractionDate`, `updatedAt`; tempos: `timeService`, `timeWait`. CSAT: **nenhum campo de nota** apareceu.
    - **A conferir, depois da sondagem:** o campo `classification` (CSAT?); os campos que vieram nulos no atendimento amostrado (entre eles `firstResponseAt`, `timeWait`, `utm`, `channelType` e os `*Details`); os valores de `status` e `windowStatus`; os filtros das rotas; o fuso das datas e a unidade dos tempos.
    - **Detalhe e indicadores propostos:** `docs/especificacoes/gestor-de-atendimento-dados.md`.
    - **Próximo passo [PROPOSTA]:** nova sondagem só de leitura com mais atendimentos da conta de homologação, para ver se os campos nulos vêm preenchidos.
47. **Escopo da base** (fonte: João, 18/12). Proposta enxuta: **3 a 5 cards por agente**, **1 a 3 obrigatórios**, só os formatos que já funcionam (texto, pergunta e resposta, PDF, imagem e link). Era **PENDENTE de aprovação**; **fechado pelo item 53**.
48. **Repositório** (fonte: João, 18/12). **Público** por decisão do time, por enquanto; **voltará a ser privado**. **Nenhum dado real de cliente** entra nele.
49. **EMP-4, confirmado** (fonte: João, 18/12). A estimativa de consumo do editor usa o **rascunho** da empresa; nome fantasia em branco no rascunho faz a linha "Empresa:" usar o **nome interno** (`docs/dados-empresa-emp4.md`, "Decisões tomadas neste bloco").
50. **TOM-2, campo antigo enviado à API** (fonte: João, 18/12). `tom.exemplo`, `tom.formato` ou `tom.notas` enviados por um cliente de API antigo são **recusados com 400**, como o `csat` no SAU-1 (pergunta 2 de `dev-362-tom.md`).
51. **TOM-2, formato do prompt** (fonte: João, 18/12). **Atualizar os retratos**, sem subir `VERSAO_FORMATO`: a v2 não tem agente publicado em produção.
52. **SAU-2, espaços das pontas** (fonte: João, 18/12). Saudação e encerramento têm os **espaços das pontas removidos ao salvar**, como o objetivo. O limite de 119 caracteres é contado **depois** disso, com o texto como escrito (`{{nome}}` conta 8).
53. **Base de conhecimento, E3** (fonte: João, 18/12). **Aprovada a versão enxuta:** **3 a 4 cards por agente**, **de 1 a 3 obrigatórios**, só os formatos que já funcionam (texto, pergunta e resposta, PDF, imagem e link). **Quem programa a E3: Deivity** (trocado pelo item 84: o dono passa a ser o João). Fecha o item 47, que estava PENDENTE (a proposta dizia 3 a 5 cards; vale 3 a 4).
54. **C3, formato de "bloqueia só a publicação"** (fonte: João, 18/12, como dono da E5). A pendência ganha o campo **`bloqueia`**, com os valores **`"publicacao"`** (impede só publicar) e **`"teste_e_publicacao"`** (impede testar e publicar, como as bloqueantes de hoje). `podeTestar` olha só as `"teste_e_publicacao"`; `podePublicar` olha as duas. Fecha a pergunta à E5 do contrato C3.
55. **C8, horário simulado do teste** (fonte: João, 18/12, como dono da E5). O horário simulado do teste vale **também para a transferência fora do expediente**, e o teste **mostra se o horário simulado está dentro ou fora** do horário da equipe. Fecha as duas perguntas à E5 do contrato C8.
56. **Indicador de "testada" e rascunho da empresa** (fonte: João, 18/12, como dono da E5). Mudar o rascunho da empresa marca o agente como **"não testado"**, porque o teste usa o rascunho da empresa. Fecha a pergunta à E5 da seção 6.1 dos contratos.
57. **Aviso de empresa com alterações não publicadas** (fonte: João, 18/12, como dono da E5). O aviso "a empresa tem alterações não publicadas" fica **no topo do editor do agente**. Fecha a primeira parte da pergunta à E5 da seção 6.2 dos contratos.
58. **C10, comparação de versões** (fonte: João, 18/12, como dono da E5). Lista **por etapa do editor**, cada etapa com **os campos que mudaram** e o **antes e depois**. O mesmo formato é usado **também na revisão final antes de publicar**. Fecha as perguntas do C10 sobre a revisão usar a mesma função e sobre o formato por parte.
59. **Regra de trabalho** (fonte: João, 18/12). **Duas frentes em paralelo**: a FRENTE A (API e motor) e a FRENTE B (telas e documentação), em pastas separadas, dividindo o mesmo banco e as mesmas portas, com uma trava para os testes pesados. **Push automático** para a `main` quando o bloco está pronto e **todos os testes pedidos passam**; nunca force push.

### Decisões de 18/12 (rodada 7)

**Fonte de todos os itens desta subseção:** João, 18/12. Os números 54 a 59 são as decisões da E5 (acima).

**Vercel** (`docs/planos/implantacao-vercel.md`). **EM ESPERA desde o item 80**: a publicação vai para o servidor com Docker. Nada foi apagado.

60. **Plano da Vercel** (fonte: João, 18/12). **EM ESPERA (item 80).** **Só Hobby.** Consequências: o Cron roda **1 vez por dia**; a fila depende do aviso e das novas tentativas da **Vercel Queues**; a varredura de jobs travados roda **1 vez por dia**. Termos de uso do Hobby para uso da empresa: **a conferir**, risco aceito pelo João. Conferido em 18/12: a seção 4 dos Termos de Uso da Vercel (`vercel.com/legal/terms`) diz "You shall only use the Services under a Hobby plan for your personal or non-commercial use."
61. **Proteção do painel** (fonte: João, 18/12). **EM ESPERA (item 80).** **Nenhuma proteção da Vercel.** A entrada é só pelo link assinado.
62. **Arquivos** (fonte: João, 18/12). **EM ESPERA (item 80).** Limite de **4 MB** no ambiente da Vercel; no PC continua **20 MB**.
63. **Tempo real na Vercel** (fonte: João, 18/12). **EM ESPERA (item 80).** A tela **consulta de tempos em tempos**. No PC continua o SSE. A regra "o painel nunca faz polling" ganha essa exceção, **só no adaptador da Vercel**.
64. **Meta de velocidade** (fonte: João, 18/12). **EM ESPERA (item 80).** Até **10 s** entre a mensagem chegar e a resposta sair, medida na homologação.
65. **Região** (fonte: João, 18/12). **EM ESPERA (item 80).** **São Paulo** para funções, banco e arquivos. Se algum não tiver, o mais perto (a conferir).
66. **Gasto** (fonte: João, 18/12). **EM ESPERA (item 80).** **Sem limite e sem alerta**, na OpenAI e na Vercel.
67. **Banco** (fonte: João, 18/12). **EM ESPERA (item 80).** **Supabase no plano grátis**, no lugar do Neon. Risco: o projeto **pausa sem uso** e precisa ser reativado.
68. **API e motor** (fonte: João, 18/12). **EM ESPERA (item 80).** Proteção da Vercel entre os dois. O motor fica num **projeto separado, com Deployment Protection**; a API envia o cabeçalho `x-vercel-protection-bypass` com o segredo da variável `VERCEL_AUTOMATION_BYPASS_SECRET`. Conferido em 18/12 na documentação da Vercel: o Hobby permite proteger a produção (escopo "All Deployments", em todos os planos), e a Protection Bypass for Automation existe em todos os planos.

**Regras** (`docs/especificacoes/dev-364-regras.md`):

69. **Etapa "Respostas padrão"** (fonte: João, 18/12). Id da etapa `regras`. Ids novos: `regras.temasEvitar` e `regras.informacoesMencionar` (o João é dono do C2; `c2-lista-de-ids.md` atualizado). Itens: o mecanismo atual (300 caracteres por item, até 50). "Transferência liberada" = **permitida no catálogo e ligada pelo cliente**. Todos os temas vão para o destino do catálogo. Transferência desligada com temas cadastrados: pendência que **bloqueia só a publicação**. A checagem olha **só as quatro listas e as regras visíveis da Upp**. Checagem real: **GPT-6 Luna**, chave da empresa, **até 15 s**; o texto da instrução fica **PENDENTE** para a Upp. Falha ou demora da IA: **a publicação segue** e a auditoria registra que a checagem não rodou. Tela: a frase da IA sob um título fixo, com os itens destacados. A Upp também pode "publicar mesmo assim", com auditoria de quem confirmou. Auditoria sem o texto das regras basta. A versão guarda a marca **"publicada com conflito confirmado"**. O resultado da checagem fica guardado numa tabela.

**Quem é o agente** (`docs/especificacoes/dev-364-quem-e-o-agente.md`):

70. **Etapa "Quem é o agente"** (fonte: João, 18/12). Id `quem`, **a primeira do editor**. Id novo `objetivo.id`. Texto curto: **300, fixo para todos**. O catálogo marca `objetivo.id` como obrigatório; a pendência de obrigatório vem da regra geral da E1.4. Catálogo sem objetivos: mostra só o texto curto. Objetivo retirado do catálogo **bloqueia a publicação** até escolher outro. Sem "função" separada para o cliente. Mudar o texto do objetivo no catálogo deixa o teste desatualizado. O nome do agente fica na Identidade. A lista de agentes mostra o título do objetivo.

**Habilidades** (`docs/especificacoes/dev-364-habilidades.md`):

71. **Etapa "O que o agente faz"** (fonte: João, 18/12). Transferir e concluir contam como **escrita no Uppchannel** e só valem **depois da homologação**. Antes dela, a habilidade aparece **travada, com "Em breve"**. No modo demonstração, a marca de homologação é dispensada. **Só a Upp** marca e desmarca, com auditoria; mudança de código não tira a marca sozinha. Roteiro e evidência do teste real entram no roteiro da **VER-9** (evidência num documento no repositório, sem token nem dado de cliente). "Quando usar": **opção A**, um texto por habilidade no agente do catálogo. Configuração padrão por habilidade no catálogo: sim, **o Deivity faz na E1.1** depois do PR #4 (trocado pelo item 84: a E1 é do João). Ajustes do cliente: os que o perfil deixar editar. A trava por empresa continua, na Área da Upp. Nomes de rotas e caminhos ficam com quem implementar.

### Decisões de 18/12 (rodada 8; registradas pela FRENTE A)

72. **SAU-4, `{{empresa}}` nas instruções** (fonte: João, 18/12). O compilador troca o `{{empresa}}` da saudação e do encerramento por um **marcador novo do sistema**, e o **motor** troca esse marcador a cada execução pelo nome que o painel manda num **campo novo e opcional de `empresa`** (nome fantasia publicado no atendimento, do rascunho no teste; sem subir `versao_contrato`). `{{nome}}` é trocado na compilação. `neutralizar` passa a proteger também o marcador novo.
73. **E5.3, esforço dos modelos GPT-6** (fonte: João, 18/12). GPT-6.2 Sol, GPT-6.1 Terra e GPT-6 Luna funcionam **como a família 5.6**: raciocínio com esforços `low`, `medium` e `high`, sem marca de formatação. Os ids e os esforços ficam marcados **"conferir no console da OpenAI"**.
74. **E5.3, modelo dos perfis padrão** (fonte: João, 18/12). Os perfis padrão do seed passam de `gpt-5-mini` para **`gpt-6-luna`** (a faixa "mais barata", padrão). Os modelos antigos **continuam** no catálogo. O banco de desenvolvimento é recriado.
75. **Implantação na Vercel** (fonte: João, 18/12). O projeto inteiro (painel, API e motor) vai para a **Vercel**, para mostrar aos superiores e **homologar com a Upp com testes reais**. O caminho atual (Docker, servidor próprio) **continua** para desenvolvimento e testes no PC. Plano em `docs/planos/implantacao-vercel.md` (Frente C). Os blocos VER entram na fila da Frente A **depois dos atuais**. **EM ESPERA (item 80).**
76. **Contas da implantação** (fonte: João, 18/12). Conta da Vercel: **do João**. OpenAI: **conta da Upp**, com chave e limite **só da homologação**. Uppchannel: a **conta de homologação que já existe**. Acesso: **só equipe e Upp**. Endereço: **o padrão da Vercel**. **EM ESPERA (item 80).**
77. **Regras que continuam valendo** (fonte: João, 18/12). "Sem chamada paga" e "nada em produção" **continuam valendo no PC** e **até o João liberar a publicação**.

### Decisões de 18/12: hospedagem e painel dentro do UppChannel

(`docs/planos/implantacao-vercel.md`; registrado pela FRENTE C a pedido do João, exceção à regra da frente. Os itens 72 e 73 pedidos pelo João viraram 78 e 79, porque a rodada 8 da FRENTE A já usava 72 a 77.)

78. **Hospedagem do Wesley** (fonte: João, 18/12). **Corrigido pelo item 85:** a parte "Vercel com Supabase" não foi confirmada. Texto original: o projeto do Wesley já roda na **Vercel com Supabase** e tem a página **dentro do UppChannel**. Usar como **referência** para a entrada pelo UppChannel e, **se a conta for da Upp e Pro**, para os projetos novos. **Não substituir nada que esteja no ar.** **PENDENTE com o Wesley:** dona e plano da conta, se há clientes usando, endereço do UppChannel onde a página aparece, acesso de leitura ao repositório.
79. **Painel dentro do UppChannel** (fonte: João, 18/12). **Permitido.** Só o endereço do UppChannel pode exibir o painel (lista por variável de ambiente); o resto continua proibido. Bloco VER-10 no plano da Vercel, dono FRENTE A.

### Decisões de 18/12: publicação no servidor com Docker

(Registrado pela FRENTE C a pedido do João, exceção à regra da frente. O João pediu os números 72 a 75; viraram 80 a 83, porque 72 a 79 já estavam em uso.)

80. **Publicação** (fonte: João, 18/12). A v2 vai para o **servidor com Docker** onde hoje roda a v1 (`agents.absolutatecnologia.com.br`), usando os scripts de `implantacao/`. O plano da Vercel (`docs/planos/implantacao-vercel.md`) fica **EM ESPERA**, marcado no topo dele e nos itens 60 a 68. **Nada é apagado.**
81. **Painel dentro do UppChannel** (fonte: João, 18/12). Permitido **só para `https://app.uppchannel.com.br`** (lista por variável de ambiente); o resto continua proibido. Completa o item 79 com o endereço.
82. **A v1** (fonte: João, 18/12). O repositório `UppIA-lab/uppia` **não tem clientes usando**; a v1 **pode ser substituída**, com **backup antes**.
83. **Roteiro de homologação** (fonte: João, 18/12). `docs/planos/roteiro-homologacao-ver9.md` **continua valendo**, trocando "ambiente da Vercel" por **"servidor com Docker"**. **Saem os riscos do Hobby e do Supabase.**

### Decisões de 18/12: correção do item 78

(Registrado pela FRENTE C a pedido do João, exceção à regra da frente.)

85. **Correção do item 78** (fonte: João, 18/12). O repositório `UppIA-lab/uppia` é **a própria v1** e **não tem Vercel nem Supabase**. A implantação que existe nele é **servidor com Docker** (`implantacao/`). A frase "o projeto do Wesley roda na Vercel com Supabase" **não foi confirmada**. A v1 também **proíbe ser exibida dentro de outro site** (`frame-ancestors 'none'`), então não serve de referência para o painel dentro do UppChannel (VER-10). Os itens 75 e 76 (Vercel) ficam **EM ESPERA** pelo item 80.

### Decisões de 18/12: Gestor de Atendimento e cards dos 4 modelos em rascunho

(Registrado pela FRENTE C a pedido do João, exceção à regra da frente. Documentos: `docs/especificacoes/gestor-de-atendimento-dados.md` e `docs/especificacoes/cards-base-modelos-em-rascunho.md`.)

86. **Gestor de Atendimento, como recebe os números** (fonte: João, 18/12). **Opção (a):** uma **habilidade nova, só de leitura**. O painel busca os dados no Uppchannel, calcula os indicadores e entrega ao agente **só os números**.
87. **Gestor de Atendimento, metas e prazos** (fonte: João, 18/12). **Configurados pela Upp**, **bloqueados para o cliente**. O card `metas-prazos` **sai**.
88. **Gestor de Atendimento, indicadores por atendente** (fonte: João, 18/12). **Mostrar.** **PENDENTE técnico:** a sondagem só traz o `userId`; como obter o nome do atendente fica **a conferir**.
89. **Cards aprovados como estão** (fonte: João, 18/12): **Vendedor, Customer Success e Suporte**, 4 cards cada, 3 obrigatórios.
90. **Vendedor** (fonte: João, 18/12). **Mantém "Perguntas frequentes"**; concorrência e materiais de venda **não entram**.
91. **Customer Success** (fonte: João, 18/12). Cobrança, planos e SLA **não entram na base** (cobrança é do Financeiro; SLA é da Upp).
92. **Gestor de Atendimento, 2 cards** (fonte: João, 18/12). Aceito **só neste modelo**: `equipes-responsaveis` **obrigatório** e `criterios-qualidade` **recomendado** (não obrigatório), porque o modelo não atende cliente final e recebe os dados do Uppchannel. **Exceção à regra do item 53** (3 a 4 cards).
93. **Exemplos dos cards** (fonte: João, 18/12). Os que estavam PENDENTE viram **exemplos inventados, sem dado real**, como nos 4 aprovados. Escritos pela FRENTE C no documento dos cards.
94. **Gestor e cards, detalhes** (fonte: João, 18/12). `criterios-qualidade` entra com **`obrigatorio: false`**, como as "Perguntas frequentes" dos 4 aprovados; **sem formato novo**. Os cards entram no `CARDS_BASE` pela **FRENTE A**, depois da cadeia de PRs (#4, #7, #9, #10). A habilidade nova do Gestor (item 86) é da **FRENTE A**, que escreve a especificação antes de programar. Nome do atendente (item 88): continua **a conferir**. Valores de metas e limites (item 87): **PENDENTE com a Upp**.
95. **Servidor da v1 e troca** (fonte: João, 18/12). A v1 roda num servidor da **DigitalOcean** (IP `137.184.202.121`, conferido pelo DNS e pelo registro do IP). O DNS do domínio é da **Ostec**. **Ninguém da equipe tem acesso SSH hoje**; o João está perguntando ao Wesley quem tem a conta da DigitalOcean. Nomes da v2: **`personalizador`** e **`/opt/personalizador`**. Backup e `.env` da v1: **no drive do João**, nunca no repositório. A v1 só é apagada **depois de a v2 rodar uma semana sem problema**. Caminho alternativo, se ninguém tiver a conta: **servidor novo do João na DigitalOcean**, com a v1 intacta; nesse caso, backup e troca de nomes deixam de ser necessários (`docs/planos/troca-v1-v2-servidor.md`, TRC-10).
96. **Troca direta** (fonte: João, 18/12). **Decidido:** troca direta **no mesmo servidor da v1**, **sem segundo endereço de teste**. O TRC-3 e o TRC-10 saem do caminho principal e ficam como alternativa. A conta da DigitalOcean é **da Upp**; o João está conferindo o acesso. DNS conferido na Ostec: os registros `agents` e `personalizador` **já apontam para o IP da v1**; nada a mudar no DNS. A v1 é **parada (`stop`), nunca apagada**, até a v2 rodar uma semana. Passos: lista de conferência em `docs/planos/troca-v1-v2-servidor.md`.
97. **Reconhecimento do servidor da v1, só leitura** (fonte: João, 18/12). Ubuntu 26.04; **1,9 GB de RAM** (841 MB em uso), swap de 2 GB; disco de 67 GB com 58 GB livres. Projeto do Compose **`uppia`**, em `/opt/uppia/implantacao/docker-compose.producao.yml`; 5 contêineres (web, api, motor, proxy, banco), todos saudáveis. Proxy `caddy:2.11-alpine` nas portas 80 e 443; banco `pgvector/pgvector:pg16`. Volumes `uppia_banco-dados`, `uppia_api-uploads`, `uppia_api-logs`, `uppia_caddy-config` e `uppia_caddy-dados`; **o backup inclui o volume de uploads**. Só a v1 roda no servidor. O João tem SSH como root, por senha. **Risco:** construir a v2 no servidor com 1,9 GB pode faltar memória; **plano B:** aumentar o droplet para 4 GB antes da troca.
98. **Entrada sem assinatura para contas cliente** (fonte: João, 18/12). O app do UppChannel **não assina o link de entrada**. Por isso a v2 **volta a aceitar entrada sem assinatura, só para contas cliente**, pela variável **`ENTRADA_SEM_ASSINATURA`**, **desligada por padrão**. A **conta Upp continua exigindo link assinado**. **Risco aceito:** quem souber o id de uma empresa entra nela. **Mitigação:** limite de entradas por IP e auditoria de cada entrada. Bloco com a **FRENTE A**.
99. **Implantação da v2 no servidor: FEITA** (fonte: João, 18/12). A v2 (`main` em 794fc5c) está no ar em `https://agents.absolutatecnologia.com.br`, **no lugar da v1**, e o João entrou como MASTER. **Nomes:** ficaram `uppia` e `/opt/uppia`, **não** `personalizador` (muda o item 95): a v1 foi movida para `/opt/uppia-v1` (código, `.env` e backups) e as imagens dela foram marcadas `:v1`. **O banco da v1 foi apagado depois do backup** (dump e `.env` no drive do João); muda o "parada, nunca apagada" do item 96. Imagens montadas no PC do João com `enviar-imagens.sh` (servidor com 1,9 GB, sem aumentar; perfil `2gb`). **Primeiro MASTER: o João**, por bootstrap. **Defeito achado:** o `gerar-link.sh` precisa de `--conta-upp` (com a FRENTE A). Registro em `docs/operacao.md`, seção 7; plano ajustado em `docs/planos/troca-v1-v2-servidor.md`.
100. **Depois da implantação** (fonte: João, 18/12). O volume `uppia_api-uploads` da v1 **foi apagado**; antes, foi copiado para `uppia-uploads-antes-v2.tar.gz` (87 bytes: o volume estava vazio), que fica em `/opt/uppia-v1/backups` e não foi para o drive, por não ter conteúdo. **Ainda não feitos:** segundo MASTER, link e webhooks no UppChannel e homologação; o link do UppChannel espera o bloco da entrada sem assinatura (item 98, FRENTE A). `/opt/uppia-v1` e as imagens `:v1` ficam no servidor **até 25/12** e só são apagados com autorização do João. **Nomes no servidor não mudam:** a v2 ficou com `uppia`; o TRC-1 foi descartado (`docs/operacao.md`, seção 8, atualizada pela FRENTE C).

### Decisões de 18/12: donos das tasks do Deivity

84. **Donos** (fonte: João, 18/12). O **Deivity saiu do projeto**. O **João** passa a ser o dono de **E1 (catálogo), E1.4, E3, E7.1 e E7.5**. As branches dele (`feat/e1-catalogo`, `feat/e1-4-pendencias`, `feat/e3-base-cards`, `feat/e3-1-tela-conhecimento`; PRs #4, #7, #9 e #10) ficam com a FRENTE A, que pode corrigir o código delas. O que estava como pergunta "ao dono" da E1, E1.4 ou E3 vira decisão do João.

### O que fica em aberto

- **Gestor de Atendimento (item 46):** a sondagem de 18/12 fechou os três pontos "a conferir"; seguem abertos os campos nulos, o `classification` (CSAT?) e o nome do atendente (item 88). Como o agente recebe os números foi decidido no item 86 (`docs/especificacoes/gestor-de-atendimento-dados.md`, seções 5 e 6).
- **Termos do Hobby (item 60):** EM ESPERA (item 80). os Termos de Uso da Vercel restringem o Hobby a uso pessoal ou não comercial. O João aceitou o risco; fica registrado.
- **Supabase grátis (item 67):** EM ESPERA (item 80). o projeto pausa sem uso. Quem reativa, e como a homologação descobre que pausou, fica para a VER-1.
- **Proteção da API (item 68):** EM ESPERA (item 80). o item protege o motor. Se o projeto da API também ganhar proteção, o *rewrite* do painel e o webhook do Uppchannel também precisam do cabeçalho de passagem. Fica para a VER-8.
- **Segredo de passagem (item 68):** EM ESPERA (item 80). a documentação diz que a Vercel grava `VERCEL_AUTOMATION_BYPASS_SECRET` só nas implantações do **próprio** projeto protegido (o do motor). A API, em outro projeto, precisa de uma cópia do segredo numa variável dela (a conferir na VER-7).
- **Cron no motor protegido (item 68):** EM ESPERA (item 80). a conferir se a chamada do Cron da Vercel passa pela Deployment Protection do próprio projeto.
- **Instrução da checagem de conflito (item 69):** texto PENDENTE para a Upp.
- **Wesley (item 78, corrigido pelo 85):** onde roda a página do Wesley dentro do UppChannel, se houver, fica a conferir com ele. O endereço do UppChannel já está decidido (item 81).

### Efeito nas tasks

- **TOM-2, SAU-2, SAU-4 e SAU-5:** deixam de esperar o dono do C2 (item 40). TOM-2 e SAU-2 **podem começar já**; SAU-4 espera só o SAU-2 e o texto da Upp; SAU-5 espera só o SAU-2.
- **SAU-2 e SAU-4 (item 38):** o encerramento pode ficar vazio; sem encerramento, a linha dele não entra nas instruções.
- **SAU-3 (item 38):** só a pendência de saudação; sai `ENCERRAMENTO_OBRIGATORIO`. Continua esperando a E5 e a E1.4.
- **TOM-3 (item 38):** encerramento vazio não quebra a regra da troca de tom nem conta como "editado".
- **HOR-3, HOR-4 e HOR-7 (item 40):** saem do C2; HOR-3 continua esperando a E1.4 e a E5, e HOR-4 e HOR-7 seguem atrás do HOR-3.
- **HIS-1 e HIS-3 (item 45):** decisão 8 respondida.
- **TOM-2 (itens 50 e 51):** campo removido recebe 400; retratos atualizados sem subir `VERSAO_FORMATO`. Feito (na `main`).
- **C1 (itens 35 a 37):** o departamento sai do agente do catálogo; a obrigatoriedade é por agente.
- **E1.2 (item 36), E3 (itens 42, 43, 47 e 53), E5.3 (item 41) e E1 (itens 35 e 46):** de outros donos; registrado aqui como aviso. A E3 é do João (item 84; o item 53 dizia Deivity).
- **VER-1 a VER-9 (itens 60 a 68):** o plano `docs/planos/implantacao-vercel.md` recebe um quadro de alinhamento com estas decisões. Supabase no lugar do Neon (VER-1); Hobby (VER-4 e VER-6, com Cron diário e a fila apoiada nas novas tentativas da Queues); 4 MB (VER-3); consulta periódica só no adaptador da Vercel (VER-5); meta de 10 s (VER-6); motor protegido (VER-7).
- **E4.4 e E4.5 (item 69), E4.1 (item 70), E4.8 e E4.9 (item 71):** as três especificações recebem um quadro de alinhamento no topo. C2 com `regras.temasEvitar`, `regras.informacoesMencionar` e `objetivo.id`.
- **E1.1 (item 71):** a configuração padrão por habilidade e o texto "quando usar" no catálogo são do João (item 84), depois do PR #4.
- **VER-10 (item 79):** bloco novo no plano da Vercel, dono FRENTE A: `frame-ancestors` com a lista da variável, cookie `SameSite=None; Secure; Partitioned` quando embutido, plano B "Abrir em nova aba" para o Safari. Depende do VER-8 e do endereço do UppChannel (item 78).
- **Publicação no servidor com Docker (itens 80 e 82):** plano novo `docs/planos/troca-v1-v2-servidor.md`. Os blocos VER-1 a VER-9 ficam em espera; o VER-10 (painel dentro do UppChannel) não depende da Vercel e vale também no servidor, com `https://app.uppchannel.com.br` na lista (item 81).
- **Roteiro de homologação (item 83):** ajustado para o servidor com Docker.
- **VER-10 (item 85):** a referência "projeto do Wesley na Vercel com Supabase" sai do plano; a v1 não serve de referência para o painel embutido (`frame-ancestors 'none'`). Itens 75 e 76 em espera.
- **SAU-3, HOR-3 e EMP-5 (item 54):** deixam de esperar a E5 (formato decidido); continuam esperando a E1.4 (C3).
- **HOR-6 (item 55):** deixa de esperar a E5; o horário simulado vale para a transferência, e o teste mostra se está dentro ou fora.
- **EMP-4 (item 56):** o indicador de "testada" passa a considerar o rascunho da empresa; deixa de esperar a E5.
- **EMP-6 (item 57):** o aviso fica no topo do editor do agente; deixa de esperar a E5 para o lugar.
- **HIS-1 e HIS-3 (item 58):** deixam de esperar a E5; comparação por etapa do editor, com antes e depois, também na revisão final.
- **SAU-4 (item 72):** troca de `{{empresa}}` pelo motor, com campo novo e opcional em `empresa`; atualiza o `contrato/README.md`.
- **E5.3 (itens 73 e 74):** três modelos GPT-6 no catálogo, como a 5.6; perfis padrão com `gpt-6-luna`; banco recriado.
- **VER-1 a VER-9 (itens 75 a 77):** saem da fila da FRENTE A (itens 80 e 82: a v2 vai para o servidor com Docker da v1). Nada é publicado sem o João liberar.
- **E3 e E1 (itens 86 a 93):** cards dos 4 modelos em rascunho fechados (Gestor com 2 cards, exceção ao item 53); a FRENTE A passa os cards para o `CARDS_BASE` do seed depois da cadeia de PRs (item 94). Gestor de Atendimento ganha uma habilidade nova só de leitura (item 86): dona FRENTE A, com especificação antes de programar (item 94).
- **Implantação da v2 (item 99):** feita. Para a FRENTE A: o `gerar-link.sh` precisa de `--conta-upp`; o `docs/operacao.md`, seção 8 ("Nomes no servidor"), ficou desatualizado; voltar para a v1 agora exige outro nome de projeto e restauro do dump (plano da troca, seção D).
- **Entrada sem assinatura (item 98):** **feito** (FRENTE A): `ENTRADA_SEM_ASSINATURA` com o aceite `ENTRADA_SEM_ASSINATURA_ACEITO=sim`, só contas cliente; `gerar-link.sh` sem exigir `--conta-upp`; `docs/operacao.md` (seção 4.1) e TRC-5 atualizados. Ligar no servidor é decisão do João. Era: bloco da FRENTE A. Muda o que dizem a regra "não existe modo de entrada sem assinatura" do `docs/operacao.md` e o TRC-5 do `docs/planos/troca-v1-v2-servidor.md`. A tag `rodada-4-fechamento` do projeto antigo tinha `ENTRADA_SEM_ASSINATURA` com o par de aceite `ENTRADA_SEM_ASSINATURA_ACEITO` (commit d2dc1e1), que pode servir de referência.
- **E1, E1.4, E3, E7.1 e E7.5 (item 84):** o João é o dono. Os PRs #4, #7, #9 e #10 são conferidos e corrigidos pela FRENTE A; o João junta na ordem #4, #7, #9, #10. As tasks do João que esperavam "o dono da E1.4" ou "o dono da E3" passam a esperar a decisão do João ou o PR correspondente.

---

## 6. Minhas tasks: livres e bloqueadas depois destas respostas

Entregáveis E2, E4, E6 e E8, conforme `docs/plano-v2-joao.md`.

### Livres

| Task | Situação |
|---|---|
| **E2.1** Tela de tom | Livre. P1 respondida (6 estilos). P2 respondida (rodada 5, seção 5.3): "Formato das respostas" e "Notas de tom" saem da tela de tom e da configuração do agente (`tom.formato` e `tom.notas` deixam de existir; item 19). |
| **E2.2** Sugestões a partir do tom | Livre para o mecanismo, só por tom. Textos como rascunho "RASCUNHO PARA APROVAÇÃO DA UPP". Separar por departamento: o departamento não é fixo no catálogo e depende do nome da equipe que o cliente dá na plataforma (seção 5.3, item 22); por qual campo esse nome chega ao painel, a conferir com a E1.1. |
| **E4.2** Identidade | Livre depois da E2.2. |
| **E4.3** Saudação e encerramento | Livre: orientação ao agente, sem mensagem fixa e sem mexer no webhook. Saudação só na primeira mensagem, encerramento só no fim do atendimento; os dois obrigatórios para publicar; a despedida da ação "concluir atendimento" prevalece (4ª rodada). Limite de 119 caracteres cada, fixo para todos os agentes e contado no texto como escrito (rodada 5, seção 5.3, itens 9 e 20). |
| **E4.4** Respostas padrão | Livre para especificar. P8 e P9 aprovadas e decisão 9 respondida (rodada 5, seção 5.3, item 23): o cliente adiciona "Outras regras" (itens curtos), "temas a evitar" (só com a transferência liberada) e "sempre mencionar", numa etapa só. Os temas a evitar dependem do destino da transferência no catálogo (abaixo, em Bloqueadas). |
| **E4.5** Validação de regras conflitantes | Livre para especificar. Conflito checado com IA ao publicar (decisão 9); em desenvolvimento, só no modo demonstração, sem chamada paga. A P9 vale pela estrutura; a justificativa "sem IA" foi trocada (item 23). Se a IA apontar conflito, a publicação para e mostra o conflito, mas o gestor pode confirmar e "publicar mesmo assim"; a confirmação fica registrada na auditoria (itens 32 e 34). |
| **E4.6** Horários (tela) | **Passa a livre**, inclusive a obrigatoriedade para publicar, igual para todos os departamentos. Por dia, várias faixas, sem feriados, fuso de Brasília, horário no agente (mudar exige publicar). Fim pode ser "24:00" (meia-noite em dois dias); sobrepostas são juntadas ao salvar (4ª rodada). Pendente: texto padrão da mensagem fora do expediente. |
| **E4.7** Horários no motor | **Livre**, sem webhook. Reescrever `INSTRUCAO_HORARIO_ATENDIMENTO`, usar o horário do agente (na versão) e, fora do horário, recusar uma vez a transferência sem despedida e na segunda enviar o aviso padrão. Borda [início, fim); 24:00 e 00:00 do dia seguinte contínuos (4ª rodada). Depende do contrato C8 da E5 (horário simulado) e de acrescentar o horário ao manifesto. Pendentes só de texto (recusa e aviso padrão). Versão do contrato decidida: `horario` opcional, sem subir a `versao_contrato`; malformado é ignorado com log (rodada 5, seção 5.3). O João atualiza `contrato/` no mesmo trabalho (item 21). |
| **E4.11** Dados cadastrais | Livre. Tela própria, fora do editor, com **Razão social, Nome fantasia**, CNPJ, setor, diferenciais e público-alvo; gestor e Upp editam e **publicam**; **rascunho e publicação próprios** (substituem o salvar automático), com aviso "vale para todos os agentes a partir de agora" (texto a aprovar pela Upp). O campo de horário sai sem migração. **Resta só:** a espera da E3 para retirar "Produtos e serviços" (T8). Sem CNPJA: preenchimento manual (decisão 5, rodada 5, seção 5.3). Pendente de texto, sem bloquear: aviso ao publicar a empresa (a Upp aprova). Texto da pendência "empresa nunca publicada" já aprovado. |
| **E4.12** Dados cadastrais (sem CNPJA) | **Banco e rotas feitos** (EMP-2 e EMP-3, na `main`: ea12cb7 e 34e0f8e; seção 5.3, itens 24 a 30). Falta ligar às instruções e ao teste (EMP-4) e a pendência de publicação (EMP-5). Livre sem CNPJA. Razão social e Nome fantasia substituem `nome`; CNPJ com dígitos verificadores, sem unicidade (4ª rodada); gestor e Upp editam e publicam; rotas gravam **rascunho**; ação de **publicar**; atendimento lê o **publicado** e o teste lê o **rascunho** (o motor não muda); leitura do estado "rascunho diferente do publicado" para o aviso do editor; pendência bloqueante "empresa nunca publicada" para publicar agente; linha Razão social no bloco "Dados da empresa" com a instrução "só se perguntarem" (o CNPJ fica só no cadastro). Modelo de dados novo no molde das versões dos agentes (T12, rodada 5); "descartar rascunho" existe; nome da conta = nome fantasia publicado (antes da 1ª publicação, `Tenant.nome`, o nome interno da conta definido pela Upp na criação, que continua existindo e que só a Upp muda; itens 18 e 33); o segundo gestor a salvar recebe aviso e recusa. Sem CNPJA (decisão 5, rodada 5, seção 5.3). |
| **Histórico da empresa** (task nova na E6, proposta) | Livre na estrutura: lista de versões, o que mudou e voltar a uma versão (gera rascunho; confirmado na 4ª rodada). Mesmo formato do histórico do agente (decisão 8) e sem paginação (rodada 5, seção 5.3). O modelo de versões, a lista e o restaurar já estão na `main` (EMP-2 e EMP-3); ver o conteúdo de uma versão e comparar são da DEV-366 (item 27). Separado do histórico dos agentes. |
| **E6.1** e **E6.2** (estrutura) | Livres: estrutura e diferença por parte. **Passa a valer sem exigir teste** ao restaurar (só aviso). |
| **E8.1** Guia (formato e busca) | Livre. Escopo decidido (só guia escrito, com busca). P15 respondida: abre filtrado pela etapa atual; o guia da Upp é separado (rodada 5, seção 5.3). |

### Bloqueadas

| Task | Motivo |
|---|---|
| **E4.1** "Quem é o agente" | Depende do contrato da E1.1. Decisão 1 e P17 respondidas na rodada 5 (seção 5.3); os agentes do catálogo não têm departamento fixo (item 22). A lista de objetivos é do agente do catálogo, definida pela Upp (item 31). |
| **E4.4** (temas a evitar) | O destino da transferência dos temas a evitar é definido pela Upp no catálogo (P8): depende do contrato da E1.1 (C1). O resto da E4.4 está em Livres. |
| **E4.8** Habilidades com sim ou não | Depende do contrato da E1.1. P10 aprovada (rodada 5, seção 5.3): só no editor do agente. |
| **E4.9** Habilidade preenche o comportamento | Depende da E1.1. Décima decisão respondida (rodada 5, seção 5.3): habilidades que escrevem no Uppchannel só são liberadas depois de um teste com token real numa conta de homologação. |
| **E4.11** (retirar produtos e serviços da empresa) | Espera a E3 ter o lugar novo (T8, C6). É o único bloqueio que resta em E4.11 (a CNPJA saiu: decisão 5, rodada 5). Os pendentes da P12 não bloqueiam mais. |
| **E4.7** (fechamento) | Texto da recusa e aviso padrão (aprovação da Upp) **PENDENTES**. Não travam a tela (E4.6). A versão do contrato foi decidida (rodada 5, seção 5.3). |
| **E6.1 e E6.2** (agrupamento e exibição finais) | Decisão 8. A parte "base" depende da E3 (C5). |
| **E8.1** (conteúdo final do guia) | Escrito por último, com as telas estáveis. |

### Encerrada

| Task | Situação |
|---|---|
| **E8.2** Assistente de IA | Fora da v2 por decisão do Luciano. O mapeamento fica só como registro no branch `docs/joao-mapeamento-assistente`. |
| **E4.10** Pesquisa de satisfação (mecanismo) | Fora da v2 por decisão do João (18/12): sem bloco na tela, sem opção; concluir manda sempre `NEVER`. A P11 deixa de existir. |
| **E4.13** Pesquisa desligada por padrão | Fora da v2 pelo mesmo motivo: a pesquisa nunca é enviada. |
| **E4.11 e E4.12** (consulta pela CNPJA) | Fora da v2 pela decisão 5 (rodada 5, seção 5.3): sem CNPJA, dados da empresa preenchidos à mão. |

---

## 7. Avisos para o time

1. **Dono da E5:** publicar sem teste vale também para versão restaurada; o aviso recomendando testar é da E5 (P14).
2. **Dono da E1 e quem mexe no atendimento:** o atendimento **não** corta fora do horário e a E4.7 **não** mexe no webhook (T5 substituída). O motor ganha uma conferência na ferramenta de transferência e o manifesto ganha o horário do agente (mudança de contrato painel e motor).
3. **Quem faz a fundação e o banco:** a v2 começa do zero e só com clientes novos; o campo `tenants.horario_atendimento` (migração 0038) **não é migrado nem mantido**. Conferir se a coluna entra no banco limpo (seção 1).
4. **Painel de referência:** ele diverge do Luciano em dois pontos, a mensagem fixa fora do expediente e a exigência de teste ao restaurar. Vale a resposta do Luciano.
5. **Dono da E5 precisa saber:** (a) **a conversa de teste usa o rascunho da empresa** (hoje lê o cadastro atual, `enviar-mensagem-teste.use-case.ts:129`; contrato C8) e (b) **publicar um agente exige que a empresa tenha sido publicada ao menos uma vez** (uma pendência bloqueante a mais na validação de publicação e na revisão final). Também: o editor do agente mostra um aviso simples de empresa com alterações não publicadas, com link para a tela da empresa, ao lado do aviso de ajustes não publicados do agente.
6. **Plano e perguntas:** a incorporação em `docs/plano-v2-joao.md` e `docs/perguntas-prioritarias.md` é da outra máquina. Linhas afetadas: T5, P1, P3, P7, P14, P12, decisão 7, E2.1, E2.2, E4.3, E4.6, E4.7, E4.11, E4.12, E6.1, E6.2, E8.2, mais a task nova do histórico da empresa. Pelas decisões do João de 18/12: E4.10, E4.13 e P11 (pesquisa fora da v2). Também vale a premissa nova: v2 do zero, sem dados de produção. Pela rodada 5 (seção 5.3): T11, T12, P2, P8, P9, P10, P13, P15, P17 e as decisões 1, 5, 9 e a décima. Pelos itens 18 a 23 da mesma seção: C1 (departamento fora do catálogo), E2.1, E2.2, E4.1, E4.3, E4.4, E4.5 (conflito com IA ao publicar, não ao salvar), E4.7, E4.12, P2 (campos fora da configuração), P9 (justificativa trocada) e P17 ("lista do departamento"). Pelos itens 24 a 33: E4.12 (EMP-2 e EMP-3 feitos), P17 (lista de objetivos do agente do catálogo), E4.5 (conflito bloqueia a publicação) e `Tenant.nome` (só a Upp muda). Pelo item 34: E4.5 (o gestor pode confirmar e "publicar mesmo assim", com registro na auditoria).
