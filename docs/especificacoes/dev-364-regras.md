# DEV-364: Etapa "Regras" e regras conflitantes (E4.4 e E4.5)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api`, motor em `motor/`, web em `painel/web`; linhas conferidas em 4f9eae9). **A confirmar quando a base mudar** onde a linha ainda puder andar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.3, itens 13, 15, 23, 32 e 34; seção 5.4, item 40) e `docs/perguntas-prioritarias.md` (P8 e P9, aprovadas pelo João em 18/12). Ids: `docs/contratos/c2-lista-de-ids.md`. Textos: `docs/rascunhos/textos-para-aprovacao-upp-parte-3.md`, seção 1, **RASCUNHO PARA APROVAÇÃO DA UPP**.
> O que é sugestão deste documento está marcado **[PROPOSTA]**. O que não está decidido está marcado **PENDENTE**.

> **Decisões de 18/12, rodada 7 (vale sobre o texto abaixo).** Fonte: João, 18/12 (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, item 69). Respondem às perguntas abertas da seção 9 onde tocam nelas.
> - Etapa de regras, id `regras` (o nome na tela continua "Regras": João, 21/12). Ids novos: `regras.temasEvitar` e `regras.informacoesMencionar` (C2 atualizado; neste texto os ids já foram trocados).
> - Itens: o mecanismo atual, 300 caracteres por item, até 50 itens.
> - "Transferência liberada" = permitida no agente do catálogo **e** ligada pelo cliente. Todos os temas vão para o destino do catálogo.
> - Transferência desligada com temas cadastrados: pendência que bloqueia **só a publicação** (`bloqueia: "publicacao"`).
> - A checagem olha só as quatro listas (`regras.conduta`, `regras.cliente`, `regras.temasEvitar`, `regras.informacoesMencionar`) e as regras visíveis da Upp.
> - Checagem real: GPT-6 Luna, com a chave da empresa, até 15 s. O texto da instrução da checagem fica **PENDENTE** para a Upp.
> - Falha ou demora da IA: a publicação segue, e a auditoria registra que a checagem não rodou.
> - Tela: a frase da IA sob um título fixo, com os itens em conflito destacados.
> - A Upp também pode "publicar mesmo assim", com auditoria de quem confirmou. A auditoria sem o texto das regras basta.
> - A versão guarda a marca "publicada com conflito confirmado".
> - O resultado da checagem fica guardado numa tabela.

> **Decisões de 21/12 (valem sobre o texto abaixo).** Fonte: João, 21/12.
> - A etapa continua com o id `regras` e com o nome "Regras".
> - A checagem de conflito ao publicar (seções 3.2 e 4.2, perguntas 7 a 14) está detalhada em `docs/especificacoes/dev-364-checagem-conflito.md`. Onde as duas divergem, vale aquela.
> - Chave da checagem real: a mesma regra de `chaveParaEmbedding` (na v2, a da Upp, porque a empresa não tem onde cadastrar chave).
> - Fora da demonstração, a checagem real nasce desligada (`CHECAGEM_CONFLITO_ATIVA=false`) até o João aprovar a instrução da IA.
> - Quem publica e confirma o conflito é o gestor do cliente (`CLIENTE_GESTOR`), como hoje. A equipe Upp fica para outra sessão.

## 1. Objetivo e decisões que valem

O cliente diz, numa etapa só, quais regras o agente segue, quais temas ele não trata (passando o contato para uma pessoa) e o que ele sempre menciona quando o assunto for relacionado. Ao publicar, uma checagem com IA procura regras que brigam entre si. Se achar, a publicação para e mostra o conflito; o gestor pode ajustar ou "publicar mesmo assim".

| Decisão | Fonte |
|---|---|
| Uma etapa só com: regras de conduta (liga e desliga), "Outras regras", "temas a evitar" e "sempre mencionar" | P9 aprovada pela estrutura (João, 18/12; respostas, seção 5.3, itens 13 e 23) |
| "Outras regras" é uma **lista de itens curtos**, não um texto grande | P9 (mesma fonte) |
| O cliente **adiciona por conta própria** "Outras regras", "temas a evitar" e "sempre mencionar" | João, 18/12 (seção 5.3, item 23; decisão 9, primeira parte) |
| "Temas a evitar" só existem quando o agente tem **transferência liberada**. O **destino** da transferência é definido pela **Upp no catálogo**. Sem transferência liberada, o cliente não adiciona temas e vê uma explicação | P8 aprovada (João, 18/12; seção 5.3, item 13) |
| "Sempre mencionar" vale **quando o assunto for relacionado**, não em toda resposta | P8 |
| O conflito é checado **com IA, ao publicar** (não ao salvar). A justificativa "sem IA" da P9 foi trocada | João, 18/12 (seção 5.3, itens 15 e 23) |
| Em desenvolvimento, a checagem roda **só no modo demonstração, sem chamada paga** | João, 18/12 (seção 5.3, item 15) |
| Se a IA apontar conflito, **a publicação para e mostra o conflito**. O gestor pode confirmar e **"publicar mesmo assim"**. A confirmação **fica registrada na auditoria** | João, 18/12 (seção 5.3, itens 32 e 34) |
| Ids no padrão da lista C2; o João é o dono do C2 | João, 18/12 (seção 5.4, item 40) |
| Testes de tela com Playwright, com capturas no roteiro | João, 18/12 (seção 5.3, item 8) |

**PENDENTE:** aprovação da Upp dos textos da parte 3, seção 1 (rótulos, ajudas, explicação sem transferência, instruções fixas, tela do conflito e mensagens de erro).

## 2. Modelo de dados

Sem tabela nova. Campos na configuração do agente (Json), hoje `regras: { cliente: string[]; conduta: string[] }` (`config-agente.ts:55`).

| Id (C2) | Tipo | Situação | Observação |
|---|---|---|---|
| `regras.conduta` | `conduta` (ids do catálogo) | existe (`campos.ts:47`) | sem mudança. Catálogo fixo de 6 regras em `compartilhado/domain/regras-conduta.ts:13-21`; padrão: todas ligadas (l.26) |
| `regras.cliente` | `lista-texto` | existe (`campos.ts:46`) | "Outras regras". Já é lista: até 50 itens (`MAXIMO_ITENS_LISTA`, `campos.ts:110`) e 300 caracteres por item quando o perfil não define outro (`LIMITE_ITEM_LISTA_PADRAO`, l.109) |
| `regras.temasEvitar` | `lista-texto` **[PROPOSTA]** | **novo** | um tema por item. O destino da transferência **não** fica aqui: vem do catálogo (P8) |
| `regras.informacoesMencionar` | `lista-texto` **[PROPOSTA]** | **novo** | "sempre mencionar": uma informação por item |

- **Forma:** `respostas: { temasEvitar: string[]; informacoesMencionar: string[] }` **[PROPOSTA]**, as duas vazias em `configVazia()`. Os nomes dos ids são os do plano C2 (`c2-lista-de-ids.md`, l.97-98).
- **Etapa dos ids:** decidido (item 69): a seção é `regras`, e `etapaDoCampo` já leva a seção `regras` para a etapa `regras`, sem mapeamento por id. Antes a proposta era `respostas.*`, que cairia na etapa de formatação (`validacao-publicacao.ts:105-106`).
- **"Itens curtos":** o tamanho de cada item segue o mecanismo de lista que já existe (limite do perfil por item; sem limite, 300). **PENDENTE:** se "curto" pede um limite fixo menor, igual para todos os agentes, como o da saudação.
- **Espaços das pontas:** saem ao salvar, e item vazio é descartado **[PROPOSTA]**, como na saudação (respostas, seção 5.4, item 52).
- **Transferência "liberada":** o agente tem `transferir_para_equipe` ou `transferir_para_atendente` (`config-acoes.ts:33-34`) entre as habilidades permitidas pelo agente do catálogo (C1, `habilidadesPermitidas`) **e** ligada em `habilidades.ativas` **[PROPOSTA]**. **PENDENTE:** se "liberada" quer dizer só permitida no catálogo, ou permitida e ligada.
- **Destino da transferência dos temas:** sai da configuração padrão da habilidade no catálogo (C1, `configPadraoHabilidades`; hoje `destinos` em `configTransferirParaSchema`, `config-acoes.ts:155-166`). **PENDENTE** (E1.1): se cada tema pode ter destino próprio ou se todos vão para o mesmo destino do catálogo.
- **Registro da confirmação:** nenhuma coluna nova. O "publicar mesmo assim" vira um evento de auditoria (seção 3). **[PROPOSTA]** A versão publicada guarda, junto do consumo (`congelarConfig`, `publicar-agente.use-case.ts:150-155`), só um booleano `conflitoConfirmado` e a quantidade de conflitos, para o histórico mostrar "publicada com conflito confirmado". **PENDENTE.**
- Entram no hash, na versão, no histórico por etapa (C10, decisão 8) e na estimativa de consumo, porque vão às instruções.
- Sem migração de dados: a v2 começa do zero.

## 3. API

### 3.1 Salvar (E4.4)

| Rota | Papéis | Mudança |
|---|---|---|
| `PATCH /agents/:id/draft` | CLIENTE_GESTOR e Upp | aceita `regras.temasEvitar` e `regras.informacoesMencionar` |
| `GET /agents/:id/validation` | quem lê | pendência nova abaixo |

Validações ao salvar:
- listas com no máximo 50 itens e o limite por item (mecanismo de `lista-texto`);
- **Decidido (João, 21/12):** salvar `regras.temasEvitar` com a transferência desligada **não é recusado**: o rascunho salva e a pendência `TEMAS_SEM_TRANSFERENCIA` (abaixo) trava só a publicação. A proposta antiga de recusar com 400 foi descartada;
- **nenhuma** checagem de conflito ao salvar (decisão: só ao publicar).

Pendência **[PROPOSTA]**: se o cliente desligar a transferência depois de cadastrar temas, aparece a pendência `TEMAS_SEM_TRANSFERENCIA` na etapa `regras`, campo `regras.temasEvitar`, que bloqueia **só a publicação** (formato `bloqueia` do contrato C3, ainda com a E5). Isso não é "conflito com IA": é uma regra fixa, que não custa nada. **Decidido (João, 21/12):** a pendência existe (`bloqueia = "publicacao"`; o teste fica liberado). Transferência válida = permitida no catálogo E ligada no agente E com destino válido (`transferencia-valida.ts`); religar resolve. Enquanto a transferência não vale, o compilador também não escreve os temas nas instruções (`temasEvitarValem`). A checagem de conflito, depois, nunca pode contornar esta pendência. Agentes já publicados não mudam: a pendência só aparece no próximo publicar.

### 3.2 Publicar com a checagem de conflito (E4.5)

> Refinada em 21/12 por `docs/especificacoes/dev-364-checagem-conflito.md`: onde as duas divergem, vale aquela.

Rota existente: `POST /agents/:id/publish` (`agentes.controller.ts`; corpo em `agentes.schema.ts:38-45`). Papéis: os que publicam hoje.

Ordem **[PROPOSTA]**:
1. As conferências de hoje continuam antes: rascunho alterado, arquivado, acesso, pendências (`publicar-agente.use-case.ts:64-89`).
2. **Checagem de conflito, fora da transação.** A chamada de IA demora e não pode segurar o bloqueio do agente. Ela roda antes de `this.transacao.executar` (l.63), sobre o rascunho daquele `rascunhoHash`; a conferência `RASCUNHO_ALTERADO` (l.65-67) já garante que se publica o que foi checado.
3. Sem conflito: publica como hoje.
4. Com conflito e sem confirmação: **409 `REGRAS_EM_CONFLITO`**, sem publicar, com a lista (exemplo abaixo).
5. Com conflito e com confirmação: publica e grava o evento de auditoria.

O padrão é o mesmo da confirmação de consumo que a base já tem (`CONSUMO_CONFIRMACAO_NECESSARIA`, 409, l.110-117, com `consumo.confirmarExcesso` no corpo e o evento `agente.consumo_excecao_confirmada`, l.178-190).

Corpo novo **[PROPOSTA]** (nomes de exemplo):

```json
{ "nota": "Ajuste das regras", "conflitos": { "confirmar": true, "assinatura": "c0f1…" } }
```

`assinatura` é o resumo (hash) do resultado que a tela mostrou. Se as regras mudarem entre a tela e a confirmação, a assinatura não bate, e a API devolve 409 de novo com o resultado novo.

Resposta 409 **[PROPOSTA]**:

```json
{
  "codigo": "REGRAS_EM_CONFLITO",
  "mensagem": "Encontramos regras que podem se contradizer. Revise antes de publicar.",
  "detalhes": {
    "assinatura": "c0f1…",
    "conflitos": [
      {
        "explicacao": "Uma regra pede para nunca falar de preço, mas \"sempre mencionar\" pede para citar a promoção de preço.",
        "itens": [
          { "campo": "regras.cliente", "indice": 2 },
          { "campo": "regras.informacoesMencionar", "indice": 0 }
        ]
      }
    ]
  }
}
```

- `explicacao` é escrita pela IA, em linguagem simples, e mostrada como veio. **PENDENTE:** se a tela mostra a frase da IA ou um texto fixo da Upp com os itens destacados (a frase da IA não passa por aprovação).
- `itens` aponta os itens pelo id do C2 e pela posição na lista; para `regras.conduta`, pelo id da regra do catálogo. O texto dos itens a tela já tem.

**O que entra na checagem [PROPOSTA]:**
- as regras de conduta ligadas (texto do catálogo);
- "Outras regras";
- "temas a evitar";
- "sempre mencionar";
- as regras fixas do perfil visíveis ao cliente (`perfil.regrasVisiveis`, as mesmas do botão "Regras já implementadas no agente", `EtapaRegras.tsx:39-49`), só como referência: um item do cliente que contradiz uma regra da Upp também é conflito.

**PENDENTE:** se o objetivo, a saudação e o encerramento entram também. Hoje a decisão fala de "regras".

**Porta e adaptadores [PROPOSTA]**, no molde do conhecimento (`EmbeddingFactoryImpl`, `conhecimento/infrastructure/embeddings/embedding.factory.ts`; `LeitorImagemOpenAi`, `adapters/leitor-imagem.openai.ts`):
- porta `VerificadorConflitos.verificar(ctx, regras) → { conflitos: [...] }` no módulo `agentes`;
- adaptador de **demonstração**, escolhido quando `MODO_DEMONSTRACAO` está ligado (`compartilhado/infrastructure/ambiente.ts:47`): não chama ninguém e devolve um resultado previsível. **[PROPOSTA]** Devolve conflito quando o mesmo texto (sem acento e sem caixa) aparece em "temas a evitar" e em "sempre mencionar", e nada nos outros casos. Serve para os testes e para mostrar a tela;
- adaptador real: chamada a um modelo de IA. **PENDENTE:** qual modelo, qual chave paga (a chave da empresa cadastrada em Provedores, como os embeddings e a leitura de imagem, ou uma chave da Upp), o texto da instrução da checagem e o tempo máximo de espera. **Nenhuma chamada paga em desenvolvimento** (decisão).

**Quando a IA não responde [PROPOSTA]:** erro, tempo esgotado ou resposta fora do formato **não** impedem a publicação. A publicação segue e a auditoria grava que a checagem não rodou. **PENDENTE** (pode ser preferível bloquear e pedir para tentar de novo).

**Repetição [PROPOSTA]:** o resultado fica guardado por resumo (hash) das regras checadas. Publicar de novo com as mesmas regras não chama a IA outra vez. **PENDENTE:** onde guardar (memória do processo ou tabela).

**Auditoria:**
- evento novo **[PROPOSTA]** `agente.conflito_confirmado`, gravado na mesma transação da publicação, com `{ versao, quantidade, assinatura }`;
- a base proíbe texto de regra na auditoria: "Só números, booleanos e códigos fixos: nunca prompt, regra, instrução, trecho ou mensagem" (`publicar-agente.use-case.ts:197`). Por isso o evento **não** guarda o texto dos itens nem a explicação da IA. **PENDENTE:** confirmar que basta (quem audita vê a versão publicada para saber quais eram as regras);
- **[PROPOSTA]** `agente.publicado` (l.170-174) ganha `conflitoConfirmado: boolean`.

**Quem confirma:** o gestor (decisão). **PENDENTE:** se a equipe Upp, ao publicar por um cliente, também pode confirmar.

## 4. Telas

### 4.1 Etapa "Regras"

Hoje: etapa `regras`, título "Regras" (`_editor/vocabulario.ts:199`), componente `EtapaRegras` (`_editor/EtapaRegras.tsx:36-69`), com "Regras de conduta" (l.8-34), "Outras regras" (`CampoLista`, l.44) e o botão "Regras já implementadas no agente" (l.45-66).

A etapa continua com o id `regras` e com o título "Regras" (decidido, João, 21/12).

Ordem dos blocos **[PROPOSTA]**:
1. Regras de conduta (como hoje).
2. Outras regras (como hoje, com rótulos da parte 3).
3. Temas a evitar: lista de itens; mostra para onde o contato é passado (nome do destino do catálogo, só leitura).
4. Sempre mencionar: lista de itens, com a ajuda "vale quando o assunto for relacionado".
5. Botão "Regras já implementadas no agente" (como hoje).

| Estado | O que mostra |
|---|---|
| Vazio | conduta toda ligada; as três listas vazias, com exemplo no campo (placeholder) e o botão de adicionar |
| Sem transferência liberada | o bloco "Temas a evitar" aparece **sem** o botão de adicionar, com a explicação (parte 3, seção 1.4). Itens já salvos aparecem com o aviso da pendência, se ela for aprovada (seção 3.1) |
| Rascunho | itens editados; marca de "não publicado" |
| Publicado | itens vigentes |
| Somente leitura (leitor, campo em `leitura` no perfil) | listas sem edição, como `CampoLista` já faz |
| Oculto (perfil) | bloco não aparece, como `useApresentacao` já faz (`EtapaRegras.tsx:10-11`) |

### 4.2 Publicar com conflito

No modal de publicar (`agentes/[id]/_componentes/ModalPublicar.tsx`), quando a API devolve `REGRAS_EM_CONFLITO`:
- título e texto de abertura (parte 3, seção 1.7);
- um cartão por conflito: a explicação e os itens envolvidos, cada um com o nome do bloco ("Outras regras", "Sempre mencionar"...) e o texto;
- botões: "Voltar e ajustar" (fecha e leva à etapa "Regras") e "Publicar mesmo assim";
- "Publicar mesmo assim" reenvia a publicação com a confirmação e a `assinatura`;
- quem não pode publicar não vê o modal (como hoje);
- enquanto a checagem roda, o botão de publicar mostra que está conferindo as regras (parte 3, seção 1.8).

## 5. Motor e contrato

- **Instruções** (`prompt-compiler.ts`, `compilarPrompt`): hoje "Outras regras" entra como `blocoCliente('Regras adicionais do cliente:', …)` (l.538). Entram dois blocos novos, delimitados como dado do cliente, cada um com uma instrução fixa fora do bloco (parte 3, seções 1.9 e 1.10):
  - temas a evitar: não tratar o tema e transferir para o destino do catálogo, com despedida;
  - sempre mencionar: citar a informação quando o assunto for relacionado, sem repetir em toda resposta.
  - Lista vazia: o bloco e a instrução não entram.
- **Posição [PROPOSTA]:** junto de "Regras adicionais do cliente", na parte estável das instruções (comentário de l.39-44).
- **Transferência:** o motor não muda. O agente usa a ferramenta de transferência que já existe (`motor/motor/application/ferramentas.py`); o destino vem da configuração da ação (gateway), não do texto. Fora do horário da equipe vale a regra da despedida (HOR-6).
- **Formato das instruções:** muda o texto compilado. **[PROPOSTA]** Atualizar os retratos sem subir `VERSAO_FORMATO`, como no TOM-2 (respostas, seção 5.4, item 51).
- **Manifesto:** sem campo novo.
- **A checagem de conflito não vai ao motor:** roda só no painel, ao publicar.

**De outras tasks:** E1.1 (C1: transferência liberada e destino no catálogo), E1.4 (C3: pendência `TEMAS_SEM_TRANSFERENCIA`), E5 (formato `bloqueia`; modal de publicar e revisão final; resumo por etapa, C10), E4.8 e E4.9 (habilidade de transferência ligada), E6 (histórico por etapa mostra os itens; marca "publicada com conflito confirmado").

## 6. Testes a escrever

Unidade:
- `regras.temasEvitar` e `regras.informacoesMencionar`: listas válidas, 51 itens recusados, item acima do limite recusado, espaços das pontas removidos e item vazio descartado;
- `etapaDoCampo` manda os dois ids para a etapa `regras`;
- tema salvo sem transferência liberada: o rascunho salva (sem 400);
- pendência `TEMAS_SEM_TRANSFERENCIA` com temas cadastrados e transferência desligada, e que some ao religar (`respostas-padrao.spec.ts`, `agentes.integracao.spec.ts`);
- compilador: os dois blocos e as duas instruções fixas entram quando há itens e somem com a lista vazia; o texto do cliente entra delimitado;
- adaptador de demonstração: mesmo tema em "evitar" e em "mencionar" (ignorando acento e caixa) gera conflito; listas sem repetição não geram;
- assinatura: muda quando qualquer item checado muda.

Integração:
- publicar sem conflito funciona e não grava `agente.conflito_confirmado`;
- publicar com conflito e sem confirmação devolve 409 `REGRAS_EM_CONFLITO` e não cria versão;
- publicar com conflito e com a assinatura certa cria a versão e grava `agente.conflito_confirmado`, sem texto de regra no evento;
- assinatura velha (regras mudadas depois da tela) devolve 409 de novo;
- leitor não publica nem confirma;
- falha do verificador (simulada) segue a regra da seção 3.2;
- com `MODO_DEMONSTRACAO` ligado, nenhum adaptador real é criado (o mesmo cuidado do `EmbeddingFactoryImpl`, que "nunca toca em `ProvedoresApi`" na demonstração);
- os novos campos entram na versão e no hash.

Tela (Playwright, em `painel/web/e2e/`, com capturas no roteiro): estados da seção 4.1; bloco de temas sem transferência; modal de conflito com "Voltar e ajustar" e "Publicar mesmo assim"; conferindo as regras.

Aceite: os testes de aceite estão em `scripts/aceite`. A checagem real com IA só se confere com chave real, **manualmente**, fora do desenvolvimento.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje (linha conferida em 4f9eae9); **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `regras` 55; `CAMPOS_PERMISSAO` 68-94 | `respostas: { temasEvitar, informacoesMencionar }`; ids novos |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | `configVazia()` | listas vazias |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | `DEFINICAO_CAMPOS` 34-58 | dois `lista-texto` novos; contagem de folhas muda (`campos.spec.ts`) |
| (a) | `painel/api/scripts/lib/seed-dados.mjs` | `CAMPOS_PERMISSAO` | cópia da lista |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | `etapaDoCampo` 90-113; `validarPublicacao` 116 | etapa dos ids novos; pendência `TEMAS_SEM_TRANSFERENCIA` |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 529-538 | blocos e instruções novos |
| (a) | `painel/api/src/modulos/agentes/domain/services/estimativa-consumo.ts` | textos contados por id | contar os dois campos |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/publicar-agente.use-case.ts` | 63-89, 167-190 | checagem antes da transação; 409; evento de auditoria |
| (a) | `painel/api/src/modulos/agentes/presentation/schemas/agentes.schema.ts` | 38-45 | `conflitos.confirmar` e `conflitos.assinatura` |
| (c) | porta `VerificadorConflitos` e os dois adaptadores (demonstração e real) | | módulo `agentes` |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapaRegras.tsx` | 36-69 | blocos novos |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO`; `ETAPAS` 199 | rótulos; título e campos da etapa |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx` | | conflito e "publicar mesmo assim" |
| (a) | `docs/contratos/c2-lista-de-ids.md` | l.97-98 | tipo, parte e obrigatoriedade dos ids `respostas.*` (o dono do C2 atualiza) |

## 8. Perguntas abertas

1. ~~Os ids ficam `respostas.*` ou mudam para `regras.*`?~~ Respondida (item 69): `regras.temasEvitar` e `regras.informacoesMencionar`.
2. ~~A etapa mantém o id `regras`? Qual o nome final na tela?~~ Respondida (João, 21/12): id `regras`, nome "Regras".
3. "Itens curtos": vale o limite por item do perfil (padrão 300), ou um limite fixo menor para todos os agentes? Quantos itens por lista (hoje 50)?
4. "Transferência liberada" é a habilidade permitida no agente do catálogo, ou permitida **e** ligada pelo cliente? (E1.1)
5. Cada tema a evitar pode ter destino próprio, ou todos vão para o destino da transferência definido no catálogo? (E1.1, C1)
6. Se o cliente desligar a transferência com temas já cadastrados: pendência que bloqueia a publicação, ou os temas só deixam de valer?
7. Quais partes entram na checagem de conflito: só as quatro listas da etapa e as regras visíveis da Upp, ou também o objetivo, a saudação e o encerramento?
8. Checagem real: qual modelo, qual chave paga (a da empresa, como os embeddings, ou uma da Upp), qual o tempo máximo de espera? Quem escreve a instrução da checagem?
9. Se a IA falhar ou demorar demais, a publicação segue (com registro) ou para e pede para tentar de novo?
10. A tela mostra a explicação escrita pela IA ou um texto fixo da Upp com os itens destacados?
11. A equipe Upp, ao publicar por um cliente, também pode "publicar mesmo assim"?
12. O evento de auditoria sem o texto das regras (regra da base, `publicar-agente.use-case.ts:197`) atende ao "registrado na auditoria"?
13. A versão publicada guarda a marca "publicada com conflito confirmado" para o histórico mostrar?
14. Onde guardar o resultado da checagem para não pagar de novo pelas mesmas regras?
