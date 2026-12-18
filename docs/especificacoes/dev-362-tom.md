# DEV-362: Tom (E2.1 e E2.2)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api` e web em `painel/web`; linhas conferidas em 870dd44, depois do TOM-1 e da etapa 4). **A confirmar quando a base terminar** onde a base ainda puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 2; decisões do João nas seções 5.2 e 5.3). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seção 1, os 6 tons) e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md` (seção 1, sugestões de saudação e encerramento; seção 3, pergunta da troca de tom), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O cliente escolhe um de 6 estilos de tom e vê um exemplo de resposta que muda junto com o estilo. As sugestões (E2.2) saem de textos prontos por tom, sem IA.

| Decisão | Fonte |
|---|---|
| Valem os 6 estilos do antigo (profissional, próximo, formal, consultivo, técnico, descontraído) | Luciano, seção 2 |
| A Upp aprova os textos | Luciano, seção 2 |
| Sai o campo livre "Exemplo de resposta" (`tom.exemplo`); entra exemplo só de leitura, por tom | Plano E2.1 |
| Sugestões por textos prontos (sem custo, sem IA), só por tom na 1ª versão | Plano E2.2 (P16) |
| Lista de tons numa fonte só (hoje repetida em 3 lugares) | Plano E2.2 |
| Tom padrão `proximo` | Base, `config-padrao.ts:10` |
| As sugestões de saudação e encerramento guardam os marcadores `{{nome}}` e `{{empresa}}`, trocados a cada conversa (não na hora de sugerir) | João (respostas, seção 5.2) |
| Ao trocar o tom, a saudação e o encerramento **não editados** trocam sozinhos pela sugestão do novo tom; para o texto **editado**, o sistema pergunta antes | Time, P6; João (seção 5.2) |
| "Formato das respostas" e "Notas de tom" **saem da tela de tom** (P2) | João, 18/12 (respostas, seção 5.3) |
| `tom.formato` e `tom.notas` **deixam de existir** na configuração do agente, não só na tela (complemento da P2). Em `tom` fica só `preset` | João, 18/12 (seção 5.3, item 19) |
| O departamento **não é fixo no catálogo**: depende do nome da equipe que o cliente dá na plataforma | João, 18/12 (seção 5.3, item 22) |
| `tom.exemplo`, `tom.formato` ou `tom.notas` enviados à API: **400**, como o `csat` no SAU-1 (pergunta 2) | João, 18/12 (seção 5.4, item 50) |
| O prompt muda sem subir `VERSAO_FORMATO`: só os retratos de referência são atualizados (a v2 não tem agente publicado em produção) | João, 18/12 (seção 5.4, item 51) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**PENDENTE:** textos finais dos 6 tons (rascunho aguardando a Upp); separação por departamento (o departamento depende do nome da equipe que o cliente dá na plataforma; por qual campo esse nome chega ao painel: **a conferir** com a E1.1).

## 2. Modelo de dados

Sem tabela nova e sem migração. O tom já vive em `config.tom` (`ConfigAgente`).

- Mantém `tom.preset`. Saem `tom.exemplo`, `tom.formato` e `tom.notas` (os dois últimos pela P2: saem da tela e da configuração; João, 18/12). Hoje `tom` é `{ preset, formato, exemplo, notas }` (`config-agente.ts:28`) e passa a ser só `{ preset }`. Saem junto o tipo `FormatoResposta` (`config-agente.ts:7`), a lista `FORMATOS_RESPOSTA` (`campos.ts:28`) e a regra do hash que trata `formato` `automatico` como ausente (`hash.ts:88`).
- Lista única de tons (proposta): um módulo compartilhado com `{chave, rotulo, descricaoCurta, exemplo, instrucao}` por tom, lido pelo compilador, pela validação (`PRESETS_TOM`) e pela tela. Feito na API (TOM-1, b91b920): `painel/api/src/compartilhado/domain/tons.ts`, lido por `PRESETS_TOM` e pelo compilador; o `exemplo` fica `null` até a Upp aprovar os textos. O web ainda tem cópia própria (tabela da seção 7).
- Sem migração de dados (v2 do zero). Como `tom.exemplo`, `tom.formato` e `tom.notas` saem, o antigo `config` com esses campos não precisa ser lido.

## 3. API

Sem rota nova. Tom viaja no rascunho do agente (`PATCH /agents/:id/draft`, CLIENTE_GESTOR; leitura para os outros papéis do cliente).

- Validação de `tom.preset`: um dos 6 valores (enum, `perfis/domain/campos.ts:38`). Valor fora da lista: erro de validação do campo, como hoje.
- `tom.exemplo`, `tom.formato` ou `tom.notas` recebidos de um cliente de API antigo: **400**, campo desconhecido (pergunta 2, respondida: João, 18/12; respostas, seção 5.4, item 50). Feito no TOM-2.
- E2.2, serviço `sugerir(tom, departamento)` devolvendo `{exemplo, saudacao, encerramento}` (o plano previa também `nomeDoAgente`, `nomeFantasia` e `apresentacao`). Textos prontos **com os marcadores** `{{nome}}` e `{{empresa}}`, sem trocar: a troca é a cada conversa (`dev-364-saudacao-e-pesquisa.md`), por isso o serviço não precisa dos nomes. A apresentação faz parte da saudação (P5). Na 1ª versão o `departamento` entra e **não tem efeito**. O departamento não é fixo no catálogo: depende do nome da equipe que o cliente dá na plataforma (João, 18/12); por qual campo ele chega ao painel é **a conferir** com a E1.1. Exposição: função de domínio, sem rota, ou `GET /agents/:id/sugestoes?tom=` (pergunta 3). Papéis: quem edita o agente.
- Os textos de saudação e encerramento entram em `dev-364-saudacao-e-pesquisa.md`.

## 4. Telas

Etapa "Tom" do editor (`main`: `EtapaTom`, `EtapasTexto.tsx:96-123`).

| Estado | O que mostra |
|---|---|
| Vazio | `proximo` pré-selecionado (padrão), exemplo de leitura desse tom |
| Rascunho | tom escolhido, exemplo muda ao trocar o tom, marca de "não publicado". Ao trocar o tom, a saudação e o encerramento não editados trocam sozinhos; se algum foi editado, aparece a pergunta só para ele (rascunho parte 2, seção 3: só saudação, só encerramento ou os dois) |
| Publicado | igual, sem marca |
| Bloqueado | `BloqueadoPelaUpp` / `ValorLeitura` (papéis sem edição ou campo travado pela Upp), como na `main` (`EtapasTexto.tsx:102-103`) |

Campos: 6 cartões (`CartaoRadio`) com rótulo e descrição curta; exemplo de resposta só de leitura, com a pergunta de exemplo "Oi, vocês podem me ajudar com uma dúvida?". Textos de cada tom: rascunho, seção 1 (rótulo, descrição curta, exemplo, instrução ao agente). **Nenhum texto é copiado aqui**: estão no rascunho e dependem da aprovação da Upp.

Sai da tela: o campo "Exemplo de resposta" (l.119), "Notas de tom" (l.120) e "Formato das respostas" (`FormatoRespostas`, l.68-94; usado na etapa em l.118). As duas últimas saem pela P2 (João, 18/12), também da configuração.

Área da Upp, tela de perfis (`(upp)/upp/perfis/_componentes/AbaPadroes.tsx`): sai o padrão de `tom.formato` (l.37). A lista de tons dessa tela (l.29-36) é mais uma cópia no web.

## 5. Motor e contrato

- Instruções (base, `prompt-compiler.ts`): a instrução de cada tom já vem da lista única (`tomOuPadrao`, l.516; feito no TOM-1). O texto de cada tom é a "Instrução para o agente" do rascunho (seção 1). Hoje já está igual aos textos `[CÓPIA DO ANTIGO]`; a Upp pode trocar.
- Saem das instruções: o bloco "Exemplo de resposta do cliente" (l.529; seção em l.578), junto com `tom.exemplo`; a seção "Formato das respostas" (`FORMATO`, l.125-129; uso em l.517 e l.572) e a seção "Notas de tom" (l.530; no bloco TOM, l.582), pela P2 (João, 18/12). No bloco TOM fica só o tom de voz.
- `estimativa-consumo.ts:101-102` conta `tom.exemplo` e `tom.notas` no consumo: saem os dois.
- O texto compilado muda. Decidido (João, 18/12; respostas, seção 5.4, item 51): **atualizar os retratos** de `formato-referencia.spec.ts` (e o `contrato/manifesto-exemplo.json`, saída exata do compilador), sem subir `VERSAO_FORMATO`. Feito no TOM-2.
- O manifesto e o motor **não mudam**: o tom é só texto nas instruções.

**De outras tasks:** E1 (tom por departamento: o departamento vem do nome da equipe que o cliente dá na plataforma, não do catálogo; João, 18/12), E4 (saudação e encerramento sugeridos pelo tom, `dev-364-saudacao-e-pesquisa.md`), E5 (resumo do tom na revisão, C10). Contratos: C2 (ids `tom.preset`...), C10 (`resumo`).

## 6. Testes a escrever

Unidade: a configuração não tem mais `tom.formato` nem `tom.notas` (nem nas três cópias da lista de ids); o compilador não monta "Formato das respostas" nem "Notas de tom"; a estimativa não conta `tom.notas`; lista única tem exatamente 6 tons; todo tom tem rótulo, descrição, exemplo e instrução; `PRESETS_TOM` e o compilador usam a mesma lista; compilador com cada tom gera a instrução esperada; tom desconhecido cai em `proximo`; `sugerir` devolve os textos com `{{nome}}` e `{{empresa}}` intactos e ignora o departamento; troca de tom: texto igual à sugestão do tom anterior é trocado sem perguntar, texto editado só com a resposta do cliente.
Integração: salvar `tom.preset` válido e inválido; enviar `tom.exemplo`, `tom.formato` ou `tom.notas` segue a resposta da pergunta 2; publicar guarda o tom na versão e no hash. Aceite: o teste que grava `tom.formato` (`scripts/aceite/agentes.test.mjs:131-140`) muda.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): estados vazio, rascunho, publicado, leitura; exemplo muda ao trocar o tom; campo livre, "Formato das respostas" e "Notas de tom" ausentes; troca de tom com nenhum, um e os dois textos de identidade editados; perfis da Área da Upp sem o padrão de formato.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API e web na `main` 870dd44, depois do TOM-1 e da etapa 4); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | `FORMATO` 125-129; uso 516-517, 529-530, 572, 578, 582 | lista única (feito no TOM-1); saem exemplo, formato e notas |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | `FORMATOS_RESPOSTA` 28, `PRESETS_TOM` 31, campos 38-41 | lista única (feito no TOM-1); saem `tom.exemplo`, `tom.formato` e `tom.notas` |
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `FormatoResposta` 7, `tom` 28, `CAMPOS_PERMISSAO` 71-74, `CAMPOS_COM_LIMITE` 100-101 | saem os três campos |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | 10 | `tom` só com `preset` |
| (a) | `painel/api/src/modulos/agentes/domain/hash.ts` | 88 | sai a regra de `formato` `automatico` |
| (a) | `painel/api/src/modulos/agentes/domain/services/estimativa-consumo.ts` | 101-102 | saem `tom.exemplo` e `tom.notas` |
| (a) | `painel/api/scripts/lib/seed-dados.mjs` | `CAMPOS_PERMISSAO` 132; agentes de exemplo 166 e 195; limites 183 e 214; permissões 206 | saem os três campos |
| (a) | testes que usam os campos | `perfis/tests/` (`campos.spec.ts`, contagem fixa de 24 e 23 folhas nas l.24 e l.32; `politica-campos.spec.ts`, `definicao-perfil.spec.ts`, `fixtures.ts`, `perfis.integracao.spec.ts`); `agentes/tests/` (`dominio.spec.ts`, `prompt-compiler.spec.ts`, `agentes.integracao.spec.ts`, `fixtures.ts`, `referencia/entradas.ts` e os retratos); `scripts/aceite/agentes.test.mjs:131-140`; `scripts/aceite/perfis-provedores.test.mjs:230` e l.339 | atualizar |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | `ROTULO_CAMPO` 6-32 (formato 10, exemplo 11, notas 12), `LIMITE_PADRAO` 35, `ETAPAS` tom 196, `ROTULO_FORMATO` 268, `descreverValor` 331, `TONS` 283, `ROTULO_TOM` 284-291, `DESCRICAO_TOM` 292-299 | lista única; saem os três campos |
| (a) | `painel/web/src/app/(app)/agentes/conteudo.tsx` | `ROTULO_TOM` próprio 21-28 (outros textos: "Tom profissional e acolhedor"...) | lista única |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | `FormatoRespostas` 68-94 (uso l.118), `EtapaTom` 96-123 (campo livre l.119, notas l.120) | tela de tom com exemplo só de leitura e pergunta da troca de tom; saem formato e notas (P2) |
| (a) | `painel/web/src/app/(upp)/upp/perfis/_componentes/AbaPadroes.tsx` | `tom.preset` 29-36 (cópia dos tons), `tom.formato` 37 | lista única; sai o padrão de formato |
| (a) | `painel/web/src/app/_api/perfis.ts` | rótulos 86-88 | saem `tom.formato`, `tom.exemplo` e `tom.notas` |
| (a) | `painel/api/src/compartilhado/domain/tons.ts` | lista única (TOM-1, b91b920) | o web passa a usar a mesma lista (local da cópia no web **a conferir**) |
| (c) | serviço de sugestões `sugerir(...)` (E2.2) | | |

## 8. Perguntas abertas

1. ~~P2: "Formato das respostas" e "Notas de tom" ficam?~~ Respondida (João, 18/12; respostas, seção 5.3, itens 11 e 19): saem da tela de tom e da configuração do agente.
2. ~~`tom.exemplo`, `tom.formato` ou `tom.notas` enviados por cliente antigo: erro ou ignorar?~~ Respondida (João, 18/12; respostas, seção 5.4, item 50): 400, como o `csat` no SAU-1.
3. ~~Sugestões: só função interna ou rota?~~ Decidida no TOM-4 (18/12): sem rota nova. `catalogoTons()` (`sugestoes-tom.ts`) vai na leitura do agente e no modelo de perfil, com rótulo, descrição, exemplo e sugestões de cada tom; a regra da troca é aplicada na tela sobre essas sugestões (a mesma de `trocarTom`).
4. Textos dos 6 tons, exemplos e sugestões: aprovação da Upp.
5. Tom por departamento: o departamento não é fixo no catálogo e depende do nome da equipe que o cliente dá na plataforma (João, 18/12; seção 5.3, item 22). Por qual campo esse nome chega ao painel: a conferir com a E1.1.
