# DEV-362: Tom (E2.1 e E2.2)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api`, linhas conferidas em c567a5a) e, para o web, o antigo limpo (`$HOME\uppia-antigo`, f25a563, somente leitura), porque o web ainda não está na base. **A confirmar quando a base terminar** onde a base ainda puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 2; decisões do João na seção 5.2). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seção 1, os 6 tons) e `docs/rascunhos/textos-para-aprovacao-upp-parte-2.md` (seção 1, sugestões de saudação e encerramento; seção 3, pergunta da troca de tom), **RASCUNHO PARA APROVAÇÃO DA UPP**.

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

**PENDENTE:** P2 (o que fazer com "Formato das respostas" e "Notas de tom"; Luciano não respondeu); textos finais dos 6 tons (rascunho aguardando a Upp); separação por departamento (depende da E1.1, decisão 1).

## 2. Modelo de dados

Sem tabela nova e sem migração. O tom já vive em `config.tom` (`ConfigAgente`).

- Mantém `tom.preset`. Sai `tom.exemplo`. `tom.formato` e `tom.notas`: **PENDENTE** (P2); enquanto não decidido, ficam como estão no antigo.
- Lista única de tons (proposta): um módulo compartilhado com `{chave, rotulo, descricaoCurta, exemplo, instrucao}` por tom, lido pelo compilador, pela validação (`PRESETS_TOM`) e pela tela. Local: **a confirmar quando a base terminar**, pois a divisão api/web da base pode oferecer um pacote comum.
- Sem migração de dados (v2 do zero). Como `tom.exemplo` sai, o antigo `config` com esse campo não precisa ser lido.

## 3. API

Sem rota nova. Tom viaja no rascunho do agente (`PATCH /agents/:id/draft`, CLIENTE_GESTOR; leitura para os outros papéis do cliente).

- Validação de `tom.preset`: um dos 6 valores (enum, `perfis/domain/campos.ts:36`). Valor fora da lista: erro de validação do campo, como hoje.
- `tom.exemplo` recebido de um cliente de API antigo: rejeitar ou ignorar? (pergunta 2).
- E2.2, serviço `sugerir(tom, departamento)` devolvendo `{exemplo, saudacao, encerramento}` (o plano previa também `nomeDoAgente`, `nomeFantasia` e `apresentacao`). Textos prontos **com os marcadores** `{{nome}}` e `{{empresa}}`, sem trocar: a troca é a cada conversa (`dev-364-saudacao-e-pesquisa.md`), por isso o serviço não precisa dos nomes. A apresentação faz parte da saudação (P5). Na 1ª versão o `departamento` entra e **não tem efeito**. Exposição: função de domínio, sem rota, ou `GET /agents/:id/sugestoes?tom=` (pergunta 3). Papéis: quem edita o agente.
- Os textos de saudação e encerramento entram em `dev-364-saudacao-e-pesquisa.md`.

## 4. Telas

Etapa "Tom" do editor (antigo: `EtapaTom`, `EtapasTexto.tsx:96-123`).

| Estado | O que mostra |
|---|---|
| Vazio | `proximo` pré-selecionado (padrão), exemplo de leitura desse tom |
| Rascunho | tom escolhido, exemplo muda ao trocar o tom, marca de "não publicado". Ao trocar o tom, a saudação e o encerramento não editados trocam sozinhos; se algum foi editado, aparece a pergunta só para ele (rascunho parte 2, seção 3: só saudação, só encerramento ou os dois) |
| Publicado | igual, sem marca |
| Bloqueado | `BloqueadoPelaUpp` / `ValorLeitura` (papéis sem edição ou campo travado pela Upp), como no antigo |

Campos: 6 cartões (`CartaoRadio`) com rótulo e descrição curta; exemplo de resposta só de leitura, com a pergunta de exemplo "Oi, vocês podem me ajudar com uma dúvida?". Textos de cada tom: rascunho, seção 1 (rótulo, descrição curta, exemplo, instrução ao agente). **Nenhum texto é copiado aqui**: estão no rascunho e dependem da aprovação da Upp.

Sai da tela: o campo "Exemplo de resposta" (l.119). "Notas de tom" (l.120) e "Formato das respostas" (`FormatoRespostas`, l.68): **PENDENTE** (P2).

## 5. Motor e contrato

- Instruções (base: `prompt-compiler.ts:121-128`, `TOM`; uso em l.511): passam a ler a lista única; o texto de cada tom é a "Instrução para o agente" do rascunho (seção 1). Hoje já está igual aos textos `[CÓPIA DO ANTIGO]`; a Upp pode trocar.
- Bloco "Exemplo de resposta do cliente" (l.524) sai junto com `tom.exemplo`. Bloco de notas (l.525, entra no bloco TOM em l.577): depende da P2.
- `estimativa-consumo.ts:101-102` conta `tom.exemplo` e `tom.notas` no consumo: tirar `tom.exemplo`.
- O manifesto e o motor **não mudam**: o tom é só texto nas instruções.

**De outras tasks:** E1 (tom por departamento, só quando a E1.1 existir), E4 (saudação e encerramento sugeridos pelo tom, `dev-364-saudacao-e-pesquisa.md`), E5 (resumo do tom na revisão, C10). Contratos: C2 (ids `tom.preset`...), C10 (`resumo`).

## 6. Testes a escrever

Unidade: lista única tem exatamente 6 tons; todo tom tem rótulo, descrição, exemplo e instrução; `PRESETS_TOM` e o compilador usam a mesma lista; compilador com cada tom gera a instrução esperada; tom desconhecido cai em `proximo`; `sugerir` devolve os textos com `{{nome}}` e `{{empresa}}` intactos e ignora o departamento; troca de tom: texto igual à sugestão do tom anterior é trocado sem perguntar, texto editado só com a resposta do cliente.
Integração: salvar `tom.preset` válido e inválido; publicar guarda o tom na versão e no hash.
Tela (sem framework no web; roteiro manual): estados vazio, rascunho, publicado, leitura; exemplo muda ao trocar o tom; campo livre ausente; troca de tom com nenhum, um e os dois textos de identidade editados.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API na base `main` c567a5a; web no antigo f25a563, ainda fora da base); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | `TOM` 121-128, `FORMATO` 131-134, uso 511-512, 524-525, 577 | lista única; sai o exemplo |
| (a) | `painel/api/src/modulos/perfis/domain/campos.ts` | `PRESETS_TOM` 29, campos 36-39 | lista única; sai `tom.exemplo` |
| (a) | `painel/api/src/modulos/agentes/domain/config-agente.ts` | `CAMPOS_PERMISSAO` 71-74, `CAMPOS_COM_LIMITE` 100-101 | sai `tom.exemplo` |
| (a) | `painel/api/src/modulos/agentes/domain/config-padrao.ts` | 10 | sai `exemplo` do padrão |
| (a) | `painel/api/src/modulos/agentes/domain/services/estimativa-consumo.ts` | 101-102 | sai `tom.exemplo` |
| (a) | `painel/api/scripts/lib/seed-dados.mjs` | 166 (agente de exemplo com `tom.exemplo` preenchido) | sai o campo |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` (antigo) | `ROTULO_CAMPO` 6-10, `TONS` 283, `ROTULO_TOM` 284-291, `DESCRICAO_TOM` 292-299 | lista única |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` (antigo) | `FormatoRespostas` 68, `EtapaTom` 96-123 (campo livre l.119, notas l.120) | tela de tom com exemplo só de leitura e pergunta da troca de tom |
| (c) | módulo da lista única de tons (local **a conferir**: pacote comum ou um lado só) | | |
| (c) | serviço de sugestões `sugerir(...)` (E2.2) | | |

## 8. Perguntas abertas

1. P2: "Formato das respostas" e "Notas de tom" ficam? O formato se sobrepõe à escolha curta/longa da E5.4.
2. `tom.exemplo` enviado por cliente antigo: erro ou ignorar?
3. Sugestões: só função interna ou rota?
4. Textos dos 6 tons, exemplos e sugestões: aprovação da Upp.
5. Tom por departamento: depende da E1.1.
