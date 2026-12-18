# Ordem de implementação das tasks do João

> Plano de trabalho: em que ordem construir o que as especificações descrevem. Só documentação.
> Tasks: DEV-362 (tom), DEV-364 (saudação e encerramento, pesquisa, horários, dados da empresa), DEV-366 (histórico) e DEV-368 (guia).
> Fontes, todas na `main`:
> - `docs/especificacoes/*.md`: de onde vêm os arquivos, os testes e as linhas de cada bloco.
> - `docs/contratos/contratos-joao-com-outras-tasks.md` ("contratos").
> - `docs/plano-v2-joao.md` ("plano").
> - `docs/respostas-luciano-2026-12-17.md` ("respostas").
> - `docs/fundacao.md`, para as etapas da base.
>
> Não repete o que o plano já diz. A ordem geral está no plano (seção 5), as tasks e a origem de cada uma na seção 2, os contratos na seção 3 e as colisões de arquivo na seção 4. As linhas citadas são as das especificações: API e motor na base, web no antigo (f25a563) até a etapa 4 trazer o web.
> Tudo o que é sugestão deste documento está marcado **[PROPOSTA]**.

## Como ler

Cada task é quebrada em blocos, na ordem em que devem ser feitos: modelo e migração, API, motor, web, testes. Cada bloco traz:

- **Arquivos:** tirados da tabela de arquivos da especificação (seção 7). **(a)** existe hoje, **(b)** só no histórico do antigo, **(c)** novo.
- **Testes primeiro:** tirados da seção 6 da especificação.
- **Depende de:**
  - decisão já tomada, com a fonte;
  - contrato em aberto (C2, C3, C8, C10, E1.1, E5...);
  - texto que a Upp precisa aprovar ("rascunho parte 1" ou "parte 2", seção);
  - etapa 4 (telas).
- **Situação:**
  - **pode começar já:** API ou motor que não esperam nada;
  - **espera etapa 4:** precisa do web na base;
  - **espera resposta de <quem>.**

Um texto ainda não aprovado **não** impede de construir o mecanismo. O texto entra marcado como PENDENTE até a Upp aprovar (plano, seção 5, itens 7 e 9).

**Estado da base usado aqui (`main`, depois de a5d62f2):**
- etapas 1 a 3 da fundação feitas: banco, API e motor;
- a etapa 4 (telas) ainda não começou (`docs/fundacao.md`, seção 3);
- os testes de aceite já estão na base, em `scripts/aceite/` (`agentes.test.mjs`, `empresas.test.mjs`, `teste-publicacao.test.mjs` e outros). A especificação de saudação ainda diz que eles "não estão na base"; isso mudou.

---

## 1. DEV-362: Tom (E2.1 e E2.2)

Especificação: `docs/especificacoes/dev-362-tom.md`.

### TOM-1. API: lista única de tons

- **Arquivos:**
  - (a) `painel/api/src/modulos/perfis/domain/campos.ts`: `PRESETS_TOM` 29, campo 36;
  - (a) `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts`: `TOM` 121-128, uso 511;
  - (c) o módulo da lista única.
- **Testes primeiro:**
  - a lista tem exatamente 6 tons;
  - todo tom tem rótulo, descrição, exemplo e instrução;
  - `PRESETS_TOM` e o compilador usam a mesma lista;
  - cada tom gera a instrução esperada;
  - tom desconhecido cai em `proximo`.
- **Depende de:**
  - decidido: os 6 estilos (respostas, seção 2, P1); lista numa fonte só (plano E2.2); padrão `proximo` (`config-padrao.ts:10`);
  - texto: os 6 tons (rascunho parte 1, seção 1). Até a aprovação ficam os textos que já estão no código.
  - O local do módulo está "a conferir" na especificação. **[PROPOSTA]** Começar na API, porque o web ainda não está na base, e mover para um pacote comum na etapa 4, se fizer sentido.
- **Situação:** **pode começar já.**

### TOM-2. Modelo e API: sai `tom.exemplo`

- **Arquivos (a):**
  - `config-agente.ts`: `CAMPOS_PERMISSAO` 71-74, `CAMPOS_COM_LIMITE` 100-101;
  - `campos.ts`: 36-39;
  - `config-padrao.ts`: 10;
  - `estimativa-consumo.ts`: 101-102;
  - `painel/api/scripts/lib/seed-dados.mjs`: 166;
  - `prompt-compiler.ts`: 524.
- **Testes primeiro:**
  - salvar `tom.preset` válido e inválido;
  - publicar guarda o tom na versão e no hash;
  - o compilador não tem mais o bloco "Exemplo de resposta do cliente".
- **Depende de:**
  - decidido: sai o campo livre (plano E2.1);
  - contrato C2: tirar o id da lista comum (contratos, seção 1);
  - pergunta 2 da especificação: rejeitar ou ignorar `tom.exemplo` enviado.
  - `tom.formato` e `tom.notas` ficam como estão até a P2 e não travam este bloco.
- **Situação:** **espera resposta do dono do C2** (plano T2: João assume; aguardando confirmação do time).

### TOM-3. API: sugestões por tom e regra da troca de tom

- **Arquivos:** (c) o serviço `sugerir(tom, departamento)`, que devolve `{exemplo, saudacao, encerramento}`.
- **Testes primeiro:**
  - `sugerir` devolve os textos com `{{nome}}` e `{{empresa}}` intactos e ignora o departamento;
  - na troca de tom, um texto igual à sugestão do tom anterior troca sem perguntar;
  - um texto editado só troca com a resposta do cliente.
- **Depende de:**
  - decidido: textos prontos, um conjunto por tom (P16); marcadores trocados a cada conversa e regra da troca de tom (respostas, seção 5.2, decisões do João de 18/12);
  - texto: sugestões de saudação e encerramento (rascunho parte 2, seção 1, incluindo o "da/do" que a Upp escolhe);
  - E1.1: o departamento entra **sem efeito** até o C1 existir (contratos, seção 5);
  - pergunta 3 da especificação: função ou rota. **[PROPOSTA]** Começar como função de domínio, sem rota, e abrir a rota só se a tela precisar.
- **Ordem:** depois de TOM-1.
- **Situação:** **pode começar já.**

### TOM-4. Web: etapa Tom

- **Arquivos (a, antigo):**
  - `_editor/vocabulario.ts`: `ROTULO_CAMPO` 6-10, `TONS` 283, `ROTULO_TOM` 284-291, `DESCRICAO_TOM` 292-299;
  - `_editor/EtapasTexto.tsx`: `FormatoRespostas` 68, `EtapaTom` 96-123.
- **Testes primeiro:** roteiro manual com os estados vazio, rascunho, publicado e leitura; o exemplo muda com o tom; o campo livre não aparece; troca de tom com nenhum, um e os dois textos editados.
- **Depende de:**
  - etapa 4;
  - P2 (Luciano): "Formato das respostas" e "Notas de tom";
  - textos: parte 1, seção 1, e parte 2, seção 3.
- **Situação:** **espera etapa 4.**

---

## 2. DEV-364: Saudação, encerramento e pesquisa (E4.2, E4.3, E4.10 e E4.13)

Especificação: `docs/especificacoes/dev-364-saudacao-e-pesquisa.md`. O motor não muda: a especificação pede só que os testes da ação de concluir sigam verdes.

### SAU-1. API: pesquisa de satisfação fora da v2

- **Arquivos (a):**
  - `painel/api/src/compartilhado/domain/config-acoes.ts`: `REGRAS_CSAT` 76, `CSAT_PADRAO` 78, `configConcluirSchema` 124;
  - `painel/api/src/modulos/acoes/domain/services/regras-acao.ts`: 192;
  - `mapeamento-uppchannel.ts`: 117-121, só conferir.
- **Testes primeiro:**
  - `CSAT_PADRAO` é `NEVER`;
  - o plano de conclusão leva sempre `NEVER`, mesmo com `csat` na configuração;
  - `requisicaoConcluir` monta `csatSurveyRule: 'NEVER'`.
- **Depende de:**
  - decidido: a pesquisa sai da v2 (respostas, seção 5.2, decisão do João de 18/12);
  - a especificação deixa "recusar ou ignorar `csat`" para a implementação;
  - o efeito real no Uppchannel só se confirma com token real, de forma manual e sem chamada paga aqui.
- **Situação:** **pode começar já.**

### SAU-2. Modelo e API: `identidade.saudacao` e `identidade.encerramento`

- **Arquivos (a):**
  - `config-agente.ts`: `identidade` 23, `CAMPOS_PERMISSAO` 68-94, `CAMPOS_COM_LIMITE` 98-107;
  - `config-padrao.ts`: `configVazia()` 7, com a sugestão do tom padrão;
  - `perfis/domain/campos.ts`: 34-35;
  - (b) a forma de 5d5ef71 (`config-agente.ts:18`), sem `apresentacao`.
- **Testes primeiro (integração):**
  - um agente novo já nasce com saudação e encerramento da sugestão do tom, com os marcadores;
  - os dois entram na versão e no hash;
  - o limite do perfil é respeitado.
- **Depende de:**
  - decidido: são orientação ao agente, não mensagem fixa (P3); "apresentação" faz parte da saudação (P5);
  - contrato C2 (ids; contratos, seção 1);
  - limite de tamanho: o 300 do plano não está no código (especificação, pergunta 1; Luciano);
  - TOM-3, para o valor inicial.
- **Situação:** **espera resposta do dono do C2** (T2) e do **Luciano** (limite).

### SAU-3. API: pendências de saudação e de encerramento

- **Arquivos:**
  - (a) `validacao-publicacao.ts`: `etapaDoCampo` 90, `validarPublicacao` 116;
  - (b) `SAUDACAO_OBRIGATORIA` em 5d5ef71 (`validacao-publicacao.ts:130`);
  - (c) `ENCERRAMENTO_OBRIGATORIO`.
- **Testes primeiro:**
  - pendência com texto vazio ou só com espaços;
  - publicar sem saudação falha; publicar sem encerramento falha;
  - as duas pendências **não** impedem o teste (posição do João, contratos, seção 2).
- **Depende de:**
  - decidido: saudação obrigatória (P4, time); encerramento obrigatório (4ª rodada, resposta 4); bloqueiam só a publicação (João, 18/12);
  - contrato C3: a E1.4 aceita o formato de pendência da base (T6), e a E5 escolhe como dizer "bloqueia só a publicação" (contratos, seção 2);
  - texto: pendências (rascunho parte 2, seção 4).
- **Situação:** **espera resposta do dono da E5** (formato de "bloqueia") **e da E1.4** (C3).

### SAU-4. API: instruções do agente

Inclui as linhas de saudação e encerramento, a instrução fixa e os marcadores.

- **Arquivos:**
  - (a) `prompt-compiler.ts`: `neutralizar` 222, `REGEX_MARCADORES` 243, `compilarPrompt` 507-613;
  - (a) `dados-empresa-prompt.use-case.ts`: 15, para trocar `{{empresa}}` a cada execução (a conferir na especificação);
  - (b) as linhas 217-218 de 5d5ef71;
  - (c) a instrução fixa.
- **Testes primeiro:**
  - o compilador inclui saudação e encerramento delimitados e a instrução fixa;
  - `{{nome}}` vira o nome do agente;
  - `{{empresa}}` vira o nome fantasia publicado no atendimento e o do rascunho no teste;
  - mudar o nome fantasia publicado muda o texto sem republicar o agente;
  - `neutralizar` continua protegendo os marcadores do sistema.
- **Depende de:**
  - SAU-2;
  - decidido: nova conversa = novo atendimento no Uppchannel; o agente sempre escreve a despedida com base no encerramento (respostas, seção 5.2);
  - texto: instrução fixa (rascunho parte 2, seção 2);
  - o nome fantasia vem dos dados da empresa (EMP-2 e EMP-4). Até lá, o valor de `{{empresa}}` fica **a conferir**.
- **Situação:** **espera resposta do dono do C2**, por causa de SAU-2.

### SAU-5. Web: identidade com saudação e encerramento; sai a pesquisa

- **Arquivos (a, antigo):**
  - `_editor/EtapasTexto.tsx`: 9, 44-50;
  - `_editor/AcoesHabilidades.tsx`: 459-488 (o bloco sai);
  - `_editor/acoes.ts`: 35;
  - `_editor/vocabulario.ts`: 6.
- **Testes primeiro:** roteiro manual: sugestão já preenchida com os marcadores e a ajuda; "voltar à sugestão"; troca de tom com nenhum, um e os dois textos editados; o bloco da pesquisa não aparece.
- **Depende de:**
  - etapa 4;
  - textos: parte 2, seções 1, 3 e 4.
- **Situação:** **espera etapa 4.**

---

## 3. DEV-364: Horários da equipe (E4.6 e E4.7)

Especificação: `docs/especificacoes/dev-364-horarios.md`.

### HOR-1. API: funções de faixa

São funções puras: validar, juntar e contar faixas.

- **Arquivos:**
  - (b) `faixaValida` em 5d5ef71 (`validacao-publicacao.ts:113-115`, removido em 203aa7a);
  - (b) `MAXIMO_FAIXAS = 28` (5d5ef71, `perfis/domain/campos.ts:83`);
  - (c) as funções novas. **[PROPOSTA]** Local: `painel/api/src/compartilhado/domain/horario.ts`, onde `horario.ts` ficava em 5d5ef71.
  - Não confundir com o `faixaValida` de hoje, em `limites-consumo.ts:24`, que é de consumo.
- **Testes primeiro:**
  - fim "24:00" aceito; início "24:00" recusado; início ≥ fim recusado;
  - juntar faixas sobrepostas, uma dentro da outra e as que só encostam; dias diferentes não juntam;
  - faixas separadas por um intervalo continuam separadas;
  - a resposta indica em que dias houve junção, para o aviso;
  - limite de faixas, contado depois de juntar.
- **Depende de:**
  - decidido: borda `[início, fim)` (3ª rodada); 24:00 e faixa em dois dias (4ª rodada, resposta 1); sobrepostas juntadas (resposta 2); as que só encostam também, e o aviso curto (João; respostas, seção 5.2);
  - o valor de `MAXIMO_FAIXAS` está "a confirmar" na especificação e não trava o bloco.
- **Situação:** **pode começar já.**

### HOR-2. Motor: função "dentro ou fora do horário"

- **Arquivos:**
  - (c) a função nova. **[PROPOSTA]** Local: `motor/motor/domain/horario.py`; a especificação deixa o local "a conferir".
  - Referência (b): `dentroDoHorario` em 5d5ef71 (`compartilhado/domain/horario.ts:33-37`), **sem** a linha "sem faixas = fora".
- **Testes primeiro (pytest):**
  - 17:59 dentro e 18:00 fora;
  - 23:59 de um dia e 00:00 do seguinte dentro, com as faixas 22:00–24:00 e 00:00–02:00;
  - 24:00 sem faixa no dia seguinte = fora;
  - dia sem faixa = fora.
- **Depende de:** decidido: fuso de Brasília (2ª rodada); borda e 24:00 (3ª e 4ª rodadas).
- **Situação:** **pode começar já.**

### HOR-3. Modelo e API: campo `horarios`, pendência e etapa

- **Arquivos (a):**
  - `config-agente.ts`: `ConfigAgente` 22, `CAMPOS_PERMISSAO` 68-94, `CAMPOS_COM_LIMITE` 98-107;
  - `config-padrao.ts`: 7, com a `mensagemFora` padrão;
  - `validacao-publicacao.ts`: `EtapaId` 12, `ETAPAS` 14, `etapaDoCampo` 90, `validarPublicacao` 116;
  - `campos.ts`: 34-39, com o tipo `faixas`.
- **Testes primeiro:**
  - pendência bloqueante sem nenhuma faixa;
  - integração: salvar com faixas sobrepostas ou que só encostam devolve as faixas juntadas, sem erro e sem bloquear a publicação;
  - publicar sem horário falha;
  - publicar com horário entra na versão e muda o hash;
  - a pendência não impede o teste.
- **Depende de:**
  - HOR-1;
  - decidido: o horário mora no agente e entra na versão; é obrigatório e igual para todos os departamentos (respostas, seção 1); bloqueia só a publicação (João, 18/12);
  - contratos: C2 (ids `horarios.faixas` e `horarios.mensagemFora`), C3 (etapa nova `horarios` com a E1.4) e o formato "bloqueia" com a E5 (contratos, seção 2);
  - limite de `mensagemFora`: a conferir;
  - se a API devolve explicitamente os dias juntados: a conferir;
  - texto: pendência (rascunho parte 2, seção 4).
- **Situação:** **espera resposta do dono do C2, da E1.4 e da E5.**

### HOR-4. API: instruções de horário

Inclui a instrução reescrita, as faixas nas instruções, a orientação delimitada e a saída do horário do bloco da empresa.

- **Arquivos:**
  - (a) `prompt-compiler.ts`: `INSTRUCAO_HORARIO_ATENDIMENTO` 68-75, bloco da empresa 486-505 (l.489, 497, 502);
  - (b) `textoHorarios` em 5d5ef71 (`prompt-compiler.ts:155-161`).
  - A saída de `Tenant.horarioAtendimento` (`schema.prisma:76`, `seed-dados.mjs:45`, `empresas/tests/horario-atendimento.spec.ts`) está na especificação de dados da empresa. **[PROPOSTA]** Fazer junto com este bloco, para o agente não ficar sem horário nas instruções entre um bloco e outro.
- **Testes primeiro:**
  - compilador com horário: instrução nova, faixas e orientação delimitada;
  - sem `Tenant.horarioAtendimento` no bloco da empresa.
- **Depende de:**
  - HOR-3;
  - textos: orientação de fora do expediente e instrução de horário (rascunho parte 1, seções 2 e 3).
- **Situação:** **espera resposta do dono do C2**, por causa de HOR-3.

### HOR-5. Contrato e motor: `horario` no manifesto

- **Arquivos (a):**
  - `prompt-compiler.ts`: 425-448 (l.428 e 442);
  - `motor/motor/domain/tipos.py`: `Manifesto` 121-248 (`fuso` 134, leitura 219-225);
  - `contrato/README.md`: 131 e 138;
  - `contrato/manifesto-exemplo.json`: 27.
- **Testes primeiro:**
  - o manifesto sai com `horario` só quando há faixas;
  - o motor lê `horario` opcional;
  - o que acontece com `horario` malformado, conforme a resposta.
- **Depende de:**
  - HOR-3;
  - T11: subir ou não a `versao_contrato`;
  - contrato C8: a forma do campo e o tratamento de malformado (contratos, seção 3).
- **Situação:** **espera resposta do time (T11).**

### HOR-6. Motor: recusa e aviso na transferência

- **Arquivos (a):** `motor/motor/application/ferramentas.py` 87-88, 104, 308, 509, 535-537, 556-575, 778-779.
- **Testes primeiro (pytest):**
  - 1ª tentativa recusada, 2ª transfere;
  - contador independente das correções do gateway;
  - aviso de até 300 caracteres e a versão sem horário;
  - teste com `agora` simulado.
- **Depende de:**
  - HOR-2 e HOR-5;
  - decidido: recusar uma vez e transferir com o aviso na 2ª tentativa; vale só para transferir (3ª rodada);
  - C8 com a E5: o horário simulado vale também para a transferência (contratos, seção 3). Hoje, na base, ele só vale para a ferramenta de datas (`ferramentas.py:777-779`);
  - textos: recusa e aviso padrão (rascunho parte 1, seções 4 e 5).
- **Situação:** **espera resposta do time (T11)**, por causa de HOR-5, **e da E5** (horário simulado).

### HOR-7. Web: etapa de horários

- **Arquivos:**
  - (b) `EtapaHorarios.tsx` em 5d5ef71, sem o campo Fuso;
  - (a, antigo) `_editor/vocabulario.ts`: `ROTULO_CAMPO` 6, `ETAPAS` 193;
  - (c) a etapa nova, com o aviso de faixas juntadas.
- **Testes primeiro:** roteiro manual por estado. O aviso de faixas juntadas aparece só nos dias em que houve junção e some ao editar de novo.
- **Depende de:**
  - etapa 4;
  - textos: parte 2, seções 4 e 5;
  - pergunta 3 da especificação: como testar telas.
- **Situação:** **espera etapa 4.**

---

## 4. DEV-364: Dados da empresa (E4.11 e E4.12)

Especificação: `docs/especificacoes/dev-364-dados-empresa.md`.

### EMP-1. API: conferência do CNPJ

- **Arquivos:**
  - (c) a função de dígitos verificadores. **[PROPOSTA]** Local: `painel/api/src/modulos/empresas/domain/services/regras-empresa.ts`, junto das outras regras da empresa;
  - o esquema de entrada é `empresas.schema.ts` (`alterarDadosSchema` 30-39).
- **Testes primeiro:** verificadores certos e errados; menos ou mais de 14 caracteres; alfanumérico válido e com verificador errado; letra num verificador; com máscara = válido e normalizado; minúscula normalizada para maiúscula; caractere estranho; 14 caracteres iguais.
- **Decisões (fonte: João, 18/12):**
  - CNPJ alfanumérico aceito, no formato da Receita (IN RFB 2.229/2024, em vigor desde julho de 2026): os 12 primeiros caracteres podem ser letras (A–Z) ou dígitos, os 2 verificadores são sempre dígitos; na conta, cada caractere vale o código ASCII menos 48, com os mesmos pesos;
  - máscara aceita na entrada (pontos, barra e traço) e normalizada: tira pontos, barra, traço e espaços nas pontas e passa letras para maiúsculas; o valor guardado é sempre o normalizado (14 caracteres, sem máscara); qualquer outro caractere = inválido;
  - CNPJ com os 14 caracteres iguais é recusado.
- **Depende de:**
  - decidido: conferir os dígitos e permitir repetição entre empresas (4ª rodada, resposta 7).
- **Situação:** **pode começar já.**

### EMP-2. Modelo e migração: rascunho e versões da empresa

- **Arquivos (a):**
  - `schema.prisma`: `Tenant` 64-102 (saem `nome` l.67 e `horarioAtendimento` l.76; `produtos` l.73 espera a E3);
  - a "próxima migração" (`docs/migracoes.md`), com o modelo de `agent_versions` na `0001_inicial`;
  - `seed-dados.mjs`: 45;
  - `empresas/tests/`.
- **Testes primeiro:**
  - RLS nas duas tabelas novas;
  - versão imutável (UPDATE e DELETE recusados);
  - duas empresas com o mesmo CNPJ salvam e publicam.
- **Depende de:**
  - decidido: rascunho e publicação próprios; razão social e nome fantasia no lugar de `nome` (respostas, seção 5.1);
  - T12: as tabelas seguem o modelo das versões dos agentes?;
  - perguntas 3 e 4 da especificação: o `nome` da conta no login e nas listas; dois gestores editando ao mesmo tempo.
- **Situação:** **espera resposta do time** (T12 e nome da conta).

### EMP-3. API: rotas de rascunho, publicação, versões e restauração

- **Arquivos (a):**
  - `regras-empresa.ts`: 7-9, 27-33;
  - `empresas.schema.ts`: 17-21, 30-39;
  - `empresas.controller.ts`: 26, 51, 57-59, 92-93;
  - `alterar-dados-empresa.use-case.ts`: 11, 23, 30, 55;
  - `empresa-repositorio.ts`: 17, 44;
  - `empresas.api.ts`: 11.
- **Testes primeiro (integração):**
  - salvar rascunho; publicar cria versão e hash;
  - leitor não edita, não publica e não restaura; gestor e Upp restauram;
  - restaurar muda só o rascunho.
- **Depende de:**
  - EMP-2;
  - decidido: quem edita publica e restaura (time, 2ª parte); restaurar gera rascunho (4ª rodada, resposta 6);
  - nomes das rotas: "a confirmar" na especificação;
  - pergunta 2 da especificação: existe descartar o rascunho?
- **Situação:** **espera resposta do time**, por causa de EMP-2.

### EMP-4. API: dados da empresa nas instruções e na execução

- **Arquivos (a):**
  - `prompt-compiler.ts`: 486-505 (`Empresa:` l.493 vira o nome fantasia; entra a razão social; sem CNPJ);
  - `dados-empresa-prompt.use-case.ts`: 12, 15;
  - `agentes.api.ts`: 74;
  - `processar-mensagem.use-case.ts`: 140 (publicado);
  - `enviar-mensagem-teste.use-case.ts`: 129 (rascunho).
- **Testes primeiro:**
  - bloco "Dados da empresa" com nome fantasia e razão social, sem CNPJ e sem horário;
  - o atendimento lê o publicado e o teste lê o rascunho;
  - no motor, conferir o teste do marcador que já existe (`motor/tests/test_execucao.py:830` e l.861).
- **Depende de:**
  - EMP-2;
  - decidido: teste com o rascunho e atendimento com o publicado; CNPJ fora das instruções (respostas, seção 5.1); mudar o rascunho da empresa desatualiza o teste do agente (João, 18/12);
  - E5: como isso entra no indicador de "testada" (contratos, seção 6.1);
  - texto: instrução sobre a razão social (rascunho parte 1, seção 9).
- **Situação:** **espera resposta do time** (via EMP-2) **e da E5** (indicador).

### EMP-5. API: pendência `EMPRESA_NAO_PUBLICADA`

- **Arquivos (a):** `validacao-publicacao.ts`: `FatosValidacao` 54, `validarPublicacao` 116.
- **Testes primeiro:**
  - publicar o agente sem empresa publicada falha;
  - a pendência não impede o teste (João, 18/12).
- **Depende de:**
  - EMP-2;
  - decidido: bloqueante para publicar, com texto já aprovado (respostas, seção 5.1);
  - C3: etapa da pendência (T13) e o fato `empresaPublicada` com a E1.4; formato de "bloqueia" com a E5 (contratos, seção 2).
- **Situação:** **espera resposta da E1.4 e da E5.**

### EMP-6. Web: tela "Sobre a empresa", aviso no editor e tela da Upp

- **Arquivos (a, antigo):**
  - `_editor/SobreAEmpresa.tsx`: 11-42;
  - `_componentes/FormularioDadosEmpresa.tsx`;
  - `_editor/vocabulario.ts`: 194, 242;
  - `agentes/[id]/conteudo.tsx`: 28, 206, 469, 518, 558;
  - `_api/empresas.ts`: 4-58;
  - `(upp)/upp/empresas/[id]/conteudo.tsx`: 51-53.
- **Testes primeiro:** roteiro manual com os estados vazio, rascunho, publicado e leitor; aviso no editor com e sem link; tela da Upp.
- **Depende de:**
  - etapa 4;
  - textos: aviso ao publicar a empresa e aviso no editor (rascunho parte 1, seções 6 e 7);
  - E5: lugar do aviso no editor (contratos, seção 6.2).
- **Situação:** **espera etapa 4.**

### EMP-7. Retirar "Produtos e serviços"; consulta pela CNPJA

- **Depende de:** a E3 ter o lugar novo (C6, T8) e a decisão 5 (CNPJA).
- **Situação:** **espera resposta do dono da E3** (C6) **e do Luciano** (decisão 5).

---

## 5. DEV-366: Histórico (E6.1, E6.2 e E6.3)

Especificação: `docs/especificacoes/dev-366-historico.md`. O motor não muda.

### HIS-1. API: comparação por parte

- **Arquivos (a):**
  - `comparar-configs.ts`: 23-49;
  - `consultar-versoes.use-case.ts`: 7, 56, 72-74;
  - `agentes.controller.ts`: 163-189.
- **Testes primeiro:**
  - `compararConfigs` agrupa por parte;
  - campo oculto ao papel não aparece;
  - `conhecimento.bases` compara só base e revisão;
  - `memoria.modo` ausente vale `sessao`;
  - `resumo` por parte.
- **Depende de:**
  - C10: a mesma função `resumo(parte, config)` para a revisão da E5.1 e o formato por parte (contratos, seção 4);
  - C2: ids;
  - decisão 8: o agrupamento final. O agrupamento provisório pelas etapas da v2 está no plano, seção 5, item 10.
- **Situação:** **espera resposta do dono da E5** (C10).

### HIS-2. API: restaurar e publicar sem exigir teste

- **Arquivos (a):**
  - `restaurar-versao.use-case.ts`: 26 (comentário "O teste volta a ser exigido"), 62, 97;
  - `publicar-agente.use-case.ts`: 88, 92, 161, só conferir;
  - `config-versao.ts`: 55, 70;
  - `hash.ts`: 5, 33.
- **Testes primeiro (integração):**
  - publicar sem testar funciona;
  - restaurar gera rascunho, não publica e não mexe na versão vigente;
  - restaurar sem confirmar, com rascunho alterado, devolve 409;
  - leitor lista e compara, mas não restaura.
- **Depende de:**
  - decidido: P14 (respostas, seção 4);
  - quem corrige o comentário, a E5 ou a E6 (contratos, seção 6.3).
- **Situação:** **espera resposta do dono da E5** (só para saber quem corrige o comentário). As regras já valem na base.

### HIS-3. API: histórico da empresa

- **Arquivos:** (c) rotas e use-cases de versões da empresa, no módulo `empresas/`.
- **Testes primeiro:**
  - gestor e Upp restauram, leitor não;
  - restaurar muda só o rascunho e não publica;
  - o histórico da empresa não se mistura com o do agente;
  - RLS.
- **Depende de:**
  - EMP-2 e EMP-3;
  - decidido: histórico separado; restaurar gera rascunho (respostas, seções 5.1 e 5.2);
  - a decisão 8 vale também para a empresa? (`docs/perguntas-prioritarias.md`, seção 2.4).
- **Situação:** **espera resposta do time**, por causa de EMP-2.

### HIS-4. Parte "base de conhecimento" no histórico

- **Depende de:** C5 e C7 da E3; a restauração traz as bases? (especificação, pergunta 2).
- **Situação:** **espera resposta do dono da E3.**

### HIS-5. Web: versões do agente e da empresa

- **Arquivos (a, antigo):**
  - `versoes/conteudo.tsx`: 36, 67, 92, 103, 132-142;
  - `_componentes/ModalPublicar.tsx`: 78;
  - `_editor/vocabulario.ts`: 6, 327, 367;
  - (c) a lista de versões na tela "Sobre a empresa".
- **Testes primeiro:** roteiro manual com os estados vazio, rascunho, publicado e leitor; aviso de teste ao publicar; confirmação ao restaurar.
- **Depende de:**
  - etapa 4;
  - textos: estado vazio e confirmações (rascunho parte 2, seção 7); aviso de testar (parte 1, seção 8);
  - "Duplicar" (Luciano);
  - lugar do aviso de testar (E5, contratos, seção 6.3).
- **Situação:** **espera etapa 4.**

---

## 6. DEV-368: Guia (E8.1)

Especificação: `docs/especificacoes/dev-368-guia.md`. O guia é só web: sem banco, sem API e sem motor.

### GUI-1. Web: tipo `Tarefa` e busca

- **Arquivos:**
  - (a, antigo) `_guias/tipos.ts`: 9-13;
  - (a, antigo) `_componentes/Guias.tsx`: `dobrar` 7, `textoDoGuia` 39, filtro 59;
  - (c) a função de busca pura.
- **Testes primeiro:**
  - acerto no título vem antes de sinônimo e de passo; empate em ordem do fluxo;
  - a busca ignora acento e caixa;
  - devolve o índice do passo achado;
  - filtra por etapa e por público, e a busca de um público nunca devolve tarefa do outro;
  - nos dados: toda entrada tem 3 a 6 passos e uma etapa que existe.
- **Depende de:**
  - etapa 4;
  - decidido: só o guia escrito, com busca (decisão 7);
  - ids das etapas (C2 e o registro de etapas da fundação).
- **Situação:** **espera etapa 4.**

### GUI-2. Web: páginas e guia no topo do editor

- **Arquivos (a, antigo):**
  - `(app)/guias/page.tsx`;
  - `(upp)/upp/guias/page.tsx`;
  - `agentes/[id]/conteudo.tsx`: 206;
  - `_sessao/CascaCliente.tsx`: 16;
  - `_sessao/EstruturaUpp.tsx`: 15.
- **Testes primeiro:** roteiro manual: a busca leva ao passo; "ir para a etapa"; tela estreita; nada encontrado.
- **Depende de:**
  - etapa 4;
  - P15 (Luciano);
  - textos: "nada encontrado" e "ver todas as tarefas" (rascunho parte 2, seção 8).
- **Situação:** **espera etapa 4.**

### GUI-3. Conteúdo final dos guias

- **Arquivos (a, antigo):** `_guias/cliente.ts` e `_guias/upp.ts`.
- **Depende de:**
  - telas estáveis (plano E8.1: escrito por último);
  - cada dono revisa a própria tarefa;
  - a E7 levanta os sinônimos reais.
- **Situação:** **espera etapa 4** (e as telas estáveis).

---

## 7. Tasks da DEV-364 sem especificação ainda

E4.1, E4.4, E4.5, E4.8 e E4.9 não têm especificação. A ordem e os bloqueios estão no plano (seção 5, "Etapa 2" e "Etapa 3") e nas respostas (seção 6, "Bloqueadas"):

| Task | Espera |
|---|---|
| E4.1 "Quem é o agente" | C1 da E1.1, decisão 1 e P17 |
| E4.4 e E4.5 | decisão 9 e P9 |
| E4.8 | C1 da E1.1 e P10 |
| E4.9 | E1.1 e a décima decisão |

Os temas a evitar dependem também da P8.

---

## 8. Visão geral

| Bloco | Task | Situação | De quem depende |
|---|---|---|---|
| TOM-1 lista única de tons | DEV-362 | **pode começar já** | ninguém (textos dos tons com a Upp, sem travar) |
| TOM-2 sai `tom.exemplo` | DEV-362 | espera resposta | dono do C2 (T2) |
| TOM-3 sugestões e troca de tom | DEV-362 | **pode começar já** | ninguém (textos com a Upp; departamento com a E1.1, sem efeito por ora) |
| TOM-4 etapa Tom | DEV-362 | espera etapa 4 | etapa 4; Luciano (P2); Upp |
| SAU-1 pesquisa fora (`NEVER`) | DEV-364 | **pode começar já** | ninguém |
| SAU-2 campos de saudação e encerramento | DEV-364 | espera resposta | dono do C2 (T2); Luciano (limite) |
| SAU-3 pendências de saudação e encerramento | DEV-364 | espera resposta | E5 (formato de "bloqueia"); E1.4 (C3) |
| SAU-4 instruções e marcadores | DEV-364 | espera resposta | dono do C2 (via SAU-2); Upp (instrução fixa) |
| SAU-5 tela de identidade | DEV-364 | espera etapa 4 | etapa 4; Upp |
| HOR-1 funções de faixa (API) | DEV-364 | **pode começar já** | ninguém |
| HOR-2 dentro ou fora (motor) | DEV-364 | **pode começar já** | ninguém |
| HOR-3 campo, pendência e etapa | DEV-364 | espera resposta | dono do C2; E1.4 (C3); E5 (formato) |
| HOR-4 instruções de horário | DEV-364 | espera resposta | dono do C2 (via HOR-3); Upp |
| HOR-5 `horario` no manifesto | DEV-364 | espera resposta | time (T11); C8 |
| HOR-6 recusa e aviso na transferência | DEV-364 | espera resposta | time (T11, via HOR-5); E5 (horário simulado); Upp |
| HOR-7 etapa de horários | DEV-364 | espera etapa 4 | etapa 4; Upp |
| EMP-1 CNPJ | DEV-364 | **pode começar já** | ninguém |
| EMP-2 tabelas da empresa | DEV-364 | espera resposta | time (T12; nome da conta) |
| EMP-3 rotas da empresa | DEV-364 | espera resposta | time (via EMP-2) |
| EMP-4 empresa nas instruções e no teste | DEV-364 | espera resposta | time (via EMP-2); E5 (indicador "testada") |
| EMP-5 `EMPRESA_NAO_PUBLICADA` | DEV-364 | espera resposta | E1.4 (C3, T13); E5 (formato) |
| EMP-6 tela "Sobre a empresa" | DEV-364 | espera etapa 4 | etapa 4; Upp; E5 (lugar do aviso) |
| EMP-7 produtos e CNPJA | DEV-364 | espera resposta | E3 (C6, T8); Luciano (decisão 5) |
| HIS-1 comparação por parte | DEV-366 | espera resposta | E5 (C10); dono do C2; Luciano (decisão 8) |
| HIS-2 restaurar e publicar sem teste | DEV-366 | espera resposta | E5 (quem corrige o comentário) |
| HIS-3 histórico da empresa | DEV-366 | espera resposta | time (via EMP-2) |
| HIS-4 parte "base" | DEV-366 | espera resposta | E3 (C5, C7) |
| HIS-5 telas de versões | DEV-366 | espera etapa 4 | etapa 4; Upp; Luciano ("Duplicar"); E5 |
| GUI-1 tipo e busca | DEV-368 | espera etapa 4 | etapa 4; ids das etapas |
| GUI-2 páginas e guia no editor | DEV-368 | espera etapa 4 | etapa 4; Luciano (P15); Upp |
| GUI-3 conteúdo | DEV-368 | espera etapa 4 | telas estáveis; donos das tasks; E7 |
| E4.1, E4.4, E4.5, E4.8, E4.9 | DEV-364 | espera resposta | E1.1 (C1); Luciano (decisões 1 e 9, décima, P9, P10, P17) |

**[PROPOSTA] Ordem entre os que podem começar já:**
1. SAU-1 (pequeno e isolado);
2. HOR-1 e HOR-2 (a base de toda a E4.6 e E4.7);
3. TOM-1 e TOM-3 (TOM-3 depende de TOM-1);
4. EMP-1.

---

## 9. Perguntas em aberto, por pessoa

### Luciano

| Pergunta | Bloco | Fonte |
|---|---|---|
| P2: "Formato das respostas" e "Notas de tom" ficam na tela de tom? | TOM-2, TOM-4 | plano, seção 6; `dev-362-tom.md`, pergunta 1 |
| P15: o guia abre já filtrado pela etapa atual? O guia da equipe Upp é separado ou repete as tarefas do cliente? | GUI-2 | plano, seção 6; `perguntas-prioritarias.md`, seções 2.3 e 4; `dev-368-guia.md`, pergunta 1 |
| Decisão 1: lista de agentes e departamentos | E4.1; departamento em TOM-3 | plano, seção 3 (C1) e seção 5; respostas, seção 6 |
| Decisão 5: consulta pela CNPJA | EMP-7 | plano, seção 5, item 21; respostas, seção 6 |
| Decisão 8: como agrupar e mostrar o histórico. Vale também para a empresa? | HIS-1, HIS-3 | plano, seção 5, item 20; `perguntas-prioritarias.md`, seção 2.4 |
| Decisão 9: quais regras e ações o cliente pode adicionar; como detectar conflito | E4.4, E4.5 | plano, seção 5, item 19; respostas, seção 6 |
| Décima decisão do documento do Ruda: habilidades de escrita no Uppchannel, sem validação com token real | E4.9 | plano, T10; respostas, seção 6 |
| A v2 vai ter "Duplicar" no menu do agente? Se tiver, a frase sobre guardar o rascunho volta na confirmação de restaurar | HIS-5 | rascunho parte 2, seção 7.1 |
| Limite de tamanho da saudação e do encerramento (o 300 do plano não está no código) | SAU-2 | `dev-364-saudacao-e-pesquisa.md`, pergunta 1 |
| P8, P9, P10, P13 e P17: propostas que aguardam sim ou não | E4.1, E4.4, E4.8, temas a evitar, HIS-1 | `perguntas-prioritarias.md`, seção 4; plano, seção 6 |

O CRM "só ganho" ou "só perdido" não entra aqui: não é bloco do João. O João decidiu (18/12) que a restrição volta, e a base vai restaurá-la.

### Dono da E1 (E1.1 e E1.4)

| Pergunta | Bloco | Fonte |
|---|---|---|
| A E1.4 aceita que cada parte devolva as próprias pendências no formato `PendenciaPublicacao` da base? (T6) | SAU-3, HOR-3, EMP-5 | contratos, seção 2 |
| A etapa nova `horarios` pode entrar em `EtapaId` e `ETAPAS`, e em que posição? `etapaDoCampo` mapeia `horarios`? | HOR-3 | contratos, seção 2 |
| O mapa de obrigatórios trata horário, saudação e encerramento como sempre obrigatórios, sem variar por departamento? | SAU-3, HOR-3 | contratos, seções 2 e 5 |
| Em qual etapa aparece `EMPRESA_NAO_PUBLICADA`? (T13) Quem levanta o fato `empresaPublicada`? | EMP-5 | contratos, seção 2 |
| Os códigos `HORARIO_NAO_DEFINIDO`, `ENCERRAMENTO_OBRIGATORIO` e `EMPRESA_NAO_PUBLICADA` podem ficar com esses nomes? | SAU-3, HOR-3, EMP-5 | contratos, seção 2 |
| O mapa de campos (C1) aceita campos sempre obrigatórios? A Upp pode deixar `horarios.*` só leitura ou oculto? | HOR-3, SAU-2 | contratos, seção 5 |
| Um agente pode atender mais de um departamento (e continua com um horário só)? Por qual campo o departamento chega ao painel? | TOM-3, HOR-3 | contratos, seção 5 |

### Dono da E3

| Pergunta | Bloco | Fonte |
|---|---|---|
| A E3 expõe `descreverMudancas` (ou equivalente) pela API do módulo? (C5) | HIS-4 | contratos, seção 7 |
| Quando a E3 cria o lugar de "Produtos e serviços"? (C6, T8) | EMP-7 | contratos, seção 7; plano, T8 |
| A E3 entrega o resumo da parte "base" no formato do C10? (C7) | HIS-4 | contratos, seção 7 |
| Restaurar uma versão do agente traz de volta as bases daquela versão? | HIS-4 | contratos, seção 7; `dev-366-historico.md`, pergunta 2 |

### Dono da E5

| Pergunta | Bloco | Fonte |
|---|---|---|
| Formato para "bloqueia só a publicação": `bloqueia: "publicacao" \| "teste_e_publicacao"` ou outro? | SAU-3, HOR-3, EMP-5 | contratos, seção 2 |
| O horário simulado do teste vale também para a transferência fora do horário? O teste mostra se o horário simulado está dentro ou fora? | HOR-6 | contratos, seção 3 |
| Como a mudança no rascunho da empresa entra no indicador de "testada"? | EMP-4 | contratos, seção 6.1 |
| Onde fica o aviso "a empresa tem alterações não publicadas", e a leitura vem pela rota da empresa? | EMP-6 | contratos, seção 6.2 |
| Onde aparece o aviso recomendando testar? A E5 usa os textos da parte 1, seção 8? O aviso só aparece com `testeValido` falso? | HIS-5 | contratos, seção 6.3 |
| Quem corrige o comentário de `restaurar-versao.use-case.ts:26`? | HIS-2 | contratos, seção 6.3 |
| A revisão final usa a mesma `resumo(parte, config)`? O formato por parte atende? Rótulos vêm da API ou do web? A rota de comparar pode mudar de forma? (T7) | HIS-1 | contratos, seção 4 |

### Upp (textos)

Todos estão nos rascunhos, marcados RASCUNHO PARA APROVAÇÃO DA UPP.

| Texto | Bloco | Fonte |
|---|---|---|
| Os 6 tons: rótulo, descrição, exemplo e instrução | TOM-1, TOM-4 | rascunho parte 1, seção 1 |
| Orientação de fora do expediente (texto padrão) | HOR-3, HOR-4 | parte 1, seção 2 |
| Nova instrução de horário | HOR-4 | parte 1, seção 3 |
| Recusa da transferência sem despedida | HOR-6 | parte 1, seção 4 |
| Aviso padrão de horário (até 300 caracteres) | HOR-6 | parte 1, seção 5 |
| Aviso ao publicar a empresa | EMP-6 | parte 1, seção 6 |
| Aviso no editor: empresa com alterações não publicadas | EMP-6 | parte 1, seção 7 |
| Aviso recomendando testar (a E5 decide o lugar) | HIS-5 | parte 1, seção 8 |
| Instrução sobre a razão social | EMP-4 | parte 1, seção 9 |
| Sugestões de saudação e encerramento por tom, ajuda dos marcadores e a escolha "da" ou "do" | TOM-3, SAU-5 | parte 2, seção 1 |
| Instrução fixa sobre saudação e encerramento | SAU-4 | parte 2, seção 2 |
| Pergunta ao trocar o tom (três versões) | TOM-4, SAU-5 | parte 2, seção 3 |
| Pendências: horário, saudação, encerramento | SAU-3, HOR-3 | parte 2, seção 4 |
| Erro de faixa e aviso de faixas juntadas | HOR-7 | parte 2, seção 5 |
| Histórico: estado vazio e confirmações (agente e empresa) | HIS-5 | parte 2, seção 7 |
| Busca do guia: "nada encontrado" e "ver todas as tarefas" | GUI-2 | parte 2, seção 8 |

### Time e fundação

Não estava na lista de pessoas pedida. Ficou separado porque não tem um dono de task.

| Pergunta | Bloco | Fonte |
|---|---|---|
| T2: quem é o dono da lista de ids (C2) e do registro de partes? **João assume; aguardando confirmação do time** (fonte: João, 18/12). Ver `docs/contratos/c2-lista-de-ids.md` (branch `docs/joao-c2-ids`) | TOM-2, SAU-2, HOR-3, HIS-1 | plano, seção 6; contratos, seção 1 |
| T11: o `horario` no manifesto sobe a `versao_contrato`? Com `horario` malformado, o motor ignora ou recusa? Quem atualiza `contrato/`? | HOR-5 | plano, seção 6; contratos, seção 3 |
| T12: as tabelas da empresa seguem o modelo das versões dos agentes? | EMP-2 | plano, seção 6 |
| `nome` da conta no login e nas listas: usar o nome fantasia publicado? E antes da 1ª publicação? | EMP-2 | `dev-364-dados-empresa.md`, pergunta 3 |
| Dois gestores editando a empresa ao mesmo tempo precisam de revisões de rascunho? | EMP-2 | `dev-364-dados-empresa.md`, pergunta 4 |
| Existe "descartar rascunho" da empresa? | EMP-3 | `dev-364-dados-empresa.md`, pergunta 2 |
| Paginação da lista de versões | HIS-1 | `dev-366-historico.md`, pergunta 4 |
| Como testar telas, já que o web não tem framework de teste de tela? | todos os blocos web | `dev-364-horarios.md`, pergunta 3 |
