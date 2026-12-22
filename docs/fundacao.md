# Fundação do repositório: plano

17/12/2026 · Quem monta: João (resposta do time à T1)

**Objetivo:** o sistema antigo funcionando neste repositório, limpo e em modo demonstração, sem nenhuma task da v2. As tasks do documento do Ruda (catálogo, campos novos, etapas novas) entram depois, em cima desta base.

Este documento é o plano, aprovado em 17/12/2026. O andamento de cada etapa está na seção 6.

Abreviações de caminho no projeto antigo (`C:\Users\Admin\Projetos\uppia-antigo`, somente leitura):

| Abreviação | Caminho |
|---|---|
| `API/` | `painel/api/src/` |
| `WEB/` | `painel/web/src/app/` |

---

## 1. Pontos para você aprovar antes de eu começar

São escolhas que o seu pedido deixa em aberto. Em cada uma vai a minha recomendação; sem resposta, sigo a recomendação.

| # | Ponto | Recomendação |
|---|---|---|
| **F1** | **Banco separado do antigo.** Nesta máquina há um container `personalizador-banco` rodando na porta 5442: é o banco do projeto antigo, e o `docker-compose.yml` antigo usa esse mesmo nome e porta. | O repositório novo usa outro container (`personalizador-v2-banco`), outra porta (5452) e outro volume. Nunca me conecto à porta 5442. |
| **F2** | **Como nasce a `0001_inicial`.** As migrações antigas têm SQL que o Prisma não gera sozinho (papéis do banco, regras de isolamento por empresa, gatilhos). Reescrever à mão seria arriscado. | Leio os arquivos das 43 migrações da `main` e das 0047 e 0047a da tag, aplico num banco **descartável dentro do container novo** e extraio o esquema final. Nada roda no banco do antigo. A conferência está na etapa 1. |
| **F3** | **Conta Upp sem id fixo.** No antigo, o id `df436025-…` está em `0006_conta_upp_uuid` e em `painel/api/scripts/lib/seed-dados.mjs:14`, e os scripts acham a conta Upp por ele. | O id é gerado na criação. A conta Upp é achada pela marca `master` da tabela de contas (não existe coluna de tipo, como eu tinha escrito), e o banco garante que só existe uma: índice único `tenants_um_master`. |
| **F4** | **Entrada sempre assinada.** (Mudou em 18/12, item 98 das respostas: a entrada sem assinatura voltou, só para contas cliente e desligada por padrão; a conta Upp segue sempre assinada. Ver `docs/operacao.md`, seção 4.1.) Sem `ENTRADA_SEM_ASSINATURA`, não há mais como entrar sem link assinado, nem no computador do desenvolvedor. No antigo, o `MODO_DEMONSTRACAO` também liberava a entrada sem assinatura. | Em demonstração, a entrada é por link gerado localmente (`npm run link:gerar`), com segredos de desenvolvimento criados pelo `env:gerar`. O `MODO_DEMONSTRACAO` continua só para o canal simulado. |
| **F5** | **Quanto cortar do backend das telas que saem.** Gravações como registro de auditoria, rastro da conversa e contagem de consumo acontecem dentro do processamento de cada mensagem. Arrancá-las obriga a reescrever o núcleo já testado. | **Corte raso:** saem as telas, os arquivos da web que as servem e as rotas de leitura que só elas usam. As gravações e as tabelas ficam. A lista exata está na seção 4. |
| **F6** | **Preços e consumo.** O módulo de preços só é usado para mostrar consumo em reais. Esse consumo aparece na tela de Atividade (que sai) e num bloco da base de conhecimento, "uso da leitura por IA" (`WEB/(app)/bases/_componentes/UsoLeituraIa.tsx`), que fica. | Sai o módulo de preços inteiro, com as duas tabelas e a busca automática da cotação do dólar, que é uma chamada externa. Sai também o bloco de consumo da tela da base. A contagem de consumo continua sendo gravada. |
| **F7** | **Três itens da rodada 4 que não são "papéis da conta MASTER".** (a) A trava que impede os testes de usar um banco que não seja o local (commit `096b174`). (b) Os testes de navegador com Playwright (commit `d05f560`); a `main` antiga não tem nenhum teste de tela. (c) `WEB/_sessao/permissoes.ts` (commit `3b8eca5`), de que a tela de administradores depende. | Trazer os três. O (c) é obrigatório para a tela de administradores funcionar. Dos testes de navegador, não vem o da tela "Uso de IA". |
| **F8** | **Editor do agente.** O documento do Ruda lista como fora do escopo a estimativa de consumo por mensagem e o teto de tokens, que hoje aparecem dentro do editor e do modal de publicar. Não estão na sua lista de telas a tirar. | Ficam como estão na fundação. Saem quando a E5 mexer nessa etapa. |
| **F9** | **Documentos.** `README.md` (939 KB), `docs/architecture.md` e `docs/operacao.md` descrevem muita coisa que sai. | Vêm o contrato painel ↔ motor (`contrato/`), o guia do design system (`docs/design-system/`) e os registros de decisão de arquitetura do que fica, incluindo o da conta MASTER. Escrevo um `LEIAME.md` curto e, na etapa 5, um `docs/operacao.md` só com o que existe aqui. |

---

## 2. O que vem de onde

| Parte | Origem | Observação |
|---|---|---|
| Base do sistema | `main` antiga, commit `f25a563` (migrações até a 0044) | Painel (API e telas), motor, contrato, scripts. |
| Papéis da conta MASTER | Tag `rodada-4-fechamento` (`17dfb67`), só os commits desse assunto, de `c57451a` em diante | Lista na seção 2.1. |
| Esquema do banco | 43 migrações da `main` + 0047 + 0047a | Viram uma migração só, `0001_inicial`. |
| Implantação | `implantacao/` da tag | Duas fases, sem os passos das migrações 0045 e 0046. |

### 2.1 Commits da rodada 4 que entram (papéis da conta MASTER)

| Commit | O que traz |
|---|---|
| `c57451a`, `0c81290` | Migrações 0047 (`upp_role_grants`) e 0047a (endurecimento). Viram parte da `0001_inicial`. Conferi: nenhuma das duas cita tabelas das migrações 0045 ou 0046. |
| `5021e6a`, `81988d3` | Seed concede MASTER só a pessoas fictícias em ambiente local; `preparar-banco` e `restaurar.sh` recriam esse sinal como falso. |
| `05b0635`, `3786935`, `8f5554c`, `caa6eea`, `3089bf4` | Scripts de bootstrap do primeiro MASTER e de quebra de vidro, com as correções de segurança. |
| `42e0d9f` | `implantar.sh` em duas fases e `SEGREDO_ENTRADA_ADMIN`. |
| `cdb7780`, `50e6a68` | Papel lido do livro, `UPP_SEM_ACESSO`, sessão restrita e rotas de administradores. |
| `9e72ec5` | `gerar-env`, `gerar-link-entrada` e ajudantes de teste assinando a conta Upp com `SEGREDO_ENTRADA_ADMIN`. |
| `ef86046`, `1ea2a7c`, `4b391f9` | Tela de administradores da Upp e o estado "sem acesso administrativo". |
| `f586ef3`, `4b026c3`, `b1631ed` | Testes do livro de papéis, dos scripts e das rotas. |

**Risco deste trecho:** esses commits foram escritos em cima de outras mudanças da rodada 4 que não vêm (uso de IA da Upp, provedor da Upp invisível ao cliente, base arquivada). Não é uma cópia direta: aplico a diferença de cada arquivo sobre a versão da `main` e ajusto onde o contexto for outro. Os casos conhecidos:

- `implantacao/implantar.sh` tem uma trava que exige autorizações da migração 0045 (linhas 185 a 199 na tag). Essa trava sai. As outras três ficam: sinal de pessoas fictícias falso, nenhuma linha reservada no livro e pelo menos um MASTER vigente.
- `implantacao/configurar-autorizacoes-upp.sql` e `painel/api/prisma/reversoes/` não vêm.
- `API/modulos/provedores/tests/uso-ia-http.integracao.spec.ts` e `painel/web/e2e/uso-de-ia.spec.ts` não vêm.

### 2.2 O que não vem de jeito nenhum

- As 44 pastas de migração antigas e as migrações 0045 e 0046.
- `ENTRADA_SEM_ASSINATURA` e `ENTRADA_SEM_ASSINATURA_ACEITO`: `API/compartilhado/infrastructure/ambiente.ts:45`, `API/modulos/acesso/application/use-cases/entrar.use-case.ts:49,71-72`, `.env.example:46`, `implantacao/docker-compose.producao.yml:126`, `implantacao/env.producao.exemplo:31`, `implantacao/gerar-env.sh:70` e os testes que dependem dela.
- O id fixo da conta Upp (ponto F3).
- `.claude/agents`, `.claude/hooks`, `agents/`, `docs/changelog.md`, `docs/continuar-trabalho.md`, `docs/release/`, `docs/time/`, `docs/superpowers/`, `docs/produto/`, `docs/aceite-fase-1.md`, `docs/pendencias-de-decisao.md`, `docs/teste-personas.md`, `README.md`, `reference.html` e `Spec consolidada — Personalizador de agentes (v2).md`.
- Scripts que só servem com chamada real: `painel/api/scripts/testar-visao-real.mjs` (pago, OpenAI) e `painel/api/scripts/sondar-uppchannel.mjs` (Uppchannel real).

### 2.3 Código de compatibilidade com formatos antigos

Com o banco começando vazio, não existe versão antiga de agente para ler. A busca por "compatibilidade", "legado" e "formato antigo" achou 25 arquivos candidatos:

- **API, compartilhado:** `domain/config-acoes.ts` (campo `quandoUsar`), `http/sessao.service.ts`, `infrastructure/ambiente.ts`.
- **API, ações:** `domain/acao.ts`, `domain/services/regras-acao.ts`.
- **API, agentes:** `application/use-cases/alterar-rascunho.use-case.ts`, `restaurar-versao.use-case.ts`, `domain/agente.ts`, `domain/config-agente.ts`, `domain/config-padrao.ts`, `domain/services/comparar-configs.ts`, `config-versao.ts`, `prompt-compiler.ts`.
- **API, outros:** `atendimento/domain/rastro.ts`, `atendimento/infrastructure/repositories/rastros.prisma-repository.ts`, `execucao/application/use-cases/consultar-base.use-case.ts`, `execucao/domain/execucao.ts`, `teste/domain/teste.ts`.
- **Telas:** `WEB/(app)/agentes/[id]/_editor/vocabulario.ts`, `WEB/_api/formatacao.ts`, `WEB/_api/teste.ts`, `WEB/_guias/upp.ts`.
- **Motor:** `motor/motor/application/ferramentas.py`, `application/retencao.py`, `domain/tipos.py`.

Nem todo trecho achado é para apagar: parte é compatibilidade entre painel e motor, que continua valendo. Em cada etapa sigo a mesma ordem: copio, deixo os testes passando, removo a compatibilidade com formatos antigos num commit separado e rodo os testes de novo. O que eu remover fica listado no relatório da etapa.

---

## 3. Etapas, na ordem

Uma etapa de cada vez. No fim de cada uma: testes daquela parte em modo demonstração, um commit local e o resultado para você. Sem push.

Modo demonstração em todas: `MOTOR_MODO=demonstracao` (o motor não chama a OpenAI nem exige chave), `MODO_DEMONSTRACAO=true` (canal simulado, nenhum envio pelo Uppchannel) e nenhuma chave real no `.env`.

### Etapa 1: banco e scripts

**Entra:**

- `docker-compose.yml` com nomes e porta novos (F1), `package.json` da raiz, `.env.example` e `scripts/gerar-env.mjs`, com `SEGREDO_ENTRADA_ADMIN` e sem `ENTRADA_SEM_ASSINATURA`.
- `painel/api/package.json`, o arquivo de versões travadas e `prisma/schema.prisma`, com o modelo do livro de papéis e sem as tabelas de preços (F6).
- `painel/api/prisma/migrations/0001_inicial/` (F2).
- `painel/api/scripts/`: `preparar-banco.mjs`, `seed.mjs`, `bootstrap-upp.mjs`, `gerar-link-entrada.mjs`, `lib/seed-dados.mjs` e `lib/catalogo-base.mjs`, nas versões da tag e sem o id fixo (F3).
- Dados que hoje são inseridos por migração passam para o script de dados iniciais: o catálogo de habilidades (migrações 0030, 0031 e 0032) e a conta Upp (0006).

**Como verifico:**

1. **Esquema igual ao antigo.** Monto dois bancos descartáveis: A, com as migrações antigas em sequência, e B, só com a `0001_inicial`. Comparo o esquema extraído dos dois. As únicas diferenças aceitas são as listadas aqui: sem tabelas de preços, sem a conta Upp de id fixo, sem os dados inseridos por migração.
2. `prisma validate` e `prisma migrate status` sem pendência.
3. `npm run banco:preparar` duas vezes seguidas, para provar que repetir não quebra nem duplica.
4. Depois do seed: existe uma conta Upp só, o id dela não é o fixo, o sinal de pessoas fictícias está falso depois do `preparar-banco` e as habilidades do catálogo estão lá.
5. Busca no repositório por `df436025` e por `ENTRADA_SEM_ASSINATURA`: zero resultados.
6. Busca por grafias erradas de Uppchannel em textos e dados iniciais. No antigo achei uma, em `seed-dados.mjs`.

Os testes automáticos do livro de papéis (52, em banco descartável) precisam da estrutura de testes da API e rodam na etapa 2.

### Etapa 2: API

**Entra:** `painel/api/src/` da `main`, com a parte de papéis da tag aplicada, menos o que a seção 4 lista. Também `.dependency-cruiser.cjs`, a configuração de testes e a trava de banco local (F7).

**Como verifico:**

1. `npm run typecheck` e `npm run build`.
2. `npm run verificar:arquitetura`, com as mesmas regras de camadas do antigo.
3. `npm --prefix painel/api test`: testes unitários e de integração, contra o banco novo. A `main` antiga tem 128 arquivos de teste na API, 33 deles de integração. Informo quantos vieram, quantos passaram e quais saíram junto com o que foi cortado.
4. Testes da parte de papéis: livro `upp_role_grants`, bootstrap, quebra de vidro, papel da sessão, rotas por papel e rotas de administradores.
5. A API sobe e `GET /saude` responde.
6. Uma entrada sem assinatura é recusada, para conta cliente e para conta Upp.

### Etapa 3: motor

**Entra:** `motor/` e `contrato/` da `main`, com a trava de banco local nos testes.

**Como verifico:**

1. `uv sync` e `uv run pytest -q` em modo demonstração. O antigo tem 17 arquivos de teste no motor.
2. O motor sobe só em 127.0.0.1 e `GET /saude` responde.
3. O teste do contrato confere o `contrato/manifesto-exemplo.json` gerado pela API desta base.
4. Com banco, API e motor no ar: `npm run testar:aceite` (`scripts/aceite/`, 11 arquivos de teste no antigo), que percorre entrada, empresas, perfis, agentes, base, teste, publicação, atendimento pelo canal simulado e ações. Os cenários das telas e rotas cortadas saem e ficam anotados.
5. Uma conversa de ponta a ponta pelo simulador: a mensagem entra pelo webhook, o motor responde em demonstração e nada sai para fora.

### Etapa 4: telas

**Entra:** `painel/web/` da `main`, com a tela de administradores e o estado "sem acesso administrativo" da tag, menos as telas da seção 4.

Ajustes nas telas que ficam, por causa das que saem:

- Menu do cliente (`WEB/_sessao/CascaCliente.tsx`): sai "Provedores".
- Menu da Upp (`WEB/_sessao/EstruturaUpp.tsx`): saem "Preços e cotação", "Auditoria" e "Ambiente"; entra "Administradores".
- Editor do agente (`WEB/(app)/agentes/[id]/conteudo.tsx:310-312`): saem os atalhos "Atividade e ações" e "Conversas".
- Base de conhecimento: sai o bloco de consumo (F6). O aviso "Ir para Provedores" em `WEB/(app)/bases/_componentes/TestarBase.tsx:242` vira um texto sem link para o cliente.
- Empresas na Área da Upp: saem a aba e o caminho de Conversas (`WEB/(upp)/upp/empresas/[id]/agentes/`).

**Como verifico:**

1. `npm run typecheck` e `npm run web:build`.
2. Testes de navegador (F7): entrada e permissões, agentes, bases, barra lateral, tema, páginas e administradores.
3. Roteiro manual em demonstração, com captura de tela de cada passo:
   - entrar por link assinado como cliente e como Upp;
   - lista de agentes, editor, conversa de teste, publicar, versões e restaurar;
   - bases, integração, habilidades e guias;
   - Área da Upp: empresas, perfis, habilidades e provedores globais, administradores.
4. As rotas das telas cortadas respondem "não encontrado" e não sobra nenhum link para elas.
5. Busca por grafias erradas de Uppchannel nos textos de tela.

### Etapa 5: implantação

**Entra:** `implantacao/` da tag (duas fases, bootstrap do MASTER, quebra de vidro, backup, restaurar, `Caddyfile`, compose de produção, modelo de `.env`), os `Dockerfile` e o `docs/operacao.md` curto.

**Como verifico:**

1. Sintaxe de todos os scripts (`bash -n`) e `docker compose config` no compose de produção, com um `.env` de exemplo.
2. As imagens da API, das telas e do motor constroem localmente.
3. Testes dos scripts de bootstrap e de quebra de vidro em banco descartável (já vêm com a etapa 2; rodo de novo com os scripts no lugar definitivo).
4. Leitura das travas da fase 2 do `implantar.sh`, conferindo que nenhuma cita as migrações 0045 e 0046.

**Fica sem verificar, e anotado:** tudo o que precisa de servidor. Os scripts `instalar-servidor.sh`, `enviar-codigo.sh`, `enviar-imagens.sh`, `implantar.sh`, `restaurar.sh` e `desligar-senha-ssh.sh` não são executados.

---

## 4. O que fica de fora, com o caminho no antigo

Para trazer depois, se o Luciano pedir. Regra do corte (F5): sai a tela, sai o arquivo da web que a serve e sai a rota de leitura que só ela usa. O que grava durante o atendimento fica.

### 4.1 Telas e o que só elas usam

| Item | Telas e arquivos da web | Backend que sai junto | Backend que fica |
|---|---|---|---|
| **Preços e cotação** | `WEB/(upp)/upp/precos/` (com `_componentes/ModalPreco.tsx` e `ModalCotacao.tsx`), `WEB/_api/precos.ts` | Módulo `API/modulos/precos/` inteiro, incluindo `infrastructure/jobs/cotacao-automatica.job.ts` e `infrastructure/adapters/cotacao-dolar.http-adapter.ts` (chamada externa). Tabelas `precos_modelo` e `cotacoes_moeda` (migração 0040). Variáveis `COTACAO_USD_AUTOMATICA` e `COTACAO_USD_SPREAD_PERCENTUAL`. | Nada. |
| **Consumo em reais** | `WEB/_componentes/Consumo.tsx`, `WEB/_api/consumo.ts`, `WEB/(app)/bases/_componentes/UsoLeituraIa.tsx` | `API/modulos/execucao/application/use-cases/consultar-consumo.use-case.ts` e `presentation/controllers/token-usage.controller.ts` | A gravação do consumo (`token_audits`, `vision_usages`) e o teto de tokens por mensagem, que o motor aplica. |
| **Conversas** e "Por que respondeu isso?" | `WEB/(app)/agentes/[id]/conversas/`, `WEB/(upp)/upp/empresas/[id]/agentes/` (com `[agenteId]/conversas/`), `WEB/_componentes/conversas/`, `WEB/_api/conversas.ts` | `API/modulos/atendimento/presentation/controllers/conversas.controller.ts` e `conversas-upp.controller.ts`, com os casos de uso de leitura que só eles chamam | A gravação do rastro (`execution_traces`), o resumo por conversa (`conversation_trace_summaries`, preenchido por gatilho) e a limpeza por prazo (`API/modulos/retencao/`). |
| **Atividade e ações** | `WEB/(app)/agentes/[id]/atividade/`, `WEB/_api/acoes.ts` | `API/modulos/acoes/presentation/controllers/action-logs.controller.ts` e a leitura que só ele usa | O registro de cada ação e a rota interna que o motor chama (`acoes-internas.controller.ts`). |
| **Auditoria** | `WEB/(upp)/upp/auditoria/`, `WEB/_api/auditoria.ts` | `API/modulos/auditoria/presentation/controllers/auditoria.controller.ts` e a consulta que só ele usa | A gravação da auditoria, usada por quase todos os módulos. Se a aba de webhooks das empresas (`WEB/(upp)/upp/empresas/_componentes/AbaWebhooks.tsx`) depender dessa leitura, a parte usada fica. |
| **Ambiente** | `WEB/(upp)/upp/ambiente/`, `WEB/_api/ambiente.ts` | `API/compartilhado/http/ambiente.controller.ts`, se nenhuma outra tela usar | A leitura das variáveis de ambiente (`API/compartilhado/infrastructure/ambiente.ts`). |
| **Provedores do cliente** | O modo "empresa" de `WEB/(app)/provedores/` e o item "Provedores" do menu do cliente | `API/modulos/provedores/presentation/controllers/tenant-provedores.controller.ts` e os casos de uso do provedor da empresa | O catálogo global da Upp (`provedores.controller.ts` e a mesma tela, no modo Upp), `provedores-disponiveis.controller.ts` (lista usada pelo editor) e a leitura da chave pelo motor. |

A lista fecha arquivo por arquivo durante as etapas 2 e 4. Cada relatório de etapa traz o que saiu de fato, e esta seção é atualizada no mesmo commit.

**Como ficou na API (etapa 2), onde a tabela acima dizia "se" ou "que só ele usa":**

- **Conversas:** saíram os dois controllers. O caso de uso de leitura (`atendimento/application/use-cases/conversas.use-case.ts`) ficou: os testes da gravação do rastro leem por ele para conferir o que foi gravado. Nenhuma rota o expõe.
- **Atividade e ações:** saiu o controller. O caso de uso `listar-action-logs.use-case.ts` ficou pelo mesmo motivo (o teste de integração das ações lê por ele). Nenhuma rota o expõe.
- **Auditoria:** saíram o controller e a exportação em CSV (`domain/csv.ts`). A consulta (`listar-auditoria.use-case.ts`) ficou porque a `AuditoriaApi`, usada por outros módulos, depende dela. Desde a DEV-361 (entrega 7, 21/12/2026) ela atende o registro da Upp, em `API/modulos/registro/`: três rotas só para `MASTER` e `UPP` (`GET /tenants/:id/empresa/registro`, `/agents/:agentId/registro` e `/knowledge-bases/:baseId/registro`), com lista fechada de ações e sem conteúdo. A tela geral de auditoria continua fora.
- **Ambiente:** o controller **ficou**. A aba de webhooks das empresas (`AbaWebhooks.tsx`) usa essa rota. Na etapa 4 sai só a tela `upp/ambiente`.
- **Consumo:** além do caso de uso e do controller, saíram `execucao/domain/custo.ts`, `domain/consumo.ts`, o esquema da rota e os dois métodos de soma do repositório (`agregarPorDia`, `agregarTokensPorModelo`), que só a tela usava.
- **Provedores do cliente:** saíram o controller e `provedores-da-empresa.use-case.ts`.

### 4.2 O que fica mesmo sendo "fora do escopo da v2" no documento do Ruda

Não são telas da sua lista e fazem parte do sistema que existe hoje. Ficam na fundação e saem, ou não, nas tasks de cada entregável:

- Estimativa de consumo por mensagem e teto de tokens dentro do editor e do modal de publicar (F8).
- Habilidades de escrita no Uppchannel (criar card no CRM, atualizar contato).
- Memória da conversa, instruções adicionais e mensagem quando há problema.
- Aba de falhas de mensagem nas empresas da Upp (`WEB/(upp)/upp/empresas/_componentes/AbaFalhas.tsx`).
- Criação de agente pelo cliente ("Novo agente" e contador de vagas), etapa de IA e formatação, tela de Habilidades no menu. São itens de "O que não entra", mas tirá-los já é trabalho das tasks E1, E4, E5 e E7.

### 4.3 Testes que não rodam na fundação

| Teste ou verificação | Por quê |
|---|---|
| `painel/api/scripts/testar-visao-real.mjs` | Chamada paga à OpenAI. Não vem. |
| `painel/api/scripts/sondar-uppchannel.mjs` | Consulta o Uppchannel real. Não vem. |
| Leitura de PDF e imagem com modelo real, e a busca na base com o modelo real | Em demonstração o motor e a leitura de documentos usam respostas simuladas. |
| Transferência e conclusão no Uppchannel real | Precisa de token real. Em demonstração vale o canal simulado. |
| Implantação em servidor | Sem servidor e nada em produção. |

---

## 5. Regras que valem em todas as etapas

- Projeto antigo somente leitura: leio arquivos e histórico, não troco de branch, não instalo nada dentro dele e não toco no banco dele (F1).
- Sem chamadas pagas, sem envio real pelo Uppchannel e nada em produção.
- "Uppchannel" com C maiúsculo em texto de tela, documentação e dados iniciais. Nomes dentro do código (variáveis como `UPPCHANNEL_API_URL`, pastas como `uppchannel/`) ficam como estão.
- `.env`, dumps, backups e chaves fora do repositório (`.gitignore` já cobre).
- Commits locais, um por etapa, mais um para a limpeza de compatibilidade quando houver. Sem push.
- Migrações: `0001_inicial` é a fundação. As próximas seguem a regra do time (T4): numeração em sequência, atualizar a `main` antes de criar e, se duas colidirem, quem entrar por último renumera.
- **Desde 18/12/2026 a `0001_inicial` e toda migração já aplicada ficam congeladas.** A v2 entrou em produção com a `0001_inicial` de 794fc5c; mudança de esquema só em migração nova. A primeira foi a `0002_catalogo_e_cards_da_base`, que tirou da `0001_inicial` o que os PRs #4, #7, #9 e #10 tinham posto nela.

---

## 6. Andamento

### Etapa 1: banco e scripts (feita em 17/12/2026)

**O que entrou:** `docker-compose.yml`, `package.json`, `.env.example`, `scripts/gerar-env.mjs`, `painel/api/package.json` com o arquivo de versões travadas, `painel/api/prisma/schema.prisma`, `painel/api/prisma/migrations/0001_inicial/` e `painel/api/scripts/` (`preparar-banco`, `seed`, `bootstrap-upp`, `gerar-link-entrada`, `lib/seed-dados`, `lib/catalogo-base`). Novo: `scripts/verificacao/retrato-do-banco.sql`.

**Como a `0001_inicial` foi feita e conferida (F2):**

1. Banco A, descartável, no container novo: as 43 migrações da `main` antiga mais a 0047 e a 0047a, aplicadas pelo próprio Prisma, na ordem.
2. A `0001_inicial` saiu do esquema final do banco A, sem as tabelas `precos_modelo` e `cotacoes_moeda` e sem a tabela de controle do Prisma.
3. Banco B, descartável: só a `0001_inicial`.
4. Comparação A × B, de duas formas:
   - esquema completo extraído dos dois (com donos e privilégios): **idêntico**, linha a linha, fora as duas tabelas de preços;
   - `scripts/verificacao/retrato-do-banco.sql` nos dois: papéis e seus atributos, donos, RLS ligado por tabela, as 61 políticas de isolamento, os 28 gatilhos, as 12 funções (dono, `security definer`, configuração, privilégios e corpo), privilégios por tabela e por coluna, privilégios padrão, enums, colunas, restrições e índices. **Única diferença: as linhas das duas tabelas de preços.**
5. O banco definitivo foi recriado do zero (papéis criados pelo `preparar-banco`, não à mão) e o retrato dele também bateu com o do banco A.

Para repetir a conferência depois de uma migração nova: `docker exec -i personalizador-v2-banco psql -U upp_dono -X -q -d <banco> < scripts/verificacao/retrato-do-banco.sql`, antes e depois, e comparar as duas saídas.

**Dados que as migrações antigas inseriam:** num banco novo eram 7 habilidades (migrações 0030 a 0032), a configuração `retencao.dias` (0035) e um preço de modelo (0040). As 7 habilidades já estavam em `lib/seed-dados.mjs`, com os mesmos valores (conferido linha a linha). A `retencao.dias` não estava: foi acrescentada. O preço sai junto com a tabela. A conta Upp de id fixo (0006) não existe mais.

**Conta Upp (F3):** id gerado pelo banco; achada por `master`. O índice único `tenants_um_master` já existia no antigo e está na `0001_inicial`: a tentativa de criar uma segunda conta Upp é recusada pelo banco (testado).

**Entrada (F4):** o seed não imprime mais link sem assinatura. `npm run link:gerar -- upp --pessoa-id demo-upp` acha a conta Upp no banco e assina com `SEGREDO_ENTRADA_ADMIN`; para conta cliente, `npm run link:gerar -- <id>` assina com `UPPCHANNEL_SEGREDO_ENTRADA`.

**Verificações:**

| Verificação | Resultado |
|---|---|
| Esquema A × B | Igual, fora as tabelas de preços |
| `prisma validate` e `prisma migrate status` | Válido; sem pendência |
| `npm run banco:preparar` duas vezes | A segunda não cria nem altera nada (zero linhas novas) |
| Preparação como produção, em banco descartável, duas vezes | 1 conta Upp, 11 habilidades (só as implementadas), 2 perfis, nenhuma empresa de demonstração, livro de papéis vazio, sinal de pessoas fictícias **falso** |
| Preparação em desenvolvimento | 1 conta Upp, 2 empresas de demonstração, 17 habilidades, 3 administradores fictícios no livro, sinal **verdadeiro** (é o esperado em máquina local; fora dela o `preparar-banco` força falso) |
| Busca por `df436025` e `ENTRADA_SEM_ASSINATURA` fora de `docs/` | Zero |
| Grafia de Uppchannel | Uma correção, em `lib/seed-dados.mjs`, pela regra daquele dia (C maiúsculo). A regra mudou em 17/12: ver "Antes da etapa 3", item 3 |

**Achados no caminho:**

- **Defeito no antigo (tag `rodada-4-fechamento`):** `painel/api/scripts/preparar-banco.mjs` usa `aceitaPessoasFicticias` e `definirSinalPessoasFicticias` sem importá-las. Fora de desenvolvimento o script pararia com erro depois das migrações. Aqui a importação foi acrescentada, e o caminho de produção foi executado.
- **O esquema do Prisma não descreve tudo o que há no banco** (herdado do antigo): 7 índices, um detalhe de uma chave estrangeira e dois valores padrão existem só em SQL. Uma migração gerada automaticamente pelo Prisma tentaria apagar esses índices. Regra para o time: toda migração nova é escrita ou revisada à mão.
- A habilidade antiga `transferir_atendimento` ("Legada", fora da escolha de todos) continuava nos dados iniciais. Saiu na limpeza de compatibilidade da etapa 2 (ver abaixo).
- Portas da API (3101), das telas (3100) e do motor (8100) seguem iguais às do antigo. Os dois projetos não sobem ao mesmo tempo nessas portas; o banco, sim (5452 aqui, 5442 lá).

**Ficou para a etapa 2:** os 52 testes automáticos do livro de papéis, que precisam da estrutura de testes da API.

### Etapa 2: API (feita em 17/12/2026)

**O que entrou:** `painel/api/src/` da `main` antiga, a parte de papéis da conta MASTER aplicada por cima, `.dependency-cruiser.cjs`, `nest-cli.json`, os `tsconfig`, `vitest.config.mts` e `vitest.setup.ts`. Vieram antes da hora, porque os testes da API leem esses arquivos: a pasta `contrato/` e três SQL de `implantacao/` (`bootstrap-master.sql`, `quebra-de-vidro-master.sql`, `normalizar-tx-id.sql`).

**Papéis (P9):** 34 arquivos novos vieram da tag e 36 arquivos que existiam nos dois lados foram juntados por comparação de três pontos (a `main`, a tag e o commit anterior à rodada). Nenhum conflito. Um arquivo da tag não veio (`provedores/tests/uso-ia-http.integracao.spec.ts`), porque testa uma parte que não existe na `main`.

**Entrada sempre assinada (F4):** o caminho sem assinatura foi apagado do código, não só desligado. Não existem mais a variável `ENTRADA_SEM_ASSINATURA`, o aceite dela nem o motivo "demonstração sem assinatura". Link sem assinatura é recusado em qualquer modo, com o motivo `sem_assinatura` na auditoria.

**Trava do banco de teste (F7):** os testes só rodam contra banco local na porta 5452. A porta 5442 (banco do projeto antigo) deixou de ser aceita.

**Testes:**

| | Arquivos | Testes |
|---|---|---|
| Na `main` antiga | 128 (33 de integração) | |
| Vieram da `main` | 117 | |
| Não vieram (saíram com o que foi cortado) | 11 | |
| Vieram da tag (papéis e trava do banco) | 20 | |
| **Total depois da etapa 2** | **137** (37 de integração) | 2.301 |
| Rodaram e passaram | 136 | 2.294 |
| Pulados | 1 | 6 |
| Marcado "a fazer" já no antigo | | 1 |
| Falharam | 0 | 0 |

- **Os 11 que não vieram**, todos de telas e rotas cortadas: `precos/tests/` (3 arquivos), `execucao/tests/consumo.integracao`, `custo` e `consumo-por-mensagem`, `atendimento/tests/conversas-http.integracao` e `conversas-limite`, `auditoria/tests/auditoria-http.integracao` e `csv`, `provedores/tests/provedores-da-empresa`.
- **O pulado:** `acoes/tests/motor-e2e.spec.ts` (6 testes). Ele sobe o motor de verdade, que só chega na etapa 3. Fica anotado para rodar lá.
- **O "a fazer":** `administradores-upp.http.integracao.spec.ts`, linha 162. Já estava assim na tag: quem acabou de receber o papel MASTER só o vê depois de 15 segundos.
- **Livro de papéis:** os dois arquivos (`upp-role-grants.integracao` e `bootstrap-master.integracao`) somam hoje 61 testes, todos passando. Eram 52 quando o plano foi escrito; a tag final tem 9 a mais.
- **Testes alterados**, sempre por um destes motivos (rota cortada, id fixo da conta Upp, entrada sem assinatura, porta e nome do banco, e a configuração `retencao.dias` que os dados iniciais passaram a criar): 13 arquivos e um arquivo auxiliar. Nenhum teste foi afrouxado para passar.
- Uma das rodadas completas teve 4 falhas por tempo esgotado nos testes que criam banco descartável; rodados de novo, sozinhos e na rodada completa seguinte, passaram. **Causa encontrada e corrigida depois:** ver "Antes da etapa 3", abaixo.

**Outras verificações:**

| Verificação | Resultado |
|---|---|
| `npm run typecheck` e `npm run build` | Sem erro |
| `npm run verificar:arquitetura` | Nenhuma violação (466 módulos) |
| A API sobe em demonstração e `GET /saude` responde | 200 |
| `POST /auth/entrar` sem assinatura, conta cliente e conta Upp | 401 nas duas |
| O mesmo link com assinatura | 200 e cookie de sessão nas duas |
| O mesmo link com a assinatura retirada | 401 nas duas |
| `npm run banco:conferir` | 13 índices no lugar |

**Limpeza de compatibilidade (commit separado, testes rodados de novo: 135 arquivos e 2.286 testes passando, o mesmo 1 arquivo pulado):**

- **Habilidade antiga `transferir_atendimento`.** Saiu dos dados iniciais (em desenvolvimento o catálogo passa de 17 para 16 habilidades; em produção continua 11, porque ela já não era instalada), das regras do gateway, da restauração de versão e dos filtros de "habilidade retirada" em agentes, perfis e habilidades. Antes de tirar, conferi o que dependia dela:
  - **A ação interna `transferir_atendimento` do gateway continua.** As duas habilidades novas (`transferir_para_equipe` e `transferir_para_atendente`) chamam essa mesma ação, e ela está no índice de idempotência do banco. O nome é igual ao da habilidade antiga, mas são coisas diferentes.
  - Nenhum fluxo de tela ou de API dependia da habilidade: ela já era escondida de todas as listagens e descartada ao gravar.
  - O único fluxo que ainda a usava era o de versões publicadas antes de 15/12/2026, que não existem num banco novo.
  - Uma chave `transferir_atendimento` que apareça num rascunho agora é tratada como qualquer habilidade fora do catálogo: vira a pendência "habilidade não está mais disponível".
  - O parâmetro por chave (`destino`) deixou de ser aceito na transferência; vale só tipo e id.
  - 1 arquivo de teste saiu (`agentes/tests/habilidades-retiradas.spec.ts`, que testava só o mecanismo removido) e 13 foram ajustados para as duas habilidades novas, mantendo o que cada um conferia (ordem da despedida, limite de destinos, auditoria, modo teste).
- **Variáveis `HELENA_API_URL` e `HELENA_RPS`:** não são mais lidas. Valem só `UPPCHANNEL_API_URL` e `UPPCHANNEL_RPS`.

**Compatibilidade que ficou, de propósito, para sair junto com o motor (etapa 3).** São formatos que o painel e o motor tratam em par. Tirar só de um lado deixaria os dois fora de sincronia, e o teste que exercita os dois juntos (`motor-e2e`) só roda na etapa 3:

- "Registrar no CRM" no formato antigo (uma habilidade liberando as quatro ações do CRM) e os parâmetros por chave de etiqueta, etapa e motivo: `acoes/domain/services/regras-acao.ts`, `compartilhado/domain/config-acoes.ts` (`converterCrmLegado`, `quandoUsar`), `agentes/application/use-cases/restaurar-versao.use-case.ts`.
- Campos opcionais para "motor antigo" na resposta do motor (`execucao/domain/execucao.ts`, `motor-http.schema.ts`, `atendimento/domain/rastro.ts`, `teste/domain/services/formatacao-teste.ts`).
- Chaves antigas mantidas no cálculo do hash do rascunho (`agentes/domain/hash.ts`) e seções ausentes em versões antigas (`config-padrao.ts`, `comparar-configs.ts`).
- O texto do `contrato/README.md` ainda descreve os formatos antigos; é atualizado quando o lado do motor sair.

**Resolvido em 17/12/2026 (commit c567a5a):** a v2 começa do zero, então essa compatibilidade saiu dos dois lados ao mesmo tempo, e o `contrato/README.md` descreve só o formato atual. Ficaram, por serem só do painel e não mudarem nada para o motor: a chave `apelido` no cálculo do hash do rascunho (`agentes/domain/hash.ts`) e o padrão de memória "sessao" em `comparar-configs.ts`.

**Pergunta em aberto (não decidi sozinho):** o canal Uppchannel é gravado no banco com o valor interno `helena` (`compartilhado/domain/canal-gravado.ts`), e existe um conversor que troca "Helena" por "Uppchannel" ao exibir linhas antigas (`compartilhado/domain/nome-do-canal.ts`). Nada disso aparece em tela, documentação ou dados iniciais. Com o banco começando vazio daria para gravar `uppchannel` desde o início e apagar o conversor, mas isso muda o contrato com o motor e os dados gravados. Fica como está até você decidir.

**Decidido em 17/12/2026:** o canal é gravado como `uppchannel` desde o início (`0001_inicial`, padrão de `agents.canal_tipo`), e o conversor saiu (commit 73570a3).

**Achados no caminho:**

- **Tentativa de conexão ao banco do projeto antigo, por engano.** O teste `bootstrap-master.integracao.spec.ts` veio da tag com o nome do container antigo (`personalizador-banco`) como padrão. Na primeira rodada ele executou `docker exec personalizador-banco` e tentou abrir, com `psql`, bancos descartáveis de nome `teste_0047_...`, que não existem lá. O log do container antigo mostra só a recusa (`database "teste_0047_..." does not exist`): **nada foi lido nem gravado**. O padrão foi trocado para `personalizador-v2-banco` e a trava da porta 5442 foi fechada.
- **Os testes de integração gravam no banco de desenvolvimento.** Depois de uma rodada sobram empresas de nome "Teste ...". É herdado do antigo. O banco local foi recriado do zero ao fim da etapa (1 conta Upp, 2 empresas de demonstração, 16 habilidades). Para limpar depois de rodar os testes: recriar o banco e rodar `npm run banco:preparar`.
- **Nesta máquina (Windows):** o Controle Inteligente de Aplicativos bloqueia o componente nativo que os testes usam para compilar (SWC). Não contornei o bloqueio: o `vitest.config.mts` usa a versão em WebAssembly do mesmo compilador (`@swc/wasm`) quando a nativa não carrega. No Linux e no CI segue a nativa. Os testes também precisam ser chamados de um caminho com a letra da unidade maiúscula (`C:/...`). Os dois avisos vão para o `LEIAME.md`. **Atualização (18/12/2026):** o `npm test` da API (e o `testar:api`) passa por `painel/api/scripts/vitest.mjs`, que sobe o vitest com a letra maiúscula. Com `c:\...` minúsculo, o Node carregava o vitest por `file:///c:/...` e o Vite resolvia o `import 'vitest'` dos testes como `file:///C:/...`: duas cópias do runner, e todo `describe` falhava com "Cannot read properties of undefined (reading 'config')". `npx vitest` direto continua exigindo `C:`.
- A `0001_inicial` não mudou nesta etapa.

### Antes da etapa 3 (17/12/2026)

**1. Referências ao banco do projeto antigo (container `personalizador-banco`, porta 5442).** Procurei no repositório inteiro.

| Onde | O que era | O que fiz |
|---|---|---|
| `docker-compose.yml` | Comentário citando o container e a porta do antigo | Reescrito: cita só o container e a porta desta versão |
| 5 arquivos de teste da API (`ambiente.spec.ts`, `administradores-upp.use-cases.spec.ts`, `entrar.use-case.spec.ts`, `loopback.spec.ts`, `validar-sessao.service.spec.ts`) | A porta 5442 dentro de endereços de mentira, usados só para conferir texto (nenhum abria conexão) | Trocada por 5452 (12 linhas) |
| `bootstrap-master.integracao.spec.ts` | Roda o `psql` de dentro do container, fora do alcance da trava de banco de teste | Antes de qualquer `psql`, o teste confere que o container informado publica a mesma porta que a trava aprovou. Container de outro banco é recusado |
| Este documento (F1, nota das portas, F7 e o achado da etapa 2) | Explicações e o registro do engano | **Mantidas**, como registro do porquê do banco separado |

Nenhum código, script ou configuração aponta mais para o container ou a porta do antigo.

**2. Testes instáveis.** Rodei a suíte inteira três vezes seguidas, amostrando o banco, antes e depois da correção.

| | Rodada 1 | Rodada 2 | Rodada 3 |
|---|---|---|---|
| **Antes:** resultado | passou | **3 testes falharam** e 2 erros soltos de conexão | passou |
| Antes: tempo | 38,0 s | 90,1 s | 41,0 s |
| Antes: checkpoints forçados no banco | 73 | 69 | 72 |
| Antes: maior checkpoint | 135,6 s | 21,4 s | 9,8 s |
| **Depois:** resultado | passou | passou | passou |
| Depois: tempo | 16,8 s | 16,5 s | 17,2 s |
| Depois: checkpoints forçados no banco | 2 (no fim) | 2 (no fim) | 2 (no fim) |
| Depois: maior checkpoint | 0,2 s | 0,4 s | 0,8 s |

Uma quarta rodada depois da correção também passou (16,9 s). Depois da correção são 137 arquivos (136 passam, 1 pulado) e 2.291 testes passando.

- **Quais estouravam:** os que criam banco descartável para o livro de papéis. Na rodada 2: `upp-role-grants.integracao` (I1) e `bootstrap-master.integracao` (I5), os dois com "Hook timed out in 20000ms" na preparação do teste. Em rodadas anteriores, também `administradores-upp.repositorio.integracao`. Mesmo quando passavam, esses dois testes levavam 11 segundos, de um limite de 20.
- **Por quê (disputa de banco, com testes em paralelo):** cinco arquivos de teste apagavam e recriavam um banco inteiro **a cada teste** (73 vezes por rodada), e cada arquivo migrava o seu próprio banco-modelo no começo (7 migrações ao mesmo tempo). No Postgres, apagar um banco (`DROP DATABASE`) força um checkpoint do servidor inteiro, que só termina depois de gravar em disco todos os arquivos criados desde o checkpoint anterior. O primeiro deles encontrava mais de 3.000 arquivos recém-criados e levava de 7 a 21 segundos no Docker do Windows. Enquanto isso, os outros arquivos de teste ficavam na fila para criar e apagar os seus bancos (7 sessões paradas ao mesmo tempo) e o limite de 20 segundos estourava.
- **Efeitos colaterais do mesmo problema:** com a preparação interrompida, uma conexão ficava aberta num banco que era apagado em seguida, e isso virava os 2 erros soltos (`57P01`). E o servidor travado atrasava testes de outros módulos que medem tempo: `acoes-card-concorrencia` falhou com 4,9 s onde o normal é 0,7 s.
- **O que não era:** conexões não se esgotaram (pico de 69 em 100) e dados que sobram de uma rodada para outra não causam o estouro (ver abaixo).
- **Correção (a causa, sem mexer em tempo limite):**
  1. Um banco-modelo só por execução, migrado uma vez; quem chega junto espera por uma trava do próprio banco.
  2. Cada arquivo de teste usa **um** banco e, entre um teste e outro, o devolve ao estado de cópia nova: apaga as linhas, zera as sequências e confere um "retrato" do esquema (funções, privilégios, gatilhos, políticas de isolamento, restrições). Se o teste mexeu no esquema, o retrato não bate e o teste seguinte recebe uma cópia nova.
  3. Nenhum banco é apagado durante os testes. A remoção acontece uma vez, depois do último teste (`vitest.global.ts`), todos juntos.
  4. Um teste novo (`banco-descartavel.integracao.spec.ts`, 5 testes) prova a própria limpeza: esvazia até o livro imutável, derruba sessão pendurada e não reaproveita banco com função trocada, gatilho desligado ou privilégio novo.
- **Arquivos:** `painel/api/vitest.global.ts` e `src/compartilhado/tests/bancos-da-rodada.ts` (novos), `vitest.config.mts`, `src/modulos/acesso/tests/banco-descartavel.ts`, `app-descartavel.ts` e três arquivos de teste que trocaram duas linhas (apagar e recriar) por uma (limpar). Nenhum teste do livro foi alterado no que confere.
- **Bancos criados e apagados por rodada:** de 85 para 16. Nenhum sobra no fim.

**O que continua valendo observar (medido, não corrigido):**

- **Dados que sobram no banco de desenvolvimento.** Os testes de integração dos outros módulos gravam no banco `personalizador` e não apagam tudo, porque várias tabelas são imutáveis. Cada rodada deixa 5 empresas "Teste ...", 48 agentes, 86 linhas de auditoria e cerca de 560 itens de revisão de base. Não causa estouro de tempo hoje (o antigo já era assim). **Proposta, se você quiser:** rodar a suíte inteira numa cópia descartável por execução, que agora custa um banco a mais. Para limpar à mão: recriar o banco e rodar `npm run banco:preparar`.
- **Conexões:** pico de 75 a 79 em 100 durante a suíte (16 arquivos de teste em paralelo). Há folga, mas é o número a olhar se aparecer "too many clients".
- **Testes que medem tempo de relógio:** há 17 conferências desse tipo na suíte. A de `acoes-card-concorrencia` tem folga de 0,65 s e só falhou com o servidor travado; depois da correção ficou entre 0,73 e 0,74 s nas rodadas medidas.

**3. Regra de grafia (nova; substitui a anterior).** O produto se escreve **Uppchannel**, com c minúsculo, em todo texto visível: telas, documentação, dados iniciais e mensagens. O valor interno, gravado no banco e usado no contrato, é `uppchannel`. Nomes de variável de ambiente continuam em maiúsculas (`UPPCHANNEL_API_URL`).

Passei o repositório inteiro: **325 trocas em 78 arquivos.**

| Onde | Arquivos | Em texto | Em nome de código |
|---|---|---|---|
| API, código (`painel/api/src`, fora dos testes) | 45 | 112 | 65 |
| API, testes | 23 | 63 | 37 |
| API, esquema e scripts (`schema.prisma`, `gerar-link-entrada.mjs`, `seed-dados.mjs`) | 3 | 7 | 0 |
| `docs/` (`fundacao.md` 12, `plano-v2-joao.md` 8, `respostas-luciano-2026-12-17.md` 1) | 3 | 21 | 0 |
| `contrato/` (`README.md` 11 e 2 identificadores em `casos-mascara-telefone.json`) | 2 | 11 | 2 |
| `implantacao/bootstrap-master.sql` | 1 | 1 | 0 |
| `.env.example` | 1 | 6 | 0 |
| **Total** | **78** | **221** | **104** |

- **"Em texto"** são comentários, mensagens, descrições de teste e documentação. **"Em nome de código"** são nomes de classe, tipo e função (por exemplo, a classe `ClienteUppchannel`, que tinha o C maiúsculo), trocados para o repositório ter uma grafia só e uma busca pela grafia antiga não achar nada.
- Um desses nomes é campo de resposta da API: `equipeUppchannelId`, na lista de envios simulados. A tela que o lê chega na etapa 4 e passa pela mesma troca.
- Os 2 identificadores do contrato tinham o nome separado por hífen e viraram `uppchannel-pipe-...`. Só aquele arquivo os usa.
- Dados iniciais: o campo "produtos" da conta Upp voltou a "Uppchannel+ e Personalizador de agentes".
- **Não mexi:** `docs/referencia/` (os dois PDFs e o protótipo do William são material de referência; o protótipo não tem a grafia antiga), o `.env` local (não é versionado) e o projeto antigo.
- O que já estava certo ficou como estava: 111 ocorrências de `uppchannel` (pastas, nomes de arquivo e valores internos) e os nomes de variável `UPPCHANNEL_*`.
- Os documentos trazidos dos branches do notebook entraram na passada: 1 troca em `respostas-luciano-2026-12-17.md`; os dois mapeamentos não tinham a grafia antiga.
- Depois da troca: tipos sem erro, arquitetura sem violação e a suíte inteira passando (136 arquivos, 2.291 testes).
- A etapa 3 (motor) e a etapa 4 (telas) trazem mais arquivos do antigo; a mesma troca é aplicada neles na chegada.

### Etapa 3: motor (feita em 18/12/2026)

**Testes da API com menos paralelismo.** Mesmo depois da correção dos bancos descartáveis e do worker desligado nos testes, 2 de 11 rodadas com o paralelismo padrão falharam por estouro de tempo em vários arquivos ao mesmo tempo (40 s e 60 s de duração, uma transação de 17,8 s com o banco respondendo normalmente: lentidão da máquina, Windows + Docker, não do código). Com no máximo 2 arquivos de teste ao mesmo tempo (`--maxWorkers=2`):

| Rodada | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Resultado | passou | passou | passou | passou | passou |
| Tempo | 67,9 s | 69,2 s | 68,8 s | 71,9 s | 68,0 s |

As 5 passaram limpas (2.271 testes). O limite ficou fixo em `painel/api/vitest.config.mts` (`maxWorkers: 2`), para a suíte inteira: o vitest não separa o número de processos por grupo de arquivos, e os de integração estão espalhados por todos os módulos. **Custo:** a suíte passa de cerca de 17 s para cerca de 70 s. Para uma rodada rápida e local, `npx vitest run --maxWorkers=8` volta ao comportamento anterior, sabendo do risco.

**O que o "Registrar no CRM" antigo fazia e o que cobre cada coisa hoje.** No antigo (`main` f25a563), o formato antigo só valia para versões publicadas antes de 15/12/2026; a tela do antigo já não o oferecia. Abreviações: `AC` = `painel/api/src/modulos/acoes/tests/`, `AG` = `painel/api/src/modulos/agentes/tests/`, `MT` = `motor/tests/`.

| O que existia no "Registrar no CRM" | Como é hoje | Teste que cobre |
|---|---|---|
| Uma habilidade (`criar_card_crm`) liberando até quatro ações | Quatro habilidades: `criar_card_crm`, `alterar_card_crm`, `anotar_card`, `marcar_resultado_card` | `AC/acoes-por-habilidade.spec.ts` "criar não libera mover, anotar nem resultado…" e "criar_card_crm sozinha libera só criar…"; `AG/habilidades-crm.spec.ts` "cada habilidade ligada traz só o seu trecho e a sua ferramenta"; `MT/test_habilidades_separadas.py::test_cada_ferramenta_so_existe_com_a_sua_habilidade`, `MT/test_acoes_crm.py::test_so_as_ferramentas_das_habilidades_ligadas` |
| Criar card com painel e etapa, contato e sessão; vínculo do card com a conversa | Igual, por id | `AC/acoes-crm.spec.ts` "cria o card na etapa informada…", "segunda criação na mesma conversa…"; `AC/acoes-por-id.spec.ts` "sem configuração: as quatro ações…" |
| Criar sem etapa caía na primeira etapa da configuração | Etapa obrigatória; o agente consulta `consultar_painel_crm` e manda o `etapa_id` | `AC/acoes-crm.spec.ts` "sem a habilidade, ou sem etapa informada…: recusa"; `AC/acoes-por-id.spec.ts` "com limite: … sem etapa_id o card não é criado" |
| Limite: painel fixo e etapas permitidas | `criar_card_crm: { painel, etapas }` | `AC/acoes-por-habilidade.spec.ts` "criar com limite exige painel E etapa da lista…"; `AC/acoes-por-id.spec.ts` "com limite: painel, etapas e motivos restritos…" |
| Mover só com `permitirMover`; etapas da lista | Habilidade `alterar_card_crm`, com `etapas` opcional | `AC/acoes-crm.spec.ts` "mover: etapa fora da lista é recusada…; sem a habilidade recusa"; `AC/acoes-por-habilidade.spec.ts` "mover com limite…" |
| Anotar só com `permitirAnotar` | Habilidade `anotar_card` | `AC/acoes-crm.spec.ts` "anotar: grava no card vinculado; recusa vazio, acima de 1000 e sem a habilidade" |
| Ganho e perdido, cada um com a sua permissão; motivo obrigatório no perdido; motivos da lista | Habilidade `marcar_resultado_card` com `permitirGanho` e `permitirPerdido` (padrão: os dois; restrição restaurada em 18/12 (João)); perdido exige `motivo_id`, da lista quando há `motivos` | `AC/acoes-crm.spec.ts` "resultado: sem a habilidade não marca; perdido exige um motivo_id da lista…"; `AC/acoes-por-habilidade.spec.ts` "resultado: ganho e perdido valem os dois…" |
| Etapa e motivo por chave da configuração (`etapa`, `motivo`) | Só por id, obtido nas consultas | `AC/acoes-crm.spec.ts` (todos os casos por id); `MT/test_habilidades_separadas.py::test_ferramentas_de_crm_chamam_o_gateway_com_ids`; `MT/test_acoes_crm.py::test_parametros_das_ferramentas` |
| `acoes_crm` no manifesto dizia quais ferramentas o motor montava | O motor monta uma ferramenta por habilidade presente em `habilidades` | `MT/test_acoes_crm.py::test_so_as_ferramentas_das_habilidades_ligadas`; `AG/habilidades-crm.spec.ts` "quem não liga nenhuma tem o mesmo prompt e o mesmo manifesto…" |
| Consultas `listar_paineis_crm` e `consultar_painel_crm` com os limites | Existem com criar, mover ou resultado; etapas = união dos limites de criar e mover; motivos só com resultado | `AC/acoes-por-habilidade.spec.ts` "as consultas do CRM existem com criar, mover ou resultado…" e "consultar_painel_crm: etapas = união…"; `MT/test_consultas_catalogo.py::test_consultar_painel_devolve_etapas_e_motivos` |
| Mover, anotar e resultado só sobre card criado por este agente (`CARD_INEXISTENTE`) | Igual | `AC/acoes-crm.spec.ts` "sem card vinculado: erro claro CARD_INEXISTENTE…", "o vínculo de um agente não vale para outro agente…"; `AC/acoes-por-id.spec.ts` "CARD_INEXISTENTE não gasta a tentativa…" |
| Duas criações juntas na mesma conversa viram uma só (trava) | Igual | `AC/acoes-card-concorrencia.integracao.spec.ts` (6 testes); `AC/trava-card-conversa.spec.ts` (9 testes) |
| Uma execução de cada ação por mensagem; recusa de parâmetro não gasta a tentativa | Igual | `AC/acoes-crm.spec.ts` "a mesma ação duas vezes na mesma execução…"; `MT/test_acoes_crm.py::test_cada_acao_so_e_tentada_uma_vez_por_execucao` e `::test_recusas_locais_nao_chegam_ao_gateway_nem_gastam_a_tentativa` |
| Teste e demonstração simulados, com vínculo fictício | Igual | `AC/acoes-crm.spec.ts` "teste: tudo simulado…", "demonstração (canal simulado)…"; `AC/acoes-teste-catalogo-real.spec.ts` "ações com efeito continuam simuladas…" |
| Auditoria só com ids e a chave da etapa ou do motivo | Igual | `AC/acoes-crm.spec.ts` "auditoria sem título, descrição nem contato…" |
| Card órfão (vínculo que não grava) | Igual | `AC/acoes-crm.spec.ts`, bloco "card órfão (pendência 4.2)", 4 testes |
| Prompt explica o uso por id e manda consultar antes; nenhum id no prompt | Igual, um trecho por habilidade | `AG/habilidades-crm.spec.ts` "com limite o prompt avisa…; nenhum id, nome, etapa ou motivo vai ao prompt" e "mover, anotar e marcar resultado dizem que o card precisa ter sido criado…" |
| Restaurar versão antiga ligava as quatro habilidades conforme as permissões | Não existe versão antiga na v2; a versão volta como foi publicada | `AG/restaurar-crm.spec.ts` |
| `quandoUsar` nas etapas | Não existe | Nenhum: no antigo o campo só era guardado; não ia ao prompt nem ao motor |

**O que deixou de existir sem equivalente:** nada. O registro de 15/12 dizia que a restrição "só ganho" ou "só perdido" tinha saído; isso estava errado e a restrição voltou: restrição restaurada em 18/12 (João). Agora ela fica na própria habilidade, `marcar_resultado_card: { permitirGanho?, permitirPerdido?, motivos? }`, com os nomes do antigo (`resultado.permitirGanho` e `resultado.permitirPerdido` do "Registrar no CRM") e padrão nos dois resultados. A API recusa a configuração com os dois desligados e o gateway recusa o resultado não liberado; o motor monta a ferramenta só com o que está liberado (contrato, §3.4 e §3.6). Testes: `AC/acoes-por-habilidade.spec.ts` "resultado restrito…", `AG/habilidades-crm.spec.ts` "resultado: permitirGanho e permitirPerdido…" e "manifesto: `resultados_card`…", `MT/test_acoes_crm.py::test_so_ganho_monta_a_ferramenta_sem_perdido_nem_motivo` e o aceite `scripts/aceite/crm-resultado.test.mjs`.

**Para a etapa 4:** o editor do antigo ainda repassa `quandoUsar` em etapas e destinos quando o dado já o traz. Com os esquemas estritos de agora, esse campo invalida a configuração; ao trazer a tela, o editor deixa de ler e de enviar `quandoUsar`, `tipo`, `permitirMover`, `permitirAnotar` e `resultado` (o do `criar_card_crm`). A escolha de resultado volta na habilidade de marcar ganho ou perdido (`permitirGanho`, `permitirPerdido`).

**Testes de aceite (`npm run testar:aceite`).** Vieram de `scripts/aceite/` da `main` antiga (f25a563), com três commits da tag `rodada-4-fechamento` aplicados por cima: 096b174 (trava que só deixa os aceites usarem o banco local), 9e72ec5 (a conta Upp entra com `SEGREDO_ENTRADA_ADMIN`) e b1631ed (aceite dos administradores da Upp). Não vieram 79ff687 nem ae9af09, que dependem da IA da Upp e de outras mudanças da rodada 4 que ficaram fora.

Resultado, com banco, API (`node dist/main.js`, modo demonstração, worker ligado) e motor (`MOTOR_MODO=demonstracao`) no ar em 127.0.0.1: **111 testes em 14 arquivos, 111 passaram**, em duas rodadas seguidas (44 s e 46 s). Nenhuma chamada paga e nenhum envio real: o motor respondeu em demonstração e os envios ficaram no canal simulado.

O que mudou ao trazer, e por quê:

| Mudança | Motivo |
|---|---|
| Trava do banco: porta padrão 5452 e um caso novo que recusa a 5442 | 5452 é o banco da v2; 5442 é o do projeto antigo e nunca pode ser alvo. |
| Id da conta Upp lido do banco (`idDaContaUpp`, como dono) | Na v2 a conta Upp não tem id fixo: o banco gera na criação. |
| Auditoria conferida direto na tabela `audit_logs` (`consultarAuditoria`), não por `GET /audit-logs` | A rota saiu com a tela de Auditoria (seção 4.1); a gravação ficou, e é ela que os aceites conferem. Os mesmos eventos de antes continuam conferidos. |
| Saem das listas de rotas `/audit-logs`, `/tenant/providers`, `/token-usage`, `/action-logs` e `/upp-ai/authorizations` | As quatro primeiras são das telas cortadas e respondem 404. `/upp-ai` nunca existiu na `main` (era da rodada 4, que não veio). |
| "Provedor da empresa" e "/token-usage" viram conferências de 404 | Telas cortadas. No lugar do `/token-usage`, o aceite confere que o consumo das mensagens de teste continua gravado em `token_audits`. |
| A3/A7 (entrada sem assinatura dá sessão restrita) vira "entrada sem assinatura é recusada (401)", na conta Upp e na conta cliente | F4: na v2 a entrada é sempre assinada, também em demonstração. |
| `gateway`: sem token dá 401 `TOKEN_SERVICO_INVALIDO`, sem a tolerância a 404 | A tolerância era de quando o módulo de ações era esqueleto. |
| Teste de limite de entradas usa IPs de 198.51.100.x | Ele esgota o limite do IP por 1 minuto. Na mesma faixa dos outros clientes (203.0.113.x), um sorteio igual derrubou outro teste com 429 numa rodada. |
| Grafia "Uppchannel" e canal `uppchannel` no lugar de `helena` | Regras da v2. |

**Cenário que saiu:** `conversas-recarregar.test.mjs` (lista de conversas no navegador, aviso de lista expirada). A tela de Conversas foi cortada (seção 4.1). No antigo ele já era pulado sem `playwright-core`.

**Conversa de ponta a ponta pelo canal simulado (`npm run conversa:simulada`).** O script `scripts/conversa-simulada.mjs` faz o caminho inteiro de um atendimento: a conta Demo Alfa cria um agente com uma base de duas perguntas e respostas, testa e publica; a conta Upp gera o webhook com o canal simulado; o contato manda três mensagens na mesma conversa pelo webhook; cada uma passa pela fila e pelo worker, vai ao motor em demonstração e volta como envio simulado. Antes de tudo o script confere que a API e o motor estão em demonstração e em 127.0.0.1, e não roda se não estiverem. No fim arquiva o agente e a base. Resultado em 18/12/2026:

| Contato | Agente (envio simulado) |
|---|---|
| Qual o prazo de entrega do plano Aurora? | [Demonstração] … O plano Aurora é entregue em 3 dias úteis. |
| E a garantia estendida, quanto tempo dura? | [Demonstração] … A garantia estendida dura 12 meses a partir da entrega. |
| Vocês vendem passagens aéreas? | [Demonstração] Não tenho essa informação no momento. |

No banco: 3 jobs `atendimento.processar_mensagem`, 3 `atendimento.responder_mensagem` e 3 `canais.enviar_mensagem`, todos concluídos; 3 execuções do motor no rastro da conversa; nenhuma mensagem em falha. Nada saiu da máquina: em demonstração a fábrica de canais só devolve o canal simulado e o motor usa o modelo simulado, sem chave nem rede.

**Fechamento da etapa 3 (18/12/2026).**

| Verificação | Resultado |
|---|---|
| Motor, `pytest` em demonstração | 577 passaram (18 arquivos: os 17 do antigo e `test_trava_banco.py`), 23,6 s |
| API, suíte inteira (`maxWorkers: 2`) | 2.271 passaram, 6 pulados, 1 a fazer (136 arquivos, 1 pulado), 70,5 s |
| `motor-e2e` (painel e motor de verdade, em demonstração) | 6 de 6 |
| Testes de aceite | 111 de 111, duas rodadas |
| Conversa de ponta a ponta pelo canal simulado | OK (3 mensagens, 3 envios simulados, nenhuma falha) |
| Tipos, arquitetura, `banco:conferir` | sem erro; nenhuma violação (465 módulos); 13 índices conferidos |

Nada foi chamado de fora: motor com o modelo simulado, canal simulado, sem chave da OpenAI e sem token do Uppchannel. O banco de desenvolvimento foi recriado do zero no fim (1 conta Upp, 2 empresas de demonstração).

**Nesta máquina (Windows):** o Controle Inteligente de Aplicativos bloqueia o `python.exe` da pasta `motor/.venv`, então `uv run` não funciona aqui. O motor e os testes rodam com o Python que o `uv` instalou e o `PYTHONPATH` apontando para as bibliotecas da `.venv` (os comandos estão em `motor/README.md`). O `motor-e2e` aceita o mesmo caminho pelas variáveis `E2E_MOTOR_PYTHON` e `E2E_MOTOR_PYTHONPATH`. No Linux e no CI vale o `uv run` normal.

### Etapa 4: telas (feita em 18/12/2026)

**O que veio.** `painel/web/` da `main` antiga (f25a563), com 13 commits da tag aplicados por cima (fafcab0, e90b5d8, 25b0a8d, 65e13f5, 737d30b, f8f6558, d05f560, 33eb068, 3b8eca5, 9e72ec5, ef86046, 1ea2a7c, 4b391f9): a tela de administradores da Upp, o estado "sem acesso administrativo" e os papéis da conta MASTER. Não veio `e2e/uso-de-ia.spec.ts`, que é da IA da Upp (rodada 4). Na chegada: "Uppchannel" com c minúsculo em todo texto (111 trocas), canal `uppchannel` (nada de `helena`) e nenhum uso de `equipeUppchannelId` no web.

**O que saiu, e por quê.**

| Saiu | Motivo |
|---|---|
| Telas `upp/precos`, `upp/auditoria`, `upp/ambiente` e os itens do menu da Upp | Seção 4.1. A API de ambiente ficou só para a aba de webhooks (`modoDoAmbiente`). |
| "Provedores" no menu do cliente; `/provedores` só abre para a conta Upp | O provedor é global na v2; o provedor próprio da empresa saiu. |
| `agentes/[id]/conversas`, `agentes/[id]/atividade` e os atalhos no editor | Seção 4.1. |
| `upp/empresas/[id]/agentes` (Conversas da empresa) | Seção 4.1. A empresa fica com as abas Acesso e limite, Agentes e webhooks, Falhas. Em 21/12 o endereço voltou com outra tela, a lista de agentes do cliente (DEV-361, entrega 10); as Conversas continuam fora, e a aba "Agentes e webhooks" passou a se chamar "Webhooks". |
| Bloco de consumo da base (`UsoLeituraIa`) e a rota `GET /knowledge-bases/vision-usage` | F6. O aviso de "sem provedor" ao testar a base virou texto sem link: "Fale com a Upp." |
| Entrada sem assinatura (pergunta de troca de sessão e "sessão restrita") | F4: a entrada é sempre assinada; link sem assinatura mostra "Acesso indisponível" e não chama a API. |
| No editor: `quandoUsar`, `tipo`, `permitirMover`, `permitirAnotar`, `resultado` do `criar_card_crm` e a habilidade antiga `transferir_atendimento` | Esquemas estritos da v2 (etapa 3). |

**O que ficou como estava, e por quê.**

- `ConsultarUsoVisaoUseCase` na API: sem rota, mas os testes dele continuam; sai junto quando o consumo for refeito.
- O nome de ação `transferir_atendimento` no chat de teste (`PainelTeste`, `_api/teste.ts`): é o nome da ação no gateway, que continua (contrato, §3.6).
- `mensagemAgente` "compatibilidade" em `_api/teste.ts`, memória padrão `sessao` em `vocabulario.ts` e o comentário de 3600 em `formatacao.ts`: espelham a API de hoje.
- O ramo "sem assinatura" de `SemAcessoAdministrativo`: inofensivo (a API não cria mais essa sessão) e coberto por teste com sessão simulada.
- `Dockerfile` e `.dockerignore` do web vieram com a cópia; a implantação é a etapa 5.
- Nada das especificações de João (`docs/especificacoes/`): as telas vieram como estavam no antigo, só limpas.

**Restrição "só ganho" ou "só perdido" (restrição restaurada em 18/12 (João)).** No meio da etapa, João corrigiu o registro de 15/12: a restrição não tinha sido decisão dele e voltou. No antigo ela ficava em `criar_card_crm.resultado.{permitirGanho, permitirPerdido}` e era conferida em `regras-acao.ts` (`planejarResultadoCardLegado`). Na v2 os mesmos nomes ficam na habilidade: `marcar_resultado_card: { permitirGanho?, permitirPerdido?, motivos? }`, ausente = liberado (padrão: os dois). Diferença do antigo: lá, com painel configurado, ausente queria dizer "não"; aqui o padrão são os dois, como João pediu. Commits b0803d4 (API), 37a00ac (motor), 5877f5e (aceite), 74b043c (contrato), 0283b06 (editor) e 4bdfbf4 (esta correção). No editor, a habilidade mostra as caixas Ganho e Perdido; o último resultado liberado não desmarca, e com só ganho os motivos de perda somem da tela.

**Testes de navegador.** Rodam contra a web compilada (`next start`), a API e o motor em demonstração, com o Chrome instalado. `e2e/preparar.ts` lê o id da conta Upp do banco local (com a trava da porta). Novos: `roteiro.spec.ts` (o roteiro manual, com captura de cada passo) e `rotas-cortadas.spec.ts` (404 das rotas cortadas, nenhum link para elas e a grafia do Uppchannel em `src` e `e2e`). `npm run testar:web` na raiz. Os dois testes pulados são os de "Testar base" com a IA da Upp (decisões 4.23/4.25 da rodada 4, que não veio).

**Capturas:** fora do repositório, em `Downloads/etapa4-capturas/roteiro` (27 imagens, de "01-cliente-entrada-lista-de-agentes" a "26-upp-guias", mais "27-cliente-editor-resultado-so-perdido"). Relatório do Playwright em `Downloads/etapa4-capturas/relatorio`.

**Fechamento da etapa 4 (18/12/2026).**

| Verificação | Resultado |
|---|---|
| Tipos (`tsc` do web e da API) e `web:build` | sem erro; nenhuma rota cortada no build |
| Testes de navegador | 117 passaram, 2 pulados (os de "Testar base" acima), 1,7 min |
| API, suíte inteira (`maxWorkers: 2`) | 2.275 passaram, 6 pulados, 1 a fazer, 70,8 s |
| Motor, `pytest` em demonstração | 588 passaram, 23,4 s |
| Testes de aceite | 113 de 113 (com o novo `crm-resultado.test.mjs`) |
| Rotas cortadas e grafia | 404 nas 7 rotas; nenhum link; nenhuma grafia errada |

Nada foi chamado de fora: motor com o modelo simulado, canal simulado, sem chave da OpenAI e sem token do Uppchannel. O banco de desenvolvimento foi recriado do zero no fim.

### Etapa 5: implantação (feita em 18/12/2026, só verificação local)

**O que veio.** De `implantacao/` da tag: `_comum.sh`, `implantar.sh` (duas fases), `bootstrap-master.sh`, `quebra-de-vidro-master.sh`, `backup.sh`, `restaurar.sh`, `gerar-env.sh`, `gerar-link.sh`, `instalar-servidor.sh`, `enviar-codigo.sh`, `enviar-imagens.sh`, `desligar-senha-ssh.sh`, `Caddyfile`, `docker-compose.producao.yml`, `env.producao.exemplo` (o modelo, sem nenhum valor secreto) e `reconstruir-resumo-conversas.sql`. Também `painel/api/Dockerfile`, `.dockerignore` e `entrypoint.sh`. Os `Dockerfile` da web e do motor já tinham vindo nas etapas 3 e 4 e são iguais aos da tag. Os SQL de bootstrap, quebra de vidro e normalização já estavam aqui desde a etapa 2 e ficaram como estavam. Novo: `docs/operacao.md`, curto.

**O que saiu, e por quê.**

| Saiu | Motivo |
|---|---|
| `ENTRADA_SEM_ASSINATURA` e `_ACEITO` (compose, modelo de `.env`, `gerar-env.sh`, conferências do `implantar.sh`) | F4: a entrada é sempre assinada. |
| Trava das autorizações da chave da Upp (0045/0046), `CONFIGURACAO_PREVIA_SEM_EMPRESAS` e `configurar-autorizacoes-upp.sql` | Seções 2.1 e 2.2. |
| `HELENA_API_URL`, `HELENA_RPS` e `COTACAO_USD_*` no compose e no modelo | A API do v2 não lê essas variáveis. |
| Citações das migrações 0035/0036/0042/0047 e de documentos que não existem aqui | No v2 tudo está na `0001_inicial`; as referências apontam para `docs/operacao.md`. O `restaurar.sh` confere o livro do dump a partir de `0001_inicial`. |

**Uma mudança de comportamento.** Na tag, se o banco não tinha as funções do livro de administradores, o `implantar.sh` só avisava e subia a API sem conferir MASTER. No v2 essas funções nascem na migração inicial, então a falta delas quer dizer banco não migrado: agora ele recusa, sem tocar em nenhum serviço.

**Travas da fase 2 do `implantar.sh`, lidas.** Três, todas só leitura como `upp_dono`, antes de subir qualquer serviço: (1) sinal de pessoas fictícias falso; (2) nenhuma linha de prefixo reservado no livro; (3) pelo menos um MASTER vigente. Nenhuma cita 0045 ou 0046: a busca por `0045`, `0046`, `upp_key_authoriz` e `configurar-autorizacoes` em `implantacao/` não acha nada, e a migração inicial não tem tabela `upp_key_authorizations`. As quatro funções que as travas consultam existem na `0001_inicial`.

**Verificações.**

| Verificação | Resultado |
|---|---|
| `bash -n` nos 12 scripts de `implantacao/` e `sh -n` nos dois `entrypoint.sh` | sem erro |
| `docker compose config` do compose de produção com um `.env` de valores falsos (fora do repositório) | válido com e sem os perfis `banco-interno` e `preparar`; 6 serviços |
| `gerar-env.sh` gerando um `.env` descartável fora do repositório, e `docker compose config` com ele | válido; nenhum marcador `<...>` sobrou; apagado em seguida |
| `Caddyfile` validado num contêiner `caddy:2.11-alpine` sem rede, com e sem domínio | válido |
| Imagens: API (`final`), `preparar`, web e motor | as quatro constroem (API 156 s, `preparar` 34 s, web 177 s, motor 87 s); dentro delas, conferi sem rede os arquivos de partida, o `socat` e o usuário sem root. O primeiro build da web e do motor falhou por disco cheio no Windows e foi refeito depois de liberar espaço |
| `bootstrap-master.integracao` e `upp-role-grants.integracao` (bancos descartáveis, lendo os SQL de `implantacao/`) | 61 de 61; nenhum banco de teste sobrou |
| Busca por `ENTRADA_SEM_ASSINATURA`, `df436025`, `HELENA`, `UppChannel` e `0045`/`0046` nos arquivos da etapa | nada |

**Fica sem verificar, e por quê.** Tudo o que precisa de servidor: nenhum dos scripts `instalar-servidor.sh`, `enviar-codigo.sh`, `enviar-imagens.sh`, `implantar.sh`, `restaurar.sh` e `desligar-senha-ssh.sh` foi executado, nem `backup.sh`, `bootstrap-master.sh`, `quebra-de-vidro-master.sh` e `gerar-link.sh` (falam com o banco do Compose de produção). Por consequência, não foram testados: as duas fases de ponta a ponta, as travas contra um banco real, o certificado do Caddy, os bloqueios de `/internal` e `/api/webhooks` pela borda, a subida dos contêineres com `read_only` e `cap_drop`, os healthchecks, os limites de memória, backup e restauro de verdade. As imagens foram só construídas, não subidas.

**Pendências anotadas em `docs/operacao.md`.** A ponte `socat` (API e motor escutam só em `127.0.0.1`). E os nomes no servidor (`uppia`, `/opt/uppia`, imagens e volumes) são os mesmos do antigo: se o v2 for para um servidor onde o antigo roda, precisam mudar antes, para não reaproveitar o banco dele. Não troquei porque o nome é decisão de quem implanta.
