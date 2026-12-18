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
| **F4** | **Entrada sempre assinada.** Sem `ENTRADA_SEM_ASSINATURA`, não há mais como entrar sem link assinado, nem no computador do desenvolvedor. No antigo, o `MODO_DEMONSTRACAO` também liberava a entrada sem assinatura. | Em demonstração, a entrada é por link gerado localmente (`npm run link:gerar`), com segredos de desenvolvimento criados pelo `env:gerar`. O `MODO_DEMONSTRACAO` continua só para o canal simulado. |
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
- Scripts que só servem com chamada real: `painel/api/scripts/testar-visao-real.mjs` (pago, OpenAI) e `painel/api/scripts/sondar-uppchannel.mjs` (UppChannel real).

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

Modo demonstração em todas: `MOTOR_MODO=demonstracao` (o motor não chama a OpenAI nem exige chave), `MODO_DEMONSTRACAO=true` (canal simulado, nenhum envio pelo UppChannel) e nenhuma chave real no `.env`.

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
6. Busca por grafias erradas de UppChannel em textos e dados iniciais. No antigo achei uma, em `seed-dados.mjs`.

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
5. Busca por grafias erradas de UppChannel nos textos de tela.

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

### 4.2 O que fica mesmo sendo "fora do escopo da v2" no documento do Ruda

Não são telas da sua lista e fazem parte do sistema que existe hoje. Ficam na fundação e saem, ou não, nas tasks de cada entregável:

- Estimativa de consumo por mensagem e teto de tokens dentro do editor e do modal de publicar (F8).
- Habilidades de escrita no UppChannel (criar card no CRM, atualizar contato).
- Memória da conversa, instruções adicionais e mensagem quando há problema.
- Aba de falhas de mensagem nas empresas da Upp (`WEB/(upp)/upp/empresas/_componentes/AbaFalhas.tsx`).
- Criação de agente pelo cliente ("Novo agente" e contador de vagas), etapa de IA e formatação, tela de Habilidades no menu. São itens de "O que não entra", mas tirá-los já é trabalho das tasks E1, E4, E5 e E7.

### 4.3 Testes que não rodam na fundação

| Teste ou verificação | Por quê |
|---|---|
| `painel/api/scripts/testar-visao-real.mjs` | Chamada paga à OpenAI. Não vem. |
| `painel/api/scripts/sondar-uppchannel.mjs` | Consulta o UppChannel real. Não vem. |
| Leitura de PDF e imagem com modelo real, e a busca na base com o modelo real | Em demonstração o motor e a leitura de documentos usam respostas simuladas. |
| Transferência, conclusão e pesquisa de satisfação no UppChannel real | Precisa de token real. Em demonstração vale o canal simulado. |
| Implantação em servidor | Sem servidor e nada em produção. |

---

## 5. Regras que valem em todas as etapas

- Projeto antigo somente leitura: leio arquivos e histórico, não troco de branch, não instalo nada dentro dele e não toco no banco dele (F1).
- Sem chamadas pagas, sem envio real pelo UppChannel e nada em produção.
- "UppChannel" com C maiúsculo em texto de tela, documentação e dados iniciais. Nomes dentro do código (variáveis como `UPPCHANNEL_API_URL`, pastas como `uppchannel/`) ficam como estão.
- `.env`, dumps, backups e chaves fora do repositório (`.gitignore` já cobre).
- Commits locais, um por etapa, mais um para a limpeza de compatibilidade quando houver. Sem push.
- Migrações: `0001_inicial` é a fundação. As próximas seguem a regra do time (T4): numeração em sequência, atualizar a `main` antes de criar e, se duas colidirem, quem entrar por último renumera.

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
| Grafia de UppChannel | Uma correção, em `lib/seed-dados.mjs` |

**Achados no caminho:**

- **Defeito no antigo (tag `rodada-4-fechamento`):** `painel/api/scripts/preparar-banco.mjs` usa `aceitaPessoasFicticias` e `definirSinalPessoasFicticias` sem importá-las. Fora de desenvolvimento o script pararia com erro depois das migrações. Aqui a importação foi acrescentada, e o caminho de produção foi executado.
- **O esquema do Prisma não descreve tudo o que há no banco** (herdado do antigo): 7 índices, um detalhe de uma chave estrangeira e dois valores padrão existem só em SQL. Uma migração gerada automaticamente pelo Prisma tentaria apagar esses índices. Regra para o time: toda migração nova é escrita ou revisada à mão.
- A habilidade antiga `transferir_atendimento` ("Legada", fora da escolha de todos) continua nos dados iniciais. Sai na limpeza de compatibilidade da etapa 2, junto com o código que ainda a cita.
- Portas da API (3101), das telas (3100) e do motor (8100) seguem iguais às do antigo. Os dois projetos não sobem ao mesmo tempo nessas portas; o banco, sim (5452 aqui, 5442 lá).

**Ficou para a etapa 2:** os 52 testes automáticos do livro de papéis, que precisam da estrutura de testes da API.
