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
> Não repete o que o plano já diz. A ordem geral está no plano (seção 5), as tasks e a origem de cada uma na seção 2, os contratos na seção 3 e as colisões de arquivo na seção 4. As linhas citadas são as das especificações: API, motor e web na base (`main`; o web veio na etapa 4, linhas conferidas em 870dd44).
> Tudo o que é sugestão deste documento está marcado **[PROPOSTA]**.

## Como ler

Cada task é quebrada em blocos, na ordem em que devem ser feitos: modelo e migração, API, motor, web, testes. Cada bloco traz:

- **Arquivos:** tirados da tabela de arquivos da especificação (seção 7). **(a)** existe hoje, **(b)** só no histórico do antigo, **(c)** novo.
- **Testes primeiro:** tirados da seção 6 da especificação.
- **Depende de:**
  - decisão já tomada, com a fonte;
  - contrato em aberto (C2, C3, C8, C10, E1.1, E5...);
  - texto que a Upp precisa aprovar ("rascunho parte 1" ou "parte 2", seção);
  - etapa 4 (telas): **feita**.
- **Situação:**
  - **feito:** já na `main`;
  - **pode começar já:** não espera nada (a etapa 4 está feita, então os blocos web também entram aqui);
  - **pode começar depois de <bloco>:** só espera outro bloco do João;
  - **espera resposta de <quem>.**

Um texto ainda não aprovado **não** impede de construir o mecanismo. O texto entra marcado como PENDENTE até a Upp aprovar (plano, seção 5, itens 7 e 9).

**Estado da base usado aqui (`main`, 870dd44):**
- etapas 1 a 4 da fundação feitas: banco, API, motor e telas (`docs/fundacao.md`). O web está na base; os testes de tela são Playwright, em `painel/web/e2e/`, com capturas no roteiro (decisão de 18/12);
- já na `main`: SAU-1, TOM-1, HOR-1, HOR-2, EMP-1, EMP-2 e EMP-3 (seção 8). EMP-2 e EMP-3 entraram depois de 870dd44 (commits ea12cb7 e 34e0f8e; registro em `docs/dados-empresa-emp2-emp3.md`);
- os testes de aceite estão na base, em `scripts/aceite/`.

**Rodada 5 (João, 18/12; respostas, seção 5.3):** T11, T12, nome da conta, descartar rascunho e edição concorrente da empresa, paginação e formato do histórico, testes de tela, limite de 119, "Duplicar", P2, P15, P8, P9, P10, P13, P17 e as decisões 1, 5, 9 e a décima foram respondidas. No complemento do mesmo dia (itens 18 a 23): `Tenant.nome` fica como nome interno da conta; `tom.formato` e `tom.notas` saem também da configuração; o limite de 119 é fixo e contado no texto como escrito; o João atualiza `contrato/` no HOR-5; o departamento não é fixo no catálogo; a decisão 9 diz o que o cliente adiciona e troca a justificativa "sem IA" da P9. Em seguida (itens 24 a 33): EMP-2 e EMP-3 feitos, com as decisões que fecharam junto; a lista de objetivos da P17 é do agente do catálogo; conflito achado pela IA bloqueia a publicação; só a Upp muda `Tenant.nome` depois da criação. Item 34: no conflito, a publicação para e mostra o conflito, e o gestor pode confirmar e "publicar mesmo assim", com registro na auditoria. A situação dos blocos abaixo já considera essas respostas.

**Rodada 6 (João, 18/12; respostas, seção 5.4, itens 35 a 49):** o João é o dono do C2 (fecha a T2); o encerramento passa a ser opcional; a obrigatoriedade dos campos é por agente do catálogo, não por departamento; a decisão 8 (histórico) foi respondida. A situação dos blocos abaixo também considera essas respostas.

**Decisões do João como dono da E5 (18/12; respostas, seção 5.4, itens 54 a 59):** formato `bloqueia` (`"publicacao"` ou `"teste_e_publicacao"`, C3); horário simulado vale para a transferência e o teste mostra dentro ou fora (C8); mudar o rascunho da empresa deixa o agente "não testado"; aviso da empresa no topo do editor do agente; comparação de versões por etapa do editor, com antes e depois, também na revisão final (C10). Nova regra de trabalho: duas frentes em paralelo (FRENTE A: API e motor; FRENTE B: telas e documentação) e push automático quando todos os testes passam. Nada mais espera "o dono da E5" nesses pontos.

**Donos (João, 18/12; respostas, seção 5.4, item 84):** o Deivity saiu do projeto; o **João** é o dono de **E1 (catálogo), E1.4, E3, E7.1 e E7.5**. As branches dele (PRs #4, #7, #9 e #10) ficam com a FRENTE A. Onde este plano diz "espera a E1.4" ou "espera o dono da E3", a espera agora é pelo PR correspondente ou por uma decisão do João.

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
- **Situação:** **feito** (na `main`, b91b920): `painel/api/src/compartilhado/domain/tons.ts`. O web ainda tem cópias próprias (`_editor/vocabulario.ts:283-299`, `agentes/conteudo.tsx:21-28` e, na tela de perfis da Área da Upp, `AbaPadroes.tsx:29-36`), que ficam para TOM-4.

### TOM-2. Modelo e API: saem `tom.exemplo`, `tom.formato` e `tom.notas`

- **Arquivos (a, linhas na `main` 870dd44):**
  - `config-agente.ts`: `FormatoResposta` 7, `tom` 28, `CAMPOS_PERMISSAO` 71-74, `CAMPOS_COM_LIMITE` 100-101;
  - `campos.ts`: `FORMATOS_RESPOSTA` 28, campos 38-41;
  - `config-padrao.ts`: 10;
  - `hash.ts`: 88;
  - `estimativa-consumo.ts`: 101-102;
  - `prompt-compiler.ts`: `FORMATO` 125-129; uso 517, 529-530, 572, 578 e 582;
  - `painel/api/scripts/lib/seed-dados.mjs`: 132, 166, 183, 195, 206 e 214;
  - web, junto com os ids (regra proposta do C2, `c2-lista-de-ids.md`, seção 3): `_editor/vocabulario.ts` (`ROTULO_CAMPO` 10-12, `LIMITE_PADRAO` 35, `ETAPAS` 196, `descreverValor` 331), `(upp)/upp/perfis/_componentes/AbaPadroes.tsx:37` e `_api/perfis.ts:86-88`;
  - testes que usam os campos, inclusive os retratos do formato de referência (lista em `dev-362-tom.md`, seção 7).
- **Testes primeiro:**
  - salvar `tom.preset` válido e inválido;
  - a configuração não tem mais `tom.exemplo`, `tom.formato` nem `tom.notas`;
  - publicar guarda o tom na versão e no hash;
  - o compilador não tem mais "Exemplo de resposta do cliente", "Formato das respostas" nem "Notas de tom";
  - a estimativa não conta `tom.exemplo` nem `tom.notas`.
- **Depende de:**
  - decidido: sai o campo livre (plano E2.1); `tom.formato` e `tom.notas` saem da configuração (João, 18/12; respostas, seção 5.3, itens 11 e 19);
  - contrato C2: tirar os três ids da lista comum (contratos, seção 1); o João é o dono do C2 (João, 18/12; respostas, seção 5.4, item 40);
  - pergunta 2 da especificação **respondida** (João, 18/12; respostas, seção 5.4, item 50): campo removido enviado à API recebe 400, como o `csat` no SAU-1;
  - formato do prompt **decidido** (João, 18/12; respostas, seção 5.4, item 51): atualizar os retratos, sem subir `VERSAO_FORMATO`.
- **Situação:** **feito** (na `main`). Em `tom` fica só `preset`; os três campos saíram da configuração, das 21 folhas de permissão, dos limites, do hash, da estimativa, do compilador, do seed, da lista C2 e, no web, dos ids e da etapa Tom (a tela nova é o TOM-4). Retratos e `contrato/manifesto-exemplo.json` atualizados; `VERSAO_FORMATO` continua 2. Teste de tela com capturas: `painel/web/e2e/tom-so-preset.spec.ts`.

### TOM-3. API: sugestões por tom e regra da troca de tom

- **Arquivos:** (c) o serviço `sugerir(tom, departamento)`, que devolve `{exemplo, saudacao, encerramento}`.
- **Testes primeiro:**
  - `sugerir` devolve os textos com `{{nome}}` e `{{empresa}}` intactos e ignora o departamento;
  - na troca de tom, um texto igual à sugestão do tom anterior troca sem perguntar;
  - um texto editado só troca com a resposta do cliente;
  - encerramento vazio (opcional desde a rodada 6) não quebra a regra de troca nem é tratado como "editado".
- **Depende de:**
  - decidido: textos prontos, um conjunto por tom (P16); encerramento opcional (João, 18/12; respostas, seção 5.4, item 38); marcadores trocados a cada conversa e regra da troca de tom (respostas, seção 5.2, decisões do João de 18/12);
  - texto: sugestões de saudação e encerramento (rascunho parte 2, seção 1, incluindo o "da/do" que a Upp escolhe);
  - o departamento entra **sem efeito**: ele não é fixo no catálogo e depende do nome da equipe que o cliente dá na plataforma (João, 18/12; respostas, seção 5.3, item 22); por qual campo chega ao painel, a conferir com a E1.1 (contratos, seção 5);
  - pergunta 3 da especificação: função ou rota. **[PROPOSTA]** Começar como função de domínio, sem rota, e abrir a rota só se a tela precisar.
- **Ordem:** depois de TOM-1.
- **Situação:** **feito**: `sugerir` e `trocarTom` em `painel/api/src/compartilhado/domain/sugestoes-tom.ts`, função de domínio sem rota. Textos do rascunho parte 2, seção 1, PENDENTES de aprovação da Upp. Encerramento vazio continua vazio na troca de tom, sem pergunta (a confirmar).

### TOM-4. Web: etapa Tom

- **Arquivos (a, `main`):**
  - `_editor/vocabulario.ts`: `ROTULO_CAMPO` 6-10, `ETAPAS` tom 196, `TONS` 283, `ROTULO_TOM` 284-291, `DESCRICAO_TOM` 292-299;
  - `_editor/EtapasTexto.tsx`: `FormatoRespostas` 68 (uso l.118), `EtapaTom` 96-123;
  - `agentes/conteudo.tsx`: `ROTULO_TOM` próprio 21-28;
  - `(upp)/upp/perfis/_componentes/AbaPadroes.tsx`: cópia dos tons 29-36.
- **Testes primeiro:** Playwright, como na etapa 4, com capturas no roteiro (João, 18/12; respostas, seção 5.3): estados vazio, rascunho, publicado e leitura; o exemplo muda com o tom; o campo livre, "Formato das respostas" e "Notas de tom" não aparecem; troca de tom com nenhum, um e os dois textos editados.
- **Depende de:**
  - etapa 4: **feita**;
  - P2 respondida (João, 18/12; respostas, seção 5.3): "Formato das respostas" e "Notas de tom" saem da tela de tom (e da configuração, em TOM-2);
  - TOM-3, para a troca de tom; a parte da troca que mexe na saudação e no encerramento espera SAU-2;
  - textos: parte 1, seção 1, e parte 2, seção 3.
- **Situação:** **feito** (na `main`, junto com SAU-5). Cartões dos 6 tons e exemplo de resposta só de leitura, da lista única da API: `catalogoTons` vem na leitura do agente e no modelo de perfil, sem rota nova (pergunta 3 da `dev-362-tom.md`); a lista de agentes recebe `tomRotulo`. Saíram as cópias dos tons do web (`vocabulario.ts`, `agentes/conteudo.tsx` e `AbaPadroes.tsx`). Exemplos de cada tom: rascunho parte 1, seção 1, PENDENTES de aprovação da Upp. Troca de tom pela regra do TOM-3, com as três versões da pergunta. Teste de tela com capturas: `painel/web/e2e/tom-identidade.spec.ts`.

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
- **Situação:** **feito** (na `main`: 7d28bee, 4ecb573 e cad456b). A configuração com `csat` é recusada.

### SAU-2. Modelo e API: `identidade.saudacao` e `identidade.encerramento`

- **Arquivos (a):**
  - `config-agente.ts`: `identidade` 23, `CAMPOS_PERMISSAO` 68-94 (os dois campos **não** entram em `CAMPOS_COM_LIMITE` 98-107: o limite é fixo);
  - `config-padrao.ts`: `configVazia()` 7, com a sugestão do tom padrão;
  - `perfis/domain/campos.ts`: 34-35;
  - (b) a forma de 5d5ef71 (`config-agente.ts:18`), sem `apresentacao`.
- **Testes primeiro (integração):**
  - um agente novo já nasce com saudação e encerramento da sugestão do tom, com os marcadores;
  - o encerramento é opcional: pode ficar vazio (João, 18/12; respostas, seção 5.4, item 38);
  - os dois entram na versão e no hash;
  - limite fixo de 119 caracteres, igual para todos os agentes e contado no texto como escrito (`{{nome}}` conta 8); o perfil não muda esse limite.
- **Depende de:**
  - decidido: são orientação ao agente, não mensagem fixa (P3); "apresentação" faz parte da saudação (P5);
  - contrato C2 (ids; contratos, seção 1); o João é o dono (respostas, seção 5.4, item 40);
  - encerramento opcional (João, 18/12; respostas, seção 5.4, item 38);
  - limite: **119 caracteres cada, fixo para todos os agentes** e contado no texto como escrito (João, 18/12; respostas, seção 5.3, itens 9 e 20);
  - TOM-3, para o valor inicial.
- **Situação:** **feito** (na `main`). Os dois campos entraram na configuração, nas 23 folhas de permissão (`CAMPOS_PERMISSAO` e `DEFINICAO_CAMPOS`), na versão publicada e no hash. Limite fixo de 119 caracteres em `LIMITE_FIXO_TEXTO` (`perfis/domain/campos.ts`), fora de `CAMPOS_COM_LIMITE`: o perfil não muda esse limite e não aceita limite para os dois campos; os espaços das pontas saem ao salvar, como no objetivo, e o limite conta depois disso, com o texto como escrito (João, 18/12; respostas, seção 5.4, item 52). Agente novo nasce com a sugestão do tom padrão (`configVazia`); no seed, os dois perfis liberam os campos para edição e trazem a sugestão do seu tom (cópia guardada por teste). Encerramento vazio é aceito. O compilador não mudou (SAU-4); nos retratos mudaram só as linhas `identidade=` e `hash=`. No web, só os rótulos (`ROTULO_CAMPO`); a tela é a SAU-5. A pendência de saudação é a SAU-3.

### SAU-3. API: pendência de saudação

- **Arquivos:**
  - (a) `validacao-publicacao.ts`: `etapaDoCampo` 90, `validarPublicacao` 116;
  - (b) `SAUDACAO_OBRIGATORIA` em 5d5ef71 (`validacao-publicacao.ts:130`).
  - Sai `ENCERRAMENTO_OBRIGATORIO`: o encerramento é opcional (João, 18/12; respostas, seção 5.4, item 38).
- **Testes primeiro:**
  - pendência com saudação vazia ou só com espaços;
  - publicar sem saudação falha; publicar sem encerramento funciona;
  - a pendência **não** impede o teste (posição do João, contratos, seção 2).
- **Depende de:**
  - decidido: saudação obrigatória para todos os agentes (P4, time; João, 18/12, respostas, seção 5.4, item 38); encerramento opcional (mesmo item; muda a 4ª rodada, resposta 4); bloqueia só a publicação (João, 18/12);
  - contrato C3: a E1.4 aceita o formato de pendência da base (T6); o formato de "bloqueia só a publicação" está **decidido**: `bloqueia` com `"publicacao"` ou `"teste_e_publicacao"` (João, 18/12, como dono da E5; respostas, seção 5.4, item 54);
  - texto: pendência de saudação (rascunho parte 2, seção 4).
- **Situação:** **espera resposta da E1.4** (C3). O formato de "bloqueia" está decidido (item 54).

### SAU-4. API: instruções do agente

Inclui as linhas de saudação e encerramento, a instrução fixa e os marcadores.

- **Arquivos:**
  - (a) `prompt-compiler.ts`: `neutralizar` 222, `REGEX_MARCADORES` 243, `compilarPrompt` 507-613;
  - (a) `dados-empresa-prompt.use-case.ts`: 15, para trocar `{{empresa}}` a cada execução (a conferir na especificação);
  - (b) as linhas 217-218 de 5d5ef71;
  - (c) a instrução fixa.
- **Testes primeiro:**
  - o compilador inclui saudação e encerramento delimitados e a instrução fixa;
  - sem encerramento, a linha dele não entra nas instruções (João, 18/12; respostas, seção 5.4, item 38);
  - `{{nome}}` vira o nome do agente;
  - `{{empresa}}` vira o nome fantasia publicado no atendimento e o do rascunho no teste;
  - mudar o nome fantasia publicado muda o texto sem republicar o agente;
  - `neutralizar` continua protegendo os marcadores do sistema.
- **Depende de:**
  - SAU-2;
  - decidido: nova conversa = novo atendimento no Uppchannel; o agente sempre escreve a despedida com base no encerramento (respostas, seção 5.2);
  - texto: instrução fixa (rascunho parte 2, seção 2);
  - o nome fantasia vem dos dados da empresa (EMP-2 e EMP-4, feitos). `{{empresa}}` usa o mesmo nome da linha "Empresa:": `nomeDaEmpresaNasInstrucoes` (nome fantasia; vazio = nome interno da conta).
- **Situação:** **feito** (branch `feat/saudacao-nas-instrucoes`, ainda fora da `main`). Instrução fixa aprovada pelo João em 22/12, 00h04. Falta decidir como avisar ao agente que o atendimento é novo quando a memória é por contato (especificação, seção 5).

### SAU-5. Web: identidade com saudação e encerramento; sai a pesquisa

- **Arquivos (a, `main`):**
  - `_editor/EtapasTexto.tsx`: 9, 44-50;
  - `_editor/vocabulario.ts`: `ROTULO_CAMPO` 6, `ETAPAS` identidade 195;
  - o bloco da pesquisa (`AcoesHabilidades.tsx`) e o `CSAT_PADRAO` do web (`acoes.ts`) **já saíram** na SAU-1.
- **Testes primeiro:** Playwright, com capturas no roteiro (João, 18/12; respostas, seção 5.3): sugestão já preenchida com os marcadores e a ajuda; "voltar à sugestão"; limite de 119 caracteres contado no texto como escrito; troca de tom com nenhum, um e os dois textos editados; o bloco da pesquisa não aparece.
- **Depende de:**
  - etapa 4: **feita**;
  - SAU-2;
  - textos: parte 2, seções 1, 3 e 4.
- **Situação:** **feito** (na `main`, junto com TOM-4). Saudação e encerramento na etapa Identidade com a sugestão do tom, ajuda dos marcadores, "Voltar à sugestão" e contador de 119 caracteres contado como a API conta. Textos das seções 1, 3 e 4 da parte 2 num só arquivo do web (`_editor/textos-tom-identidade.ts`), PENDENTES de aprovação da Upp; o rótulo "Voltar à sugestão" também (o rascunho só diz que o cliente pode voltar à sugestão). A pendência de saudação vazia aparece como aviso no campo; a pendência de publicação é a SAU-3.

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
- **Situação:** **feito** (na `main`, 0fe592d): `painel/api/src/compartilhado/domain/horario.ts`.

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
- **Situação:** **feito** (na `main`, 41c36b1): `motor/motor/domain/horario.py`.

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
  - contratos: C2 (ids `horarios.faixas` e `horarios.mensagemFora`; o João é o dono, respostas, seção 5.4, item 40), C3 (etapa nova `horarios` com a E1.4); o formato "bloqueia" está decidido (item 54);
  - limite de `mensagemFora`: a conferir;
  - se a API devolve explicitamente os dias juntados: a conferir;
  - texto: pendência (rascunho parte 2, seção 4).
- **Situação:** **espera resposta da E1.4.** O formato de "bloqueia" está decidido (item 54).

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
- **Situação:** **pode começar depois de HOR-3** (que espera a E1.4).

### HOR-5. Contrato e motor: `horario` no manifesto

- **Arquivos (a):**
  - `prompt-compiler.ts`: 425-448 (l.428 e 442);
  - `motor/motor/domain/tipos.py`: `Manifesto` 121-248 (`fuso` 134, leitura 219-225);
  - `contrato/README.md`: 131 e 138;
  - `contrato/manifesto-exemplo.json`: 27.
- **Testes primeiro:**
  - o manifesto sai com `horario` só quando há faixas, e a `versao_contrato` continua 1;
  - o motor lê `horario` opcional;
  - `horario` malformado: o motor ignora o campo, registra no log e o agente continua atendendo sem o aviso.
- **Depende de:**
  - HOR-3, só para o lado do painel (o manifesto precisa do campo na configuração);
  - T11 respondida (João, 18/12; respostas, seção 5.3): campo opcional, sem subir a `versao_contrato`; malformado ignorado com log;
  - contrato C8 (contratos, seção 3); a documentação em `contrato/` é do João, neste bloco (T11, última parte (João, 18/12; respostas, seção 5.3, item 21).
- **Situação:** lado do motor **feito** (na `main`, fd9008c): leitura opcional de `horario` e malformado ignorado com log (`horario_ignorado`); `contrato/README.md` documenta o campo e `contrato/manifesto-horario-casos.json` traz os casos. O lado do painel (o compilador grava `horario` e o `manifesto-exemplo.json` muda junto) espera HOR-3 (E1.4).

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
  - C8 **decidido** (João, 18/12, como dono da E5; respostas, seção 5.4, item 55): o horário simulado vale também para a transferência, e o teste mostra se o horário simulado está dentro ou fora. Hoje, na base, ele só vale para a ferramenta de datas (`ferramentas.py:777-779`);
  - textos: recusa e aviso padrão (rascunho parte 1, seções 4 e 5).
- **Situação:** **pode começar já** a parte do motor (horário simulado decidido, item 55). HOR-2 e o lado do motor de HOR-5 estão feitos; a T11 foi respondida. Com agente real, o `horario` só chega ao manifesto depois do HOR-3.

### HOR-7. Web: etapa de horários

- **Arquivos:**
  - (b) `EtapaHorarios.tsx` em 5d5ef71, sem o campo Fuso (não veio na etapa 4);
  - (a, `main`) `_editor/vocabulario.ts`: `ROTULO_CAMPO` 6, `ETAPAS` 193;
  - (c) a etapa nova, com o aviso de faixas juntadas.
- **Testes primeiro:** Playwright, com capturas no roteiro (João, 18/12; respostas, seção 5.3), por estado. O aviso de faixas juntadas aparece só nos dias em que houve junção e some ao editar de novo.
- **Depende de:**
  - etapa 4: **feita**;
  - HOR-3 (campo `horarios` na API: E1.4 e E5);
  - textos: parte 2, seções 4 e 5;
  - como testar telas: respondida (Playwright).
- **Situação:** **pode começar depois de HOR-3** (que espera a E1.4).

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
- **Situação:** **feito** (na `main`: 33c23c8 e c50d899), em `painel/api/src/modulos/empresas/domain/services/cnpj.ts`.

### EMP-2. Modelo e migração: rascunho e versões da empresa

- **Arquivos (a):**
  - `schema.prisma`: `Tenant` 64-102 (sai `horarioAtendimento` l.76; `nome` l.67 fica; `produtos` l.73 espera a E3);
  - a "próxima migração" (`docs/migracoes.md`), com o modelo de `agent_versions` na `0001_inicial`;
  - `seed-dados.mjs`: 45;
  - `empresas/tests/`.
- **Testes primeiro:**
  - RLS nas duas tabelas novas;
  - versão imutável (UPDATE e DELETE recusados);
  - duas empresas com o mesmo CNPJ salvam e publicam.
- **Depende de:**
  - decidido: rascunho e publicação próprios; razão social e nome fantasia no lugar de `nome` (respostas, seção 5.1);
  - T12 respondida (João, 18/12; respostas, seção 5.3): as tabelas seguem o modelo das versões dos agentes;
  - nome da conta respondido: nome fantasia publicado; antes da 1ª publicação, `Tenant.nome`, que **fica** como nome interno da conta, definido pela Upp na criação (João, 18/12; respostas, seção 5.3, itens 4 e 18). Publicar a empresa não o muda. Depois da criação, só a Upp pode mudá-lo, como a rota já faz; o cliente não mexe (item 33);
  - edição ao mesmo tempo respondida: o segundo a salvar recebe aviso e recusa. **[PROPOSTA]** Revisão do rascunho, como `RASCUNHO_DESATUALIZADO` do agente (`alterar-rascunho.use-case.ts:96`).
- **Testes primeiro (a mais):** nome da conta antes e depois da 1ª publicação; publicar a empresa não muda `Tenant.nome`; o segundo gestor a salvar é recusado.
- **Situação:** **feito** (na `main`, ea12cb7; registro em `docs/dados-empresa-emp2-emp3.md`). Decidido junto (João, 18/12; respostas, seção 5.3, itens 28 e 29): o nome fantasia de empresa nova nasce vazio; a linha "Empresa:" das instruções usa o nome interno até o EMP-4.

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
  - "descartar rascunho" existe e volta ao publicado (João, 18/12; respostas, seção 5.3); rota **[PROPOSTA]** na especificação.
- **Testes primeiro (a mais):** descartar volta ao publicado; leitor não descarta.
- **Situação:** **feito** (na `main`, 34e0f8e; registro em `docs/dados-empresa-emp2-emp3.md`). Decidido junto (João, 18/12; respostas, seção 5.3, itens 25 a 27): descartar sem versão publicada responde 409 `SEM_VERSAO_PUBLICADA`; o evento de auditoria é `empresa.rascunho_descartado`; a lista de versões não traz o conteúdo (ver e comparar ficam para HIS-3).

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
  - indicador de "testada" **decidido** (João, 18/12, como dono da E5; respostas, seção 5.4, item 56): mudar o rascunho da empresa deixa o agente "não testado";
  - texto: instrução sobre a razão social (rascunho parte 1, seção 9).
- **Situação:** **feito** (registro em `docs/dados-empresa-emp4.md`), inclusive o indicador de "testada": mudar o rascunho da empresa deixa o agente "não testado" (item 56).

### EMP-5. API: pendência `EMPRESA_NAO_PUBLICADA`

- **Arquivos (a):** `validacao-publicacao.ts`: `FatosValidacao` 54, `validarPublicacao` 116.
- **Testes primeiro:**
  - publicar o agente sem empresa publicada falha;
  - a pendência não impede o teste (João, 18/12).
- **Depende de:**
  - EMP-2;
  - decidido: bloqueante para publicar, com texto já aprovado (respostas, seção 5.1);
  - C3: etapa da pendência (T13) e o fato `empresaPublicada` com a E1.4; formato de "bloqueia" **decidido** (item 54).
- **Situação:** **espera resposta da E1.4.**

### EMP-6. Web: tela "Sobre a empresa", aviso no editor e tela da Upp

- **Arquivos (a, `main`):**
  - `_editor/SobreAEmpresa.tsx`: 11-42;
  - `_componentes/FormularioDadosEmpresa.tsx`;
  - `_editor/vocabulario.ts`: 194, 242;
  - `agentes/[id]/conteudo.tsx`: 28, 206, 466, 515, 555;
  - `_api/empresas.ts`: 4-58;
  - `(upp)/upp/empresas/[id]/conteudo.tsx`: 54-56.
- **Testes primeiro:** Playwright, com capturas no roteiro (João, 18/12; respostas, seção 5.3): estados vazio, rascunho, publicado e leitor; descartar; aviso de dados mudados ao salvar; aviso no editor com e sem link; tela da Upp.
- **Depende de:**
  - etapa 4: **feita**;
  - EMP-3 (rotas);
  - textos: aviso ao publicar a empresa e aviso no editor (rascunho parte 1, seções 6 e 7);
  - lugar do aviso no editor **decidido** (João, 18/12, como dono da E5; respostas, seção 5.4, item 57): no topo do editor do agente.
- **Situação:** tela da empresa **feita** (na `main`, eb2ed1d): tela "Sobre a empresa" do cliente e aba "Dados da empresa" da Upp, com os estados vazio, rascunho, publicado e leitor. A saída do campo de horário também está feita (cc07b86). Aviso no topo do editor do agente **feito** (na `main`): junto dos selos de ajustes não publicados, com o texto do rascunho parte 1, seção 7 (PENDENTE de aprovação da Upp); link "Abrir os dados da empresa" (/empresa) só para quem edita a empresa; leitura pela rota da empresa. Decisões do João (18/12): só aparece com versão publicada; se a leitura falhar, o editor segue sem o aviso; agente arquivado não mostra o aviso. Teste de tela com capturas: `painel/web/e2e/aviso-empresa-editor.spec.ts`. **Bloco feito.**

### EMP-7. Retirar "Produtos e serviços"; consulta pela CNPJA

- **Depende de:** a E3 ter o lugar novo (C6, T8). A decisão 5 foi respondida (João, 18/12; respostas, seção 5.3): **sem CNPJA**, dados preenchidos à mão; a parte da CNPJA sai do bloco.
- **Situação:** **espera decisão do João**, agora dono da E3 (C6; item 84).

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
  - C10 **decidido** (João, 18/12, como dono da E5; respostas, seção 5.4, item 58): lista por etapa do editor, cada uma com os campos que mudaram e o antes e depois; o mesmo formato serve à revisão final antes de publicar;
  - C2: ids;
  - decisão 8 **respondida** (João, 18/12; respostas, seção 5.4, item 45): agrupado pelas etapas do editor, só o que mudou, com antes e depois, quem mudou e quando. P13 aprovada e lista de versões sem paginação (João, 18/12; respostas, seção 5.3).
- **Situação:** **feito**. `GET /agents/:id/versions/compare` devolve, além da lista plana `diferencas` (que a tela atual usa), `etapas`: lista por etapa do editor (`identidade`, `tom`, `comportamento`, `regras`, `conhecimento`, `respostas`, `habilidades`, na ordem da tela; `ia` entra em `respostas`, como na tela), só as etapas que mudaram, cada uma com `{ campo, de, para }`; e `versaoA` e `versaoB` com número, autor e data (quem mudou e quando). Funções `compararPorEtapa` e `etapaDoEditor` em `comparar-configs.ts`, prontas para a revisão final. Sem rótulos na API: os títulos das etapas e dos campos ficam no web (a pergunta "rótulos da API ou do web" continua aberta). A tela é da HIS-5.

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

- **Arquivos:** (c) rotas e use-cases de ver uma versão e de comparar versões da empresa (`/versions/:n` e `/versions/compare`), no módulo `empresas/`. A lista e o restaurar já vieram no EMP-3.
- **Testes primeiro:**
  - gestor e Upp restauram, leitor não;
  - restaurar muda só o rascunho e não publica;
  - o histórico da empresa não se mistura com o do agente;
  - RLS.
- **Depende de:**
  - EMP-2 e EMP-3: **feitos**;
  - decidido: histórico separado; restaurar gera rascunho (respostas, seções 5.1 e 5.2);
  - respondido (João, 18/12; respostas, seção 5.3): o histórico da empresa segue o mesmo formato do histórico do agente (decisão 8) e não tem paginação;
  - decisão 8 **respondida** (João, 18/12; respostas, seção 5.4, item 45): agrupado pelas etapas do editor, só o que mudou, com antes e depois, quem mudou e quando; a empresa segue o mesmo formato.
- **Situação:** ver o conteúdo de uma versão **feito** (na `main`, 2cd5604): `GET /tenants/atual/empresa/versions/:numero` e `GET /tenants/:id/empresa/versions/:numero`. Comparação **feita**: `GET /tenants/atual/empresa/versions/compare?a=&b=` e `GET /tenants/:id/empresa/versions/compare?a=&b=`, no formato do HIS-1, com uma etapa só (`empresa`) e os ids `empresa.*` do C2.

### HIS-4. Parte "base de conhecimento" no histórico

- **Depende de:** C5 e C7 da E3; a restauração traz as bases? (especificação, pergunta 2).
- **Situação:** **espera decisão do João**, agora dono da E3 (item 84).

### HIS-5. Web: versões do agente e da empresa

- **Arquivos (a, `main`):**
  - `versoes/conteudo.tsx`: 36, 67, 92, 103, 132-142;
  - `_componentes/ModalPublicar.tsx`: 78;
  - `_editor/vocabulario.ts`: 6, 327, 367;
  - (c) a lista de versões na tela "Sobre a empresa".
- **Testes primeiro:** Playwright, com capturas no roteiro (João, 18/12; respostas, seção 5.3): estados vazio, rascunho, publicado e leitor; aviso de teste ao publicar; confirmação ao restaurar com a frase do "Duplicar"; lista sem paginação.
- **Depende de:**
  - etapa 4: **feita**;
  - textos: estado vazio e confirmações (rascunho parte 2, seção 7); aviso de testar (parte 1, seção 8);
  - "Duplicar" respondido (João, 18/12; respostas, seção 5.3): a v2 tem "Duplicar" (na `main`, `agentes/conteudo.tsx:54`), então a frase volta na confirmação de restaurar;
  - HIS-1 (formato por etapa, C10, decidido no item 58) e lugar do aviso de testar (E5, contratos, seção 6.3).
- **Situação:** **espera resposta do dono da E5** (lugar do aviso de testar); o formato da comparação está decidido.

---

## 6. DEV-368: Guia (E8.1)

Especificação: `docs/especificacoes/dev-368-guia.md`. O guia é só web: sem banco, sem API e sem motor. Exceção desde 21/12: o texto do guia da equipe Upp fica na API (`GET /upp-guide`) e só sai para contas da Upp.

### GUI-1. Web: tipo `Tarefa` e busca

- **Arquivos:**
  - (a, `main`) `_guias/tipos.ts`: 9-13;
  - (a, `main`) `_componentes/Guias.tsx`: `dobrar` 7, `textoDoGuia` 39, filtro 59;
  - (c) a função de busca pura.
- **Testes primeiro:**
  - acerto no título vem antes de sinônimo e de passo; empate em ordem do fluxo;
  - a busca ignora acento e caixa;
  - devolve o índice do passo achado;
  - filtra por etapa e por público, e a busca de um público nunca devolve tarefa do outro;
  - nos dados: toda entrada tem 3 a 6 passos e uma etapa que existe.
- **Depende de:**
  - etapa 4: **feita**;
  - decidido: só o guia escrito, com busca (decisão 7);
  - ids das etapas: os de hoje estão em `ETAPAS` (`_editor/vocabulario.ts:193`); os das etapas novas (como `horarios`) dependem do C2 e da E1.4, e só entram nos dados do guia.
- **Situação:** **feito** (na `main`, 383a934): tipo `Tarefa`, `buscarTarefas` e `conferirTarefas` em `_guias/`.

### GUI-2. Web: páginas e guia no topo do editor

- **Arquivos (a, `main`):**
  - `(app)/guias/page.tsx`;
  - `(upp)/upp/guias/page.tsx`;
  - `agentes/[id]/conteudo.tsx`: 206;
  - `_sessao/CascaCliente.tsx`: 15;
  - `_sessao/EstruturaUpp.tsx`: 14.
- **Testes primeiro:** Playwright, com capturas no roteiro (João, 18/12; respostas, seção 5.3): a busca leva ao passo; "ir para a etapa"; o guia abre filtrado pela etapa atual; guia da Upp separado; tela estreita; nada encontrado.
- **Depende de:**
  - etapa 4: **feita**;
  - P15 respondida (João, 18/12; respostas, seção 5.3): abre filtrado pela etapa atual; o guia da Upp é separado;
  - GUI-1;
  - textos: "nada encontrado" e "ver todas as tarefas" (rascunho parte 2, seção 8).
- **Situação:** **feito** (na `main`). Páginas Guias (cliente e equipe Upp) e Guia rápido no topo do editor, no formato `Tarefa`: a busca leva ao passo (destaque e índice que aponta o passo); nada encontrado mostra a lista; no editor abre filtrado pela etapa atual, com "Ver todas as tarefas" (etapa sem tarefas abre com todas); "Ir para" a etapa só no editor (João, 18/12). Conteúdo até o GUI-3 (João, 18/12): só os 2 exemplos da `formato-guia.md`, seção 6, PENDENTES; o guia da Upp fica sem tarefas; os guias antigos saíram. Textos em `_guias/textos.ts` (seção 8 da parte 2 copiada; os novos PENDENTES). Testes: unidade em `e2e/guia-busca.spec.ts` (`montarGuia` e dados) e tela com capturas em `e2e/guia-tarefas.spec.ts`.

### GUI-3. Conteúdo final dos guias

- **Arquivos (a, `main`):** `_guias/cliente.ts` e `_guias/upp.ts`.
- **Depende de:**
  - telas estáveis (plano E8.1: escrito por último);
  - cada dono revisa a própria tarefa;
  - a E7 levanta os sinônimos reais.
- **Situação:** **espera as telas estáveis** (a etapa 4 já está feita).
- **21/12 (Ruda), guia do cliente:** conteúdo do "Guia funcional" do Mateus, fiel ao documento (12 tarefas com texto, capturas, passos, tabelas e quadros; sumário com links). Arquivos: `_guias/tarefas.ts` e `_guias/imagens/`; formato novo em `formato-guia.md`, seção 8 (muda a regra "só passos" da seção 1). O guia da equipe Upp (19 tarefas) usa o mesmo formato. Falta: aprovação da Upp do texto do cliente e, no guia da Upp, UPP-11 a UPP-14.

---

## 7. Tasks da DEV-364 sem especificação ainda

E4.1, E4.4, E4.5, E4.8 e E4.9 não têm especificação. A ordem e os bloqueios estão no plano (seção 5, "Etapa 2" e "Etapa 3") e nas respostas (seção 6, "Bloqueadas"):

Respondido na rodada 5 (João, 18/12; respostas, seção 5.3): decisão 1 (catálogo de agentes), decisão 9, décima decisão, P8, P9, P10 e P17. No complemento (itens 22 e 23): os departamentos e a primeira parte da decisão 9.

| Task | Espera |
|---|---|
| E4.1 "Quem é o agente" | C1 da E1.1. Decisão 1 respondida: SDR, Suporte, Pós-venda, Financeiro e Recepcionista / Triagem, nenhum com departamento fixo (o departamento depende do nome da equipe que o cliente dá na plataforma). P17 aprovada: a lista de objetivos vem do agente do catálogo (cada agente tem a sua, definida pela Upp), não do departamento (João, 18/12; item 31) |
| E4.4 e E4.5 | **Nenhuma decisão pendente: a especificação pode ser escrita já.** O cliente adiciona "Outras regras" (itens curtos), "temas a evitar" (só com a transferência liberada, P8) e "sempre mencionar", numa etapa só (P9, pela estrutura). Conflito checado com IA ao publicar (decisão 9); em desenvolvimento, só modo demonstração, sem chamada paga. A justificativa "sem IA" da P9 foi trocada. Se a IA apontar conflito, a publicação para e mostra o conflito, mas o gestor pode confirmar e "publicar mesmo assim"; a confirmação fica registrada na auditoria (João, 18/12; respostas, seção 5.3, item 34). Os temas a evitar dependem do destino da transferência no catálogo (P8, C1 da E1.1) |
| E4.8 | **Feita em 22/12** (branch `feat/habilidades-quando-usar`): "quando usar" no catálogo e na etapa Habilidades |
| E4.9 | **Feita em 22/12** na mesma branch, menos a liberação por homologação. Décima decisão respondida: habilidades que escrevem no Uppchannel só são liberadas depois de um teste com token real numa conta de homologação |


---

## 8. Visão geral

| Bloco | Task | Situação | De quem depende |
|---|---|---|---|
| TOM-1 lista única de tons | DEV-362 | **feito** (`main`) | — |
| TOM-2 saem `tom.exemplo`, `tom.formato` e `tom.notas` | DEV-362 | **feito** (`main`) | — |
| TOM-3 sugestões e troca de tom | DEV-362 | **feito** | — (textos com a Upp) |
| TOM-4 etapa Tom | DEV-362 | **feito** (`main`) | — |
| SAU-1 pesquisa fora (`NEVER`) | DEV-364 | **feito** (`main`) | — |
| SAU-2 campos de saudação e encerramento (encerramento opcional) | DEV-364 | **feito** (`main`) | — |
| SAU-3 pendência de saudação (sai a de encerramento) | DEV-364 | espera resposta | E1.4 (C3) |
| SAU-4 instruções e marcadores | DEV-364 | **feito** (o aviso de atendimento novo com memória por contato entrou em `feat/habilidades-quando-usar`) | |
| SAU-5 tela de identidade | DEV-364 | **feito** (`main`) | — |
| HOR-1 funções de faixa (API) | DEV-364 | **feito** (`main`) | — |
| HOR-2 dentro ou fora (motor) | DEV-364 | **feito** (`main`) | — |
| HOR-3 campo, pendência e etapa | DEV-364 | espera resposta | E1.4 (C3) |
| HOR-4 instruções de horário | DEV-364 | **pode começar depois de HOR-3** | E1.4 (via HOR-3); Upp |
| HOR-5 `horario` no manifesto | DEV-364 | lado do motor **feito** (`main`); o painel espera HOR-3 | E1.4 (via HOR-3) |
| HOR-6 recusa e aviso na transferência | DEV-364 | **pode começar já** (motor) | Upp (textos) |
| HOR-7 etapa de horários | DEV-364 | **pode começar depois de HOR-3** | E1.4 (via HOR-3); Upp |
| EMP-1 CNPJ | DEV-364 | **feito** (`main`) | — |
| EMP-2 tabelas da empresa | DEV-364 | **feito** (`main`) | — |
| EMP-3 rotas da empresa | DEV-364 | **feito** (`main`) | — |
| EMP-4 empresa nas instruções e no teste | DEV-364 | **feito** (com o indicador "testada") | — |
| EMP-5 `EMPRESA_NAO_PUBLICADA` | DEV-364 | espera resposta | E1.4 (C3, T13) |
| EMP-6 tela "Sobre a empresa" | DEV-364 | **feito** (`main`), com o aviso no editor | Upp (texto) |
| EMP-7 produtos (CNPJA saiu) | DEV-364 | espera resposta | E3 (C6, T8) |
| HIS-1 comparação por etapa | DEV-366 | **feito** (API) | — |
| HIS-2 restaurar e publicar sem teste | DEV-366 | espera resposta | E5 (quem corrige o comentário) |
| HIS-3 histórico da empresa | DEV-366 | ver uma versão e comparar **feitos** (API) | — |
| HIS-4 parte "base" | DEV-366 | espera resposta | E3 (C5, C7) |
| HIS-5 telas de versões | DEV-366 | espera resposta | E5 (lugar do aviso de testar); Upp |
| GUI-1 tipo e busca | DEV-368 | **feito** (`main`) | — |
| GUI-2 páginas e guia no editor | DEV-368 | **feito** (`main`) | Upp (textos) |
| GUI-3 conteúdo | DEV-368 | cliente: guia do Mateus no painel (21/12); Upp: 19 tarefas (faltam UPP-11 a UPP-14) | aprovação da Upp; donos das tasks; E7 |
| E4.1 | DEV-364 | espera resposta | E1.1 (C1) |
| E4.8, E4.9 | DEV-364 | feitas em 22/12 (a homologação das ações fica à parte) | nenhum |
| E4.4 e E4.5 | DEV-364 | **pode especificar já** (sem decisão pendente) | E1.1 (C1), só para o destino dos temas a evitar (P8) |

SAU-1, SAU-2, TOM-1, TOM-2, TOM-3, HOR-1, HOR-2, EMP-1, EMP-2, EMP-3, EMP-4 e GUI-1 já estão na `main`; de EMP-6 (tela), HIS-3 (ver uma versão) e HOR-5 (lado do motor), a parte que não espera resposta também.

**Ordem sugerida entre os liberados (João, 18/12; respostas, seção 5.4):**
1. TOM-3;
2. TOM-2;
3. SAU-2;
4. TOM-4 com SAU-5;
5. SAU-4.

---

## 9. Perguntas em aberto, por pessoa

### Luciano

Nenhuma pergunta aberta. A decisão 8 (histórico) foi respondida na rodada 6 (João, 18/12; respostas, seção 5.4, item 45): agrupado pelas etapas do editor, só o que mudou, com antes e depois, quem mudou e quando; a empresa segue o mesmo formato.

Respondidas na rodada 5 (João, 18/12; respostas, seção 5.3) e tiradas desta lista: P2, P15, decisão 1, decisão 5, decisão 9, décima decisão, "Duplicar", limite da saudação e do encerramento, P8, P9, P10, P13 e P17. O complemento do mesmo dia (itens 18 a 23) fechou as conferências que estavam aqui: departamentos (nenhum fixo no catálogo), primeira parte da decisão 9, P9 × decisão 9 (vale a checagem com IA ao publicar; a justificativa da P9 foi trocada) e `tom.formato` e `tom.notas` (saem da configuração).

Fechadas pelos itens 31 a 33: a lista de objetivos da P17 (é do agente do catálogo), o conflito achado pela IA (bloqueia a publicação) e quem muda `Tenant.nome` depois da criação (só a Upp).

Fechada pelo item 34: a pergunta ao João sobre liberar quando a IA errar. A publicação para e mostra o conflito; o gestor pode confirmar e "publicar mesmo assim", com registro na auditoria (E4.5).

O CRM "só ganho" ou "só perdido" não entra aqui: não é bloco do João. O João decidiu (18/12) que a restrição volta, e a base vai restaurá-la.

### Dono da E1 (E1.1 e E1.4)

| Pergunta | Bloco | Fonte |
|---|---|---|
| A E1.4 aceita que cada parte devolva as próprias pendências no formato `PendenciaPublicacao` da base? (T6) | SAU-3, HOR-3, EMP-5 | contratos, seção 2 |
| A etapa nova `horarios` pode entrar em `EtapaId` e `ETAPAS`, e em que posição? `etapaDoCampo` mapeia `horarios`? | HOR-3 | contratos, seção 2 |
| Em qual etapa aparece `EMPRESA_NAO_PUBLICADA`? (T13) Quem levanta o fato `empresaPublicada`? | EMP-5 | contratos, seção 2 |
| Os códigos `HORARIO_NAO_DEFINIDO` e `EMPRESA_NAO_PUBLICADA` podem ficar com esses nomes? | HOR-3, EMP-5 | contratos, seção 2 |
| O mapa de campos (C1) aceita campos sempre obrigatórios? A Upp pode deixar `horarios.*` só leitura ou oculto? | HOR-3, SAU-2 | contratos, seção 5 |

Fechadas pela rodada 6 (João, 18/12; respostas, seção 5.4, itens 37 e 38) e tiradas desta lista: as perguntas de departamento (o departamento não é fixo e sai do agente do catálogo; a obrigatoriedade é por agente) e se horário, saudação e encerramento são sempre obrigatórios (saudação e horário sim, para todos os agentes; o encerramento é opcional).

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
| A leitura de "rascunho diferente do publicado" para o aviso do editor vem pela rota da empresa? | EMP-6 | contratos, seção 6.2 |
| Onde aparece o aviso recomendando testar? A E5 usa os textos da parte 1, seção 8? O aviso só aparece com `testeValido` falso? | HIS-5 | contratos, seção 6.3 |
| Quem corrige o comentário de `restaurar-versao.use-case.ts:26`? | HIS-2 | contratos, seção 6.3 |
| Os rótulos e o texto legível da comparação vêm da API ou do web? | HIS-1 | contratos, seção 4 |

Respondidas pelo João como dono da E5 (18/12; respostas, seção 5.4, itens 54 a 58) e tiradas desta lista: o formato de "bloqueia", o horário simulado na transferência (e o teste mostra dentro ou fora), o indicador de "testada" com o rascunho da empresa, o lugar do aviso da empresa (topo do editor do agente) e o formato da comparação (por etapa do editor, também na revisão final).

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
| ~~Instrução fixa sobre saudação e encerramento~~ aprovada pelo João em 22/12, 00h04 | SAU-4 | parte 2, seção 2 |
| Pergunta ao trocar o tom (três versões) | TOM-4, SAU-5 | parte 2, seção 3 |
| Pendências: horário e saudação (a de encerramento sai: encerramento opcional, João, 18/12) | SAU-3, HOR-3 | parte 2, seção 4 |
| Erro de faixa e aviso de faixas juntadas | HOR-7 | parte 2, seção 5 |
| Histórico: estado vazio e confirmações (agente e empresa) | HIS-5 | parte 2, seção 7 |
| Busca do guia: "nada encontrado" e "ver todas as tarefas" | GUI-2 | parte 2, seção 8 |

### Time e fundação

Não estava na lista de pessoas pedida. Ficou separado porque não tem um dono de task.

| Pergunta | Bloco | Fonte |
|---|---|---|
| Escopo do Gestor de Atendimento: quais dados da operação ele coleta; a API devolve indicadores já calculados ou só os atendimentos um a um; quais são os campos de data da lista de atendimentos; a nota do CSAT sai pela API? (próximo passo: sondagem só de leitura com token de homologação) | Gestor de Atendimento (catálogo) | respostas, seção 5.4, item 46 |
| Aprovação da base enxuta: 3 a 5 cards por agente, 1 a 3 obrigatórios, só os formatos que já funcionam (texto, pergunta e resposta, PDF, imagem e link) | E3 (base) | respostas, seção 5.4, item 47 |

Fechada pela rodada 6 (João, 18/12; respostas, seção 5.4, item 40) e tirada desta lista: T2, o dono da lista de ids (C2) é o João.

Respondidas na rodada 5 (João, 18/12; respostas, seção 5.3) e tiradas desta lista: T11 (campo opcional, sem subir a `versao_contrato`; malformado ignorado com log; o João atualiza `contrato/` no HOR-5, item 21), T12, `nome` da conta, dois gestores editando ao mesmo tempo, "descartar rascunho", paginação da lista de versões e como testar telas (Playwright, com capturas no roteiro).
