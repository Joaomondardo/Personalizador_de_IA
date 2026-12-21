# DEV-366: Comparador único por etapa (revisão final e histórico)

> Especificação. Só documentação, nenhum código. Ponto de partida: a `main` em b893015 (21/12/2026). Linhas conferidas nesse commit.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.3, item 7; seção 5.4, itens 45, 54 a 58 e 69 a 71), `docs/contratos/contratos-joao-com-outras-tasks.md` (seção 4, C10; seção 7, C5 e C7), `docs/especificacoes/dev-366-historico.md` e `docs/especificacoes/dev-365-teste-antes-de-publicar.md` (seção 3.1, E5.1).
> O que foi fechado em 21/12/2026 está marcado **decidido**, com a data. O que ainda é sugestão está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**, com a pergunta na seção 12.
> A grafia padrão é "Uppchannel". Nenhum dado real de cliente.

## 1. Objetivo

Hoje existem **dois comparadores diferentes**: um no web (modal de publicar) e outro na API (modal de comparar versões). Eles listam os campos de jeitos diferentes e não falam igual. O contrato C10 pede **uma função só**, `resumo(parte, config)`, usada nas duas telas e agrupada **pelas etapas do editor**:

- **Revisão final** (E5.1): antes de publicar, o resumo de cada etapa, com a ação "Editar" para voltar à etapa certa, e o que mudou desde a versão vigente.
- **Histórico** (E6): o que mudou entre duas versões, por etapa, com antes e depois, quem mudou e quando.

Este documento diz o que cada função devolve, como trata adição, remoção, edição e ordem, o que o papel não pode ver, as etapas que só alguns modelos têm, as etapas e campos novos, a base de conhecimento e o estado de versão única. Diz também se a função fica na API ou no web.

## 2. Decisões que valem

| Decisão | Fonte e data |
|---|---|
| Histórico **agrupado pelas etapas do editor**, só o que mudou, com **antes e depois**, quem mudou e quando. A empresa segue o mesmo formato | João, 18/12 (respostas, seção 5.4, item 45) |
| Lista **por etapa do editor**, cada etapa com os campos que mudaram e o antes e depois. **O mesmo formato serve à revisão final** | João, 18/12, como dono da E5 (item 58) |
| A revisão final usa a mesma função `resumo(parte, config)` do histórico | João, 18/12 (item 58; contratos, C10) |
| Campo oculto ao papel não aparece | Código (`comparar-configs.ts:20-21`) e contratos, C10 |
| Sem paginação na lista de versões | João, 18/12 (seção 5.3, item 6) |
| O histórico da empresa segue o formato do agente | João, 18/12 (seção 5.3, item 7) |
| A revisão final tem o resumo de cada etapa e "Editar" em cada uma | E5.1 (`dev-365-teste-antes-de-publicar.md`, seção 3.1) |
| Publicar sem teste continua permitido (P14), com aviso | Luciano, 17/12 (seção 4); João, 21/12 |
| `revisaoBase` obrigatório na publicação e na restauração | João, 21/12 |
| Manter os rótulos "Modelo de IA" e "Nível de raciocínio" | João, 21/12 |
| Regra **reescrita** aparece como **removida e adicionada** | João, 21/12 |
| Comparar uma versão **com ela mesma** devolve **200 sem mudanças**; a tela impede a escolha | João, 21/12 |
| "Horário da equipe" fica **entre Conhecimento e Habilidades** | João, 21/12 |
| O horário da **equipe** (do agente) e o da **empresa** são **independentes** | João, 21/12 |
| O título da etapa do objetivo é **igual ao da esteira** | João, 21/12 |
| Os **textos da API** do comparador estão aprovados (seção 7) | João, 21/12 |
| Ids novos: `regras.temasEvitar` e `regras.informacoesMencionar` (etapa `regras`); `horarios.faixas` e `horarios.mensagemFora` (etapa `horarios`) | João, 18/12 (item 69; `docs/contratos/c2-lista-de-ids.md:94-99`) |
| Restaurar versão gera rascunho, não publica | Luciano, 17/12 (4ª rodada, resposta 6); base, `restaurar-versao.use-case.ts:24-27` |
| A parte "base" depende da E3 (C5 e C7) | Contratos, seção 7 |

## 3. O que já existe

Linhas em b893015. API em `painel/api/src/modulos`, web em `painel/web/src/app`.

| O quê | Onde | Símbolo e comportamento hoje |
|---|---|---|
| Comparador da API | `agentes/domain/services/comparar-configs.ts:24-49` | `compararConfigs(a, b)`: laço sobre `CAMPOS_PERMISSAO`, devolve `DiferencaCampo { campo, de, para }`. Compara por `jsonCanonico` (ordena as chaves dos objetos, **não** a ordem das listas). `memoria.modo` ausente vale `sessao`. `conhecimento.bases` compara base e revisão |
| Agrupamento por etapa | `comparar-configs.ts:56-77` | `ETAPAS_DO_EDITOR = ['quem','objetivo','identidade','tom','regras','conhecimento','habilidades','respostas']`; `etapaDoEditor`; `compararPorEtapa` (só as etapas que mudaram). `ia` e `revisao` caem em `respostas` |
| Etapa de cada campo | `agentes/domain/services/validacao-publicacao.ts:90-113` | `etapaDoCampo`. Seção desconhecida cai em `ia` (l.111-112): vale para `horarios.*`, que **ainda não existe** na config |
| Rota | `agentes/presentation/controllers/agentes.controller.ts:169` | `GET /agents/:id/versions/compare` |
| Caso de uso | `agentes/application/use-cases/consultar-versoes.use-case.ts:84-89` | `comparar`: lê as duas versões já **projetadas para o papel** (`configDaVersao`, l.97-108) e devolve `{ a, b, versaoA, versaoB, etapas, diferencas }`. A lista plana `diferencas` ainda existe porque a tela de versões a usa |
| Projeção por papel | `perfis/domain/services/politica-campos.ts:151` (`projetarConfig`), usado em `consultar-versoes.use-case.ts:97-98` | Campo oculto ao papel **não existe** na config projetada. `promptCompilado` e `execucao` só vão à Upp (l.79-80) |
| Tela do histórico | `web/(app)/agentes/[id]/versoes/conteudo.tsx:70-90` | `ModalComparar`: renderiza a lista **plana** `carga.dados.diferencas` com `ROTULO_CAMPO` e `descreverValor`. Hoje **ignora** `etapas`. Estado vazio (nenhuma versão): l.190 |
| Comparador do web | `web/(app)/agentes/[id]/_editor/vocabulario.ts:234-255` | `diferencasLocais(base, atual)`: percorre `ETAPAS` e compara com `igual`. Pula `conhecimento.bases`. Soma `habilidades.acoes` à parte |
| Quem usa | `web/(app)/agentes/[id]/_componentes/ModalPublicar.tsx:74` | `diferencasLocais(versao.dados.config, config)`; `avisos` vêm da validação (l.75) |
| Rótulos e texto legível | `vocabulario.ts:6-31` (`ROTULO_CAMPO`), `:190` (`descreverValor`) | Dicionário de rótulos e a frase legível de cada valor, só no web |
| Etapas da tela | `vocabulario.ts:49-69` (`ETAPAS`); `:133-141` (`etapaVisivel`) | `quem`, `objetivo`, `identidade`, `tom`, `empresa`, `regras`, `conhecimento`, `habilidades`, `respostas`. A etapa `respostas` se chama "Modelo de IA" (l.67). Visibilidade por perfil, conhecimento e objetivo |
| "Revisão" como etapa | `web/(app)/agentes/[id]/conteudo.tsx:739,800` | `revisao` não é mais etapa da tela; a conferência está dentro do `ModalPublicar` |
| Publicar sem alteração | `agentes/application/use-cases/publicar-agente.use-case.ts:96` | 409 `SEM_ALTERACOES` quando o comportamento não mudou |
| Base | `consultar-versoes.use-case.ts:101-106`; `schema.prisma:614` | A versão guarda base e revisão (`baseId`, `baseNome`, `revisaoId`, `numero`) |

**O que ainda não existe no código:** a etapa "Horário da equipe" e os campos `horarios.*`; os campos `regras.temasEvitar` e `regras.informacoesMencionar`; a "revisão final" como tela. Esta especificação trata os três como **entrada**, sem esperar o código deles.

## 4. O que muda

### 4.1 Uma função só, na API

**A função fica na API** (decidido, 21/12/2026), em um módulo novo `agentes/domain/services/resumo-por-etapa.ts`. Motivos:

1. **O papel é decidido na API.** A projeção por papel (`projetarConfig`) acontece lá. Se a função ficasse no web, ela receberia a config já projetada e funcionaria, mas o "oculto" dependeria de o web nunca pedir o que não deve; na API ele **nunca sai** do servidor.
2. **Duas fontes, uma regra.** O histórico compara duas versões gravadas; a revisão final compara o rascunho com a versão vigente. As duas leituras já estão na API (`obterVersaoPorNumero`, rascunho). No web só existiria o rascunho em memória.
3. **Os nomes vêm de lá.** O texto legível de uma habilidade, de um provedor ou de um tom precisa do catálogo (`nomesHabilidades`, provedores, tons). A API tem os catálogos; o web hoje os recebe à parte (`NomesTons`, `versoes/conteudo.tsx:217`).
4. **Um teste só.** Os casos desta especificação (seção 9) rodam em Jest, sem navegador.
5. **O C10 já propõe isto** (contratos, seção 4: "os rótulos e o texto legível passam a vir da API"). Aqui a pergunta que estava aberta (item 323 dos contratos) está respondida: vêm da API (decidido, 21/12/2026).

**O que fica no web:** só o desenho (cartão da etapa, "Editar", cores de adição e remoção, estados). O web **deixa de ter** `diferencasLocais` e deixa de usar `ROTULO_CAMPO` e `descreverValor` nas duas telas. O dicionário do web continua servindo aos formulários do editor.

**Custo:** o dicionário de rótulos passa a existir na API (`rotulos-campos.ts`). Para não divergir do web, um teste lê as chaves de `ROTULO_CAMPO` e confere que todo campo de `CAMPOS_PERMISSAO` tem rótulo na API (caso 24). Vale a ressalva: **`vocabulario.ts` está com outra sessão** (seção 10).

### 4.2 Duas funções, um formato

```
resumo(etapa, config, contexto)            → ResumoEtapa      (o que a etapa diz hoje)
diferenca(etapa, configA, configB, ctx)    → MudancasEtapa    (o que mudou de A para B)
```

`contexto` leva o papel, o perfil do agente (o que é visível), os catálogos (nomes de habilidade, provedor, tom) e, para a base, as revisões resolvidas. As duas funções usam a **mesma normalização** dos valores (seção 4.3). A diferença é calculada **sobre o valor normalizado**, não sobre o texto de tela, e mostrada com o texto do `resumo`. Assim a revisão final e o histórico nunca discordam.

### 4.3 Adição, remoção, edição e ordem

Cada campo tem um **tipo de valor**, que decide como se compara:

| Tipo | Campos (ids do C2) | Como compara | Mudanças possíveis |
|---|---|---|---|
| Escalar | `identidade.nome`, `identidade.assinar`, `identidade.saudacao`, `identidade.encerramento`, `tom.preset`, `objetivo.id`, `horarios.mensagemFora`, `ia.*`, `formatacao.*`, `memoria.modo`, `problemas.mensagem` | igualdade do valor normalizado (texto aparado) | **editado**; **adicionado** (vazio → preenchido); **removido** (preenchido → vazio) |
| Conjunto (a ordem não importa) | `regras.conduta` (ids ligados), `habilidades.ativas` | comparação como conjunto | **adicionado** (item novo), **removido** (item que saiu). Não existe "editado" |
| Lista de itens de texto (a ordem não importa) | `regras.cliente`, `regras.temasEvitar`, `regras.informacoesMencionar` | cada item é comparado pelo texto aparado, sem diferenciar maiúsculas e minúsculas e espaços repetidos | **adicionado**, **removido**. Um item reescrito aparece como um removido e um adicionado (decidido, João, 21/12/2026) |
| Lista com chave | `horarios.faixas` (chave: dia da semana), `habilidades.acoes` (chave: habilidade), `conhecimento.bases` (chave: `baseId`), `objetivo.respostas` (chave: id da pergunta) | cada elemento é casado pela chave | **adicionado** (chave nova), **removido** (chave que saiu), **editado** (mesma chave, conteúdo diferente) |

Regras:

1. **Mudar só a ordem não é mudança** (decidido, 21/12/2026). Os conjuntos e as listas de texto são comparados sem ordem. As faixas de um mesmo dia são comparadas **depois de juntadas** (o salvamento já junta as que se sobrepõem ou encostam, `dev-364-horarios.md`).
2. **Normalização antes de comparar:** espaços das pontas e repetidos saem; textos vazios valem "não preenchido"; `memoria.modo` ausente vale `sessao` (como hoje); `horarios.faixas` ausente vale lista vazia; campo ausente em versão antiga vale "não informado". **Ausente e vazio contam como o mesmo estado**, para uma versão antiga não parecer ter "removido" o que nunca teve.
3. **Quando a ordem muda e o hash também.** A ordem de uma lista de texto pode alterar o texto compilado e, por isso, o hash do comportamento (`publicar-agente.use-case.ts:96`). Se o resumo não tem nenhuma mudança mas o comportamento mudou, a revisão final mostra uma linha neutra (decidido, 21/12/2026; o texto "A ordem de alguns itens mudou." é **[PROPOSTA]**, seção 7), sem contar como mudança e sem listar itens. Se o comportamento não mudou, vale o 409 `SEM_ALTERACOES` que já existe.
4. **Valor longo:** o antes e o depois são mostrados inteiros no formato de dados (`de` e `para`); a tela decide o corte. O texto do resumo traz no máximo 200 caracteres por valor, com reticências (decidido, 21/12/2026).
5. **Remoção de um campo inteiro** (por exemplo `identidade.encerramento` esvaziado): vira "removido", com o valor antigo em `de`.

### 4.4 O que o papel não pode ver

- A função recebe a config **já projetada para o papel** (`configDaVersao`) e o perfil visível; **só enxerga campos visíveis**. Campo oculto não tem antes nem depois, não entra em nenhuma lista, **e não é contado** ("2 campos ocultos mudaram" também vazaria que há mudança).
- Se **todos** os campos de uma etapa estão ocultos ao papel, a etapa não aparece (nem como "sem alterações").
- Se um campo é de **leitura** (visível, não editável), aparece no resumo e no histórico e **sem** "Editar" na revisão final.
- O que só a Upp vê (`promptCompilado`, `execucao`, ids internos, valores do catálogo marcados como ocultos) **nunca** entra em `resumo` nem em `diferenca`, nem para a Upp: o comparador compara a **configuração**, não o prompt. A Upp continua tendo o prompt compilado na tela de detalhe da versão.
- A mesma regra vale para a revisão final do cliente: só o que o perfil deixa o cliente ver.

### 4.5 Etapas que só alguns modelos têm

`etapaVisivel` (`vocabulario.ts:133-141`) já decide isso no web. A função da API repete a regra, a partir do perfil:

| Etapa | Aparece quando |
|---|---|
| `quem` | sempre |
| `objetivo` | o perfil tem objetivos e o campo `objetivo.id` está visível (mesma conta de `etapaObjetivoVisivel`, `vocabulario.ts:123-131`) |
| `identidade`, `tom`, `regras`, `respostas` | ao menos um campo visível |
| `horarios` | ao menos um campo visível (todos os modelos têm; horário obrigatório para todos, João, 18/12, item 38) |
| `conhecimento` | o perfil tem base (`temConhecimento`) |
| `habilidades` | há campo visível ou o perfil tem habilidades |
| `empresa` | **não é etapa da config.** Fica fora da diferença do agente. Na revisão final, aparece como **uma linha de estado** (publicada ou com alterações não publicadas, com link para quem edita) |

**Título da etapa do objetivo** (decidido, João, 21/12/2026): igual ao da esteira, que muda conforme o agente (`tituloDoObjetivo`, `web/(app)/agentes/[id]/_editor/esteira.ts:55`). Ex.: SDR, "O que o seu SDR precisa conseguir?"; Vendedor, "Como o seu Vendedor vende?". Modelo fora da esteira usa o título genérico da tela, "O que o seu agente precisa conseguir?". A API devolve o título já resolvido em `titulo`.

Um modelo sem etapa X **não gera linha** para ela, nem na revisão nem no histórico. A resposta traz só as etapas que existem para aquele agente e papel.

### 4.6 A etapa nova "Horário da equipe" e os campos novos

- **Etapa `horarios`**, título "Horário da equipe" (nome da tela, do João, 21/12). Campos: `horarios.faixas` (lista com chave: dia) e `horarios.mensagemFora` (escalar). Ordem, no editor, na revisão e no histórico: **depois de "Conhecimento" e antes de "Habilidades"** (decidido, João, 21/12/2026; `esteira-por-agente.md`, seção 1.1, tela 7). Hoje a esteira marca "a conferir" (G15): a etapa ainda não aparece na tela.
- **Horário da equipe e horário da empresa são independentes** (decidido, João, 21/12/2026). O da equipe é do agente (`horarios.*`) e entra aqui. O da empresa (`EmpresaRascunho.horario`) continua em "Sobre a empresa" e só aparece no histórico da empresa (seção 5.4). Mudar um não muda o outro, e nenhum é copiado para o outro.
- **Mudanças no código atual:** `ETAPAS_DO_EDITOR` ganha `'horarios'` entre `conhecimento` e `habilidades`; `etapaDoCampo` passa a mandar a seção `horarios` para a etapa `horarios` (hoje cairia em `ia`, l.111-112); `CAMPOS_PERMISSAO` ganha os dois ids (já previsto em `dev-364-horarios.md`).
- **Resumo das faixas:** uma linha por dia com faixa, na ordem da semana (segunda a domingo), faixas do dia em ordem de início: "Segunda: 08:00 às 12:00 e 13:00 às 18:00". Dia sem faixa: "Sem atendimento" (como o modelo `EtapaHorarios` do 5d5ef71). `24:00` aparece como "24:00".
- **Diferença das faixas, por dia:** dia que ganhou faixa = adicionado; dia que perdeu todas = removido; dia com faixas diferentes = editado ("Segunda: 08:00 às 18:00 → 08:00 às 17:00"). Faixas que o salvamento juntou já chegam juntadas.
- **`regras.temasEvitar`** ("Temas a evitar") e **`regras.informacoesMencionar`** ("Sempre mencionar") entram na etapa `regras` (id mantido; o título continua "Regras": decidido, João, 21/12/2026). São listas de texto: itens adicionados e removidos, sem ordem. `temasEvitar` só aparece quando a transferência está liberada; sem ela, o campo está oculto ou vazio e **não** é mostrado como removido.
- **Marca "publicada com conflito confirmado":** a versão guarda a marca (`dev-364-checagem-conflito.md`). O histórico mostra o selo na linha da versão; **não** é uma mudança de campo e não entra na diferença.

### 4.7 A base de conhecimento (revisão usada)

O que a versão guarda é só o par **base e revisão** (`consultar-versoes.use-case.ts:101-106`).

- **Resumo** do campo `conhecimento.bases`: uma linha por base, "Catálogo: revisão 2". Em rascunho, se a revisão fixada não é a atual da base, a linha leva o selo "há uma revisão mais nova" (dado que já existe como `desatualizada`, `RevisaoResolvida`). Base arquivada ou revisão inexistente: "Indisponível" (já é a pendência `BASE_INDISPONIVEL`).
- **Diferença** (chave: `baseId`): base nova = adicionada ("Catálogo, revisão 1"); base que saiu = removida; mesma base com outra revisão = **editada** ("Catálogo: revisão 1 → revisão 2"). Mudou só a ordem dos vínculos = nada.
- **O que mudou dentro da base** (quais itens foram adicionados, removidos ou alterados entre a revisão 1 e a 2) é o C5, `descreverMudancas(revisoesAntes, revisoesDepois)`. **PENDENTE na E3.** Quando existir, a linha "revisão 1 → revisão 2" ganha o detalhe recolhível "ver o que mudou na base" (**[PROPOSTA]**). Até lá, mostra só o número da revisão. O histórico **não** lê as tabelas da base diretamente (contratos, C5).
- **Produtos e serviços** passa a ser um card da base (`dev-363-produtos-na-base.md`): a mudança de R1 para R2 aparece aqui como troca de revisão.

## 5. Contrato: API e dados

### 5.1 Tipos

Formato decidido em 21/12/2026. Os ids de campo e de etapa são os do C2.

```json
// ValorResumido: o valor legível de um campo
{ "texto": "Natural e Próximo", "itens": ["Segunda: 08:00 às 18:00"], "bruto": "proximo" }
// itens: só em campo de lista; bruto: só para o cliente de API, nunca para campo oculto
```

```json
// ItemDeResumo (função resumo)
{ "campo": "tom.preset", "rotulo": "Estilo de tom", "valor": { "texto": "Natural e Próximo" }, "editavel": true }
```

```json
// Mudanca (função diferenca)
{
  "campo": "regras.informacoesMencionar",
  "rotulo": "Sempre mencionar",
  "tipo": "editado",                       // "adicionado" | "removido" | "editado"
  "antes": { "texto": "2 itens", "itens": ["Frete grátis acima de R$ 200", "Garantia de 90 dias"] },
  "depois": { "texto": "2 itens", "itens": ["Frete grátis acima de R$ 250", "Garantia de 90 dias"] },
  "itens": [
    { "tipo": "removido", "texto": "Frete grátis acima de R$ 200" },
    { "tipo": "adicionado", "texto": "Frete grátis acima de R$ 250" }
  ]
}
```

`itens` só existe em campo de lista e de conjunto. Em campo escalar, `antes` e `depois` bastam. Em `adicionado`, não há `antes`; em `removido`, não há `depois`.

### 5.2 Histórico: resposta da comparação

`GET /agents/:id/versions/compare?a=3&b=4` (papéis: quem lê o agente; sem mudar a rota):

```json
{
  "a": 3, "b": 4,
  "versaoA": { "numero": 3, "autorNome": "Pessoa Exemplo", "criadoEm": "2026-12-20T13:00:00Z" },
  "versaoB": { "numero": 4, "autorNome": "Pessoa Exemplo", "criadoEm": "2026-12-21T09:30:00Z", "nota": "Ajuste do horário", "publicadaComConflito": false },
  "etapas": [
    { "etapa": "horarios", "titulo": "Horário da equipe", "mudancas": [ /* Mudanca[] */ ] },
    { "etapa": "tom", "titulo": "Tom de voz", "mudancas": [ /* Mudanca[] */ ] }
  ]
}
```

- `etapas` só traz as etapas **visíveis ao papel e que mudaram**, na ordem da tela.
- **Comparar uma versão com ela mesma** (`a` igual a `b`) devolve **200** com `etapas: []`: não é erro. A **tela** é que impede escolher a mesma versão dos dois lados. (Decidido, João, 21/12/2026.)
- A lista plana `diferencas`, que hoje a tela de versões ainda usa, **sai** (decidido, 21/12/2026) quando o `ModalComparar` passar a ler `etapas`. Os dois campos convivem até essa troca, em dois PRs.
- Nada de contagem de campos ocultos.

### 5.3 Versão e revisão final

`GET /agents/:id/versions/:n` (existe) ganha `resumo: [{ etapa, titulo, itens: ItemDeResumo[] }]`, o `resumo` de cada etapa daquela versão (para a tela "ver a versão" e para o estado de versão única).

`GET /agents/:id/review` (decidido, 21/12/2026; papéis: quem lê; só quem escreve vê o botão de publicar):

```json
{
  "rascunhoRevisao": 12,
  "vigente": { "numero": 3, "criadoEm": "2026-12-20T13:00:00Z" },
  "estado": "alterado",
  "comportamentoMudou": true,
  "etapas": [
    {
      "etapa": "horarios", "titulo": "Horário da equipe", "situacao": "alterada",
      "resumo": [ /* ItemDeResumo[] do rascunho */ ],
      "mudancas": [ /* Mudanca[] contra a versão vigente */ ],
      "pendencias": [ /* pendências da etapa, do contrato C3 */ ]
    },
    { "etapa": "tom", "titulo": "Tom de voz", "situacao": "igual", "resumo": [ /* … */ ], "mudancas": [] }
  ],
  "empresa": { "situacao": "publicada" | "alteracoes_nao_publicadas" | "nunca_publicada", "podeEditar": true }
}
```

- `estado`: `primeira_publicacao` (sem versão vigente), `alterado`, `igual` (rascunho sem nada novo contra a vigente).
- `situacao` da etapa: `nova` (primeira publicação), `alterada` ou `igual`. Na revisão final aparecem **todas as etapas visíveis**, com o resumo do que está no rascunho; as `alteradas` trazem `mudancas`.
- `rascunhoRevisao` é a revisão do **rascunho** que a tela mostra. O `POST /agents/:id/publish` recebe esse número como `revisaoBase`, **obrigatório** (decisão de 21/12). Se outra aba mudou o rascunho: 409 `RASCUNHO_DESATUALIZADO` (`publicar-agente.use-case.ts:66-71`).
- `etapa.pendencias` reaproveita o formato do C3 (`bloqueia: "publicacao" | "teste_e_publicacao"`), para a tela mostrar o que impede publicar **na etapa certa**, junto do "Editar".
- A leitura do rascunho acontece **depois** de o salvamento automático terminar (`aoAguardarSalvamento`, `ModalPublicar.tsx`), para não ler um rascunho velho.

### 5.4 Empresa

O histórico da empresa usa o mesmo formato, com `etapa: "empresa"` e os ids `empresa.*` (`dev-366-historico.md`, seção 3; `c2-lista-de-ids.md:122-131`). A função é a mesma (`diferenca`), com o conjunto de campos da empresa; **sem** projeção por papel (o CLIENTE_LEITOR lê a empresa inteira, exceto o CNPJ em log). A revisão final do **agente** não mostra os campos da empresa, só a linha de estado (seção 4.5).

## 6. Regras

1. Uma única implementação de `resumo` e `diferenca`; nenhuma tela monta diferença por conta própria.
2. A diferença é por **etapa do editor**, na ordem da tela, só com etapas que mudaram (histórico) ou todas as visíveis (revisão).
3. Adicionado, removido e editado seguem a tabela da seção 4.3. Ordem não é mudança.
4. O que o papel não vê não existe na resposta: nem valor, nem rótulo, nem contagem.
5. Etapa sem campo visível não aparece. Modelo sem a etapa não gera linha.
6. O histórico mostra versões **publicadas**; salvamentos do rascunho não aparecem (P13, aprovada).
7. Restaurar gera rascunho. Depois de restaurar, a revisão final compara o rascunho com a vigente e mostra o que a restauração traria.
8. Publicar sem teste é permitido; o aviso recomendando testar é da E5 e não depende desta função.
9. A marca "publicada com conflito confirmado" e a nota da versão são da linha da versão, não da diferença.
10. Rótulos usam os nomes da tela: "Modelo de IA" (etapa), "Nível de raciocínio" (campo `ia.esforco`), "Horário da equipe" (etapa nova). O título da etapa do objetivo é o da esteira (seção 4.5).
11. Comparar uma versão com ela mesma não é erro: 200 sem mudanças. A tela impede a escolha.
12. O horário da equipe e o da empresa são independentes; o comparador do agente só mostra o da equipe.

## 7. Textos

**Textos da API: aprovados (decidido, João, 21/12/2026).** São os do arquivo `agentes/domain/services/rotulos-campos.ts` (PR #67): "Não informado", "Sem atendimento", "Habilidade indisponível", "Regra indisponível", "Objetivo indisponível", "Pergunta do objetivo", "Opção indisponível", "resposta alterada", "Base" (base sem nome) e "configuração alterada". Os rótulos dos campos que já existem são os da tela (`ROTULO_CAMPO`).

**Textos de tela: [PROPOSTA].** RASCUNHO PARA APROVAÇÃO DA UPP. Os da tabela abaixo ainda não foram aprovados.

| Onde | Texto |
|---|---|
| Revisão final, título | "Revise antes de publicar" |
| Cada etapa alterada | "{Título da etapa}: {n} alterações" ("1 alteração" no singular) |
| Etapa igual | "Sem alterações desde a versão {n}" |
| Botão em cada etapa | "Editar" |
| Primeira publicação | "Esta é a primeira publicação. Confira o que o agente vai usar." |
| Rascunho igual à vigente | "Nada mudou desde a versão {n}. Não há o que publicar." |
| Só a ordem mudou | "A ordem de alguns itens mudou." |
| Empresa com alterações não publicadas | "Os dados da empresa têm alterações não publicadas." (com link para quem edita; sem link para quem não edita) |
| Adição / remoção / edição (rótulo da marca) | "Novo", "Removido", "Alterado" |
| Base com revisão mais nova | "Há uma revisão mais nova desta base." |
| Histórico com uma versão | "Esta é a primeira versão. Não há uma anterior para comparar." |
| Histórico, botão de comparar desligado | "Publique uma segunda versão para comparar." |

## 8. Migração e reversão

**Dados:** nenhuma tabela nova e nenhuma migração de banco. A função lê `AgentVersion.config` e o rascunho, que já existem. A v2 começa do zero (sem versões antigas a ler); mesmo assim a normalização trata campo ausente (seção 4.3, regra 2), porque as versões **novas** de hoje já não têm `horarios.*` e `regras.temasEvitar`.

**Código:**
1. PR 1 (API): `resumo-por-etapa.ts` e `rotulos-campos.ts`; `compararPorEtapa` passa a usar `diferenca`; `etapas` ganha `titulo` e `mudancas` no formato novo; `diferencas` plana **continua**.
2. PR 2 (web): `ModalComparar` e `ModalPublicar` passam a ler `etapas` e `review`; `diferencasLocais` deixa de ser usado.
3. PR 3 (limpeza): sai `diferencasLocais` e a lista plana `diferencas`.

**Reversão:** cada PR é revertível sozinho. Enquanto a lista plana existir, voltar o PR 2 devolve as telas ao comportamento de hoje sem tocar na API. Depois do PR 3, reverter exige reverter o 2 também.

## 9. Testes de aceite

Todos com dados inventados. Unidade (Jest) na API, tela com Playwright (`painel/web/e2e/`, com capturas no roteiro).

### 9.1 Adição, remoção, edição e ordem

| # | Caso | Esperado |
|---|---|---|
| 1 | Tom `proximo` → `formal` | Etapa `tom`, uma mudança **editado**: "Natural e Próximo → Formal e Objetivo" |
| 2 | `regras.cliente`: de `["A","B"]` para `["B","A"]` | **Nenhuma mudança** (só ordem) |
| 3 | `regras.cliente`: de `["A","B"]` para `["A","B","C"]` | Um item **adicionado**: "C" |
| 4 | `regras.temasEvitar`: de `["Política"]` para `[]` | Um item **removido**: "Política" |
| 5 | `regras.informacoesMencionar`: "Frete grátis acima de R$ 200" → "… R$ 250" | Um item removido e um adicionado (decidido, João, 21/12/2026) |
| 6 | `habilidades.ativas`: `[consultar_base]` → `[consultar_base, transferir_para_equipe]` | Uma habilidade adicionada, com o **nome** da habilidade (não a chave) |
| 7 | `regras.conduta` ligadas `[a,b]` → `[b,a]` | Nenhuma mudança |
| 8 | `identidade.encerramento` preenchido → vazio | **removido**, com o texto antigo em `antes` |
| 9 | `memoria.modo` ausente na versão antiga e `sessao` na nova | Nenhuma mudança |
| 10 | Versão antiga sem `horarios`; nova sem `horarios` | Nenhuma mudança (ausente = vazio) |
| 11 | Só a ordem mudou e o hash do comportamento também | Resumo sem mudanças + linha "A ordem de alguns itens mudou" na revisão final; no histórico, nada |

### 9.2 Papel e modelo

| # | Caso | Esperado |
|---|---|---|
| 12 | Campo `ia.temperatura` oculto ao CLIENTE_GESTOR muda de 0,3 para 0,7 | Cliente: nenhuma menção, **nenhuma contagem**; Upp: a mudança aparece |
| 13 | Todos os campos de `respostas` ocultos ao cliente | A etapa "Modelo de IA" não aparece para o cliente |
| 14 | Campo em `leitura` | Aparece no resumo com `editavel: false` e sem "Editar" |
| 15 | Modelo sem base de conhecimento | Nenhuma linha de `conhecimento` na revisão nem no histórico |
| 16 | Modelo sem objetivos | Nenhuma linha de `objetivo` |
| 17 | `promptCompilado` muda, config igual | Nenhuma mudança |
| 18 | CLIENTE_LEITOR compara versões | Vê a mesma diferença do gestor, sem botão de restaurar |

### 9.3 Etapas e campos novos

| # | Caso | Esperado |
|---|---|---|
| 19 | `horarios.faixas`: segunda 08:00–18:00 → segunda 08:00–17:00 | Etapa "Horário da equipe", dia editado: "Segunda: 08:00 às 18:00 → 08:00 às 17:00" |
| 20 | Faixas 08:00–12:00 e 12:00–14:00 (juntadas no salvamento em 08:00–14:00) | Resumo: "Segunda: 08:00 às 14:00" |
| 21 | Terça ganha faixa e quarta perde todas | Terça adicionada, quarta removida ("Sem atendimento") |
| 22 | `horarios.mensagemFora` editada | Escalar editado, valor cortado em 200 caracteres no texto |
| 23 | Ordem das etapas na resposta | `quem, objetivo, identidade, tom, regras, conhecimento, horarios, habilidades, respostas` |
| 24 | Todo campo de `CAMPOS_PERMISSAO` tem rótulo na API e o dicionário do web não tem rótulo que a API não conheça | Verde (evita divergência) |
| 25 | Rótulos | Etapa `respostas` = "Modelo de IA"; campo `ia.esforco` = "Nível de raciocínio" |

### 9.4 Base de conhecimento

| # | Caso | Esperado |
|---|---|---|
| 26 | Base "Catálogo" revisão 1 → revisão 2 | Editado: "Catálogo: revisão 1 → revisão 2" |
| 27 | Base nova vinculada | Adicionada: "Catálogo, revisão 1" |
| 28 | Base removida do vínculo | Removida |
| 29 | Só a ordem dos vínculos mudou | Nenhuma mudança |
| 30 | Rascunho fixou R1 e a base já está em R2 | Linha com "Há uma revisão mais nova desta base." |
| 31 | Base arquivada | "Indisponível" (e a pendência `BASE_INDISPONIVEL` na etapa) |

### 9.5 Revisão final e versão única

| # | Caso | Esperado |
|---|---|---|
| 32 | Agente **nunca publicado** | `estado: primeira_publicacao`; todas as etapas visíveis em `nova`, só com resumo, **sem** antes e depois |
| 33 | Rascunho igual à versão 1 | `estado: igual`; "Nada mudou desde a versão 1"; botão de publicar desligado; a API devolve 409 `SEM_ALTERACOES` se forçado |
| 34 | Duas etapas alteradas e uma com pendência bloqueante | A etapa alterada mostra `mudancas`; a pendência aparece **na etapa dela**, com "Editar" |
| 35 | "Editar" em "Horário da equipe" | Leva à etapa certa do editor e, ao voltar, a revisão relê o rascunho |
| 36 | Publicar com `revisaoBase` velha | 409 `RASCUNHO_DESATUALIZADO` |
| 37 | Publicar sem `revisaoBase` | 400 (decisão de 21/12) |
| 38 | Empresa com alterações não publicadas | Linha de estado com link para quem edita; sem link para o leitor |
| 39 | **Versão única no histórico**: o agente tem só a versão 1 | Lista com uma linha; botão de comparar desligado com o texto da seção 7; "ver a versão" mostra o `resumo` completo da versão 1, sem diferença |
| 40 | Histórico com duas versões | Comparar 1 e 2 mostra as etapas alteradas; comparar uma versão com ela mesma devolve **200**, com `etapas: []` e sem mudanças; a tela não deixa escolher a mesma versão dos dois lados |
| 41 | Restaurar a versão 1 | Gera rascunho; a revisão final mostra o que a restauração mudaria em relação à vigente |
| 42 | Empresa: histórico com 1 e com 2 versões | Mesmos comportamentos dos casos 39 e 40 |
| 43 | Título da etapa do objetivo | SDR: "O que o seu SDR precisa conseguir?"; modelo fora da esteira: "O que o seu agente precisa conseguir?". Igual ao da tela em todos os modelos |
| 44 | Só o horário da **empresa** muda | Nenhuma mudança na comparação do agente; a mudança aparece no histórico da empresa |

## 10. Arquivos que serão tocados

Legenda: **(a)** existe; **(c)** novo. **Frente A** = API. **Frente B** = web e documentação. Itens em **negrito** estão com outras sessões (lista de arquivos em disputa): a implementação espera ou combina. **Esta especificação não toca em nenhum deles.**

| Frente | Tipo | Arquivo | Mudança |
|---|---|---|---|
| A | (c) | `painel/api/src/modulos/agentes/domain/services/resumo-por-etapa.ts` | `resumo`, `diferenca`, normalização |
| A | (c) | `painel/api/src/modulos/agentes/domain/services/rotulos-campos.ts` | rótulos e texto legível por campo |
| A | (a) | `modulos/agentes/domain/services/comparar-configs.ts` | `ETAPAS_DO_EDITOR` ganha `horarios`; `compararPorEtapa` usa `diferenca` |
| A | (a) | `modulos/agentes/application/use-cases/consultar-versoes.use-case.ts` | `etapas` no formato novo; `resumo` na versão; `publicadaComConflito` |
| A | (c) | `modulos/agentes/application/use-cases/revisao-final.use-case.ts` | `GET /agents/:id/review` |
| A | (a) | `modulos/agentes/presentation/controllers/agentes.controller.ts` | rota nova |
| A | (a) | `modulos/agentes/domain/config-agente.ts` | `horarios` e `respostas` (campos novos; já previstos em outras especificações) |
| A | (a) | `modulos/empresas/...` (comparar versões da empresa) | mesmo formato (DEV-366, EMP) |
| A | (a) | **`modulos/agentes/domain/services/validacao-publicacao.ts`** | `etapaDoCampo` para `horarios` (seção 4.6) |
| A | (a) | **`modulos/agentes/application/use-cases/publicar-agente.use-case.ts`** | `revisaoBase` obrigatório (decisão de 21/12) |
| A | (a) | **`modulos/agentes/application/use-cases/restaurar-versao.use-case.ts`** | `revisaoBase` obrigatório |
| A | (a) | **`painel/api/scripts/aceite/*`** | só acrescentar casos |
| B | (a) | `web/(app)/agentes/[id]/versoes/conteudo.tsx` | `ModalComparar` lê `etapas`; estado de versão única |
| B | (a) | `web/(app)/agentes/[id]/_componentes/ModalPublicar.tsx` | vira a tela de revisão final (ou a abre) |
| B | (c) | `web/(app)/agentes/[id]/_componentes/RevisaoFinal.tsx` | cartões por etapa, "Editar" |
| B | (a) | `web/_api/agentes.ts` | tipos de `etapas` e `review` |
| B | (a) | **`web/(app)/agentes/[id]/_editor/vocabulario.ts`** | `diferencasLocais` sai; a etapa `horarios` entra em `ETAPAS` |
| B | (c) | `painel/web/e2e/comparador-por-etapa.spec.ts` | casos de tela |
| B | (a) | `docs/contratos/contratos-joao-com-outras-tasks.md` (C10) | fecha a pergunta dos rótulos |

## 11. Riscos

1. **Sobreposição de arquivos.** `vocabulario.ts`, `validacao-publicacao.ts`, `publicar-agente.use-case.ts` e `restaurar-versao.use-case.ts` estão com outras sessões. A ordem dos PRs precisa ser combinada; o PR 1 (API) não depende deles, a não ser pelo `etapaDoCampo`.
2. **Dois dicionários de rótulos** (web e API) podem divergir. Mitigação: o caso 24 e o plano de tirar `ROTULO_CAMPO` das duas telas.
3. **Itens reescritos** em listas de texto aparecem como um removido mais um adicionado, sem casamento. Pode parecer ruidoso; foi aceito (decidido, João, 21/12/2026).
4. **Etapa `horarios` ainda não existe na tela.** A especificação a trata como entrada; se a tela atrasar, o comparador devolve a etapa vazia e nada quebra.
5. **A diferença não explica o motivo** de uma mudança no comportamento que não vem da config (por exemplo, um texto fixo do sistema que mudou entre versões). Mitigação: a versão guarda `formatoVersao`; fora do escopo.
6. **Valor longo e dado sensível:** o resumo corta em 200 caracteres, mas o `antes` e o `depois` completos vão na resposta. O que o papel vê na tela do editor é o que ele vê aqui; nenhum campo novo de leitura é exposto.
7. **Desempenho:** o histórico compara duas versões sob demanda (sem paginação, decisão do João); a revisão final roda a cada abertura. Ambas são cálculos em memória sobre duas configs.

## 12. Perguntas: decididas e PENDENTES

A numeração é a original, para as referências continuarem valendo.

1. **Nome da etapa de regras.** **Decidido (João, 21/12/2026):** a etapa `regras` continua se chamando "Regras", como já está no código (`vocabulario.ts:62`), e é esse o título que o comparador mostra. "Respostas padrão" (P9) não é usado como título (seção 4.6).
2. **Posição de "Horário da equipe".** **Decidido (João, 21/12/2026):** entre Conhecimento e Habilidades (seção 4.6).
3. **Item de lista reescrito.** **Decidido (João, 21/12/2026):** aparece como removido e adicionado (seção 4.3).
4. **Ordem de lista de texto.** **Decidido (21/12/2026), conforme a proposta deste documento:** não conta como mudança; a revisão final mostra a linha neutra quando o comportamento mudou (seção 4.3, regras 1 e 3). O texto da linha continua [PROPOSTA].
5. **PENDENTE. Detalhe da base (C5).** Quando a E3 entregar `descreverMudancas`, o histórico mostra o que mudou **dentro** da base na troca de revisão. A E3 entrega esse resumo? (Contratos, C5 e C7, ainda em aberto.)
6. **Lista plana `diferencas`.** **Decidido (21/12/2026), conforme a proposta deste documento:** sai no PR 3 (seções 5.2 e 8).
7. **Corte de 200 caracteres** no texto do resumo. **Decidido (21/12/2026), conforme a proposta deste documento:** o limite é 200 (seção 4.3, regra 4).
8. **Horário da equipe e da empresa.** **Decidido (João, 21/12/2026):** são independentes; os dois existem (seção 4.6).
