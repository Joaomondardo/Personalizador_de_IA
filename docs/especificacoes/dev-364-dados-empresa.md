# DEV-364: Dados da empresa (E4.11 e E4.12)

> Especificação. Só documentação. Base: sistema antigo limpo (`$HOME\uppia-antigo`, somente leitura) como ponto de partida; **a confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.1, P12). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seções 6, 7 e 9), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

A empresa tem uma tela própria ("Sobre a empresa"), fora do editor do agente, com rascunho e publicação próprios. O que está publicado vale para todos os agentes.

| Decisão | Fonte |
|---|---|
| Cliente (só gestor) e Upp editam os dados | P12, seção 5.1 |
| Razão social e nome fantasia substituem o campo `nome` | Time, seção 5.1 |
| Setor, diferenciais e público-alvo continuam | Seção 5.1 |
| Quem edita, publica | Time, 2ª parte |
| Empresa tem rascunho e publicação próprios; histórico separado do agente | Time |
| Atendimento real lê o **publicado**; o teste do agente lê o **rascunho** da empresa | Time, 2ª parte |
| Publicar agente exige empresa publicada ao menos uma vez (pendência bloqueante) | Time |
| Linha "Empresa:" nas instruções = nome fantasia; razão social no bloco "Dados da empresa" (agente só informa se perguntarem) | Time |
| **CNPJ não entra nas instruções** (só cadastro) | Time |
| Campo antigo `horario_atendimento` sai sem migração (v2 do zero) | Seção 1 |

**PENDENTE:** `produtos` e serviços (dependem da E3, T8/C6); busca por CNPJ (CNPJA bloqueada, decisão 5); validação de CNPJ além do formato (ver perguntas).

## 2. Modelo de dados

Duas tabelas novas na **próxima migração** (regras em `docs/migracoes.md`: atualizar a `main` antes, RLS, políticas para `painel_app` e `GRANT` escritos à mão, revisar o `migration.sql`, rodar `npm run banco:conferir`). Modelo a copiar à mão: `agent_versions` e `draft_revisions` da `0001_inicial` (incluindo o gatilho que torna a versão imutável).

```
EmpresaRascunho            (1 por tenant)
  tenantId        Uuid  @unique
  razaoSocial     String
  nomeFantasia    String
  cnpj            String
  setor           String
  diferenciais    String
  publicoAlvo     String
  hash            String
  atualizadoEm, atualizadoPor

EmpresaVersao               (imutável)
  id, tenantId, numero Int  @@unique([tenantId, numero])
  dados           Json      // mesmos 6 campos
  hash, nota, autor, criadoEm
```

- `Tenant.nome` e `Tenant.horarioAtendimento` saem; `produtos` sai até a E3 decidir. O nome de exibição da conta passa a ser o nome fantasia publicado (**a confirmar** com a fundação, pois `nome` é usado em listas e no login).
- Publicação = copiar rascunho para nova `EmpresaVersao`, no mesmo molde de `AgentVersion` (nota, número sequencial, hash).
- Tenants existentes: v2 é do zero, só clientes novos, **sem migração de dados**.

## 3. API

Módulo `empresas/` (antigo: `application/api`, ports, use-cases; `empresa-repositorio.ts`, `PatchEmpresa`).

| Rota proposta | Papéis | Efeito |
|---|---|---|
| `GET /tenants/atual/empresa` | CLIENTE_GESTOR, CLIENTE_LEITOR | rascunho, última versão publicada, flag "tem alterações" |
| `PATCH /tenants/atual/empresa` | CLIENTE_GESTOR | salva rascunho |
| `POST /tenants/atual/empresa/publish` | CLIENTE_GESTOR | cria versão (nota obrigatória, como no agente) |
| `GET /tenants/atual/empresa/versions`, `/versions/compare`, `/versions/:n`, `/versions/:n/restore` | leitura: GESTOR e LEITOR; restaurar: GESTOR | histórico (ver `dev-366-historico.md`) |
| mesmas rotas em `/tenants/:id/empresa...` | MASTER, UPP | edição e publicação pela Upp (hoje `PATCH /tenants/:id/dados`) |

Os nomes das rotas seguem o antigo (inglês) **a confirmar quando a base terminar**.

Validações (do antigo `alterarDadosSchema`, `empresas.schema.ts`): razão social e nome fantasia 2 a 120 caracteres; setor 200; diferenciais 2000; público-alvo 1000. CNPJ: 14 dígitos com dígitos verificadores (proposta do plano; **PENDENTE** confirmar). Erros: `VALIDACAO` (400); `CAMPO_BLOQUEADO` (403) via `validarCamposEditaveis` (`regras-empresa.ts:26-32`) para papel sem permissão; `CONFIRMACAO_NECESSARIA` ao restaurar.

Auditoria: `tenant.dados_alterados` só com nomes dos campos (como no antigo); acrescentar `empresa.publicada`. CNPJ não vai em texto de log.

Pendência de publicação do agente: `EMPRESA_NAO_PUBLICADA` (bloqueante, etapa `revisao`, `validacao-publicacao.ts`). `publicar-agente.use-case.ts:87-88` já devolve `PUBLICACAO_BLOQUEADA`. O estado "empresa publicada ≥ 1 vez" entra em `FatosValidacao`.

## 4. Telas

Tela própria "Sobre a empresa" (hoje `SobreAEmpresa.tsx` com `autoSalvar`, `FormularioDadosEmpresa.tsx`), fora do editor. Reaproveitar, mas trocar auto-salvar por salvar rascunho + Publicar.

| Estado | O que mostra |
|---|---|
| Vazio | campos em branco; texto explicando que o agente só publica depois de publicar a empresa |
| Rascunho | "alterações não publicadas"; botão Publicar; Descartar (**PENDENTE**) |
| Publicado | dados vigentes; número e data da versão |
| Bloqueado | para CLIENTE_LEITOR: somente leitura, sem Publicar |

Mensagens (rascunho de textos):
- Seção 6: aviso ao publicar a empresa (vale para todos os agentes).
- Seção 7: aviso no editor do agente quando a empresa tem alterações não publicadas. **Com link** para quem edita; **sem link** para quem não edita.
- Pendência aprovada: "Publique os dados da empresa antes de publicar o agente."
- Seção 9: instrução sobre a razão social (agente só informa se perguntarem).

Sai do editor: etapa `empresa` (`_editor/vocabulario.ts:194,242`; `[id]/conteudo.tsx:28,206,469,518,558`).

## 5. Motor e contrato

- Instruções (`prompt-compiler.ts:499-516`, `montarDadosEmpresaDoPrompt`): `Empresa:` (l.507) passa a mostrar o nome fantasia; bloco "Dados da empresa" ganha razão social e a instrução da seção 9; **sem CNPJ**; remover a linha de horário (l.510).
- Dados entram a cada mensagem: `DadosEmpresaPromptUseCase` (`dados-empresa-prompt.use-case.ts:17`). Passa a ler a versão publicada da empresa no atendimento (`processar-mensagem.use-case.ts:140`) e o **rascunho** no teste (`enviar-mensagem-teste.use-case.ts:129`).
- Motor só troca marcadores (`executar_agente.py:323-324`, `dados_empresa.py:36`); `EntradaExecucao.empresa` (`tipos.py:81-82`). **Nenhuma mudança no motor prevista.** O contrato muda só se o formato de `empresa` ganhar campos (razão social, nome fantasia): **a confirmar quando a base terminar**.
- `identidadeDeComportamento` (`prompt-compiler.ts:639`) não depende da empresa; sem mudança.

**De outras tasks:** E5 (dono do teste e da revisão: o teste usa o rascunho da empresa; publicar agente exige empresa publicada; aviso no editor), E3 (produtos e serviços, T8/C6), E1 (nada). Contratos: C2 (ids dos campos da empresa), C3 (pendência por parte), C10 (`resumo(parte, config)`).

## 6. Testes a escrever

Unidade: validação de CNPJ; `validarCamposEditaveis` por papel; montagem do bloco "Dados da empresa" (nome fantasia, razão social, sem CNPJ, sem horário); pendência `EMPRESA_NAO_PUBLICADA`.
Integração: salvar rascunho; publicar cria versão e hash; atendimento lê publicado e teste lê rascunho; publicar agente sem empresa publicada falha; leitor não edita; Upp edita; isolamento por empresa (RLS) nas duas tabelas novas; versão imutável (UPDATE e DELETE recusados).
Motor: marcador `{{DADOS_EMPRESA_ATUAIS}}` substituído com os novos campos.
Tela: sem framework no web; roteiro manual por estado (vazio, rascunho, publicado, leitor), e aviso no editor com e sem link.

## 7. Arquivos do antigo que serão alterados

| Arquivo | Linhas | Mudança |
|---|---|---|
| `painel/api/prisma/schema.prisma` | `Tenant` 64-103 | sai `nome`, `horario_atendimento`, `produtos`; novos models |
| `painel/api/src/modulos/empresas/domain/services/regras-empresa.ts` | 6-9, 26-32 | campos novos |
| `painel/api/src/modulos/empresas/presentation/schemas/empresas.schema.ts` | `alterarDadosSchema` | schema novo |
| `painel/api/src/modulos/empresas/application/use-cases/alterar-dados-empresa.use-case.ts` | arquivo | vira "salvar rascunho"; novo "publicar" |
| `painel/api/src/modulos/empresas/domain/repositories/empresa-repositorio.ts` | `PatchEmpresa` | rascunho e versão |
| `painel/api/src/modulos/empresas/application/api/empresas.api.ts` | `obterTenant` | expõe publicado e rascunho |
| `painel/api/src/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts` | 17 | publicado/rascunho |
| `painel/api/src/modulos/atendimento/application/use-cases/processar-mensagem.use-case.ts` | 140 | |
| `painel/api/src/modulos/teste/application/use-cases/enviar-mensagem-teste.use-case.ts` | 129 | |
| `.../agentes/domain/services/prompt-compiler.ts` | 499-516 | bloco da empresa |
| `.../agentes/domain/services/validacao-publicacao.ts` | `FatosValidacao`, 116 | pendência |
| `painel/web/src/app/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx` (:10) e `FormularioDadosEmpresa.tsx` (:21, 165-183; pasta a conferir) | | tela própria |
| `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` 194, 242; `agentes/[id]/conteudo.tsx` 28, 206, 469, 518, 558 | | sai etapa `empresa` |
| `painel/web/.../_api/empresas.ts` | 4-58 | cliente da API |
| `painel/api/src/modulos/empresas/tests/*` | `dominio.spec.ts`, `empresa.integracao.spec.ts`, `horario-atendimento.spec.ts` | atualizar; o terceiro sai |

## 8. Perguntas abertas

1. Texto do aviso ao publicar a empresa e do aviso no editor: aguardam a Upp (rascunho, seções 6 e 7).
2. CNPJ: só formato ou dígitos verificadores? Único por empresa?
3. Descartar rascunho da empresa: existe?
4. `nome` da conta no login e nas listas: usar o nome fantasia publicado? Antes da 1ª publicação, o que aparece?
5. Rascunho da empresa é compartilhado por gestores simultâneos? (conflito de edição, como `DraftRevision`)
6. Produtos e serviços: voltam por aqui ou pela E3?
