# DEV-364: Dados da empresa (E4.11 e E4.12)

> Especificação. Só documentação. Ponto de partida: a base na `main` (API em `painel/api` e motor em `motor/`, linhas conferidas em c567a5a) e, para o web, o antigo limpo (`$HOME\uppia-antigo`, f25a563, somente leitura), porque o web ainda não está na base. **A confirmar quando a base terminar** onde a base puder mudar.
> Decisões: `docs/respostas-luciano-2026-12-17.md` (seção 5.1, P12). Textos: `docs/rascunhos/textos-para-aprovacao-upp.md` (seções 6, 7 e 9), **RASCUNHO PARA APROVAÇÃO DA UPP**.

## 1. Objetivo e decisões que valem

A empresa tem uma tela própria ("Sobre a empresa"), fora do editor do agente, com rascunho e publicação próprios. O que está publicado vale para todos os agentes.

| Decisão | Fonte |
|---|---|
| Cliente (só gestor) e Upp editam os dados | P12, seção 5.1 |
| Razão social e nome fantasia substituem o campo `nome` | Time, seção 5.1 |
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

**PENDENTE:** `produtos` e serviços (dependem da E3, T8/C6); busca por CNPJ (CNPJA bloqueada, decisão 5).

## 2. Modelo de dados

Duas tabelas novas na **próxima migração** (`docs/migracoes.md`: atualizar a `main` antes; `ENABLE ROW LEVEL SECURITY`, políticas para `painel_app` e `GRANT` escritos à mão; revisar o `migration.sql`; `npm run banco:conferir`). Modelo a copiar, na `0001_inicial` da base: `agent_versions` (tabela l.377; RLS l.1418; política `painel_tenant` l.1589; `GRANT SELECT,INSERT` l.1729; gatilhos de imutabilidade l.1208 e l.1211).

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

- Saem de `Tenant` (base, `schema.prisma:64-102`): `nome` (l.67), `horarioAtendimento` (l.76); `produtos` (l.73) sai quando a E3 decidir. O nome de exibição da conta passa a ser o nome fantasia publicado (**a confirmar** com a fundação: `nome` é usado em listas e no login).
- Publicação = copiar o rascunho para uma nova `EmpresaVersao`, no molde de `AgentVersion` (base, `schema.prisma:225`).
- Sem migração de dados: v2 do zero, só clientes novos.

## 3. API

Módulo `empresas/` da base.

| Rota proposta | Papéis | Efeito |
|---|---|---|
| `GET /tenants/atual/empresa` | CLIENTE_GESTOR, CLIENTE_LEITOR | rascunho, última versão publicada, "tem alterações" |
| `PATCH /tenants/atual/empresa` | CLIENTE_GESTOR | salva rascunho |
| `POST /tenants/atual/empresa/publish` | CLIENTE_GESTOR | cria versão (nota obrigatória, como no agente) |
| `GET /tenants/atual/empresa/versions`, `/versions/compare`, `/versions/:n` | CLIENTE_GESTOR, CLIENTE_LEITOR | histórico (`dev-366-historico.md`) |
| `POST /tenants/atual/empresa/versions/:n/restore` | CLIENTE_GESTOR | copia a versão para o rascunho; não publica (o cliente publica depois) |
| as mesmas, em `/tenants/:id/empresa...` (leitura, edição, publicação e restauração) | MASTER, UPP | a Upp edita, publica e restaura |

Hoje (base, `empresas.controller.ts`): `GET` e `PATCH /tenants/atual/dados` (l.51 e l.57-59, `@SomenteCliente`, PATCH só CLIENTE_GESTOR) e `PATCH /tenants/:id/dados` (l.92-93, MASTER e UPP). Os nomes novos seguem o padrão da base (inglês) e são **a confirmar quando a base terminar**.

Validações (base, `alterarDadosSchema`, `empresas.schema.ts:30-39`): razão social e nome fantasia 2 a 120 caracteres (o `nome` de hoje, l.32); setor 200; diferenciais 2000; público-alvo 1000. CNPJ: 14 caracteres com os dois verificadores conferidos (4ª rodada); **sem** índice único no banco, pode repetir entre empresas. Formato (João, 18/12; fonte: IN RFB 2.229/2024, em vigor desde julho de 2026): os 12 primeiros caracteres podem ser letras (A–Z) ou dígitos e os 2 últimos (verificadores) são sempre dígitos; na conta dos verificadores cada caractere vale o código ASCII menos 48 (dígitos ficam iguais; A=17, B=18...), com os mesmos pesos do CNPJ numérico. Máscara aceita (João, 18/12): a entrada pode vir com pontos, barra e traço (ex.: `12.345.678/0001-95` ou `12.ABC.345/01DE-35`); a normalização tira pontos, barra, traço e espaços nas pontas e passa letras para maiúsculas, depois confere; o valor guardado é sempre o normalizado (14 caracteres, sem máscara); qualquer outro caractere = inválido. CNPJ com os 14 caracteres iguais (ex.: `11111111111111`, `00000000000000`) é recusado (João, 18/12). Funções: `normalizarCnpj`, `cnpjValido` e `conferirCnpj` em `painel/api/src/modulos/empresas/domain/services/cnpj.ts` (branch `feat/joao-funcoes-puras`).
Erros: validação (400); `CAMPO_BLOQUEADO` (403) de `validarCamposEditaveis` (`regras-empresa.ts:27-33`), que hoje bloqueia o cliente no `nome` e passa a não bloquear razão social nem nome fantasia; papel sem edição (403, como em `alterar-dados-empresa.use-case.ts:30`); `CONFIRMACAO_NECESSARIA` ao restaurar com rascunho alterado.
Auditoria: `tenant.dados_alterados` só com nomes de campos (hoje `alterar-dados-empresa.use-case.ts:55`); acrescentar `empresa.publicada` e `empresa.versao_restaurada` (nomes propostos). CNPJ nunca em texto de log.

Pendência de publicação do agente: `EMPRESA_NAO_PUBLICADA` (nome proposto), bloqueante, etapa `revisao` (base, `validacao-publicacao.ts`: `EtapaId` l.12, exemplo de pendência bloqueante na `revisao` l.125). Entra como fato em `FatosValidacao` (l.54). O bloqueio já existe: `PUBLICACAO_BLOQUEADA` (`publicar-agente.use-case.ts:88`).

## 4. Telas

Tela própria "Sobre a empresa", fora do editor. Ponto de partida no antigo: `SobreAEmpresa.tsx` (l.11-42, usa `FormularioDadosEmpresa` com `autoSalvar`, l.32-36) e `_componentes/FormularioDadosEmpresa.tsx`. O auto-salvar vira salvar rascunho + Publicar.

| Estado | O que mostra |
|---|---|
| Vazio | campos em branco; explica que o agente só publica depois de publicar a empresa |
| Rascunho | "alterações não publicadas"; Publicar; Descartar (**PENDENTE**) |
| Publicado | dados vigentes; número e data da versão |
| Bloqueado | CLIENTE_LEITOR: só leitura, sem Publicar nem Restaurar |

Mensagens (rascunho de textos):
- Seção 6: aviso ao publicar a empresa (vale para todos os agentes).
- Seção 7: aviso no editor do agente quando a empresa tem alterações não publicadas; **com link** para quem edita, **sem link** para quem não edita.
- Pendência (texto aprovado): "Publique os dados da empresa antes de publicar o agente."
- Seção 9: instrução sobre a razão social.

Sai do editor: a etapa `empresa` (antigo, `_editor/vocabulario.ts:194` e l.242; `agentes/[id]/conteudo.tsx:28`, l.206, l.469, l.518 e l.558).
Área da Upp: hoje a página da empresa (`(upp)/upp/empresas/[id]/conteudo.tsx`, abas l.51-53) **não tem tela de dados**; o cliente HTTP `salvarDados` (`_api/empresas.ts:58`) existe, mas nenhuma tela o usa (conferido por busca). A tela da Upp para editar e publicar é nova.

## 5. Motor e contrato

- Instruções (base, `montarDadosEmpresaDoPrompt`, `prompt-compiler.ts:486-505`): `Empresa:` (l.493) passa a mostrar o nome fantasia; o bloco "Dados da empresa" ganha a razão social e a instrução da seção 9; **sem CNPJ**; sai a linha de horário (l.497) e a instrução de horário ligada a ela (l.489, l.502; ver `dev-364-horarios.md`); `Produtos e serviços` (l.495) depende da E3.
- Os dados entram a cada mensagem: `DadosEmpresaPromptUseCase` (`dados-empresa-prompt.use-case.ts:12`, `executar` l.15), chamado por `dadosEmpresaParaExecucao` (`agentes.api.ts:74`). Atendimento (`processar-mensagem.use-case.ts:140`) passa a ler a versão publicada; teste (`enviar-mensagem-teste.use-case.ts:129`) lê o **rascunho**.
- Motor (base) só troca marcadores: `injetar_dados_empresa` (`motor/motor/domain/dados_empresa.py:35`), chamado em `motor/motor/application/executar_agente.py:324`; `EntradaExecucao.empresa` (`motor/motor/domain/tipos.py:79`). **Nenhuma mudança no motor prevista**, porque o painel manda o texto pronto. O contrato só muda se o formato de `empresa` mudar.
- `identidadeDeComportamento` (`prompt-compiler.ts:626`) não depende da empresa; sem mudança.

**De outras tasks:** E5 (dono do teste e da revisão: teste usa o rascunho da empresa; publicar agente exige empresa publicada; aviso no editor), E3 (produtos e serviços, T8/C6). Contratos: C2 (ids dos campos), C3 (pendência por parte), C10 (`resumo(parte, config)`).

## 6. Testes a escrever

Unidade: validação de CNPJ (verificadores certos e errados; menos ou mais de 14 caracteres; alfanumérico válido e com verificador errado; letra num verificador; com máscara = válido e normalizado; minúscula normalizada para maiúscula; caractere estranho; 14 caracteres iguais); `validarCamposEditaveis` por papel; bloco "Dados da empresa" (nome fantasia, razão social, sem CNPJ, sem horário); pendência `EMPRESA_NAO_PUBLICADA`.
Integração: salvar rascunho; publicar cria versão e hash; atendimento lê o publicado e o teste lê o rascunho; publicar agente sem empresa publicada falha; leitor não edita, não publica, não restaura; gestor e Upp restauram; RLS nas duas tabelas novas; versão imutável (UPDATE e DELETE recusados); duas empresas com o mesmo CNPJ salvam e publicam sem erro; restaurar versão da empresa muda só o rascunho e o atendimento segue lendo a versão publicada.
Motor: marcador `{{DADOS_EMPRESA_ATUAIS}}` trocado com o texto novo (teste existente na base, `motor/tests/test_execucao.py:830` e l.861; só conferir).
Tela (sem framework no web; roteiro manual): vazio, rascunho, publicado, leitor; aviso no editor com e sem link; tela da Upp.

## 7. Arquivos que serão alterados

Legenda: **(a)** existe hoje, linha conferida (API e motor na base `main` c567a5a; web no antigo f25a563, ainda fora da base); **(b)** só no histórico do antigo; **(c)** novo.

| Tipo | Arquivo | Linhas | Mudança |
|---|---|---|---|
| (a) | `painel/api/prisma/schema.prisma` | `Tenant` 64-102 (67, 73, 76) | saem colunas; models novos |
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
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/SobreAEmpresa.tsx` (antigo) | 11-42 | sai do editor |
| (a) | `painel/web/src/app/_componentes/FormularioDadosEmpresa.tsx` (antigo) | `editarNome` 21, `CHAVES` 35, campos 165-184 | campos novos; sai horário (182-184) |
| (a) | `painel/web/src/app/(app)/agentes/[id]/_editor/vocabulario.ts` (antigo) | 194, 242 | sai etapa `empresa` |
| (a) | `painel/web/src/app/(app)/agentes/[id]/conteudo.tsx` (antigo) | 28, 206, 469, 518, 558 | idem |
| (a) | `painel/web/src/app/_api/empresas.ts` (antigo) | 4-49 (tipos e `LIMITES_DADOS` l.49), 51-58 | cliente da API |
| (a) | `painel/web/src/app/(upp)/upp/empresas/[id]/conteudo.tsx` (antigo) | abas 51-53 | aba de dados nova |
| (c) | tabelas `EmpresaRascunho` e `EmpresaVersao` (próxima migração) | | |
| (c) | use-cases de publicar, listar, comparar e restaurar versão da empresa | | |
| (c) | tela própria "Sobre a empresa" (rota **a conferir**) | | |

## 8. Perguntas abertas

1. Texto do aviso ao publicar a empresa e do aviso no editor: aguardam a Upp (rascunho, seções 6 e 7).
2. Descartar rascunho da empresa: existe?
3. `nome` da conta no login e nas listas: usar o nome fantasia publicado? Antes da 1ª publicação, o que aparece?
4. Dois gestores editando ao mesmo tempo: precisa de revisão de rascunho, como `DraftRevision` do agente?
5. Produtos e serviços: voltam por aqui ou pela E3?
