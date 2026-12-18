# DEV-366: Histórico de versões (agentes e empresa)

> Especificação. Só documentação. Ponto de partida: a API da base na `main` (linhas conferidas em c567a5a; o motor também já está na base, e esta especificação não muda nada nele, seção 5). As linhas do web são da `main` depois da etapa 4 (conferidas em 870dd44).
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seções 4 e 5.1, "impacto E6"; seção 5.3, decisões do João de 18/12). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seção 8), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O cliente vê o que mudou entre versões, por parte (tom, horários, ...), e volta a uma versão anterior como **rascunho**. A empresa tem histórico próprio, separado do do agente.

| Decisão | Fonte |
|---|---|
| Publicar o agente **sem** exigir teste, com aviso recomendando testar | Luciano, seção 4 (P14) |
| Restaurar versão gera rascunho; nada vai ao ar sem publicar | Base, `restaurar-versao.use-case.ts:24-27` (mantido) |
| Histórico da empresa separado do histórico do agente | Time, seção 5.1 |
| Restaurar versão da empresa: CLIENTE_GESTOR e Upp (MASTER, UPP), igual à edição | Time (quem edita, publica); revisão das especificações |
| Voltar a uma versão da empresa gera **rascunho** da empresa; o cliente publica depois | Luciano, 4ª rodada, resposta 6 (respostas, seção 5.2) |
| O horário entra na versão do agente (muda o hash) | Time, seção 1 |
| Diferenças mostradas por parte do agente | Plano E6.2, contratos C2 e C10 |
| O histórico mostra as **versões publicadas** (autor, data, nota e o que mudou por parte); o rascunho atual aparece no topo como "não publicado"; os salvamentos um a um não aparecem (P13, aprovada) | João, 18/12 (respostas, seção 5.3) |
| **Sem paginação** na lista de versões | João, 18/12 (seção 5.3) |
| O histórico da empresa **segue o mesmo formato do histórico do agente** (decisão 8) | João, 18/12 (seção 5.3) |
| A v2 tem "Duplicar" no menu do agente (na `main`: `(app)/agentes/conteudo.tsx:54`), então a frase sobre guardar o rascunho com "Duplicar" **volta** na confirmação de restaurar (rascunho parte 2, seção 7.1) | João, 18/12 (seção 5.3) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**Já na `main` (EMP-2 e EMP-3, commits ea12cb7 e 34e0f8e; `docs/dados-empresa-emp2-emp3.md`):** as tabelas de versões da empresa, a lista de versões (sem o conteúdo de cada uma e sem paginação) e o restaurar (gera rascunho; auditoria `empresa.versao_restaurada`). Ficam para esta task ver o conteúdo de uma versão da empresa e comparar versões (`/versions/:n` e `/versions/compare`), por decisão do João (18/12; respostas, seção 5.3, item 27).

**PENDENTE:** o agrupamento final das partes (decisão 8; vale para o agente e para a empresa); a parte "base de conhecimento" depende da E3 (C5).

## 2. Modelo de dados

Agente: **nenhuma tabela nova**. Na base já existem `AgentVersion` (`schema.prisma:225-248`: numero, config, promptCompilado, execucao, hash, nota, origem, origemVersaoId, autor) e `DraftRevision` (l.251). Muda só o conteúdo de `config` (campos novos das outras specs).

A restauração já é rastreável: `Agent.rascunhoOrigemVersaoId` (`schema.prisma:194`) e `AgentVersion.origemVersaoId`. `origem` hoje só recebe `'PUBLICACAO'` (`publicar-agente.use-case.ts:161`). Mostrar "restaurada da versão N" usa esses campos, sem coluna nova.

Empresa: `EmpresaRascunho` e `EmpresaVersao`, definidas em `dev-364-dados-empresa.md` (próxima migração). Não repetir aqui.

## 3. API

Agente (rotas da base, `agentes.controller.ts`; linhas conferidas na `main` c567a5a):

| Rota | Papéis | Mudança |
|---|---|---|
| `GET /agents/:id/versions` (l.163) | quem lê o agente | sem mudança; continua sem paginação (João, 18/12) |
| `GET /agents/:id/versions/compare` (l.169) | idem | resposta agrupada por parte |
| `GET /agents/:id/versions/:n` (l.174) | idem | sem mudança |
| `POST /agents/:id/versions/:n/restore` (l.179-181) | CLIENTE_GESTOR (`ESCRITA`) | mantém a confirmação; não volta a exigir teste |
| `POST /agents/:id/publish` (l.156-158) | CLIENTE_GESTOR | não exige teste (já é assim: `testada` só indicador, `publicar-agente.use-case.ts:92`) |

Formato proposto da comparação (contrato C10, `resumo(parte, config)`):

```
[ { parte, rotulo, mudancas: [ { campo, rotulo, de, para, resumo } ] } ]
```

`campo` usa o id do contrato C2. `compararConfigs` (`comparar-configs.ts:23-49`) continua campo a campo sobre `CAMPOS_PERMISSAO` e ganha o agrupamento. Campo oculto ao papel não aparece (como hoje). Chamada em `consultar-versoes.use-case.ts:72-74`.

Empresa (mesmo molde; rotas em `dev-364-dados-empresa.md`):

| Rota | Papéis |
|---|---|
| listar, comparar, ver versão | CLIENTE_GESTOR, CLIENTE_LEITOR; MASTER e UPP por `/tenants/:id/...` |
| restaurar | CLIENTE_GESTOR; MASTER e UPP por `/tenants/:id/...` |

Erros (da base): `VERSAO_NAO_ENCONTRADA` (404, `consultar-versoes.use-case.ts:56`); `CONFIRMACAO_NECESSARIA` (409, `ErroConflito`, `restaurar-versao.use-case.ts:62`). Auditoria `empresa.versao_restaurada` (nome proposto).
Validações: `a` e `b` inteiros positivos e diferentes; a versão tem de ser do mesmo agente ou empresa (RLS).

## 4. Telas

Agente, na `main`: `agentes/[id]/versoes/conteudo.tsx` (`VerVersao` l.36, `ModalComparar` l.67, `ConteudoVersoes` l.92, restaurar com confirmação l.103 e l.132-142) e `_componentes/ModalPublicar.tsx:78`. A confirmação de restaurar volta a ter a frase sobre guardar o rascunho com "Duplicar" (rascunho parte 2, seção 7.1; João, 18/12).

| Estado | O que mostra |
|---|---|
| Vazio | "ainda não há versões publicadas" (texto **PENDENTE**) |
| Rascunho | "rascunho atual" com "alterações não publicadas" (`diferencasLocais`, `_editor/vocabulario.ts:367`) |
| Publicado | lista de versões, a vigente marcada; nota, autor, data |
| Bloqueado | CLIENTE_LEITOR: lista e compara, sem Restaurar |

Comparação por parte, cada mudança com rótulo (`ROTULO_CAMPO`, `vocabulario.ts:6`) e valor legível (`descreverValor`, l.327). Ao publicar, o modal mostra o aviso recomendando testar (rascunho, seção 8), sem bloquear.

Empresa: lista de versões dentro da tela "Sobre a empresa", no mesmo formato do histórico do agente (decisão 8; João, 18/12), sem paginação; mesmos estados. Restaurar aparece para CLIENTE_GESTOR e para a Upp. CNPJ nunca em log.

## 5. Motor e contrato

Nenhuma mudança no motor. O histórico lê `AgentVersion.config` e `promptCompilado`, que já existem. v2 é do zero: não há versões antigas a ler, mesmo se `versao_contrato` subir (`dev-364-horarios.md`). O motor não lê o histórico; nenhuma mudança.

**De outras tasks:** E5 (aviso de "não testada" e pendências por parte, C3), E3 (parte "base"), E1 (partes por departamento). Contratos: C2, C3, C10.

## 6. Testes a escrever

Unidade: `compararConfigs` agrupa por parte; campo oculto ao papel não aparece; `conhecimento.bases` compara só base e revisão; `memoria.modo` ausente = `sessao` (regras de hoje, l.30-44); `resumo` por parte.
Integração: publicar sem testar funciona; restaurar gera rascunho, não publica e não mexe na versão vigente; restaurar sem confirmar com rascunho alterado devolve 409; leitor lista e compara, não restaura; gestor e Upp restauram a empresa, leitor não; restaurar a empresa muda só o rascunho dela e não publica; histórico da empresa não se mistura com o do agente; RLS.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): vazio, rascunho, publicado, leitor; aviso de teste ao publicar; confirmar ao restaurar, com a frase do "Duplicar"; lista sem paginação.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API na base `main` c567a5a; web na `main` 870dd44, depois da etapa 4); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/src/modulos/agentes/domain/services/comparar-configs.ts` | 23-49 | agrupar por parte |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/consultar-versoes.use-case.ts` | 7, 56, 72-74 | resposta por parte |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/restaurar-versao.use-case.ts` | 26 (comentário "O teste volta a ser exigido"), 62, 97 (`testeHash: null`) | corrigir o comentário; zerar `testeHash` só tira o indicador de "testada" |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/publicar-agente.use-case.ts` | 88, 92, 161 | sem mudança de regra; conferir |
| (a) | `painel/api/src/modulos/agentes/domain/services/config-versao.ts` | `congelarConfig` 55, `descongelarConfig` 70 | campos novos na versão |
| (a) | `painel/api/src/modulos/agentes/domain/hash.ts` | `jsonCanonico` 5, `configParaHash` 33 | nada, se os campos novos entram no JSON canônico (a conferir) |
| (a) | `painel/api/src/modulos/agentes/presentation/controllers/agentes.controller.ts` | 163-189 | só se a resposta mudar de forma |
| (a) | `painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx` | 36, 67, 92, 103, 132-142 | tela por parte; frase do "Duplicar" na confirmação |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx` | 78 | aviso de teste |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 6, 327, 367 | rótulos e `descreverValor` |
| (c) | rotas e use-cases de versões da empresa (módulo `empresas/`) | | histórico da empresa |
| (c) | lista de versões na tela "Sobre a empresa" | | |

## 8. Perguntas abertas

1. Agrupamento final das partes (decisão 8).
2. A restauração do agente traz também a base de conhecimento? Hoje há `camposInternosNaoRestaurados` (`restaurar-versao.use-case.ts:20`); revisar com a E3.
3. Textos do estado vazio e do aviso de restauração: sem texto aprovado.
4. ~~Paginação da lista de versões? Hoje lista todas.~~ Respondida (João, 18/12; respostas, seção 5.3): sem paginação.
