# DEV-362: Tom (E2.1 e E2.2)

> Especificação. Só documentação. Base: sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida; **a confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 2). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seção 1, os 6 tons), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O cliente escolhe um de 6 estilos de tom e vê um exemplo de resposta que muda junto com o estilo. As sugestões (E2.2) saem de textos prontos por tom, sem IA.

| Decisão | Fonte |
|---|---|
| Valem os 6 estilos do antigo (profissional, próximo, formal, consultivo, técnico, descontraído) | Luciano, seção 2 |
| A Upp aprova os textos | Luciano, seção 2 |
| Sai o campo livre "Exemplo de resposta" (`tom.exemplo`); entra exemplo só de leitura, por tom | Plano E2.1 |
| Sugestões por textos prontos (sem custo, sem IA), só por tom na 1ª versão | Plano E2.2 (P16) |
| Lista de tons numa fonte só (hoje repetida em 3 lugares) | Plano E2.2 |
| Tom padrão `proximo` | Antigo, `config-padrao.ts:11` (a confirmar) |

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
- E2.2, serviço `sugerir(tom, departamento, nomeDoAgente, nomeFantasia)` devolvendo `{exemplo, saudacao, encerramento, apresentacao}` (proposta do plano). Textos prontos com marcadores `{{nome}}` e `{{empresa}}`. Na 1ª versão o `departamento` entra e **não tem efeito**. Exposição: função de domínio, sem rota, ou `GET /agents/:id/sugestoes?tom=` (pergunta 3). Papéis: quem edita o agente.
- Os textos de saudação e encerramento entram em `dev-364-saudacao-e-pesquisa.md`.

## 4. Telas

Etapa "Tom" do editor (`EtapaTom`, `EtapasTexto.tsx:96-124`).

| Estado | O que mostra |
|---|---|
| Vazio | `proximo` pré-selecionado (padrão), exemplo de leitura desse tom |
| Rascunho | tom escolhido, exemplo muda ao trocar o tom, marca de "não publicado" |
| Publicado | igual, sem marca |
| Bloqueado | `BloqueadoPelaUpp` / `ValorLeitura` (papéis sem edição ou campo travado pela Upp), como no antigo |

Campos: 6 cartões (`CartaoRadio`) com rótulo e descrição curta; exemplo de resposta só de leitura, com a pergunta de exemplo "Oi, vocês podem me ajudar com uma dúvida?". Textos de cada tom: rascunho, seção 1 (rótulo, descrição curta, exemplo, instrução ao agente). **Nenhum texto é copiado aqui**: estão no rascunho e dependem da aprovação da Upp.

Sai da tela: o campo "Exemplo de resposta" (l.119). "Notas de tom" (l.120) e "Formato das respostas" (`FormatoRespostas`, l.68): **PENDENTE** (P2).

## 5. Motor e contrato

- Instruções (`prompt-compiler.ts:123-130`, `TOM`; uso em :524): passam a ler a lista única; o texto de cada tom é a "Instrução para o agente" do rascunho (seção 1). Hoje já está igual aos textos `[CÓPIA DO ANTIGO]`; a Upp pode trocar.
- Bloco "Exemplo de resposta do cliente" (:537) sai junto com `tom.exemplo`. Bloco de notas (:538): depende da P2.
- `estimativa-consumo.ts:101-102` conta `tom.exemplo` e `tom.notas` no consumo: tirar `tom.exemplo`.
- O manifesto e o motor **não mudam**: o tom é só texto nas instruções.

**De outras tasks:** E1 (tom por departamento, só quando a E1.1 existir), E4 (saudação e encerramento sugeridos pelo tom, `dev-364-saudacao-e-pesquisa.md`), E5 (resumo do tom na revisão, C10). Contratos: C2 (ids `tom.preset`...), C10 (`resumo`).

## 6. Testes a escrever

Unidade: lista única tem exatamente 6 tons; todo tom tem rótulo, descrição, exemplo e instrução; `PRESETS_TOM` e o compilador usam a mesma lista; compilador com cada tom gera a instrução esperada; tom desconhecido cai em `proximo`; `sugerir` troca `{{nome}}` e `{{empresa}}` e ignora o departamento.
Integração: salvar `tom.preset` válido e inválido; publicar guarda o tom na versão e no hash.
Tela (sem framework no web; roteiro manual): estados vazio, rascunho, publicado, leitura; exemplo muda ao trocar o tom; campo livre ausente.

## 7. Arquivos do antigo que serão alterados

| Arquivo | Linhas | Mudança |
|---|---|---|
| `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 6-10, 283-299 (`TONS`, `ROTULO_TOM`, `DESCRICAO_TOM`) | lista única |
| `painel/web/src/app/(app)/agentes/[id]/_editor/EtapasTexto.tsx` | 68, 96-124 | tela de tom |
| `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 123-130, 524-538 | lista única, sai exemplo |
| `painel/api/src/modulos/perfis/domain/campos.ts` | 29, 36-39 | `PRESETS_TOM`, campos |
| `painel/api/src/modulos/agentes/domain/config-agente.ts` | 81-84, 110-111 | sai `tom.exemplo` |
| `painel/api/src/modulos/agentes/domain/config-padrao.ts` | 11 | tom padrão |
| `painel/api/src/modulos/agentes/domain/services/estimativa-consumo.ts` | 101-102 | sai `tom.exemplo` |
| `painel/api/scripts/lib/seed-dados.mjs` | arquivo | tom padrão (E2) |
| módulo novo de sugestões | novo | `sugerir(...)` (E2.2) |

## 8. Perguntas abertas

1. P2: "Formato das respostas" e "Notas de tom" ficam? O formato se sobrepõe à escolha curta/longa da E5.4.
2. `tom.exemplo` enviado por cliente antigo: erro ou ignorar?
3. Sugestões: só função interna ou rota?
4. Textos dos 6 tons, exemplos e sugestões: aprovação da Upp.
5. Tom por departamento: depende da E1.1.
