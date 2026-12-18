# DEV-366: Histórico de versões (agentes e empresa)

> Especificação. Só documentação. Base: sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida; **a confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seções 4 e 5.1, "impacto E6"). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seção 8), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

O cliente vê o que mudou entre versões, por parte (tom, horários, ...), e volta a uma versão anterior como **rascunho**. A empresa tem histórico próprio, separado do agente.

| Decisão | Fonte |
|---|---|
| Publicar agente **sem** exigir teste, com aviso recomendando testar | Luciano, seção 4 (P14) |
| Restaurar versão gera rascunho; nada vai ao ar sem publicar | Antigo (`restaurar-versao.use-case.ts`), mantido |
| Histórico da empresa é separado do histórico do agente | Time, seção 5.1 |
| Voltar a uma versão da empresa gera rascunho da empresa | Proposta, coerente com o agente (confirmar, pergunta 3) |
| O horário entra na versão do agente (muda o hash) | Time, seção 1 |
| Diferenças mostradas por parte do agente | Plano E6.2, contratos C2 e C10 |

**PENDENTE:** o agrupamento final das partes (decisão 8); a parte "base de conhecimento" depende da E3 (C5).

## 2. Modelo de dados

Agente: **nenhuma tabela nova**. `AgentVersion` (numero, config, prompt_compilado, execucao, hash, nota, origem, autor) e `DraftRevision` já servem. O que muda é o conteúdo de `config` (campos novos: `horarios`, tom, saudação, etc., ver as outras specs).

Empresa: tabelas `EmpresaRascunho` e `EmpresaVersao`, definidas em `dev-364-dados-empresa.md` (próxima migração, `docs/migracoes.md`). Não repetir aqui.

Proposta de campo novo, **opcional**: `AgentVersion.origem` já existe; usar valores `publicacao` e `restauracao` para mostrar "restaurada da versão N" (**a confirmar**, ver o antigo `config-versao.ts`).

## 3. API

Agente (rotas do antigo, sem mudar nome; **a confirmar quando a base terminar**):

| Rota | Papéis | Mudança |
|---|---|---|
| `GET /agents/:id/versions` | quem lê o agente | lista, sem mudar |
| `GET /agents/:id/versions/:n` | idem | sem mudar |
| `GET /agents/:id/versions/compare?a=&b=` | idem | resposta passa a vir agrupada por parte |
| `POST /agents/:id/versions/:n/restore` | CLIENTE_GESTOR | exige `confirmar` (`CONFIRMACAO_NECESSARIA`); deixa de zerar a exigência de teste |
| `POST /agents/:id/publish` | CLIENTE_GESTOR | não exige teste; devolve `testada` só como indicador |

Formato proposto da comparação (contrato C10, `resumo(parte, config)`):

```
[ { parte, rotulo, mudancas: [ { campo, rotulo, de, para, resumo } ] } ]
```

`campo` usa o id do contrato C2 (`partes.ts`). `resumo` é uma frase curta por mudança. A função `compararConfigs` (`domain/services/comparar-configs.ts:23-48`) continua campo a campo sobre `CAMPOS_PERMISSAO` e ganha o agrupamento por parte. Campos ocultos ao papel não aparecem (como hoje).

Empresa (mesmo molde, ver `dev-364-dados-empresa.md`): `GET /tenants/atual/empresa/versions`, `/versions/compare`, `/versions/:n`, `POST /versions/:n/restore`. Leitura: CLIENTE_GESTOR e CLIENTE_LEITOR (e MASTER/UPP via `/tenants/:id/...`). Restaurar: CLIENTE_GESTOR e Upp. Erros: `VERSAO_NAO_ENCONTRADA` (404), `CONFIRMACAO_NECESSARIA` (409/422, como no antigo). Auditoria `agente.versao_restaurada` e `empresa.versao_restaurada` (nomes propostos).

Validações: `a` e `b` inteiros positivos e distintos; versão precisa ser do mesmo agente/empresa (isolamento por RLS).

## 4. Telas

Agente: `agentes/[id]/versoes` (`conteudo.tsx`: `VerVersao` :36, `ModalComparar` :67, `ConteudoVersoes` :92) e `ModalPublicar.tsx:78`.

| Estado | O que mostra |
|---|---|
| Vazio | "ainda não há versões publicadas" (**PENDENTE** texto) |
| Rascunho | linha "rascunho atual" com "alterações não publicadas" e `diferencasLocais` (`vocabulario.ts:367`) |
| Publicado | lista de versões, a vigente marcada; nota, autor, data |
| Bloqueado | CLIENTE_LEITOR vê a lista e o comparar, sem botão Restaurar |

Comparação: por parte, cada mudança com rótulo (`ROTULO_CAMPO`, `vocabulario.ts:6`) e valor legível (`descreverValor`, `vocabulario.ts:327`). Ao publicar, o modal mostra o aviso recomendando testar (rascunho, seção 8), sem bloquear. Restaurar mantém a confirmação.

Empresa: lista de versões dentro da tela "Sobre a empresa", mostrando o que mudou por campo; mesmos estados. Razão social, nome fantasia e CNPJ aparecem para quem edita; CNPJ **não** aparece em log.

## 5. Motor e contrato

Nenhuma mudança no motor. O histórico lê `AgentVersion.config` e `prompt_compilado`, que já existem. Se `versao_contrato` subir (ver `dev-364-horarios.md`), versões antigas continuam legíveis, mas v2 é do zero, então **sem versões antigas a ler**. **A confirmar quando a base terminar.**

**De outras tasks:** E5 (revisão e teste: o aviso de "não testada" e a pendência por parte, C3), E3 (parte "base"), E1 (partes por departamento). Contratos: C2 (`partes.ts`), C3, C10.

## 6. Testes a escrever

Unidade: `compararConfigs` agrupa por parte; campo oculto ao papel não aparece; `conhecimento.bases` só compara base e revisão; `memoria.modo` ausente = `sessao`; `resumo` por parte.
Integração: publicar sem testar funciona; restaurar gera rascunho, não publica, e não zera a publicação vigente; restaurar sem `confirmar` falha; leitor lista e compara, não restaura; histórico da empresa não mistura com o do agente; isolamento por empresa.
Tela (sem framework no web, roteiro manual): estados vazio/rascunho/publicado/leitor; aviso de teste ao publicar; confirmar ao restaurar.

## 7. Arquivos do antigo que serão alterados

| Arquivo | Linhas | Mudança |
|---|---|---|
| `painel/api/src/modulos/agentes/domain/services/comparar-configs.ts` | 23-48 | agrupar por parte |
| `painel/api/src/modulos/agentes/application/use-cases/consultar-versoes.use-case.ts` | 7, 72-74 | resposta por parte |
| `painel/api/src/modulos/agentes/application/use-cases/restaurar-versao.use-case.ts` | 27 (comentário "o teste volta a ser exigido"), 108 (`testeHash`) | corrigir comentário; não exigir teste |
| `painel/api/src/modulos/agentes/application/use-cases/publicar-agente.use-case.ts` | 87-92 | teste só indicador (já é) |
| `painel/api/src/modulos/agentes/domain/services/config-versao.ts` | arquivo | campos novos na versão |
| `painel/api/src/modulos/agentes/domain/hash.ts` | arquivo | nada, se os campos entram no JSON canônico |
| `painel/web/src/app/(app)/agentes/[id]/versoes/conteudo.tsx` | 36, 67, 92 | tela por parte |
| `painel/web/src/app/(app)/agentes/[id]/_componentes/ModalPublicar.tsx` | 78 | aviso de teste |
| `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 6, 327, 367 | rótulos e `descreverValor` |
| módulo `empresas/` (rotas e use-cases de versão) | novo | histórico da empresa |

## 8. Perguntas abertas

1. Agrupamento final das partes (decisão 8).
2. A restauração do agente traz também a base de conhecimento? Antes dependia de `camposInternosNaoRestaurados`; revisar com a E3.
3. Restaurar versão da empresa: gera rascunho (proposta) ou publica direto?
4. Texto do estado vazio e do aviso de restauração: sem texto aprovado.
5. Quantas versões mostrar (paginação)? O antigo lista todas.
