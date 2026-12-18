# DEV-364: Dados da empresa (E4.11 e E4.12)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api` e motor em `motor/`, linhas conferidas em c567a5a) e o web na `main` (etapa 4; linhas do web conferidas em 870dd44). **A confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.1, P12; seção 5.2, 4ª rodada; seção 5.3, decisões do João de 18/12). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seções 6, 7 e 9), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

A empresa tem uma tela própria ("Sobre a empresa"), fora do editor do agente, com rascunho e publicação próprios. O que está publicado vale para todos os agentes.

| Decisão | Fonte |
|---|---|
| Cliente (só gestor) e Upp editam os dados | P12, seção 5.1 |
| Razão social e nome fantasia substituem o campo `nome` nos dados da empresa (`Tenant.nome` fica como nome interno da conta; linha abaixo) | Time, seção 5.1; João, 18/12 (seção 5.3, item 18) |
| Setor, diferenciais e público-alvo continuam | Seção 5.1 |
| Quem edita, publica. Restaurar versão segue a mesma regra (CLIENTE_GESTOR e Upp) | Time, 2ª parte; revisão das especificações |
| Empresa tem rascunho e publicação próprios; histórico separado do agente | Time |
| Atendimento real lê o **publicado**; o teste do agente lê o **rascunho** da empresa | Time, 2ª parte |
| Publicar agente exige empresa publicada ao menos uma vez (pendência bloqueante) | Time |
| Linha "Empresa:" nas instruções = nome fantasia; razão social no bloco "Dados da empresa" (agente só informa se perguntarem) | Time |
| **CNPJ não entra nas instruções** (só cadastro) | Time |
| CNPJ: conferir os dígitos verificadores; **pode repetir entre empresas** (sem unicidade) | Luciano, 4ª rodada, resposta 7 (seção 5.2) |
| CNPJ: aceita também o formato alfanumérico da Receita; máscara aceita na entrada e valor guardado normalizado; CNPJ com os 14 caracteres iguais recusado | João, 18/12 (fonte do formato: IN RFB 2.229/2024, em vigor desde julho de 2026) |
| Restaurar versão da empresa vira **rascunho**; o cliente publica depois | Luciano, 4ª rodada, resposta 6 (seção 5.2) |
| Campo antigo `horario_atendimento` sai sem migração (v2 do zero) | Seção 1 |
| As tabelas de rascunho e versões da empresa **seguem o modelo das versões dos agentes** (T12) | João, 18/12 (seção 5.3) |
| Existe **"descartar rascunho"**: volta ao publicado | João, 18/12 (seção 5.3) |
| Nome da conta no login e nas listas = **nome fantasia publicado**; antes da 1ª publicação, o **nome do cadastro atual** | João, 18/12 (seção 5.3) |
| `Tenant.nome` **fica**: é o nome interno da conta, definido pela Upp na criação; é o nome mostrado até a 1ª publicação dos dados da empresa, e depois vale o nome fantasia publicado | João, 18/12 (seção 5.3, item 18) |
| Dois gestores editando: o **segundo a salvar recebe aviso e recusa** ("os dados mudaram, recarregue") | João, 18/12 (seção 5.3) |
| **Sem CNPJA**: os dados da empresa são preenchidos à mão (decisão 5) | João, 18/12 (seção 5.3) |
| Testes de tela com Playwright, como na etapa 4, com capturas no roteiro | João, 18/12 (seção 5.3) |

**Feito (João, 18/12; respostas, seção 5.3, itens 24 a 30 e 33):** EMP-2 (banco e modelo) e EMP-3 (rotas) estão na `main` (commits ea12cb7 e 34e0f8e). O registro do que entrou está em `docs/dados-empresa-emp2-emp3.md`, e vale ele onde esta especificação ainda falar em proposta ou em linha da base anterior a esses commits. Decisões que fecharam junto:

- descartar sem versão publicada responde 409 `SEM_VERSAO_PUBLICADA`;
- o evento de auditoria do descarte é `empresa.rascunho_descartado`;
- a lista de versões não traz o conteúdo de cada versão; ver o conteúdo e comparar ficam para a DEV-366 (`dev-366-historico.md`);
- o nome fantasia de uma empresa nova nasce vazio;
- a linha "Empresa:" das instruções usa o nome interno da conta até o EMP-4;
- o campo de horário sai já da tela atual de dados da empresa, sem esperar a tela nova (EMP-6);
- só a Upp pode mudar o nome interno (`Tenant.nome`) depois de criada a conta, como a rota já faz; o cliente não mexe.

**PENDENTE:** `produtos` e serviços (dependem da E3, T8/C6). A busca por CNPJ (CNPJA) saiu: decisão 5 (João, 18/12).

## 2. Modelo de dados

Duas tabelas novas na **próxima migração**, no modelo das versões dos agentes (T12, João, 18/12) (`docs/migracoes.md`: atualizar a `main` antes; `ENABLE ROW LEVEL SECURITY`, políticas para `painel_app` e `GRANT` escritos à mão; revisar o `migration.sql`; `npm run banco:conferir`). Modelo a copiar, na `0001_inicial` da base: `agent_versions` (tabela l.377; RLS l.1418; política `painel_tenant` l.1589; `GRANT SELECT,INSERT` l.1729; gatilhos de imutabilidade l.1208 e l.1211).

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
  dados           Json      // os 6 campos
  hash, nota, autor, criadoEm
```

- Saem de `Tenant` (base, `schema.prisma:64-102`): `horarioAtendimento` (l.76); `produtos` (l.73) sai quando a E3 decidir.
- Nome da conta no login e nas listas: o **nome fantasia publicado**; antes da 1ª publicação, `Tenant.nome` (l.67). `Tenant.nome` **fica** (João, 18/12; seção 5.3, item 18): é o nome interno da conta, definido pela Upp na criação (hoje `POST /tenants`, `empresas.controller.ts:43-45`, papel MASTER). Publicar a empresa não o substitui; depois da 1ª publicação ele só deixa de ser o nome mostrado. Depois da criação, **só a Upp** pode mudar o nome interno, como a rota já faz (`PATCH /tenants/:id/dados`; o cliente recebe 403 `CAMPO_BLOQUEADO`); o cliente não mexe (João, 18/12; seção 5.3, item 33).
- Edição ao mesmo tempo: o segundo gestor a salvar recebe aviso e recusa (João, 18/12). Feito no EMP-2 e no EMP-3: o rascunho tem revisão, e quem salva com revisão velha recebe 409 `RASCUNHO_DESATUALIZADO`, como no agente.
- Publicação = copiar o rascunho para uma nova `EmpresaVersao`, no molde de `AgentVersion` (base, `schema.prisma:225`).
- Sem migração de dados: v2 do zero, só clientes novos.

## 3. API

Módulo `empresas/` da base.

| Rota proposta | Papéis | Efeito |
|---|---|---|
| `GET /tenants/atual/empresa` | CLIENTE_GESTOR, CLIENTE_LEITOR | rascunho, última versão publicada, "tem alterações" |
| `PATCH /tenants/atual/empresa` | CLIENTE_GESTOR | salva rascunho |
| `POST /tenants/atual/empresa/publish` | CLIENTE_GESTOR | cria versão (nota obrigatória, como no agente) |
| `GET /tenants/atual/empresa/versions` | CLIENTE_GESTOR, CLIENTE_LEITOR | lista as versões, sem o conteúdo de cada uma e sem paginação (feito no EMP-3) |
| `GET /tenants/atual/empresa/versions/compare` e `/versions/:n` | CLIENTE_GESTOR, CLIENTE_LEITOR | ver o conteúdo de uma versão e comparar: DEV-366 (`dev-366-historico.md`), ainda não feitos |
| `POST /tenants/atual/empresa/versions/:n/restore` | CLIENTE_GESTOR | copia a versão para o rascunho; não publica (o cliente publica depois) |
| `POST /tenants/atual/empresa/discard` | CLIENTE_GESTOR | volta o rascunho ao publicado; sem versão publicada, 409 `SEM_VERSAO_PUBLICADA` (João, 18/12) |
| as mesmas, em `/tenants/:id/empresa...` (leitura, edição, publicação, restauração e descarte) | MASTER, UPP | a Upp edita, publica, restaura e descarta |

Hoje (base, `empresas.controller.ts`): `GET` e `PATCH /tenants/atual/dados` (l.51 e l.57-59, `@SomenteCliente`, PATCH só CLIENTE_GESTOR) e `PATCH /tenants/:id/dados` (l.92-93, MASTER e UPP). Os nomes novos seguem o padrão da base (inglês) e são **a confirmar quando a base terminar**.

Validações (base, `alterarDadosSchema`, `empresas.schema.ts:30-39`): razão social e nome fantasia 2 a 120 caracteres (o `nome` de hoje, l.32); setor 200; diferenciais 2000; público-alvo 1000. CNPJ: 14 caracteres com os dois verificadores conferidos (4ª rodada); **sem** índice único no banco, pode repetir entre empresas. Formato (João, 18/12; fonte: IN RFB 2.229/2024, em vigor desde julho de 2026): os 12 primeiros caracteres podem ser letras (A–Z) ou dígitos e os 2 últimos (verificadores) são sempre dígitos; na conta dos verificadores cada caractere vale o código ASCII menos 48 (dígitos ficam iguais; A=17, B=18...), com os mesmos pesos do CNPJ numérico. Máscara aceita (João, 18/12): a entrada pode vir com pontos, barra e traço (ex.: `12.345.678/0001-95` ou `12.ABC.345/01DE-35`); a normalização tira pontos, barra, traço e espaços nas pontas e passa letras para maiúsculas, depois confere; o valor guardado é sempre o normalizado (14 caracteres, sem máscara); qualquer outro caractere = inválido. CNPJ com os 14 caracteres iguais (ex.: `11111111111111`, `00000000000000`) é recusado (João, 18/12). Funções: `normalizarCnpj`, `cnpjValido` e `conferirCnpj` em `painel/api/src/modulos/empresas/domain/services/cnpj.ts` (na `main`, EMP-1). Sem consulta à CNPJA: o cliente e a Upp preenchem os dados à mão (decisão 5, João, 18/12).
Erros: validação (400); edição ao mesmo tempo: o segundo a salvar recebe aviso e recusa, "os dados mudaram, recarregue" (João, 18/12; código **[PROPOSTA]** como o do agente, `RASCUNHO_DESATUALIZADO`, 409); `CAMPO_BLOQUEADO` (403) de `validarCamposEditaveis` (`regras-empresa.ts:27-33`), que hoje bloqueia o cliente no `nome` e passa a não bloquear razão social nem nome fantasia; papel sem edição (403, como em `alterar-dados-empresa.use-case.ts:30`); `CONFIRMACAO_NECESSARIA` ao restaurar com rascunho alterado.
Auditoria: `tenant.dados_alterados` só com nomes de campos (hoje `alterar-dados-empresa.use-case.ts:55`); mais `empresa.publicada`, `empresa.versao_restaurada` e `empresa.rascunho_descartado` (feitos no EMP-3; o último decidido pelo João em 18/12). CNPJ nunca em texto de log.

Pendência de publicação do agente: `EMPRESA_NAO_PUBLICADA` (nome proposto), bloqueante, etapa `revisao` (base, `validacao-publicacao.ts`: `EtapaId` l.12, exemplo de pendência bloqueante na `revisao` l.125). Entra como fato em `FatosValidacao` (l.54). O bloqueio já existe: `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`).

## 4. Telas

Tela própria "Sobre a empresa", fora do editor. Ponto de partida na `main`: `SobreAEmpresa.tsx` (l.11-42, usa `FormularioDadosEmpresa` com `autoSalvar`, l.32-36) e `_componentes/FormularioDadosEmpresa.tsx`. O auto-salvar vira salvar rascunho + Publicar.

| Estado | O que mostra |
|---|---|
| Vazio | campos em branco; explica que o agente só publica depois de publicar a empresa |
| Rascunho | "alterações não publicadas"; Publicar; Descartar (volta ao publicado; João, 18/12) |
| Publicado | dados vigentes; número e data da versão |
| Bloqueado | CLIENTE_LEITOR: só leitura, sem Publicar nem Restaurar |

Mensagens (rascunho de textos):
- Seção 6: aviso ao publicar a empresa (vale para todos os agentes).
- Seção 7: aviso no editor do agente quando a empresa tem alterações não publicadas; **com link** para quem edita, **sem link** para quem não edita.
- Pendência (texto aprovado): "Publique os dados da empresa antes de publicar o agente."
- Seção 9: instrução sobre a razão social.

Tela atual de dados da empresa: o campo "Horário de atendimento da equipe" sai já, sem esperar a tela nova (João, 18/12; item 30); a API já recusa o campo.

Sai do editor: a etapa `empresa` (`main`, `_editor/vocabulario.ts:194` e l.242; `agentes/[id]/conteudo.tsx:28`, l.206, l.466, l.515 e l.555).
Área da Upp: hoje a página da empresa (`(upp)/upp/empresas/[id]/conteudo.tsx`, abas l.54-56) **não tem tela de dados**; o cliente HTTP `salvarDados` (`_api/empresas.ts:58`) existe, mas nenhuma tela o usa (conferido por busca). A tela da Upp para editar e publicar é nova.

## 5. Motor e contrato

- Instruções (base, `montarDadosEmpresaDoPrompt`, `prompt-compiler.ts:486-505`): `Empresa:` (l.493) passa a mostrar o nome fantasia no EMP-4 e, até lá, usa o nome interno da conta (João, 18/12; item 29); o bloco "Dados da empresa" ganha a razão social e a instrução da seção 9; **sem CNPJ**; sai a linha de horário (l.497) e a instrução de horário ligada a ela (l.489, l.502; ver `dev-364-horarios.md`); `Produtos e serviços` (l.495) depende da E3.
- Os dados entram a cada mensagem: `DadosEmpresaPromptUseCase` (`dados-empresa-prompt.use-case.ts:12`, `executar` l.15), chamado por `dadosEmpresaParaExecucao` (`agentes.api.ts:74`). Atendimento (`processar-mensagem.use-case.ts:140`) passa a ler a versão publicada; teste (`enviar-mensagem-teste.use-case.ts:129`) lê o **rascunho**.
- Motor (base) só troca marcadores: `injetar_dados_empresa` (`motor/motor/domain/dados_empresa.py:35`), chamado em `motor/motor/application/executar_agente.py:324`; `EntradaExecucao.empresa` (`motor/motor/domain/tipos.py:79`). **Nenhuma mudança no motor prevista**, porque o painel manda o texto pronto. O contrato só muda se o formato de `empresa` mudar.
- `identidadeDeComportamento` (`prompt-compiler.ts:626`) não depende da empresa; sem mudança.

**De outras tasks:** E5 (dono do teste e da revisão: teste usa o rascunho da empresa; publicar agente exige empresa publicada; aviso no editor), E3 (produtos e serviços, T8/C6). Contratos: C2 (ids dos campos), C3 (pendência por parte), C10 (`resumo(parte, config)`).

## 6. Testes a escrever

Unidade: validação de CNPJ (verificadores certos e errados; menos ou mais de 14 caracteres; alfanumérico válido e com verificador errado; letra num verificador; com máscara = válido e normalizado; minúscula normalizada para maiúscula; caractere estranho; 14 caracteres iguais); `validarCamposEditaveis` por papel; bloco "Dados da empresa" (nome fantasia, razão social, sem CNPJ, sem horário); pendência `EMPRESA_NAO_PUBLICADA`.
Integração: salvar rascunho; publicar cria versão e hash; atendimento lê o publicado e o teste lê o rascunho; publicar agente sem empresa publicada falha; leitor não edita, não publica, não restaura; gestor e Upp restauram; RLS nas duas tabelas novas; versão imutável (UPDATE e DELETE recusados); duas empresas com o mesmo CNPJ salvam e publicam sem erro; restaurar versão da empresa muda só o rascunho e o atendimento segue lendo a versão publicada.
Motor: marcador `{{DADOS_EMPRESA_ATUAIS}}` trocado com o texto novo (teste existente na base, `motor/tests/test_execucao.py:830` e l.861; só conferir).
Integração (decisões de 18/12): descartar o rascunho volta ao publicado; o segundo gestor a salvar sobre um rascunho que mudou é recusado; antes da 1ª publicação, o nome da conta é `Tenant.nome`; depois, é o nome fantasia publicado, e `Tenant.nome` continua com o nome da criação.
Tela (Playwright, como na etapa 4, em `painel/web/e2e/`, com capturas no roteiro; João, 18/12): vazio, rascunho, publicado, leitor; descartar; aviso de dados mudados ao salvar; aviso no editor com e sem link; tela da Upp.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API e motor na base `main` c567a5a; web na `main` 870dd44, depois da etapa 4); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/prisma/schema.prisma` | `Tenant` 64-102 (73, 76; `nome`, l.67, fica) | saem colunas; models novos |
| (a) | `painel/api/src/modulos/empresas/domain/services/regras-empresa.ts` | 7-9, 27-33 | campos novos |
| (a) | `painel/api/src/modulos/empresas/presentation/schemas/empresas.schema.ts` | 17-21, 30-39 | schemas novos |
| (a) | `painel/api/src/modulos/empresas/presentation/controllers/empresas.controller.ts` | 26, 51, 57-59, 92-93 | rotas de rascunho, publicação e versões |
| (a) | `painel/api/src/modulos/empresas/application/use-cases/alterar-dados-empresa.use-case.ts` | 11, 23, 30, 55 | vira "salvar rascunho" |
| (a) | `painel/api/src/modulos/empresas/domain/repositories/empresa-repositorio.ts` | `PatchEmpresa` 17, `atualizar` 44 | rascunho e versão |
| (a) | `painel/api/src/modulos/empresas/application/api/empresas.api.ts` | `obterTenant` 11 | publicado e rascunho |
| (a) | `painel/api/src/modulos/agentes/application/use-cases/dados-empresa-prompt.use-case.ts` | 12, 15 | publicado ou rascunho |
| (a) | `painel/api/src/modulos/agentes/application/api/agentes.api.ts` | 74 | idem |
| (a) | `painel/api/src/modulos/atendimento/application/use-cases/processar-mensagem.use-case.ts` | 140 | lê publicado |
| (a) | `painel/api/src/modulos/teste/application/use-cases/enviar-mensagem-teste.use-case.ts` | 129 | lê rascunho |
| (a) | `painel/api/src/modulos/agentes/domain/services/prompt-compiler.ts` | 486-505 | bloco da empresa |
| (a) | `painel/api/src/modulos/agentes/domain/services/validacao-publicacao.ts` | 54, 116 | pendência |
| (a) | `painel/api/scripts/lib/seed-dados.mjs` | 45 (`horarioAtendimento`) | dados iniciais sem o campo |
| (a) | `painel/api/src/modulos/empresas/tests/` | `dominio.spec.ts`, `empresa.integracao.spec.ts`, `horario-atendimento.spec.ts` | atualizar; o terceiro sai |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx` | 11-42 | sai do editor |
| (a) | `painel/web/src/app/_componentes/FormularioDadosEmpresa.tsx` | `editarNome` 21, `CHAVES` 35, campos 165-184 | campos novos; sai horário (182-184) |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` | 194, 242 | sai etapa `empresa` |
| (a) | `painel/web/src/app/(app)/agentes/[id]/conteudo.tsx` | 28, 206, 466, 515, 555 | idem |
| (a) | `painel/web/src/app/_api/empresas.ts` | 4-49 (tipos e `LIMITES_DADOS` l.49), 51-58 | cliente da API |
| (a) | `painel/web/src/app/(upp)/upp/empresas/[id]/conteudo.tsx` | abas 54-56 | aba de dados nova |
| (c) | tabelas `EmpresaRascunho` e `EmpresaVersao` (próxima migração) | | |
| (c) | use-cases de publicar, listar, comparar e restaurar versão da empresa | | |
| (c) | tela própria "Sobre a empresa" (rota **a conferir**) | | |

## 8. Perguntas abertas

1. Texto do aviso ao publicar a empresa e do aviso no editor: aguardam a Upp (rascunho, seções 6 e 7).
2. ~~Descartar rascunho da empresa: existe?~~ Respondida (João, 18/12; respostas, seção 5.3): existe; volta ao publicado.
3. ~~`nome` da conta no login e nas listas: usar o nome fantasia publicado? Antes da 1ª publicação, o que aparece?~~ Respondida (João, 18/12; seção 5.3, itens 4 e 18): nome fantasia publicado; antes da 1ª publicação, `Tenant.nome`, que fica como nome interno da conta. Depois da criação, só a Upp muda `Tenant.nome` (item 33).
4. ~~Dois gestores editando ao mesmo tempo: precisa de revisão de rascunho, como `DraftRevision` do agente?~~ Respondida (João, 18/12): o segundo a salvar recebe aviso e recusa. O mecanismo (revisão do rascunho) está feito no EMP-2 e no EMP-3.
5. Produtos e serviços: voltam por aqui ou pela E3?
