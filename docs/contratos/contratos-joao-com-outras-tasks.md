# Contratos das tasks do João com E1, E3 e E5

> **Proposta para combinar** com os donos de E1, E3 e E5. Só documentação, nada implementado.
>
> **Donos (João, 18/12; respostas, seção 5.4, item 84):** o Deivity saiu do projeto. O **João** é o dono de E1 (catálogo), E1.4, E3, E7.1 e E7.5, além da E5 e do C2. As "perguntas ao dono" da E1.1, da E1.4 e da E3 abaixo passam a ser decisões do João.
> Tasks do João: DEV-362 (tom, E2), DEV-364 (horários, saudação e encerramento, dados da empresa, E4), DEV-366 (histórico, E6) e DEV-368 (guia, E8).
> Fontes, todas na `main`: `docs/especificacoes/*.md`, `docs/plano-v2-joao.md` (seção 3, contratos C1 a C14; perguntas T1 a T13) e `docs/respostas-luciano-2026-12-17.md`. Textos citados: `docs/rascunhos/textos-para-aprovacao-upp.md` (parte 1) e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md` (parte 2), ainda **RASCUNHO PARA APROVAÇÃO DA UPP**, salvo onde está escrito "aprovado".
> Código: API e motor conferidos na `main` (c567a5a). O web ainda não está na base: as referências de tela são do antigo limpo (`$HOME\uppia-antigo`, f25a563, somente leitura), marcadas **(antigo)**.

**Como ler.** Cada contrato tem quatro partes:

- **Quem precisa e de quem depende:** a task do João que precisa do contrato e a task do outro dono.
- **Proposta:** formato do dado, nomes dos campos e um exemplo em JSON.
- **Já decidido:** cada item com a fonte. Tudo o que é proposta do João vem marcado **[PROPOSTA]**.
- **Perguntas ao dono:** uma por linha.

---

## 1. C2: ids dos campos

**Quem precisa:** todas as tasks do João. DEV-362 (`tom.preset`), DEV-364 (`horarios.*`, `identidade.saudacao`, `identidade.encerramento`, dados da empresa), DEV-366 (o histórico compara campo a campo pelo id) e DEV-368 (o guia aponta para as etapas).
**Depende de:** o dono da lista de ids: **o João** (fonte: João, 18/12; respostas, seção 5.4, item 40; fecha a T2 do plano). Vale o padrão da lista C2, não os ids em inglês da E1.4 do Ruda (mesmo item). A lista completa, a regra de mudança e as perguntas estão em `docs/contratos/c2-lista-de-ids.md`. A lista é usada pela E1.4 (pendências), pela E5.1 (revisão) e pela E1.1 (mapa de campos por agente, C1).

### Como é hoje na base

- Os ids são `seção.nome`, com dois níveis: `CAMPOS_PERMISSAO` (`painel/api/src/modulos/agentes/domain/config-agente.ts:68-94`) e `DEFINICAO_CAMPOS` (`painel/api/src/modulos/perfis/domain/campos.ts:33`).
- O comparador lê exatamente dois níveis (`ler`, `painel/api/src/modulos/agentes/domain/services/comparar-configs.ts:13-17`), então um id novo precisa caber em `seção.nome`.
- Os campos com limite pelo perfil estão em `CAMPOS_COM_LIMITE` (`config-agente.ts:98-107`).
- Os tons válidos estão em `PRESETS_TOM` (`campos.ts:29`), e `tom.preset` em `campos.ts:36`.

### Proposta

| Id | Tipo | Situação | Fonte |
|---|---|---|---|
| `tom.preset` | enum de 6 tons | já existe; continua | `dev-362-tom.md`; respostas, seção 2 |
| `tom.exemplo` | texto | **saiu** no TOM-2 (na `main`; o exemplo passa a ser só de leitura, por tom, no TOM-4) | `dev-362-tom.md` (plano E2.1) |
| `tom.formato`, `tom.notas` | enum e texto | **saíram** da tela de tom e da configuração do agente no TOM-2 (P2, João, 18/12; na `main`) | `dev-362-tom.md`; respostas, seção 5.3, itens 11 e 19 |
| `identidade.saudacao` | texto com `{{nome}}` e `{{empresa}}`, até 150 caracteres, limite fixo contado no texto como escrito (João, 18/12; 150 desde 21/12, 20h35 (João), antes 119) | novo (existia em 5d5ef71) | `dev-364-saudacao-e-pesquisa.md` |
| `identidade.encerramento` | texto com `{{nome}}` e `{{empresa}}`, com o mesmo limite fixo | novo | idem |
| `horarios.faixas` | lista de faixas (tipo novo `faixas`) | novo | plano C2; `dev-364-horarios.md` |
| `horarios.mensagemFora` | texto (orientação ao agente) | novo | idem |

- **[PROPOSTA]** As duas folhas `horarios.faixas` e `horarios.mensagemFora` seguem a forma `seção.nome` do plano. A especificação de horários fala do "id `horarios`" de forma resumida. Na configuração, o horário é o objeto `horarios: { faixas, mensagemFora }` (`dev-364-horarios.md`, seção 2).
- **[PROPOSTA]** Ids dos dados da empresa, para o histórico e o resumo da empresa. A empresa **não** faz parte da configuração do agente: estes ids só valem dentro do histórico e do resumo dela. Nomes tirados dos campos de `EmpresaRascunho` (`dev-364-dados-empresa.md`, seção 2): `empresa.razaoSocial`, `empresa.nomeFantasia`, `empresa.cnpj`, `empresa.setor`, `empresa.diferenciais` e `empresa.publicoAlvo`. `produtos` espera a E3 (C6).

Exemplo do trecho do rascunho do agente (os textos são as sugestões do tom "Profissional e Acolhedor", rascunho parte 2, seção 1, ainda sem aprovação):

```json
{
  "identidade": {
    "nome": "Ana",
    "assinar": false,
    "saudacao": "Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer ajudar você. Como posso ajudar?",
    "encerramento": "Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!"
  },
  "tom": { "preset": "profissional" },
  "horarios": {
    "faixas": [
      { "dia": 1, "inicio": "08:00", "fim": "12:00" },
      { "dia": 1, "inicio": "13:00", "fim": "18:00" },
      { "dia": 5, "inicio": "22:00", "fim": "24:00" },
      { "dia": 6, "inicio": "00:00", "fim": "02:00" }
    ],
    "mensagemFora": "texto padrão do rascunho parte 1, seção 2"
  }
}
```

(`dia` vai de 0 a 6, com 0 = domingo; `fim` pode ser `"24:00"`.)

### Já decidido

- Fuso fixo de Brasília e nenhum campo de fuso (respostas, seção 1, 2ª rodada).
- `{{nome}}` e `{{empresa}}` ficam no campo como marcadores e são trocados a cada conversa (respostas, seção 5.2, decisões do João de 18/12).
- O horário mora no agente: entra na versão, e mudá-lo exige publicar (respostas, seção 1, 2ª rodada).
- A pesquisa de satisfação sai da v2, então não há id de campo para ela (respostas, seção 5.2).

### Perguntas ao dono

- ~~Quem é o dono da lista de ids (e do registro `partes.ts`, se ele existir)? (T2)~~ O João é o dono (João, 18/12; respostas, seção 5.4, item 40). O `partes.ts` ainda não existe. Ver `docs/contratos/c2-lista-de-ids.md`.
- Os ids novos (`identidade.saudacao`, `identidade.encerramento`, `horarios.faixas`, `horarios.mensagemFora`) podem entrar em `CAMPOS_PERMISSAO` e em `DEFINICAO_CAMPOS`?
- O tipo novo `faixas` pode entrar em `DEFINICAO_CAMPOS`?
- ~~`tom.exemplo` pode sair de `CAMPOS_PERMISSAO`, de `DEFINICAO_CAMPOS` e de `CAMPOS_COM_LIMITE`?~~ Saiu no TOM-2, junto com `tom.formato` e `tom.notas` (o João é o dono do C2).
- Os ids da empresa usam o prefixo `empresa.` ou outro?
- As etapas do editor usam os mesmos ids de seção (o guia, DEV-368, aponta para a etapa atual)?

---

## 2. C3: pendências por parte

**Quem precisa:** DEV-364 (`HORARIO_NAO_DEFINIDO`, `SAUDACAO_OBRIGATORIA`, `EMPRESA_NAO_PUBLICADA`; `ENCERRAMENTO_OBRIGATORIO` saiu na rodada 6) e DEV-366 (o histórico mostra pendências por parte).
**Depende de:** E1.4, que diz o que é obrigatório em cada agente e junta as pendências (plano C3, T6). Também da E5.1, que mostra a lista na revisão e no Publicar.

### Como é hoje na base

- **Formato da pendência:** `PendenciaPublicacao`, com `etapa`, `campo` (ou `null`), `codigo`, `mensagem`, `bloqueante` e `referencia` opcional (`painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts:26-35`).
- **Etapas:** `EtapaId` (l.12) e `ETAPAS` (l.14-24). Hoje **não** existe etapa de horários.
- **Etapa de cada campo:** `etapaDoCampo` (l.90) decide pela seção do id. `identidade.*` cai na etapa `identidade`.
- **Fatos de entrada:** `FatosValidacao` (l.54). Hoje não tem nenhum fato sobre a empresa.
- **Pendência sem campo:** já existe um exemplo bloqueante na etapa `revisao` com `campo: null`, o `AGENTE_ARQUIVADO` (l.125).
- **Bloqueante também bloqueia o teste:** o comentário do campo diz "Bloqueante impede teste e publicação" (`bloqueante: boolean`, l.32-33), e `podeTestar` é igual a `podePublicar` (l.184; comentário na l.48).
- **Bloqueio na publicação:** `PUBLICACAO_BLOQUEADA` (`painel/api/src/modulos/agentes/application/use-cases/publicar-agente.use-case.ts:88`).

### Proposta

- **[PROPOSTA]** Usar o formato `PendenciaPublicacao` que a base já tem, no lugar do formato do plano (`{parte, campo, codigo, mensagem, bloqueia}`). `etapa` cumpre o papel de `parte`.

| Código | Etapa | Campo | Bloqueia | Texto | Fonte da regra |
|---|---|---|---|---|---|
| `HORARIO_NAO_DEFINIDO` (nome **[PROPOSTA]**) | `horarios` (etapa nova, **[PROPOSTA]**) | `horarios.faixas` || só a publicação | rascunho parte 2, seção 4 | obrigatório para publicar, em todos os departamentos (respostas, seção 1) |
| `SAUDACAO_OBRIGATORIA` (código de 5d5ef71) | `identidade` | `identidade.saudacao` || só a publicação | rascunho parte 2, seção 4 | time, P4 |
| ~~`ENCERRAMENTO_OBRIGATORIO`~~ **sai** | `identidade` | `identidade.encerramento` || — | — | o encerramento é opcional (João, 18/12; respostas, seção 5.4, item 38; muda a 4ª rodada, resposta 4) |
| `EMPRESA_NAO_PUBLICADA` (nome **[PROPOSTA]**) | `revisao` (**[PROPOSTA]**, ver T13) | `null` || só a publicação | **aprovado**: "Publique os dados da empresa antes de publicar o agente." | time, 2ª parte (respostas, seção 5.1) |

**Posição do João (18/12):** as pendências acima (três, desde que o encerramento ficou opcional) bloqueiam **só a publicação, não o teste**. O cliente testa à vontade e só é barrado ao publicar. Hoje a base faz o contrário: toda pendência bloqueante impede também o teste (`validacao-publicacao.ts:32-33` e l.184).

- **Decidido** (João, 18/12, como dono da E5; respostas, seção 5.4, item 54): o booleano `bloqueante` dá lugar ao campo `bloqueia`, com os valores `"publicacao"` (impede só publicar) e `"teste_e_publicacao"` (impede os dois, como as bloqueantes de hoje). `podeTestar` passa a olhar só as pendências `"teste_e_publicacao"`, e `podePublicar` olha as duas. Um aviso, que não impede nada, fica sem o campo ou com `"nada"`: **PENDENTE** (não foi decidido).
- **[PROPOSTA]** Um fato novo em `FatosValidacao`: `empresaPublicada: boolean` (nome proposto). Ele indica se a empresa tem pelo menos uma versão publicada (`dev-364-dados-empresa.md`, seção 3).
- A pendência sobre faixas inválidas fica comigo e não é pendência: faixa inválida é erro de validação ao salvar. Faixas sobrepostas ou que só encostam são juntadas, sem erro (respostas, seção 5.2).

Exemplo do que `GET /agents/:id/validation` (`agentes.controller.ts:139`) devolveria:

```json
{
  "podePublicar": false,
  "podeTestar": true,
  "testeValido": false,
  "etapas": [
    {
      "id": "identidade", "titulo": "Identidade", "ok": false,
      "pendencias": [
        { "etapa": "identidade", "campo": "identidade.saudacao", "codigo": "SAUDACAO_OBRIGATORIA",
          "mensagem": "Escreva a saudação que o agente usa no início da conversa.", "bloqueia": "publicacao" }
      ]
    },
    {
      "id": "horarios", "titulo": "Horários", "ok": false,
      "pendencias": [
        { "etapa": "horarios", "campo": "horarios.faixas", "codigo": "HORARIO_NAO_DEFINIDO",
          "mensagem": "Cadastre o horário de atendimento da equipe. O agente atende a qualquer hora e usa esse horário para avisar quando a equipe está disponível.", "bloqueia": "publicacao" }
      ]
    },
    {
      "id": "revisao", "titulo": "Revisão, teste e publicação", "ok": false,
      "pendencias": [
        { "etapa": "revisao", "campo": null, "codigo": "EMPRESA_NAO_PUBLICADA",
          "mensagem": "Publique os dados da empresa antes de publicar o agente.", "bloqueia": "publicacao" }
      ]
    }
  ]
}
```

No exemplo, `podeTestar` é `true` porque nenhuma das pendências bloqueia o teste (posição do João). O campo `bloqueia` está **decidido** (item 54). As mensagens de saudação e horário são **[PROPOSTA]** (rascunho parte 2, seção 4). Só a da empresa está aprovada. O título "Horários" da etapa nova também é **[PROPOSTA]**.

### Já decidido

- O horário é obrigatório para publicar, em todos os departamentos (respostas, seção 1).
- A saudação é obrigatória (P4) para todos os agentes. O encerramento é **opcional** (João, 18/12; respostas, seção 5.4, item 38; muda a 4ª rodada, resposta 4).
- Publicar um agente exige a empresa publicada ao menos uma vez, como pendência bloqueante, com o texto aprovado (respostas, seção 5.1, decisões do time, 2ª parte).
- Essas pendências bloqueiam só a publicação, não o teste (posição do João, 18/12).
- O formato: campo `bloqueia` com `"publicacao"` ou `"teste_e_publicacao"` (João, 18/12, como dono da E5; respostas, seção 5.4, item 54).
- Ainda **não** está decidido em qual etapa da revisão aparece a pendência da empresa (respostas, seção 5.1; plano T13).

### Perguntas ao dono (E1.4)

- A E1.4 aceita que cada parte devolva as próprias pendências no formato `PendenciaPublicacao` da base? (T6)
- A etapa nova `horarios` pode entrar em `EtapaId` e em `ETAPAS`, e em que posição?
- `etapaDoCampo` pode mapear a seção `horarios` para a etapa `horarios`?
- Em qual etapa aparece `EMPRESA_NAO_PUBLICADA`: `revisao` com `campo: null`, como o `AGENTE_ARQUIVADO`, ou outra? (T13)
- Quem levanta o fato `empresaPublicada` para `FatosValidacao`: o avaliador do agente, lendo a API do módulo `empresas/`?
- Os códigos `HORARIO_NAO_DEFINIDO` e `EMPRESA_NAO_PUBLICADA` podem ficar com esses nomes?

### Pergunta à E5

- ~~Qual formato a E5 prefere para dizer o que a pendência bloqueia: o campo `bloqueia: "publicacao" | "teste_e_publicacao"` no lugar do booleano `bloqueante`, ou outro?~~ Respondida (João, 18/12, como dono da E5; item 54): o campo `bloqueia`, com esses dois valores.

### Como ficou na E1.4 (Deivity, 18/12)

- **Formato decidido pelo João (dono da E5):** `bloqueia: "publicacao" | "teste_e_publicacao"` no lugar de `bloqueante`. Um **aviso não tem o campo** (não existe `"nada"`). `podePublicar` olha as duas; `podeTestar` olha só `teste_e_publicacao`; `EtapaValidada.ok` é falso com qualquer `bloqueia`.
- As bloqueantes de antes viram `teste_e_publicacao`, sem mudar o comportamento. A pendência de destino do Uppchannel continua com o booleano interno (`PendenciaDestino.bloqueante`) e sai como `teste_e_publicacao`. O `PendenciaTeste` do módulo de teste (`GET /agents/:id/test`) não muda.
- **Obrigatórios do catálogo:** `FatosValidacao.obrigatorios` recebe a lista do perfil. Cada id vazio gera `CAMPO_OBRIGATORIO`, que bloqueia só a publicação, na etapa do campo (`agentes/domain/services/obrigatorios-publicacao.ts`). Campo que ainda não existe na configuração não gera pendência. Textos na parte 2, seção 10.3, **PENDENTE**.
- **Regra própria:** `REGRA_DO_OBRIGATORIO` marca como `'propria'` os campos que outra verificação já cobre (nome, provedor, modelo, formatação) e os que têm dono: `identidade.saudacao` (SAU-3), `horarios.faixas` e `horarios.mensagemFora` (HOR-3). Para ligar um deles, troque `'propria'` por `{ codigo, mensagem, bloqueia }`, ou crie a verificação própria e mantenha `'propria'`. A empresa (EMP-5) não é campo do agente: entra como fato novo em `FatosValidacao`.
- **Objetivo fora da regra geral** (João, 18/12): o objetivo obrigatório tem pendência própria, `OBJETIVO_OBRIGATORIO` sobre o id novo `objetivo.id` ("Quem é o agente"). `objetivo.descricao` fica `'propria'` e o aviso `SEM_OBJETIVO` continua como hoje.
- Com a base obrigatória, o aviso `SEM_BASES` não se repete.

---

## 3. C8: horário no manifesto e horário simulado no teste

**Quem precisa:** DEV-364, E4.7 (horários no motor: a recusa da transferência sem despedida fora do horário e o aviso padrão na 2ª tentativa).
**Depende de:**
- E5, para o horário simulado no chat de teste (plano C8, T7).
- Do contrato entre painel e motor, para o campo novo no manifesto: a T11 está decidida (fonte: João, 18/12; respostas, seção 5.3, itens 1 e 21). A documentação em `contrato/` é do João, no mesmo trabalho do HOR-5.

### Como é hoje na base

- **Manifesto:** montado em `manifesto()` (`painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts:425-448`).
  - `versao_contrato: 1` (l.428).
  - `fuso: FUSO_FIXO` (l.442).
  - Campo opcional só quando preciso: `memoria` (l.444).
- **Lado do motor:** `Manifesto` em `motor/motor/domain/tipos.py:121`, com `fuso` na l.134. A leitura do `memoria` opcional, que cai no padrão quando falta ou vem malformado, está nas l.191-194. A do `fuso` está nas l.219-221.
- **Documentação do contrato:**
  - `contrato/README.md`: exemplo l.119-131; `memoria` opcional l.136; l.138, que diz que "o painel não tem mais configuração de horário".
  - `contrato/manifesto-exemplo.json`: l.4 e l.27.
- **Horário simulado:** já existe.
  - Entrada: `agoraSimulado` em `painel/api/src/modulos/teste/presentation/schemas/teste.schema.ts:16`, em ISO 8601 com fuso, pela rota `POST /agents/:id/test/messages` (`teste.controller.ts:29`, l.35).
  - Guardado na sessão de teste: `horarioSimulado`, `schema.prisma:288`; gravado em `enviar-mensagem-teste.use-case.ts:118`.
  - Vai ao motor como `agora`: `enviar-mensagem-teste.use-case.ts:141`; no motor, `EntradaExecucao.agora`, `tipos.py:75`.
- **Uso do horário simulado no motor:** hoje só a ferramenta de datas usa, e só no modo teste (`motor/motor/application/ferramentas.py:777-779`). A transferência (`_transferir_para`, l.562-575) ainda não olha o horário.
- **O teste roda o rascunho:** o chat de teste compila o rascunho e grava um snapshot com o manifesto (`enviar-mensagem-teste.use-case.ts`, `garantirSnapshot`). Então um `horario` no manifesto chega ao teste sem rota nova.

### Proposta

- Campo opcional `horario` no manifesto, **sem subir a `versao_contrato`** (decidido: João, 18/12). **[PROPOSTA]** No mesmo padrão do `memoria`: só sai quando o agente tem faixas. Sem `horario`, o motor não avisa e não recusa (plano E4.7: "sem horário cadastrado, não há aviso nem recusa").
- **[PROPOSTA]** As faixas vão **já juntadas**, porque o painel junta ao salvar, e **ordenadas por dia e início**. `fim` pode ser `"24:00"`.

```json
{
  "versao_contrato": 1,
  "fuso": "America/Sao_Paulo",
  "horario": {
    "faixas": [
      { "dia": 1, "inicio": "08:00", "fim": "12:00" },
      { "dia": 1, "inicio": "13:00", "fim": "18:00" },
      { "dia": 5, "inicio": "22:00", "fim": "24:00" },
      { "dia": 6, "inicio": "00:00", "fim": "02:00" }
    ]
  }
}
```

- Se o `horario` vier malformado, o motor **ignora o campo e registra no log**, e o agente continua atendendo **sem o aviso** (decidido: João, 18/12). Não recusa o manifesto.
- O teste continua mandando `agoraSimulado` como hoje. Exemplo do corpo de `POST /agents/:id/test/messages`, com o formato do comentário de `teste.schema.ts`:

```json
{ "mensagem": "Quero falar com um atendente", "agoraSimulado": "2026-12-25T22:30:00-03:00" }
```

- No motor (trabalho do João, E4.7), a conta de dentro ou fora do horário usa o `agora` simulado no modo teste, como a ferramenta de datas (l.778), e o relógio real em produção.

### Já decidido

- Fuso de Brasília, sem campo de fuso (respostas, seção 1, 2ª rodada).
- Borda `[início, fim)`: às 18:00 em ponto já é fora (3ª rodada).
- O fim pode ser "24:00". Faixa que passa da meia-noite é cadastrada em dois dias. 24:00 de um dia e 00:00 do seguinte são contínuos (4ª rodada, resposta 1).
- Faixas sobrepostas são juntadas ao salvar (4ª rodada, resposta 2). As que só encostam também (decisão do João, respostas, seção 5.2). A tela mostra um aviso curto quando isso acontece (decisão do João de 18/12).
- Fora do horário, a transferência sem despedida é recusada uma vez; na 2ª tentativa, transfere com o aviso padrão (3ª rodada).
- O webhook não muda (respostas, seção 7, aviso 2).
- O teste aceita horário simulado, como no antigo (plano C8).
- O horário simulado do teste vale **também para a transferência fora do expediente**, e o teste **mostra se o horário simulado está dentro ou fora** do horário da equipe (João, 18/12, como dono da E5; respostas, seção 5.4, item 55).
- `horario` opcional no manifesto **sem subir a `versao_contrato`** (continua `1`); malformado é ignorado com registro no log, e o agente continua atendendo sem o aviso (T11; fonte: João, 18/12; respostas, seção 5.3).
- Quem atualiza `contrato/README.md` e `contrato/manifesto-exemplo.json` com o `horario`: **o João**, no mesmo trabalho do HOR-5 (T11, última parte; fonte: João, 18/12; respostas, seção 5.3, item 21).

### Perguntas ao dono

- ~~(E5) O chat de teste continua com o campo de horário simulado na tela, e ele também deve valer para a transferência fora do horário?~~ Respondida (João, 18/12, como dono da E5; item 55): vale também para a transferência.
- ~~(E5) O teste precisa mostrar ao cliente se o horário simulado está dentro ou fora do horário da equipe, ou basta o resultado da conversa?~~ Respondida (mesmo item): o teste mostra se está dentro ou fora.
- ~~(Contrato painel e motor) O campo `horario` entra como opcional mantendo `versao_contrato: 1`, ou sobe a versão? (T11)~~ Respondida (João, 18/12): opcional, sem subir.
- ~~(Contrato painel e motor) Quem atualiza `contrato/README.md` (l.131-138) e `contrato/manifesto-exemplo.json` quando o campo entrar?~~ Respondida (João, 18/12): o João, no HOR-5.
- ~~(Contrato painel e motor) Com `horario` malformado, o motor ignora o campo (como `memoria`) ou recusa o manifesto?~~ Respondida (João, 18/12): ignora e registra no log; o agente continua atendendo sem o aviso.

---

## 4. C10: resumo por parte, para o histórico e a revisão

**Quem precisa:** DEV-366 (comparação de versões por parte, do agente e da empresa). DEV-362 e DEV-364 entregam o resumo das próprias partes (tom, identidade, horários, empresa).
**Depende de:** E5.1 (a revisão final consome a mesma função; plano C10, T7). Também de E3 para a parte "base" (C5, C7) e da decisão 8 (agrupamento final das partes).

### Como é hoje na base

- A comparação é uma lista plana: `DiferencaCampo { campo, de, para }` (`painel/api/src/modulos/agentes/domain/services/comparar-configs.ts:4-8`) e `ComparacaoVersoes { a, b, diferencas }` (`consultar-versoes.use-case.ts:31-35`).
- A rota é `GET /agents/:id/versions/compare` (`agentes.controller.ts:169`).
- O valor legível está no web: `descreverValor` (`_editor/vocabulario.ts:327`, antigo), com os rótulos em `ROTULO_CAMPO` (l.6, antigo). O modal de publicar usa `diferencasLocais` (`_componentes/ModalPublicar.tsx:78`, antigo).

### Proposta

Formato da comparação, de `dev-366-historico.md`, seção 3:

```json
{
  "a": 3,
  "b": 4,
  "partes": [
    {
      "parte": "horarios",
      "rotulo": "Horários",
      "mudancas": [
        { "campo": "horarios.faixas", "rotulo": "Faixas de horário", "de": [], "para": [{ "dia": 1, "inicio": "08:00", "fim": "18:00" }], "resumo": "Segunda: 08:00 às 18:00" }
      ]
    },
    {
      "parte": "tom",
      "rotulo": "Tom",
      "mudancas": [
        { "campo": "tom.preset", "rotulo": "Estilo", "de": "proximo", "para": "formal", "resumo": "Natural e Próximo → Formal e Objetivo" }
      ]
    }
  ]
}
```

- `parte` usa o id de seção do C2 e `campo` usa o id do C2 (`dev-366-historico.md`, seção 3).
- **[PROPOSTA]** Os rótulos e os resumos acima são exemplos de forma, não textos aprovados.
- **[PROPOSTA]** A função de cada parte é `resumo(parte, config)`, que devolve os itens legíveis daquela parte. A revisão (E5.1) mostra o resumo de uma config, e o histórico mostra o resumo da diferença entre duas. A mesma função serve aos dois (plano C10).
- **[PROPOSTA]** Os rótulos e o texto legível passam a vir da API, e não só de `descreverValor` no web. Assim histórico e revisão falam igual.
- Um campo oculto ao papel não aparece, como hoje (`comparar-configs.ts`, comentário l.20-21).
- A empresa usa o mesmo formato, com os ids `empresa.*` (seção 1).

### Já decidido

- Diferenças mostradas por parte do agente (plano E6.2; `dev-366-historico.md`).
- Histórico da empresa separado do histórico do agente (respostas, seção 5.1).
- Restaurar gera rascunho, tanto do agente quanto da empresa (base, `restaurar-versao.use-case.ts:24-27`; 4ª rodada, resposta 6).
- Agrupamento pelas etapas do editor, só o que mudou, com antes e depois, quem mudou e quando; a empresa segue o mesmo formato (decisão 8; João, 18/12; respostas, seção 5.4, item 45).
- **Formato da comparação** (João, 18/12, como dono da E5; respostas, seção 5.4, item 58): lista **por etapa do editor**, cada uma com os campos que mudaram e o antes e depois. O mesmo formato serve **também à revisão final antes de publicar**.
- **Feito (HIS-1 e HIS-3):** `GET /agents/:id/versions/compare` traz `etapas: [{ etapa, mudancas: [{ campo, de, para }] }]` (etapas do editor, na ordem da tela, só as que mudaram), `versaoA` e `versaoB` (`numero`, `autorNome`, `criadoEm`) e, por enquanto, a lista plana `diferencas`. A empresa usa o mesmo formato, com `etapa: "empresa"` e os ids `empresa.*`. Sem `rotulo` nem `resumo`: eles dependem da pergunta dos rótulos, abaixo.

### Perguntas ao dono (E5.1)

- ~~A revisão final usa a mesma função `resumo(parte, config)` do histórico? (T7)~~ Respondida (João, 18/12, como dono da E5; item 58): sim, o mesmo formato.
- ~~O formato `{ parte, rotulo, mudancas: [{ campo, rotulo, de, para, resumo }] }` atende a revisão, ou ela precisa de outro campo?~~ Respondida (item 58): lista por etapa do editor, com os campos que mudaram e o antes e depois.
- Os rótulos e o texto legível vêm da API ou continuam no web (`descreverValor`, antigo)? Continua **[PROPOSTA]**: o item 58 não diz.
- ~~A resposta de `GET /agents/:id/versions/compare` pode mudar de lista plana para lista por parte?~~ Respondida (item 58): a comparação é por etapa do editor.

---

## 5. E1.1: horário igual para todos os departamentos (e o mapa de campos, C1)

**Quem precisa:** DEV-364 (E4.6 e E4.7) e DEV-362 (sugestões por tom, que no futuro podem variar por departamento).
**Depende de:** E1.1 (agente do catálogo, mapa de campos por agente; plano C1). A decisão 1 saiu (João, 18/12; respostas, seção 5.3, itens 17 e 22) e foi substituída na rodada 6 (respostas, seção 5.4, item 35): os 8 agentes das fichas do Ruda, nenhum com departamento fixo.

**C1, rodada 6 (João, 18/12; respostas, seção 5.4, itens 37 e 38):** o **departamento sai do agente do catálogo**; a **obrigatoriedade dos campos é por agente** do catálogo, não por departamento. Saudação e horário são obrigatórios para todos os agentes; o encerramento é opcional.

### Como é hoje na base

- Não há departamento na configuração do agente. O termo só aparece no módulo de canais, como equipes do Uppchannel (`painel/api/src/modulos/canais/`).

### Proposta

- O horário fica fora de qualquer mapa por departamento: um campo `horarios` por agente, igual para todos (decidido; abaixo).
- **[PROPOSTA]** No mapa de campos do C1 (`campos: Record<IdCampo, { nivel, obrigatorio, limite? }>`), `horarios.faixas` e `identidade.saudacao` entram sempre com `obrigatorio: true`, e a E1.1 não pode desligar isso por agente. `identidade.encerramento` é opcional (João, 18/12; respostas, seção 5.4, item 38).

```json
{
  "campos": {
    "horarios.faixas": { "nivel": "edicao", "obrigatorio": true },
    "horarios.mensagemFora": { "nivel": "edicao", "obrigatorio": false },
    "identidade.saudacao": { "nivel": "edicao", "obrigatorio": true, "limite": null },
    "identidade.encerramento": { "nivel": "edicao", "obrigatorio": false, "limite": null },
    "tom.preset": { "nivel": "edicao", "obrigatorio": true }
  }
}
```

Os valores de `nivel` e o `obrigatorio` de `mensagemFora` e de `tom.preset` são **[PROPOSTA]**. O limite da saudação e do encerramento é **fixo**: 150 caracteres para todos os agentes (eram 119 até 21/12, 20h35, decisão do João), contados no texto como escrito (João, 18/12; respostas, seção 5.3, item 20). Ele não vem do perfil nem do mapa, por isso o exemplo traz `limite: null` nesses dois campos.

- **[PROPOSTA]** `sugerir(tom, departamento)` (E2.2) já recebe o departamento, sem efeito na 1ª versão (`dev-362-tom.md`, seção 3).

### Já decidido

- O horário é igual para todos os departamentos; não há mapa por departamento para o horário (respostas, seção 1, 2ª rodada).
- O horário é obrigatório para publicar em todos os departamentos (respostas, seção 1, efeito nas tasks).
- O horário mora no agente e entra na versão (2ª rodada).
- O departamento **não é fixo no catálogo**: depende do nome da equipe que o cliente dá na plataforma (decisão 1; João, 18/12; respostas, seção 5.3, item 22). Na rodada 6 (seção 5.4, itens 35 e 37): o catálogo passa a ter os 8 agentes das fichas do Ruda, o departamento **sai do agente do catálogo** e a **obrigatoriedade dos campos é por agente**.
- Separar as sugestões de tom por departamento depende de o nome da equipe chegar ao painel (pergunta abaixo).

### Perguntas ao dono (E1.1)

- O mapa de campos por agente (C1) aceita campos sempre obrigatórios, que o catálogo não desliga (horário e saudação)?
- A Upp pode deixar `horarios.*` como só leitura ou oculto para um agente, ou o horário é sempre editável pelo gestor?
- Um agente pode atender mais de um departamento? Se puder, confirmar que ele continua com um horário só.
- O departamento depende do nome da equipe que o cliente dá na plataforma (João, 18/12). Qual é a plataforma e por qual campo esse nome chega ao painel, para a `sugerir(tom, departamento)` usar? Hoje a base só conhece as equipes do Uppchannel (`painel/api/src/modulos/canais/`).
- ~~O C1 do plano (seção 3) traz `departamento` no agente do catálogo. Com o departamento fora do catálogo, esse campo sai do C1 ou passa a vir do nome da equipe?~~ Sai do C1 (João, 18/12; respostas, seção 5.4, item 37).
- ~~Quando sai a decisão 1, de que depende a separação das sugestões de tom por departamento?~~ A decisão 1 saiu (João, 18/12): o departamento não vem do catálogo; resta a primeira pergunta acima.

### Respostas do dono da E1 (Deivity, 18/12)

Implementado na branch `feat/e1-catalogo` (E1.1, E1.2 e E7.1). O agente do catálogo é o próprio perfil (`AgentProfile`), com três dados a mais (João, 18/12):

- `situacaoCatalogo`: `RASCUNHO` ou `PUBLICADO`, separada de `ativo`. Só os publicados aparecem ao cliente e servem para criar agente. Um agente que já nasceu de um modelo em rascunho continua funcionando.
- `objetivos`: `[{ id, titulo, descricao, perguntasGuia, exemplos }]`, a lista do C1 (`objetivosPermitidos`).
- `obrigatorios`: lista de ids da C2. **O mapa do C1 ficou como lista**, e não como `campos: Record<IdCampo, { nivel, obrigatorio, limite? }>`: `nivel` e `limite` já existem no perfil (`permissoes` e `limites`), então a E1.1 só acrescenta o que faltava.

Respostas:

- **Obrigatórios que o catálogo não desliga:** sim. `identidade.nome`, `identidade.saudacao` e `horarios.faixas` entram sempre (`perfis/domain/catalogo.ts`, `OBRIGATORIOS_FIXOS`). **O encerramento não entra:** ele é opcional desde 18/12 (rodada 6), então o exemplo de JSON acima (`identidade.encerramento` com `obrigatorio: true`) não vale mais. A Upp pode marcá-lo como obrigatório num modelo, se quiser.
- **`horarios.*` só leitura ou oculto:** `horarios.*` ainda não é folha de permissão (a E4.6 cria). Quando for, fica **sempre editável pelo gestor** (aceito pelo João, 18/12): é obrigatório para publicar, e com o campo oculto o gestor não teria como resolver a pendência.
- **Mais de um departamento:** não há departamento no agente. O horário é um só por agente.
- **`departamento` no C1:** sai do C1. Não entrou no catálogo.
- **Perfis de demonstração** ("Atendimento geral" e "Pré-vendas"): ficam publicados no catálogo, porque os testes de tela usam os dois (aceito pelo João, 18/12).
- **Pendência de publicação dos obrigatórios (E1.4):** vai usar o `PendenciaPublicacao` com o campo `bloqueia` (`"publicacao"` ou `"teste_e_publicacao"`), como o João decidiu para o C3. Saudação e horário vazios bloqueiam só a publicação. Fica para o PR da E1.4.

---

## 6. E5: teste e publicação (C8 e C9)

**Quem precisa:** DEV-364 (dados da empresa: teste com o rascunho; publicar agente exige empresa publicada) e DEV-366 (publicar e restaurar sem exigir teste).
**Depende de:** E5 (chat de teste, revisão final e Publicar; plano C8, C9, T7).

### 6.1 O teste usa o rascunho da empresa

**Como é hoje na base:**

- O teste lê os dados **atuais** da empresa. É o estado de hoje, não um conflito com a E5. Passar a ler o rascunho é trabalho da E4.12 (João). Hoje: comentário "Dados ATUAIS da empresa (P3): valem no teste como na produção" e a chamada `dadosEmpresaParaExecucao` em `painel/api/src/modulos/teste/application/use-cases/enviar-mensagem-teste.use-case.ts:128-129`.
- O atendimento usa a mesma leitura (`processar-mensagem.use-case.ts:140`), por `agentes.api.ts:74` e `DadosEmpresaPromptUseCase` (`dados-empresa-prompt.use-case.ts:12`, `executar` l.15).
- O texto da empresa entra por marcador a cada execução. Por isso a identidade de comportamento, que decide se o teste está válido, **não** depende da empresa (`prompt-compiler.ts:621-622`, `identidadeDeComportamento` l.626).

**Proposta:**

- **[PROPOSTA]** `dadosEmpresaParaExecucao` ganha uma origem: `"rascunho"` no teste e `"publicado"` no atendimento. O motor continua recebendo só o texto pronto, sem mudança (`dev-364-dados-empresa.md`, seção 5).
- O comentário de `enviar-mensagem-teste.use-case.ts:128` deixa de valer. A troca da leitura e do comentário fica com a E4.12 (João).
- **Posição do João (18/12):** mudar o rascunho da empresa marca o teste do agente como **desatualizado**. Hoje isso não acontece: o indicador de "testada" compara `testeHash` com a identidade de comportamento do rascunho do agente (`obter-validacao.use-case.ts:41`; `publicar-agente.use-case.ts:92`), e essa identidade não inclui a empresa (`prompt-compiler.ts:621-622`).
- **[PROPOSTA]** `{{empresa}}` na saudação e no encerramento usa o nome fantasia da mesma origem: rascunho no teste e publicado no atendimento (`dev-364-saudacao-e-pesquisa.md`, seção 6).

```json
{ "origem": "rascunho", "nomeFantasia": "Loja Exemplo", "razaoSocial": "Loja Exemplo Ltda", "setor": "...", "diferenciais": "...", "publicoAlvo": "..." }
```

(Os nomes dos campos vêm de `EmpresaRascunho`, `dev-364-dados-empresa.md`, seção 2. O CNPJ não vai ao teste nem ao atendimento: não entra nas instruções.)

**Já decidido:**

- A conversa de teste usa o rascunho da empresa e o atendimento usa o publicado (respostas, seção 5.1, decisões do time, 2ª parte).
- O CNPJ não entra nas instruções (mesma fonte).
- Mudar o rascunho da empresa marca o teste do agente como desatualizado (posição do João, 18/12).
- No indicador de "testada": mudar o rascunho da empresa marca o agente como **"não testado"**, porque o teste usa o rascunho da empresa (João, 18/12, como dono da E5; respostas, seção 5.4, item 56). Feito no EMP-4: `teste_hash` guarda a identidade de comportamento junto com a impressão do rascunho da empresa (`docs/dados-empresa-emp4.md`).

**Pergunta à E5:**

- ~~Como a mudança no rascunho da empresa entra no indicador de "testada"? Hoje ele compara `testeHash` com a identidade de comportamento do rascunho do agente, que não inclui a empresa.~~ Respondida (item 56): o agente fica "não testado".

### 6.2 Publicar agente exige empresa publicada

**Como é hoje na base:** a publicação bloqueia com `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`) se houver pendência bloqueante. Toda pendência bloqueante também bloqueia o teste (`podeTestar = podePublicar`, `validacao-publicacao.ts:184`).

**Proposta:** a pendência `EMPRESA_NAO_PUBLICADA` (seção 2 deste documento).

- **Posição do João (18/12):** ela bloqueia só a publicação, não o teste, como as pendências de horário, saudação e encerramento. A forma de representar isso é a proposta do campo `bloqueia` na seção 2.

**Já decidido:**

- A pendência é bloqueante para publicar, com o texto aprovado "Publique os dados da empresa antes de publicar o agente." (respostas, seção 5.1).
- O editor do agente mostra um aviso separado quando a empresa tem alterações não publicadas: com link para quem edita a empresa e sem link para quem não edita (respostas, seção 5.1). O texto está no rascunho parte 1, seção 7 **[PROPOSTA]**.

**Perguntas ao dono (E5):**

- ~~O formato de "bloqueia só a publicação" está na pergunta da seção 2.~~ Respondida (item 54).
- ~~O aviso "a empresa tem alterações não publicadas" fica no editor junto do aviso de ajustes não publicados do agente?~~ Respondida (João, 18/12, como dono da E5; item 57): fica **no topo do editor do agente**.
- A leitura de "rascunho diferente do publicado" vem pela rota da empresa (`GET /tenants/atual/empresa`, nome **[PROPOSTA]** em `dev-364-dados-empresa.md`)? Continua em aberto.

### 6.3 Publicar sem testar, com aviso

**Como é hoje na base:**

- Publicar não exige teste. `testada` só é calculada para a auditoria (`publicar-agente.use-case.ts:92` e l.174), e `testeValido` é só um indicador (`validacao-publicacao.ts:50`).
- O comentário de `restaurar-versao.use-case.ts:26` ("O teste volta a ser exigido") contradiz a decisão e deve ser corrigido (respostas, seção 4).

**Proposta:** textos do aviso no rascunho parte 1, seção 8 **[PROPOSTA]**, um ao publicar e outro ao restaurar. O lugar fica com a E5. Sugestão das respostas: no botão de publicar e ao restaurar.

**Já decidido:**

- Pode publicar sem testar, com um aviso recomendando testar antes. Vale também para a versão restaurada (Luciano, respostas, seção 4, P14).
- O texto e o lugar do aviso são da E5 (mesma fonte).

**Perguntas ao dono (E5):**

- Onde aparece o aviso recomendando testar: no modal de publicar (`ModalPublicar.tsx`, antigo), ao restaurar, ou nos dois?
- A E5 usa os textos do rascunho parte 1, seção 8, ou escreve os próprios?
- O aviso aparece só quando `testeValido` é falso?
- Quem corrige o comentário de `restaurar-versao.use-case.ts:26`: a E5 ou a E6 (João)?

---

## 7. E3: base de conhecimento (C5, C6 e C7)

**Quem precisa:** DEV-366 (parte "base" no histórico) e DEV-364 (retirar "Produtos e serviços" da empresa).
**Depende de:** E3.

### Proposta (do plano, seção 3)

- **C5:** `descreverMudancas(revisoesAntes, revisoesDepois)`, que devolve `[{ base, item, tipo: "adicionado" | "removido" | "alterado" }]`. A versão do agente guarda só o par base e revisão, e o histórico não lê as tabelas da base diretamente.
- **C6:** a E3 cria o lugar de "Produtos e serviços" na base antes de o campo sair da empresa (`Tenant.produtos`, `schema.prisma:73`).
- **C7:** resumo da parte "base" no mesmo formato do C10 (seção 4).

```json
[ { "base": "Catálogo", "item": "Prazo de entrega", "tipo": "alterado" } ]
```

### Já decidido

- Hoje `compararConfigs` já compara `conhecimento.bases` só por base e revisão (`comparar-configs.ts:34`).
- O que a restauração faz com a base de conhecimento ainda está em aberto (`dev-366-historico.md`, pergunta 2; hoje há `camposInternosNaoRestaurados`, `restaurar-versao.use-case.ts:20`).

### Perguntas ao dono (E3)

- A E3 expõe `descreverMudancas` (ou equivalente) pela API do módulo, para o histórico? (C5)
- Quando a E3 cria o lugar de "Produtos e serviços", para o campo sair da empresa? (C6, T8)
- A E3 entrega o resumo da parte "base" no formato do C10? (C7)
- Restaurar uma versão do agente traz de volta também as bases de conhecimento daquela versão?

### Como ficou na E3, cards da base (Deivity, 18/12)

Versão enxuta (respostas, item 53), com a lista de cards aprovada pelo João em 18/12.

- **Card é dado do catálogo.** O perfil ganhou `cardsBase: [{ id, titulo, paraQueServe, exemplo, orientacoes[], obrigatorio }]` (`perfis/domain/catalogo.ts`, coluna `agent_profiles.cards_base`). No máximo 4 cards e 3 obrigatórios. Modelo publicado com cards precisa de 3 a 4, com ao menos 1 obrigatório. **Decidido (João, 18/12):** modelo publicado sem nenhum card continua aceito, para os perfis de demonstração ("Atendimento geral" e "Pré-vendas").
- **O item da base diz de que card é.** `knowledge_items.card_id` (texto, opcional). FAQ, link e documento aceitam `cardId`; no documento, ele vai como campo do formulário multipart. Editar uma FAQ sem mandar `cardId` mantém o card. **Decidido (João, 18/12):** a base é da empresa e pode servir a vários agentes, por isso o módulo só confere o formato do id. O card que vale é o do agente que usa a base.
- **Card obrigatório vazio = pendência.** `CARD_BASE_OBRIGATORIO` na etapa "Conhecimento", com `bloqueia: "publicacao"` (o teste continua liberado) e o id do card em `referencia`. O card conta como preenchido quando há ao menos um item PRONTO dele numa base vinculada e válida. A API do módulo ganhou `cardsPreenchidos(ctx, vinculos)`. Sem "ativar" separado.
- **Arquivo nunca é obrigatório.** Todo card aceita texto (FAQ ou documento de texto), e PDF, imagem e link são opcionais.
- **"Regiões atendidas" (SDR)** fica na base só como informação: cidades e o link de cada unidade. Passar o contato para a unidade certa continua da Upp e do catálogo.
- **C6:** o card "Produtos e serviços" do SDR é o lugar novo do conteúdo. `Tenant.produtos` pode sair da empresa (E4.11) depois que a tela da E3 estiver no ar.
- **C5 e C7 continuam em aberto.** O card não muda a revisão: a versão do agente segue guardando só base e revisão.
- **Tela (E3.1, PR seguinte):** a etapa "Conhecimento" do agente mostra os cards no topo ("O que o agente precisa saber"), com obrigatório ou recomendado, a situação (com conteúdo, falta preencher, sem conteúdo), o "Como preencher" e quantos obrigatórios já têm conteúdo. "Adicionar conteúdo" abre a base vinculada com `?agente=...&card=...`. Lá, um cartão mostra o card, os modais de documento, link e pergunta avisam para qual card vai o conteúdo e mandam o `cardId`, e a tabela de itens mostra o card de cada item. O detalhe do agente (`GET /agents/:id`) ganhou `conhecimento.cards`, com `preenchido` por card. Conteúdo novo só conta depois de usar a revisão nova da base ("Usar a revisão N"), e a tela avisa isso.
- **Fica para depois:** os cards dos 4 modelos em rascunho, a edição dos cards na tela da Upp e a API de conhecimento do cliente (E3.4, depois da v2).

### Como ficou nos ajustes dos cards da base (DEV-363, E3.1, 22/12)

- **Campos novos em `conhecimento.cards[]`** de `GET /agents/:id` e `GET /tenants/:id/agents/:id` (e do agente devolvido ao salvar). São aditivos:

  | Campo | Tipo | O que é |
  |---|---|---|
  | `itensProcessando` | número | itens do card na fila ou processando |
  | `itensComErro` | `[{ baseId, quantidade }]` | itens do card com erro, por base; `[]` sem erro. Pode vir junto de `preenchido: true` |

  Contam só itens da revisão vinculada, nas bases vinculadas e válidas (arquivada ou indisponível fica de fora). **Não mudam `preenchido` nem a pendência `CARD_BASE_OBRIGATORIO`:** só item PRONTO conta para publicar. A API do módulo ganhou `itensNaoProntosDosCards(ctx, vinculos)`, ao lado de `cardsPreenchidos`.
- **Resposta dada pelo card já vale no rascunho.** Sem rota nova: a tela compara `revisao.numero`, que a base devolve ao salvar a resposta, com o `numeroRevisao` do vínculo. Se é o seguinte, manda `PUT .../knowledge` com `revisaoId` e `revisaoBase`; se não é, alguém mudou a base antes e o clique em "Usar a revisão" continua. A versão publicada e os outros agentes não mudam.
- **"Adicionar conteúdo" sem base** cria a base e abre a tela dela. A regra de não vincular base sem conteúdo continua: a tela vincula quando o primeiro item fica PRONTO. Até lá, a base é reconhecida pela descrição ("Criada pelo editor do agente {nome} ...") ou pelo navegador que a criou; não há campo novo nem migração.

### Como ficou em quais agentes usam cada base (DEV-363, E3.2, 22/12)

Três leituras novas, no módulo `agentes` (o `conhecimento` não depende dele). Nenhuma grava nem muda agente.

| Rota | Quem | Resposta |
|---|---|---|
| `GET /knowledge-bases/uso/agentes` | gestor e leitor do cliente | `{ bases: [{ baseId, agentes }] }` |
| `GET /tenants/:id/knowledge-bases/uso/agentes` | MASTER e UPP | a mesma, na empresa da URL |
| `GET /tenants/:id/knowledge-bases/:baseId/uso` | MASTER e UPP | a mesma de `GET /knowledge-bases/:id/uso`, que continua recusando a Upp (403) |

- **`agentes` conta cada agente uma vez**, use ele a base no rascunho, na versão publicada vigente ou nas duas. Agente arquivado não conta. Base sem agente **não vem** na lista: ausente é zero. Falha de leitura não é zero: a tela não mostra número.
- **Dois trechos no caminho (`uso/agentes`) de propósito:** `/knowledge-bases/uso` seria lido como `/knowledge-bases/:id`.
- **Base arquivada e agente publicado:** a versão publicada guarda a revisão, e o motor busca por ela sem olhar se a base está arquivada. O agente continua respondendo com a base; só não publica de novo com ela no rascunho (`BASE_INDISPONIVEL`). Teste: `uso-das-bases.integracao.spec.ts`.

### Como ficou nos produtos dentro da base (DEV-363, 21/12)

Especificação: `docs/especificacoes/dev-363-produtos-na-base.md`.

- **C6:** o lugar novo existe. A Upp leva o texto do cadastro para um item da base da empresa, no card `produtos-servicos`, em dois passos (copiar e passar a usar a base), empresa a empresa. Depois disso, os agentes consultam a base, o texto do cadastro não vai mais nas instruções e a etapa "Produtos e serviços" sai do editor. `Tenant.produtos` continua no banco; quando apagar está **PENDENTE** (pergunta 5 da especificação).
- **C5 e C7 continuam em aberto.** A tela mostra quem usa a base e em que revisão (`GET /knowledge-bases/:id/uso`), mas não a diferença de conteúdo entre duas revisões.
- **Restaurar uma versão do agente** traz de volta os vínculos com a revisão que ela usava. Base arquivada vem em `vinculosIndisponiveis`, e a tela de versões avisa.

### Como ficou no cartão do catálogo (Frente D, PR D5, 21/12)

- **`descricao` do perfil é o "Cartão"** da esteira por agente (esteira-por-agente.md, seção 3, primeira linha de cada agente). A migração 0017 troca a descrição dos 8 modelos publicados só onde ela ainda é a que a 0008 gravou.
- **`selos`** é um campo novo do perfil: lista de textos curtos (`agent_profiles.selos`, jsonb, padrão `[]`), até 3, de 1 a 40 caracteres, sem repetir. Aparece em `GET /profiles` e `GET /profiles/:id` para o cliente e para a Upp, sem depender de permissão de campo. Ausente no `PUT /profiles/:id` = não mexe nos selos gravados; lista vazia apaga.
- **Nada disso entra no prompt, no hash do agente nem na identidade de comportamento:** trocar o Cartão ou os selos não faz aparecer "Publique de novo" em nenhum agente publicado.

---

### Como ficou na ligação com o Uppchannel (E7.2 e E7.3, 22/12)

- **Rota nova: `POST /tenant/integration/test`**, sem corpo, só para o gestor da empresa (leitor e Upp recebem 403). Resposta 200: `{ resultado, mensagem }`, com `resultado` igual a `FUNCIONOU`, `RECUSADA` ou `INDISPONIVEL`. `mensagem` é a frase pronta para a tela.
- **O que faz:** uma leitura da primeira página de equipes (`GET /core/v2/department`), com a chave guardada da empresa da sessão. Não depende de `EQUIPES_FONTE`. No 401, tenta a outra forma do cabeçalho (com ou sem "Bearer"), como o envio das respostas. Em `MODO_DEMONSTRACAO`, o canal simulado responde `FUNCIONOU`.
- **`RECUSADA`** é 401 ou 403 do Uppchannel. Qualquer outro erro, falta de resposta em 10 segundos ou resposta que não é JSON dá `INDISPONIVEL`.
- **Erros:** 409 `SEM_CHAVE_DE_ACESSO` (nada foi lido) e 429 `LIMITE_POR_MINUTO`, com `detalhes.aguardarSegundos`. O limite é de 5 testes por minuto por empresa e vale por processo da API.
- **Auditoria:** `tenant.integracao_testada`, com `mudancas: { resultado }`. A chave, os nomes de equipes e o corpo da resposta não vão para a resposta, o log nem a auditoria.
- **Só palavras mudaram** nas mensagens da API que o cliente lê (`SEM_CANAL` e os 403 do endereço de ligação). Rotas, campos (`uppchannelToken`, `tokenFinal`) e códigos de erro são os mesmos.
- **Estimativa de consumo:** o editor do cliente não chama mais `POST /agents/:id/token-estimate`. A rota continua; a Upp usa a dela.

## 8. Resumo

| Contrato | Dono | O que o João precisa dele | Status |
|---|---|---|---|
| C2: ids dos campos | João (João, 18/12; T2 fechada) | aceitar `identidade.saudacao`, `identidade.encerramento`, `horarios.faixas`, `horarios.mensagemFora` e o tipo `faixas`; tirar `tom.exemplo`, `tom.formato` e `tom.notas` (feito no TOM-2, na `main`); prefixo dos ids da empresa | lista em `docs/contratos/c2-lista-de-ids.md`; dono: João |
| C3: pendências por parte | E1.4 | formato `PendenciaPublicacao` da base; etapa `horarios`; fato `empresaPublicada`; etapa de `EMPRESA_NAO_PUBLICADA` | proposta; T6 e T13 em aberto |
| C3: pendências que bloqueiam só a publicação | E5 | formato para "bloqueia só a publicação" | decidido (João, 18/12, como dono da E5; item 54): `bloqueia: "publicacao" \| "teste_e_publicacao"` |
| C8: horário no manifesto | contrato painel e motor (fundação) | campo opcional `horario` com faixas juntadas e fim "24:00"; documentar em `contrato/` | T11 decidida (João, 18/12): opcional, sem subir a `versao_contrato`; malformado ignorado com log; o João atualiza `contrato/` no HOR-5 |
| C8: horário simulado no teste | E5 | manter `agoraSimulado` e deixá-lo valer para a transferência fora do horário | decidido (João, 18/12, como dono da E5; item 55): vale para a transferência; o teste mostra se está dentro ou fora |
| C8: teste com rascunho da empresa | E5 | dizer como a mudança no rascunho da empresa entra no indicador de "testada" (a troca da leitura é da E4.12, João) | decidido (time; desatualizar o teste: João, 18/12); no indicador, o agente fica "não testado" (João, como dono da E5; item 56) |
| C9: empresa publicada para publicar o agente | E5 e E1.4 | pendência que bloqueia só a publicação, com texto aprovado | decidido (time; não bloqueia o teste: João, 18/12); etapa em aberto (T13) |
| C9: publicar sem testar | E5 | aviso recomendando testar ao publicar e ao restaurar; corrigir o comentário de `restaurar-versao` | decidido (P14); texto e lugar com a E5 |
| C10: resumo por parte | E5.1 | mesma função `resumo(parte, config)` para revisão e histórico; formato por parte | decidido (João, 18/12, como dono da E5; item 58): por etapa do editor, com antes e depois, também na revisão final; rótulos da API ou do web em aberto |
| C1 e E1.1: horário igual para todos | E1.1 | horário e saudação sempre obrigatórios no mapa de campos (encerramento opcional); obrigatoriedade por agente; departamento fora do agente do catálogo (rodada 6) | horário igual decidido (2ª rodada); decisão 1 respondida, sem departamento fixo no catálogo (João, 18/12); por qual campo o nome da equipe chega ao painel, em aberto |
| C5: diferença da base | E3 | `descreverMudancas` para o histórico | proposta; aguarda a E3 |
| C6: produtos e serviços | E3 | lugar novo antes de tirar o campo da empresa | feito (DEV-363): a Upp leva cada empresa para a base; apagar `Tenant.produtos` está pendente |
| C7: resumo da parte "base" | E3 | resumo no formato do C10 | proposta; aguarda a E3 |
