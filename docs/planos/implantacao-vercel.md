# Plano de implantação na Vercel

> **EM ESPERA (item 80 das respostas, João, 18/12).** A v2 vai para o servidor com Docker onde hoje roda a v1, com os scripts de `implantacao/` (`docs/planos/troca-v1-v2-servidor.md`). Este plano fica guardado como está; nada foi apagado. Os itens 60 a 68 das respostas também estão em espera. O **VER-10** (painel dentro do UppChannel) não depende da Vercel e continua valendo no servidor, com `https://app.uppchannel.com.br` na lista (item 81).

> Plano de trabalho para levar o projeto inteiro (painel, API e motor) para a Vercel. Só documentação: nada aqui foi construído nem executado.
> Decisão do João (18/12): o projeto vai para a Vercel para mostrar aos superiores e homologar com a Upp, com testes reais. O caminho atual (servidor próprio com Docker, `docs/operacao.md`) continua funcionando no PC, para desenvolvimento e testes.
> Formato dos blocos: o mesmo de `docs/planos/ordem-de-implementacao-joao.md`. Tudo o que é sugestão deste documento está marcado **[PROPOSTA]**.
> Base usada: `main` em e8083ba. As linhas citadas são dessa base.

> **Alinhamento com as decisões de 18/12, rodada 7 (vale sobre o texto abaixo).** Fonte: João, 18/12 (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, itens 60 a 68). Responde a parte das "Decisões do João antes de publicar" do fim.
> - **Plano: só Hobby** (item 60). O Cron roda 1 vez por dia, inclusive a varredura de jobs travados (VER-4 e VER-6). A fila depende do aviso e das novas tentativas da Vercel Queues; o varredor diário é só a última rede de segurança. Os Termos de Uso da Vercel restringem o Hobby a uso pessoal ou não comercial (seção 4, conferido em 18/12): risco aceito pelo João. Sem o Cron de minuto em minuto, o *lease* curto e as novas tentativas da Queues (padrão de 60 s) passam a ser o caminho normal de recuperação de um job que morreu no meio.
> - **Painel sem proteção da Vercel** (item 61). A entrada é só pelo link assinado.
> - **Arquivos: 4 MB na Vercel, 20 MB no PC** (item 62). O VER-3 fica só com o envio pelo servidor, sem envio direto do navegador ao Blob.
> - **Tempo real: consulta periódica, só no adaptador da Vercel** (item 63). No PC continua o SSE (VER-5, opção 3).
> - **Meta de velocidade: até 10 s** da mensagem chegar à resposta sair, medida na homologação (item 64). É o critério de aceite do VER-6.
> - **Região: São Paulo** para funções, banco e arquivos; se algum não tiver, o mais perto (item 65, a conferir).
> - **Gasto: sem limite e sem alerta**, na OpenAI e na Vercel (item 66). A recomendação de chave num projeto separado da organização da Upp continua registrada.
> - **Banco: Supabase no plano grátis, no lugar do Neon** (item 67). No VER-1, onde está escrito "Neon", leia "Supabase". O que conferir muda: `CREATE ROLE` por SQL, `pgvector` e `hnsw`, o modo do pool (Supavisor), a região e a **pausa do projeto sem uso**, que precisa de reativação. Tudo **a conferir** na documentação do Supabase.
> - **Motor num projeto separado, com Deployment Protection** (item 68). A API chama o motor com o cabeçalho `x-vercel-protection-bypass` e o segredo de `VERCEL_AUTOMATION_BYPASS_SECRET`. Conferido em 18/12: o Hobby protege a produção (escopo "All Deployments") e tem a Protection Bypass for Automation. A Vercel grava a variável só no projeto do motor; a API precisa de uma cópia (a conferir). Também a conferir: se a chamada do Cron ao motor passa pela proteção.

> **Decisões de 18/12, itens 78 e 79.** Fonte: João, 18/12 (`docs/respostas-luciano-2026-12-17.md`, seção 5.4).
> - **Correção (item 85, João, 18/12):** o repositório `UppIA-lab/uppia` é a própria v1, **sem Vercel e sem Supabase** (implantação com Docker, `implantacao/`). "Wesley roda na Vercel com Supabase" **não foi confirmado**. A v1 também proíbe ser exibida dentro de outro site (`frame-ancestors 'none'`). O texto abaixo do item 78 fica só como histórico.
> - **Hospedagem do Wesley** (item 78, corrigido pelo 85): o projeto do Wesley já roda na Vercel com Supabase e tem a página dentro do UppChannel. É a referência para a entrada pelo UppChannel e, se a conta for da Upp e Pro, para os projetos novos. Nada que esteja no ar é substituído. **PENDENTE com o Wesley:** dona e plano da conta, se há clientes usando, o endereço do UppChannel onde a página aparece e acesso de leitura ao repositório.
> - **Painel dentro do UppChannel** (item 79): permitido, só para o endereço do UppChannel, numa lista por variável de ambiente. Bloco novo: VER-10.

## Como ler

**Princípio:** cada troca entra como um **adaptador novo** atrás da porta que já existe. O adaptador local continua, e os testes seguem rodando no PC como hoje. Uma variável de ambiente escolhe o adaptador. Nenhum módulo de domínio ou de aplicação muda por causa da Vercel. Onde ainda não existe porta (logs, tarefas periódicas, entrada HTTP), o bloco cria a porta primeiro, com o comportamento de hoje como adaptador local.

Cada bloco traz:
- **Arquivos:** **(a)** existe hoje; **(c)** novo.
- **Testes primeiro:** o que escrever antes do código. Os testes de banco seguem a regra de sempre: rodam no PC, com a trava `testes-em-uso.lock`.
- **Depende de:** outro bloco ou uma decisão do João.
- **Riscos.**
- **Conferir na Vercel:** o que já foi conferido na documentação (com a data) e o que falta conferir. Número que não está na documentação fica **"a conferir"**.

**Documentação da Vercel consultada em 18/12/2026.** Páginas: limits, functions (duration, limitations, Python runtime), cron-jobs, queues, vercel-blob, deployment-protection e plans/hobby. Os valores abaixo são dessas páginas na data da consulta e podem mudar.

**Variáveis novas propostas** (todas com padrão igual ao comportamento de hoje):

| Variável | Valores | Padrão (PC) | Na Vercel |
|---|---|---|---|
| `LOG_DESTINO` | `arquivo`, `saida` | `arquivo` | `saida` |
| `ARMAZENAMENTO_UPLOAD` | `disco`, `blob` | `disco` | `blob` |
| `FILA_DRIVER` | `local`, `vercel` | `local` | `vercel` |
| `TEMPO_REAL_MODO` | `sse`, `consulta` | `sse` | `consulta` |
| `TAREFAS_PERIODICAS` | `temporizador`, `externo` | `temporizador` | `externo` |
| `CRON_SECRET` | segredo | (não usado) | obrigatório |

Os nomes são **[PROPOSTA]**.

---

## VER-1. Banco: Postgres gerenciado (Neon, pela integração da Vercel)

- **Arquivos:**
  - (a) `painel/api/prisma/migrations/0001_inicial/migration.sql`: extensão `vector` (l.26), funções de contexto com `current_setting('app.tenant_id')` e `app.escopo` (l.88-93), checagem de isolamento `read committed` (l.110 e 254), RLS a partir da l.1459, índice `hnsw` (l.1163);
  - (a) `painel/api/scripts/preparar-banco.mjs`: cria `painel_app` e `motor_app` a partir de `DATABASE_URL_DONO` (l.19-39) e roda `prisma migrate deploy`;
  - (a) `painel/api/prisma/schema.prisma`: `datasource` (acrescentar `directUrl`);
  - (a) `painel/api/src/compartilhado/infrastructure/prisma.service.ts:70`: o contexto de RLS é gravado com `set_config(..., true)`, que vale só na transação;
  - (a) `painel/api/src/compartilhado/infrastructure/trava-postgres.ts:116-119`: `pg_advisory_lock` de **sessão**, numa conexão própria;
  - (a) `implantacao/implantar.sh`, `bootstrap-master.sh`: as travas da fase 2 e o primeiro MASTER (`docs/operacao.md`, seções 2 e 3);
  - (c) `implantacao/vercel/preparar-neon.md` ou script equivalente **[PROPOSTA]**: o roteiro da preparação do banco gerenciado.
- **Três usuários:** hoje são `upp_dono` (dono, só migrações e operação), `painel_app` (API) e `motor_app` (motor, com `search_path = motor, public`). No Neon:
  - `upp_dono`: o dono do banco no Neon, ou um papel criado para isso. Usado só por quem migra, nunca em variável de função;
  - `painel_app` e `motor_app`: criados pelo `preparar-banco.mjs`, como hoje, se o Neon aceitar `CREATE ROLE` por SQL (a conferir). Se não aceitar, são criados pelo painel ou pela API do Neon, e o script só ajusta senha e `search_path`.
- **Conexões em pool:**
  - em tempo de execução, `painel_app` e `motor_app` usam a URL **com pool** do Neon;
  - as migrações usam a URL **direta** (`directUrl` do Prisma);
  - a `TravaPostgres` usa trava de **sessão** e precisa de conexão **direta**. Num pool em modo transação, a trava ficaria numa conexão que outro cliente reaproveita **[PROPOSTA]**: variável própria `DATABASE_URL_DIRETA` para a trava;
  - o RLS por `set_config(..., true)` funciona em pool por transação, porque vale só dentro da transação.
- **Testes primeiro:**
  - rodar a suíte de integração da API apontando para uma *branch* de teste do Neon (fora da trava local, num banco descartável), com a URL com pool;
  - RLS: `painel_app` não lê linha de outra empresa; `painel_app` e `motor_app` não têm `BYPASSRLS` nem são donos das tabelas (consulta em `pg_roles` e `pg_class.relowner`);
  - a migração 0001 aplica do zero num banco Neon vazio, com `vector` e o índice `hnsw`;
  - `retrato-do-banco.sql` (`scripts/verificacao/`) dá o mesmo resultado no PC e no Neon;
  - a `TravaPostgres` segura a exclusão entre duas conexões pela URL direta;
  - as travas da fase 2 recusam um banco com pessoa fictícia (mesmo teste do `implantar.sh`).
- **Depende de:** nada. É o primeiro bloco.
- **Riscos:**
  - a migração pode ter um comando que exige superusuário (extensão, `ALTER ROLE`, funções com `SECURITY DEFINER`). Só se descobre aplicando;
  - o papel padrão do Neon pode ter privilégios a mais (`BYPASSRLS`, por exemplo). Ele não pode ser usado pela API nem pelo motor;
  - se as *branches* automáticas de *preview* estiverem ligadas, cada *preview* copia os dados de homologação. Desligar, ou criar *branches* vazias;
  - o backup deixa de ser o `backup.sh`: vira a restauração por ponto no tempo do Neon. O prazo depende do plano do Neon (a conferir). A `CHAVE_CREDENCIAIS` continua fora do banco: sem ela as credenciais cifradas não voltam;
  - região: o banco e as funções precisam ficar na mesma região, senão cada consulta paga a latência da distância.
- **Conferir:**
  - Neon: se aceita `CREATE ROLE` e `ALTER ROLE ... SET search_path` por SQL; se o pool respeita o `search_path` do papel; a versão do `pgvector` e o suporte a `hnsw`; o modo do pool (transação ou sessão); a região em São Paulo; os limites e o preço do plano pela integração da Vercel. Tudo **a conferir**;
  - Vercel: se a integração com o Neon cria um banco por ambiente (produção e *preview*) e se dá para desligar as *branches* automáticas (a conferir).

## VER-2. Entrada da API: NestJS como função da Vercel

- **Arquivos:**
  - (a) `painel/api/src/main.ts`: monta o app e escuta em `127.0.0.1` (l.13-38). Fica para o PC;
  - (c) `painel/api/src/montar-app.ts` **[PROPOSTA]**: o que hoje está em `main.ts` antes do `listen` (logger, Express, request id, logs, helmet, cookie, corpo). Usado pelo `main.ts` e pela entrada da Vercel;
  - (c) entrada da função (ex.: `painel/api/api/index.ts`) **[PROPOSTA]**: cria o app uma vez por instância e repassa cada requisição ao Express, sem `listen`;
  - (c) `painel/api/vercel.json` **[PROPOSTA]**: rotas, duração e região;
  - (a) `painel/api/src/compartilhado/http/log-requisicoes.ts:14-17`: grava arquivos em `LOG_DIR` com rotação diária;
  - (c) adaptador de log para a saída padrão, escolhido por `LOG_DESTINO`;
  - (a) `painel/api/src/compartilhado/infrastructure/ambiente.ts`: `raizRepositorio()` procura `docker-compose.yml` ao lado de `painel/`. Na função da Vercel esse arquivo não existe, e o `caminhoDaRaiz` de `LOG_DIR` e `UPLOAD_DIR` quebra. Com `LOG_DESTINO=saida` e `ARMAZENAMENTO_UPLOAD=blob` ninguém chama `caminhoDaRaiz`, mas isso precisa de teste;
  - (a) `RunnerFila`, `ExpurgoRetencao` e `LimpezaFalhas` ligam temporizadores no `onApplicationBootstrap` quando `WORKER_ATIVO=true`. Na Vercel fica `WORKER_ATIVO=false` (VER-4 e VER-6).
- **Testes primeiro:**
  - `montar-app` produz o mesmo app que o `main.ts` de hoje (os testes HTTP existentes rodam sobre ele);
  - a entrada da Vercel responde `GET /saude` sem abrir porta;
  - com `LOG_DESTINO=saida`, cada requisição gera uma linha JSON na saída padrão, sem corpo, sem cabeçalho de sessão e sem `pessoa_id`;
  - com `LOG_DESTINO=saida` e `ARMAZENAMENTO_UPLOAD=blob`, o app sobe numa pasta sem `docker-compose.yml`;
  - o corpo exato do webhook (`configurarCorpo`, usado em `/webhooks/*`) chega igual pela entrada da Vercel;
  - com `WORKER_ATIVO=false`, nenhum temporizador é ligado (teste já existe para a fila; estender aos dois limpadores).
- **Depende de:** VER-1 (banco para subir de verdade). Os testes de unidade podem começar antes.
- **Riscos:**
  - tempo de partida a frio do Nest: cada instância nova monta todos os módulos. Medir na homologação;
  - `PROXIES_CONFIAVEIS`: o número de saltos de proxy muda (borda da Vercel e, para o navegador, o *rewrite* do painel). Errar aqui faz o IP do log e o limite por IP olharem o endereço errado;
  - a drenagem no desligamento (`enableShutdownHooks`, `registrarDrenagem`) não tem o mesmo efeito numa função. Ela só importava para o consumidor da fila, que sai daqui (VER-6).
- **Conferir na Vercel:**
  - conferido: duração padrão de 300 s em todos os planos, com Fluid compute; máximo de 300 s no Hobby e 800 s no Pro; corpo da requisição até 4,5 MB;
  - a conferir: o modelo de entrada recomendado para NestJS ou Express (função Node com o app exportado) e se a Vercel altera o corpo antes de entregar; o tempo de partida a frio.

## VER-3. Arquivos enviados: Vercel Blob no lugar do disco

- **Arquivos:**
  - (a) porta `painel/api/src/modulos/conhecimento/application/ports/armazenamento-upload.port.ts` (`salvar`, `ler`, `remover`);
  - (a) `painel/api/src/modulos/conhecimento/infrastructure/adapters/armazenamento-upload.fs.ts`: grava em `UPLOAD_DIR` com nome `<uuid>.upload`. Fica para o PC;
  - (c) `armazenamento-upload.blob.ts` **[PROPOSTA]**: mesmo contrato, no Vercel Blob **privado**, com o mesmo formato de nome (`NOME_VALIDO`);
  - (a) o módulo de conhecimento escolhe o adaptador por `ARMAZENAMENTO_UPLOAD`;
  - (a) a tela de envio de arquivos da base de conhecimento, se o envio passar a ir direto ao Blob (ver riscos).
- **Testes primeiro:**
  - a mesma suíte de contrato roda contra o adaptador de disco e contra o de Blob (no Blob, com um *store* de teste ou um dublê do cliente);
  - `ler` de um nome fora do padrão lança erro sem chamar o Blob;
  - `remover` de um arquivo que não existe não lança (igual ao disco);
  - o arquivo gravado não é acessível sem o token: um `GET` anônimo no endereço do arquivo é recusado;
  - o job `conhecimento.processar_item`, executado em outra instância, lê o arquivo gravado pela requisição de envio;
  - envio maior que o limite do corpo da função devolve uma mensagem clara, não um 413 cru.
- **Depende de:** VER-2.
- **Riscos:**
  - **limite do corpo:** a função aceita até 4,5 MB. Hoje `UPLOAD_MAX_MB` é 20. Arquivos de 4,5 a 20 MB só passam com envio **direto do navegador ao Blob** (*client upload*), o que muda a tela e o fluxo: a API passa a emitir um token de envio e a validar o arquivo depois. Alternativa: baixar `UPLOAD_MAX_MB` para 4 na homologação. Decisão do João;
  - o modo do *store* (público ou privado) é escolhido na criação e não muda depois. Precisa nascer privado;
  - arquivos órfãos (envio feito e job que falhou de vez): hoje ficam no disco; no Blob ocupam a cota. Uma limpeza entra no VER-4;
  - no Hobby, quem passa da cota perde o acesso ao Blob por 30 dias, sem cobrança extra.
- **Conferir na Vercel:**
  - conferido: o Blob existe em todos os planos; armazenamento privado existe (`@vercel/blob` 2.3 ou mais nova); o modo não muda depois de criado; o envio pelo servidor está preso ao limite do corpo da função; o envio direto do navegador não passa pela função; o Hobby inclui 1 GB por mês;
  - a conferir: o limite de tamanho do envio direto do navegador; a região do *store*; o preço no Pro (a página dá exemplos, não uma tabela).

## VER-4. Tarefas periódicas: Cron Jobs da Vercel

- **Tarefas de hoje:**
  - expurgo de retenção (`painel/api/src/modulos/retencao/infrastructure/jobs/expurgo-retencao.ts`, de hora em hora: `INTERVALO_EXPURGO_MS`, `retencao/domain/prazos.ts:57`);
  - limpeza das falhas de mensagem e da guarda de conversa encerrada (`atendimento/infrastructure/jobs/limpeza-falhas.ts`, de hora em hora: `INTERVALO_LIMPEZA_FALHAS_MS`, `atendimento/domain/falha-mensagem.ts:18`);
  - limpeza da memória do motor (`motor/motor/infrastructure/limpeza_periodica.py`, numa *thread*, `INTERVALO_LIMPEZA_S = 3600`, `motor/motor/domain/retencao.py:26`);
  - novas com este plano: o varredor da fila (VER-6), a limpeza dos avisos de tempo real (VER-5) e a dos arquivos órfãos (VER-3).
- **Arquivos:**
  - (c) uma porta de tarefa periódica **[PROPOSTA]**: o adaptador `temporizador` é o `setInterval` de hoje; o `externo` não liga nada e expõe a tarefa numa rota;
  - (c) rotas internas na API, ex.: `POST /internal/tarefas/expurgo`, `/internal/tarefas/limpeza-falhas`, `/internal/tarefas/varrer-fila` **[PROPOSTA]**, aceitas só com `Authorization: Bearer <CRON_SECRET>`;
  - (c) no motor, a rota equivalente para a limpeza da memória, protegida do mesmo jeito;
  - (c) `vercel.json` da API e do motor: os horários;
  - (a) `ExpurgoRetencao`, `LimpezaFalhas` e `LimpezaPeriodica` passam a chamar o mesmo caso de uso pela porta.
- **Testes primeiro:**
  - sem o cabeçalho, ou com segredo errado, a rota devolve 401 e não toca no banco;
  - duas chamadas ao mesmo tempo: só uma varre (trava `pg_try_advisory_lock`, porque o `emAndamento` de hoje vale só dentro de um processo);
  - a varredura trabalha em lotes e para antes do tempo máximo da função; a chamada seguinte continua de onde parou;
  - chamada repetida (a Vercel avisa que pode repetir) não apaga nada a mais: o piso no banco continua valendo;
  - com `TAREFAS_PERIODICAS=temporizador`, tudo funciona como hoje.
- **Depende de:** VER-2 (API) e VER-7 (motor).
- **Riscos:**
  - **no Hobby, o Cron roda no máximo uma vez por dia**, em algum momento dentro da hora marcada. O expurgo e as limpezas hoje rodam de hora em hora; uma vez por dia só guarda dado a mais por mais tempo. O varredor da fila (VER-6) **não funciona** uma vez por dia. Por isso este bloco pede o Pro, ou outro disparador (decisão do João);
  - a Vercel não repete uma tarefa que falhou. Uma falha só se corrige na chamada seguinte;
  - a rota `/internal` da API fica num endereço público. A proteção é só o segredo. Ela não pode passar pelo *rewrite* do painel (VER-8).
- **Conferir na Vercel:**
  - conferido: 100 tarefas por projeto em todos os planos; Hobby uma vez por dia, dentro da hora marcada; Pro uma vez por minuto, no minuto marcado; a Vercel manda o `CRON_SECRET` no cabeçalho `Authorization`; não há nova tentativa quando falha; pode haver chamada repetida;
  - a conferir: a documentação diz que o Cron Jobs é um recurso antigo, a ser trocado por "Schedules". Conferir se o Schedules muda limite, preço ou forma de configurar antes de construir.

## VER-5. Tempo real

- **Hoje:**
  - `painel/api/src/modulos/tempo-real/infrastructure/adapters/hub-sse.ts` guarda as conexões SSE abertas **na memória do processo** e entrega os eventos do barramento local;
  - o barramento é em processo (`compartilhado/infrastructure/event-bus.ts`, que já prevê "com mais de um processo, trocar por LISTEN/NOTIFY");
  - na Vercel, o job que termina de processar um arquivo roda numa instância e a conexão SSE da tela está em outra. O evento nunca chega;
  - eventos usados pelas telas (`painel/web/src/lib/tempo-real.ts:4`): `item.status` (tela da base, `bases/[id]/conteudo.tsx`), `teste.respondido` e `agente.alerta_base` (tela do agente, `agentes/[id]/conteudo.tsx`).
- **Opções:**
  1. **Avisos pelo Postgres (LISTEN/NOTIFY):** exige uma conexão aberta e parada esperando. Não combina com função que dura uma requisição, e o pool em modo transação não aceita `LISTEN`. **Não recomendada.**
  2. **Tabela de avisos + SSE que lê a tabela:** o barramento grava cada evento numa tabela; a função SSE lê a tabela em laço até perto do tempo máximo e fecha; o `EventSource` reconecta sozinho com `Last-Event-ID`. As telas não mudam. Custo: cada tela aberta segura uma função ligada o tempo todo.
  3. **Tabela de avisos + consulta periódica pela tela** **[PROPOSTA, recomendada]**: o barramento grava cada evento numa tabela; a tela pergunta `GET /api/eventos?desde=<id>` a cada poucos segundos, **só enquanto há algo em andamento** (arquivo processando, teste esperando resposta). Cada consulta passa pela guarda de sessão de sempre, então a sessão encerrada e a empresa sem acesso param de receber sem lógica extra.
- **O que muda nas telas (opção 3):**
  - `painel/web/src/lib/tempo-real.ts` ganha um segundo modo com a mesma assinatura (`abrirTempoReal(ouvintes, opcoes)`), escolhido pela configuração pública do painel. As telas que chamam continuam iguais;
  - a resposta chega com o atraso do intervalo de consulta, não na hora. Na tela da base e no teste do agente, isso aparece como alguns segundos a mais no "processando" e no "esperando resposta";
  - `aoPerderConexao` e `aoReconectar` passam a significar "a consulta falhou" e "voltou a responder";
  - o comentário de `tempo-real.ts:1-2` ("o painel nunca faz polling", regra da arquitetura) deixa de valer na Vercel. É uma mudança de regra: decisão do João.
- **Arquivos (opção 3):**
  - (a) porta `tempo-real/application/ports/hub-tempo-real.port.ts`; (a) `hub-sse.ts` fica para o PC;
  - (c) tabela `eventos_tempo_real` **[PROPOSTA]**: id crescente, `tenant_id`, usuário de destino (opcional), nome, dados, criado em. Com RLS por empresa, como as outras;
  - (c) adaptador do barramento que, depois do commit, também grava na tabela;
  - (c) rota `GET /eventos?desde=` e adaptador de consulta no web;
  - (c) limpeza da tabela pelo VER-4 (avisos com mais de alguns minutos não servem para nada).
- **Testes primeiro:**
  - o evento só é gravado depois do commit; uma transação desfeita não grava aviso;
  - a consulta devolve só eventos da empresa da sessão e, quando o evento tem usuário de destino, só para ele (mesma regra de `deveEntregar`, `tempo-real/domain/entrega.ts`);
  - `desde` devolve só eventos mais novos, em ordem, e nunca repete;
  - sessão encerrada ou empresa sem acesso: a consulta devolve 401 ou 403;
  - a tabela não guarda texto de mensagem, nome nem telefone: só ids e situação. Conferir os dados de `teste.respondido` hoje (a conferir: se levam o texto da resposta, a tela busca o texto por outra rota);
  - na tela, o modo de consulta só pergunta enquanto há algo em andamento e para quando a tela fecha (Playwright).
- **Depende de:** VER-1, VER-2 e VER-4 (limpeza da tabela). VER-6 depende deste bloco, porque os eventos dos jobs precisam chegar às telas.
- **Riscos:** consultas demais se a tela esquecer de parar (cobrança por chamada de função); intervalo curto demais para muitas telas abertas. O intervalo é **[PROPOSTA]** de 2 a 3 s, a medir.
- **Conferir na Vercel:** se for escolhida a opção 2, conferir quanto custa uma função aberta por tela (cobrança por tempo ativo com Fluid compute, a conferir) e se as respostas em fluxo contínuo têm limite de tempo próprio (a conferir).

## VER-6. Fila: Vercel Queues

É o bloco mais arriscado: dele depende a velocidade da resposta do agente.

- **Hoje:**
  - a tabela `jobs` é a fonte da verdade: situação, prioridade (0 a 9), `executarApos`, chave de idempotência única por empresa, tentativas (até `MAX_TENTATIVAS = 5`), campos sensíveis apagados ao terminar, cancelamento por agente (`fila/domain/job.ts`);
  - `RunnerFila` (`fila/infrastructure/jobs/runner-fila.ts`) consulta a tabela a cada `JOBS_INTERVALO_MS` (padrão 1000 ms), com concorrência 4, no mesmo processo da API;
  - `ProcessarFilaUseCase` reivindica com *lease* de 10 min e renova a cada terço; reagenda falhas com espera exponencial de 2 s até 5 min (`fila/domain/backoff.ts`); só a execução vigente grava o desfecho;
  - tipos de job: `atendimento` (processar e responder mensagem, marcador), `canais` (enviar mensagem), `conhecimento` (processar item);
  - duas peças também ficam só na memória do processo: `LimitadorTaxa` (`fila/domain/limitador-taxa.ts`, espaça as chamadas ao Uppchannel por empresa com `UPPCHANNEL_RPS`) e `FilaPorChave` (`compartilhado/infrastructure/fila-por-chave.ts`, ordem por chave dentro do processo, junto com a `TravaPostgres`).
- **Proposta** **[PROPOSTA]:** a tabela `jobs` continua sendo a fonte da verdade. A Vercel Queues só **avisa** que há um job para rodar.
  - Nova porta `AvisoFila` com `avisar(jobId, quando)`. O adaptador `local` não faz nada (o `RunnerFila` continua consultando a tabela, como hoje). O adaptador `vercel` publica uma mensagem com **só o id do job**, sem dado de conversa.
  - O aviso sai **depois do commit** do `enfileirar`, pelo mesmo `agendarAposCommit` do barramento.
  - O consumidor (uma função) recebe o id, reivindica **aquele** job com a mesma regra de hoje (só se estiver `PENDENTE` e com `executarApos` vencido) e chama `executarJob`. Lease, conclusão, falha e reagendamento são os mesmos de hoje.
  - Reagendamento: além de gravar a nova data, publica um aviso com atraso igual à espera.
  - Prioridade: dois tópicos, `atendimento` (prioridade 0 a 4) e `ingestao` (5 a 9), com concorrência própria, para a leitura de um PDF grande não atrasar resposta a cliente.
  - Rede de segurança: o varredor do VER-4 (de minuto em minuto) recupera *leases* vencidos e republica jobs `PENDENTE` vencidos que ficaram sem aviso (publicação que falhou depois do commit, mensagem expirada).
  - O consumidor **sempre** confirma a mensagem depois de gravar o desfecho. As novas tentativas são as nossas, da tabela; as da Vercel só acontecem se a função morrer no meio.
  - `LimitadorTaxa` passa a valer entre instâncias: concorrência máxima do tópico ou controle no banco (escolha na construção). `FilaPorChave` continua por processo; a ordem entre instâncias fica com a `TravaPostgres` (que precisa da URL direta, VER-1).
- **Arquivos:**
  - (a) `fila/application/use-cases/enfileirar-job.use-case.ts`, `processar-fila.use-case.ts`, `fila/infrastructure/repositories/fila.prisma-repository.ts` (reivindicar por id);
  - (c) porta `AvisoFila`, adaptadores `aviso-fila.local.ts` e `aviso-fila.vercel.ts`;
  - (c) entrada do consumidor (rota da função ligada ao tópico);
  - (a) `fila.module.ts`: escolhe por `FILA_DRIVER`; com `vercel`, o `RunnerFila` não liga;
  - (a) `fila/domain/limitador-taxa.ts`;
  - (a) `fila/tests/fila.integracao.spec.ts`: a mesma suíte passa a rodar com os dois adaptadores.
- **Testes primeiro:**
  - *Contrato (os dois adaptadores, mesma suíte):*
    - a suíte de `fila.integracao.spec.ts` de hoje passa igual com `FILA_DRIVER=local` e com `FILA_DRIVER=vercel`, este com um dublê da Queues em memória que entrega cada mensagem **pelo menos uma vez**, fora de ordem e às vezes repetida;
    - os campos sensíveis somem do `payload` ao concluir e ao falhar de vez, nos dois.
  - *Aviso:*
    - o aviso só sai depois do commit; transação desfeita não avisa;
    - a mensagem leva só o id do job (nenhum texto, nome ou telefone);
    - chave de idempotência repetida (`duplicado: true`) não avisa de novo.
  - *Idempotência:*
    - a mesma mensagem entregue duas vezes, ao mesmo tempo: o handler roda uma vez só;
    - mensagem de job `CONCLUIDO`, `FALHOU` ou `CANCELADO`: confirma sem rodar;
    - mensagem que chega antes de `executarApos`: não roda antes da hora (confirma e conta com o aviso atrasado ou com o varredor);
    - o webhook repetido do Uppchannel continua gerando um job só (chave por mensagem).
  - *Novas tentativas:*
    - handler falha: o job é reagendado com a espera de `calcularAtrasoMs` e um aviso atrasado é publicado;
    - na quinta falha, o job vai para `FALHOU` e `fila.job_falhou` é emitido **uma** vez;
    - `ErroJobPermanente` vai direto para `FALHOU`;
    - falha ao gravar `CONCLUIDO`: o handler não roda de novo enquanto o *lease* vale (comportamento de hoje).
  - *Função que morre no meio:*
    - a função estoura o tempo depois de enviar a resposta ao Uppchannel e antes de gravar `CONCLUIDO`: o *lease* vence, o varredor devolve o job, e o cliente **não** recebe a mesma resposta duas vezes (conferir a idempotência do envio em `canais`; se não houver, é o primeiro achado deste bloco);
    - a publicação do aviso falha depois do commit: o varredor encontra o job em até um ciclo e ele roda.
  - *Ordem e taxa:*
    - duas mensagens da mesma conversa, chegando juntas em duas instâncias: são respondidas na ordem de chegada (a `TravaPostgres` segura);
    - envios ao Uppchannel de uma empresa, de várias instâncias, respeitam `UPPCHANNEL_RPS`.
  - *Velocidade (na homologação, não no PC):*
    - medir o tempo do webhook recebido até a resposta enviada ao Uppchannel, p50 e p95, com 1, 10 e 50 conversas ao mesmo tempo;
    - comparar com a mesma medida no PC (`FILA_DRIVER=local`). A meta é decisão do João.
- **Depende de:** VER-1 (URL direta), VER-2, VER-4 (varredor de minuto em minuto, que pede o Pro) e VER-5 (eventos dos jobs nas telas).
- **Riscos:**
  - a Queues está em **beta**;
  - a entrega é **pelo menos uma vez** e a ordem é **aproximada**, sem garantia: tudo depende da reivindicação condicional e da `TravaPostgres`, que hoje são testadas com um processo só;
  - a latência entre publicar e a função consumir é da Vercel (a conferir). Somada à partida a frio da API, pode deixar a resposta do agente mais lenta que no PC;
  - o *lease* de 10 min é maior que a duração máxima da função no Hobby (300 s). Uma função que morre fica até 10 min sem nova tentativa. **[PROPOSTA]** *lease* de 6 min na Vercel, por configuração (`OPCOES_FILA` já aceita);
  - a idempotência dos handlers ainda não foi testada em várias instâncias;
  - **plano B:** se a Queues não atender a velocidade, o consumidor vira uma função chamada pelo próprio webhook logo depois do commit (sem fila externa), com o varredor como rede de segurança.
- **Conferir na Vercel:**
  - conferido: beta em todos os planos; Hobby inclui 1 milhão de operações; Pro cobra por uso; entrega pelo menos uma vez; ordem aproximada; atraso de 0 a 7 dias; validade de 60 s a 7 dias (padrão 24 h); nova tentativa padrão em 60 s; sem fila de mensagens mortas; concorrência máxima por grupo consumidor; SDK em JavaScript e em Python;
  - a conferir: o tempo entre publicar e consumir; o preço por operação na região escolhida; se o consumidor por envio direto (*push*) respeita a duração máxima da função do plano.

## VER-7. Motor: função Python (ASGI) na Vercel

- **Hoje:**
  - `motor/motor/__main__.py` sobe o uvicorn só em `127.0.0.1` (l.15) e liga a limpeza da memória numa *thread* em produção (l.27);
  - a API chama o motor por `MOTOR_URL` com `MOTOR_TOKEN_SERVICO` (`execucao/execucao.module.ts:25`). O motor confere o token em tempo constante antes de ler o corpo (`motor/motor/presentation/api.py:23-45`);
  - o motor chama de volta o gateway da API (`GATEWAY_URL`, `GATEWAY_TOKEN_SERVICO`);
  - a memória das conversas fica no Postgres (`langgraph-checkpoint-postgres`, `psycopg[pool]`), no esquema `motor`;
  - o prazo da chamada vem da API (`motor-http.adapter.ts:57-58`), mais o prazo do formatador (`PRAZO_FORMATADOR_S = 10`, `execucao/domain/execucao.ts:43`).
- **Arquivos:**
  - (c) entrada da função **[PROPOSTA]** (ex.: `motor/api/index.py`), que monta o motor com `montar_motor(config, iniciar_limpeza=False)` e expõe `app`. O `__main__.py` fica para o PC;
  - (c) `motor/vercel.json`: duração e região;
  - (c) rota de limpeza da memória, para o Cron (VER-4);
  - (a) `motor/motor/composicao.py` (montagem); (a) `infrastructure/configuracao.py` (variáveis).
- **Autenticação entre API e motor:**
  - hoje há duas camadas: o token de serviço e o fato de o motor só escutar em `127.0.0.1`. Na Vercel o motor ganha endereço público, e sobra só o token;
  - **[PROPOSTA]** manter o token obrigatório (já é) e somar uma assinatura com horário (HMAC do corpo e do instante, recusando pedidos com mais de 60 s), para um token vazado não servir para repetir chamadas. Vale nos dois sentidos (API → motor e motor → gateway);
  - o gateway `/internal` da API passa a ser chamado pelo endereço da API, nunca pelo do painel. Ele continua bloqueado no *rewrite* do painel (VER-8).
- **Tempo máximo:** precisa ser maior que o prazo da API para o motor, que precisa ser maior que a soma das chamadas de IA de uma execução, mais o formatador. Na ordem: função da API > prazo da API para o motor > função do motor > chamadas de IA. Os valores saem das medidas da homologação; o teto do Hobby é 300 s.
- **Testes primeiro:**
  - a entrada da Vercel responde a saúde e recusa pedido sem token ou com token errado (401) antes de ler o corpo;
  - assinatura com horário: pedido velho ou com corpo trocado é recusado;
  - a execução com memória funciona pela URL com pool. O `psycopg` prepara comandos sozinho depois de algumas execuções, e o pool em modo transação não aceita isso: testar com o preparo desligado (`prepare_threshold=None`), a conferir no `langgraph-checkpoint-postgres`;
  - a rota de limpeza exige o `CRON_SECRET`;
  - com `MOTOR_MODO=producao`, o motor recusa subir sem as variáveis obrigatórias (comportamento de hoje).
- **Depende de:** VER-1 (papel `motor_app`, esquema `motor`), VER-2 (para o gateway).
- **Riscos:**
  - tamanho do pacote (`langgraph`, `psycopg[binary]`, `fastapi`);
  - partida a frio do Python a cada instância nova;
  - pool de conexões do `psycopg` em função: cada instância abre o próprio pool. Usar o pool do Neon e um pool pequeno por instância.
- **Conferir na Vercel:**
  - conferido: Python 3.12 é o padrão (o motor exige 3.12, `pyproject.toml:5`); ASGI e FastAPI rodam com uma variável `app`; pacote de até 500 MB descompactado; duração padrão de 300 s, máximo de 300 s no Hobby e 800 s no Pro;
  - a conferir: o tamanho real do pacote do motor; o tempo de partida a frio.

## VER-8. Painel: chamadas da API no mesmo domínio

- **Hoje:** `painel/web/next.config.ts` (l.69-83) repassa `/api/*` e `/webhooks/*` para `http://127.0.0.1:<API_PORTA>`, e nunca repassa `/api/internal`. O navegador vê uma origem só. O cookie de sessão é `sameSite: 'lax'` (`compartilhado/http/sessao.service.ts:86,96`) e só tem `Secure` quando `WEB_URL` é https.
- **Proposta** **[PROPOSTA]:**
  - o painel continua num projeto Next da Vercel;
  - o destino dos *rewrites* sai de uma variável (ex.: `API_URL_INTERNA`): no PC, `http://127.0.0.1:<porta>`; na Vercel, o endereço `*.vercel.app` do projeto da API;
  - o navegador só fala com o domínio do painel. O cookie continua sendo da mesma origem, e o link de entrada assinado (`POST /auth/entrar`, `acesso/presentation/controllers/auth.controller.ts:21`) continua funcionando;
  - a exclusão de `/api/internal` (sem diferenciar maiúsculas) fica igual;
  - `WEB_URL` = o endereço `*.vercel.app` **de produção** do painel (fixo). O Uppchannel de homologação gera os links de entrada para esse endereço. Os endereços de *preview* mudam a cada implantação e não servem para entrar.
- **Arquivos:** (a) `painel/web/next.config.ts`; (c) `painel/web/vercel.json`, se for preciso; (a) `compartilhado/http/guarda-origem.ts` (confere a origem contra `WEB_URL`).
- **Testes primeiro:**
  - `/api/internal/...` e `/API/INTERNAL/...` pelo painel devolvem 404 (teste já existe no PC; repetir na homologação);
  - o link de entrada assinado abre a sessão pelo domínio do painel, e o cookie sai com `Secure`, `HttpOnly` e `SameSite=Lax`;
  - uma requisição que muda dado, vinda de outra origem, é recusada pela guarda de origem;
  - o endereço do webhook mostrado na tela (origem + caminho) recebe a mensagem;
  - com `API_URL_INTERNA` ausente, o PC funciona como hoje.
- **Depende de:** VER-2.
- **Riscos:**
  - o *rewrite* para outro domínio passa pela borda da Vercel. Isso soma um salto à conta de `PROXIES_CONFIAVEIS` (VER-2). Errar a conta deixa o limite por IP olhando o IP da Vercel;
  - se a proteção de acesso (VER-9) ficar ligada no projeto da API, o *rewrite* do painel também é barrado. A chamada do painel para a API precisa do cabeçalho de passagem, ou a API fica sem proteção da Vercel e protegida só pela sessão.
- **Conferir na Vercel:** se o *rewrite* para outro domínio repassa cookies e cabeçalhos sem mudar; se dá para acrescentar um cabeçalho fixo (o de passagem da proteção) no *rewrite*; se as respostas longas passam sem *buffer*. Tudo **a conferir**.

## VER-9. Ambiente de homologação

- **Projetos na Vercel [PROPOSTA]:** três projetos na conta do João: painel (Next), API (Node) e motor (Python). Mais o banco Neon pela integração, o Blob e a Queues. Endereços: o padrão `*.vercel.app` (decisão do João).
- **Variáveis (por projeto, marcadas como sensíveis, só no ambiente de produção da Vercel):**
  - API: `NODE_ENV=production`, `DATABASE_URL` (`painel_app`, com pool), `DATABASE_URL_DIRETA` (`painel_app`, direta, para a trava), `SESSAO_SEGREDO`, `CHAVE_CREDENCIAIS`, `MOTOR_URL`, `MOTOR_TOKEN_SERVICO`, `GATEWAY_TOKEN_SERVICO`, `WEB_URL`, `UPPCHANNEL_SEGREDO_ENTRADA`, `SEGREDO_ENTRADA_ADMIN`, `UPPCHANNEL_API_URL`, `MODO_DEMONSTRACAO=false`, `WORKER_ATIVO=false`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, e as novas da tabela do início;
  - motor: `MOTOR_MODO=producao`, `MOTOR_TOKEN_SERVICO`, `MOTOR_DATABASE_URL` (`motor_app`, com pool), `CHAVE_CREDENCIAIS`, `GATEWAY_URL` (endereço da API), `GATEWAY_TOKEN_SERVICO`, `CRON_SECRET`;
  - painel: `API_URL_INTERNA` e o que o Next já pede;
  - `DATABASE_URL_DONO` **não** vai para nenhuma função: fica só com quem migra;
  - as conferências que o `implantar.sh` faz no `.env` (`NODE_ENV`, `MODO_DEMONSTRACAO`, `MOTOR_MODO`, segredo de administrador com 32 caracteres ou mais e diferente do segredo do Uppchannel) viram um script de conferência das variáveis da Vercel **[PROPOSTA]**, rodado antes de cada publicação.
- **Chaves:**
  - OpenAI: chave da conta da Upp, numa chave nova, num **projeto separado** da organização da Upp, com **limite de gasto próprio** (recomendação registrada; decisão do João abaixo). A chave entra na tela de provedores ou nas variáveis da Vercel, cadastrada pelo João. **Nunca no repositório**;
  - Uppchannel: a conta de homologação que a Upp já tem, com token próprio, guardado na tela Integração da empresa de homologação;
  - o segredo de entrada combinado com o Uppchannel de homologação (`UPPCHANNEL_SEGREDO_ENTRADA`) é diferente do usado no PC.
- **Modo real com limite de gasto:**
  - o limite principal é o do projeto na OpenAI (a conferir no painel da OpenAI, que é da Upp);
  - na Vercel, um teto de gasto na conta do João (a conferir no gerenciamento de gastos do plano);
  - no produto: o `TETO_TOKENS_MODO` saiu: não há mais limite de consumo por mensagem (19/12/2026).
- **Acesso restrito (só a equipe e a Upp):**
  - a proteção da Vercel tem três caminhos possíveis, e nenhum atende bem sem custo:
    - **Vercel Authentication** (todos os planos): exige que quem visita tenha conta na Vercel e acesso ao projeto. No Hobby, só **um** usuário de fora por conta. **Obriga o pessoal da Upp a criar conta;**
    - **Password Protection:** não existe no Hobby. No Pro custa US$ 20 por mês por projeto protegido. Não obriga a criar conta;
    - **Shareable Links** (todos os planos): um link que deixa passar quem o tem. No Hobby, **um** link por conta;
  - em qualquer um deles, o webhook do Uppchannel e o link de entrada assinado também são barrados. O webhook passa com a **Protection Bypass for Automation** (todos os planos), pelo parâmetro `?x-vercel-protection-bypass=<segredo>` no endereço cadastrado no Uppchannel. O link de entrada abre no navegador da pessoa e precisa passar pela proteção escolhida;
  - **[PROPOSTA, recomendada]:** sem a proteção da Vercel no endereço de produção. O produto já é fechado: não existe entrada sem link assinado (`docs/operacao.md`, regras), e toda tela exige sessão. A Vercel fica com a proteção padrão nos *previews*. Se o João quiser uma segunda barreira sem obrigar conta, é a Password Protection no Pro, só no projeto do painel;
  - a decisão fica na lista do fim.
- **Roteiro de teste de ponta a ponta [PROPOSTA]:** a versão detalhada, com o teste de cada habilidade de escrita (item 71) e o modelo de evidência, está em `docs/planos/roteiro-homologacao-ver9.md` e vale sobre o resumo abaixo.
  1. Conferir as variáveis com o script de conferência. Conferir a saúde da API (`/saude`) e do motor.
  2. Aplicar as migrações pela URL direta. Rodar as travas da fase 2. Fazer o bootstrap do primeiro MASTER.
  3. Entrar na conta Upp por um link gerado com `gerar-link-entrada.mjs`, apontando para o `WEB_URL` de homologação.
  4. Criar a empresa de homologação. Entrar como gestor pelo link assinado do Uppchannel de homologação.
  5. Guardar o token do Uppchannel de homologação. Cadastrar a chave da OpenAI.
  6. Criar um agente, enviar um PDF para a base (um menor e um perto do limite) e ver o "processando" virar "pronto" na tela (VER-3, VER-5, VER-6).
  7. Testar o agente na tela de teste e publicar.
  8. Gerar o webhook do agente e cadastrar no Uppchannel de homologação.
  9. Mandar uma mensagem real de um celular para o número de homologação. A resposta precisa voltar pelo Uppchannel. Medir o tempo.
  10. Mandar a mesma mensagem duas vezes seguidas e conferir que o agente responde uma vez só a cada uma (idempotência).
  11. Mandar duas mensagens seguidas na mesma conversa e conferir a ordem das respostas.
  12. Pedir uma transferência e conferir que o atendimento foi para a equipe certa.
  13. Remover o token e conferir a falha registrada; guardar o token de novo.
  14. Esperar uma rodada do Cron e conferir, nos logs da Vercel, o expurgo, as limpezas e o varredor (sem texto de mensagem e sem `pessoa_id` nos logs).
  15. Registrar tempos, custos de um dia de teste e falhas num registro de homologação.
- **Depende de:** todos os blocos.
- **Riscos:** os termos de uso do Hobby (ver a lista do fim); o custo da OpenAI sem limite configurado; usar o Uppchannel de produção por engano. O `UPPCHANNEL_API_URL` e o segredo de entrada precisam ser os de homologação.
- **Conferir na Vercel:** o gerenciamento de gastos (*Spend Management*) e em que plano existe; a região padrão das funções e como fixar a de São Paulo; se as variáveis sensíveis ficam ilegíveis depois de gravadas. Tudo **a conferir**.

---

## VER-10. Painel dentro do UppChannel

- **Dono:** FRENTE A.
- **Decisão:** item 79 (João, 18/12). O painel **pode** aparecer dentro do UppChannel. **Só** o endereço do UppChannel pode exibi-lo, por uma lista numa variável de ambiente. Qualquer outro site continua proibido.
- **Referência:** nenhuma conferida. O item 78 apontava o projeto do Wesley "na Vercel com Supabase"; o item 85 corrigiu: não confirmado, e a v1 (`UppIA-lab/uppia`) usa Docker e também manda `frame-ancestors 'none'`. Se existir uma página do Wesley dentro do UppChannel, onde roda e como resolve a sessão fica **a conferir com ele**.
- **Endereço:** só `https://app.uppchannel.com.br` (item 81). O bloco vale também no servidor com Docker; o plano da troca (`docs/planos/troca-v1-v2-servidor.md`, seção h) aponta para cá.
- **Hoje:**
  - `painel/web/next.config.ts:37` manda `frame-ancestors 'none'` e `:42` manda `X-Frame-Options: DENY`. Nenhum site pode exibir o painel;
  - `painel/api/src/compartilhado/http/sessao.service.ts:84-90` grava o cookie de sessão com `SameSite=Lax`, e `:95-99` apaga com os mesmos atributos. Dentro de um site de outro domínio, o navegador não manda um cookie `Lax` nas chamadas do painel, e a sessão não funciona;
  - CSRF: a API **já** tem proteção além do `SameSite`. A `GuardaOrigem` (`compartilhado/http/guarda-origem.ts`, ligada para todas as rotas em `compartilhado.module.ts:78`) recusa toda mutação (`POST`, `PUT`, `PATCH`, `DELETE`) cujo cabeçalho `Origin` não seja o do painel (`WEB_URL`), e recusa mutação sem `Origin`. Só webhooks e `/internal` ficam de fora, com segredo próprio. Com `SameSite=None`, essa guarda passa a ser a principal defesa e precisa de teste próprio (abaixo). Dentro do UppChannel, o `Origin` das chamadas continua sendo o do painel, porque a página embutida é do domínio do painel;
  - o link de entrada assinado é de **uso único** (`acesso/infrastructure/repositories/entrada.prisma-repository.ts:14`: reuso é recusado).
- **Mudança [PROPOSTA]:**
  - variável nova, ex.: `PAINEL_EMBUTIR_EM`, com a lista de origens que podem exibir o painel, separadas por vírgula. Só `https://`, sem curinga. Vazia (padrão) = como hoje. Conferida no `ambiente.ts`;
  - `next.config.ts`: `frame-ancestors 'self' <lista>` quando a lista não está vazia. O `X-Frame-Options` **sai** nesse caso, porque ele não aceita lista (o `ALLOW-FROM` está obsoleto). Os navegadores atuais seguem o `frame-ancestors`. Lista vazia: fica tudo como hoje;
  - cookie de sessão com `SameSite=None; Secure; Partitioned` **quando o painel está embutido**. Para a API saber disso, a página de entrada manda `embutido: true` no `POST /auth/entrar` quando `window.self !== window.top`, e só aceita esse valor se a lista não estiver vazia. Fora do UppChannel continua `SameSite=Lax`;
  - `encerrar` (sair) apaga o cookie com os mesmos atributos com que foi gravado. Senão o navegador não apaga;
  - os dois valores juntos no cabeçalho, em vez de decidir pela entrada, é a alternativa. Mais simples, mas deixa todo acesso com `SameSite=None`. Decisão de quem implementar, com teste.
- **Arquivos:** (a) `painel/web/next.config.ts`; (a) `painel/api/src/compartilhado/http/sessao.service.ts`; (a) `painel/api/src/compartilhado/infrastructure/ambiente.ts`; (a) a rota e a página de entrada (`acesso/presentation/controllers/auth.controller.ts:21` e a página do web que chama); (c) a página do botão "Abrir em nova aba" (plano B).
- **Testes primeiro:**
  - Playwright, com uma página de teste que coloca o painel num `iframe`:
    - página numa origem **da lista**: o painel abre, a entrada pelo link assinado funciona e uma ação que salva (ex.: salvar um campo do rascunho) dá certo;
    - página numa origem **fora da lista**: o navegador recusa exibir o painel;
    - lista vazia: nenhuma origem exibe o painel (o comportamento de hoje);
  - cookie: embutido sai com `SameSite=None`, `Secure`, `Partitioned` e `HttpOnly`; fora do UppChannel sai com `SameSite=Lax`, como hoje; sair apaga nos dois casos;
  - CSRF: com o cookie `SameSite=None`, uma mutação vinda de outra origem é recusada com `ORIGEM_INVALIDA`, e uma mutação sem `Origin` também;
  - `embutido: true` com a lista vazia é ignorado;
  - `PAINEL_EMBUTIR_EM` com `http://` ou com `*` derruba a subida (falha cedo, como os outros segredos);
  - checagem manual, à mão, dentro do UppChannel de homologação: Chrome, Edge, Firefox e Safari, cada um com entrada, navegação, salvar e sair. O resultado entra na evidência da VER-9 (`docs/planos/roteiro-homologacao-ver9.md`, seção 6).
- **Depende de:** VER-8 (painel e API no mesmo domínio); no servidor com Docker, painel e API já saem no mesmo domínio pelo Caddy. Endereço do UppChannel decidido: `https://app.uppchannel.com.br` (item 81).
- **Riscos:**
  - **Safari:** bloqueia cookies de terceiros por padrão, inclusive dentro de `iframe`. Ali o painel embutido pode não conseguir sessão. **Plano B:** botão "Abrir em nova aba". Como o link de entrada é de uso único, a nova aba precisa de um **link novo** do UppChannel; **PENDENTE** com o Wesley e com o UppChannel: como a página do UppChannel gera esse segundo link;
  - **Firefox:** já separa os cookies por site de cima. `Partitioned` combina com isso, mas confirmar no teste manual;
  - **Chrome e Edge:** aceitam `Partitioned` (CHIPS). Os planos do Chrome para cookies de terceiros mudaram mais de uma vez: a conferir na época da implementação;
  - cookie particionado: a sessão aberta dentro do UppChannel **não** vale numa aba solta do painel, e o contrário também. É o comportamento esperado;
  - `SameSite=None` deixa o cookie ir em toda chamada vinda de outro site. A defesa passa a ser a `GuardaOrigem`. Qualquer rota nova que mude dado com `GET` fura essa defesa. Regra para quem implementar: mutação nunca por `GET`;
  - a página do UppChannel pode ter a própria política de conteúdo (`frame-src`) e precisar liberar o endereço do painel. Isso é do UppChannel, não deste projeto.
- **Conferir:**
  - na Vercel: se a borda acrescenta ou muda `X-Frame-Options` ou `Content-Security-Policy` nas respostas do painel (a conferir);
  - no Express: se `res.cookie` desta versão aceita a opção `partitioned` (`@nestjs/platform-express` 11.2.12, a conferir). Se não aceitar, o atributo é escrito à mão no cabeçalho;
  - com o Wesley: se existe página dele dentro do UppChannel, onde roda e como resolveu sessão e cookie, e se testou no Safari (**a conferir**, item 85).

---

## Ordem recomendada [PROPOSTA]

1. **VER-1 Banco:** sem ele nada sobe. Já mostra se a migração e o RLS passam no Neon.
2. **VER-2 Entrada da API**, junto com o adaptador de logs.
3. **VER-8 Painel:** com 1 e 2, já dá para entrar pelo link assinado e navegar.
4. **VER-7 Motor:** com ele, a tela de teste do agente funciona.
5. **VER-4 Tarefas periódicas:** antes da fila, porque o varredor é a rede de segurança dela.
6. **VER-3 Arquivos enviados.**
7. **VER-5 Tempo real:** antes da fila, para os eventos dos jobs chegarem às telas.
8. **VER-6 Fila:** o mais arriscado, por último entre os de construção, com tudo o resto já medido.
9. **VER-9 Homologação:** as variáveis e o acesso entram aos poucos desde o passo 1; o roteiro de ponta a ponta roda no fim.
10. **VER-10 Painel dentro do UppChannel:** depois do VER-8; o endereço do UppChannel já está decidido (item 81). Pode correr em paralelo com 4 a 8. A checagem manual nos quatro navegadores entra no roteiro da VER-9.

## Estimativa por bloco [PROPOSTA]

Dias de trabalho de uma pessoa, com testes, sem contar espera por resposta da Upp ou da Vercel. São chutes de ordem de grandeza para planejar, não compromisso.

| Bloco | Estimativa | O que pesa |
|---|---|---|
| VER-1 Banco | 1 a 2 dias | o que a migração 0001 exigir de privilégio no Neon |
| VER-2 Entrada da API | 1 a 2 dias | separar o `main.ts`, logs na saída padrão, `raizRepositorio` |
| VER-3 Arquivos enviados | 1 dia (só servidor) ou 2 a 3 dias (envio direto do navegador) | a decisão sobre o limite de 4,5 MB |
| VER-4 Tarefas periódicas | 1 a 2 dias | a porta nova e a trava contra sobreposição |
| VER-5 Tempo real | 2 a 3 dias | tabela, rota, modo de consulta no web e testes de tela |
| VER-6 Fila | 4 a 6 dias | testes de idempotência e de várias instâncias; medir a velocidade |
| VER-7 Motor | 1 a 2 dias | pool do `psycopg` e assinatura com horário |
| VER-8 Painel | 0,5 a 1 dia | conferir *rewrite* e cookie na Vercel |
| VER-9 Homologação | 2 dias | variáveis, acesso e o roteiro de ponta a ponta com a Upp |
| VER-10 Painel dentro do UppChannel | 1 a 2 dias | cookie particionado, testes de `iframe` e a checagem nos quatro navegadores; mais o plano B, se o Safari barrar |
| **Total** | **cerca de 15 a 25 dias** | |

## Decisões do João antes de publicar

**Já decididas (18/12):**
- **Conta da Vercel:** a conta pessoal do João, que paga.
- **OpenAI:** chave da conta da Upp. Recomendação registrada: chave nova num projeto separado da organização da Upp, com limite de gasto próprio. A chave só entra nas variáveis da Vercel (ou na tela de provedores), cadastrada pelo João; nunca no repositório.
- **Uppchannel:** a conta de homologação que a Upp já tem, com token próprio.
- **Acesso:** só a equipe e a Upp.
- **Endereço:** o padrão da Vercel (`*.vercel.app`).

**O que cada bloco exige de plano** (documentação da Vercel, 18/12/2026):

| Recurso | Hobby | Pro | Bloco |
|---|---|---|---|
| Duração da função | padrão e máximo de 300 s | padrão de 300 s, máximo de 800 s | VER-2, VER-6, VER-7 |
| Corpo da requisição | 4,5 MB | 4,5 MB (até 20 MiB em beta, com memória de 4 GB) | VER-3 |
| Cron | uma vez por dia, dentro da hora | uma vez por minuto | VER-4, VER-6 |
| Queues | beta, 1 milhão de operações incluídas | beta, cobrança por uso | VER-6 |
| Blob | 1 GB por mês incluído; passou da cota, perde o acesso por 30 dias | cobrança por uso | VER-3 |
| Vercel Authentication | sim; só um usuário de fora por conta | sim | VER-9 |
| Password Protection | não existe | US$ 20 por mês por projeto | VER-9 |
| Shareable Links | um link por conta | sim | VER-9 |
| Protection Bypass for Automation | sim | sim | VER-9 |

**Ainda para decidir:**
1. **Hobby ou Pro.** Com o Hobby, o varredor da fila (VER-6) não roda de minuto em minuto, as limpezas rodam uma vez por dia e não há Password Protection. **[PROPOSTA]:** Pro, pelo Cron de minuto em minuto. Antes de usar o Hobby, conferir nos Termos de Uso da Vercel se ele aceita uso comercial: as páginas de documentação lidas não dizem, e esta homologação é trabalho para a Upp (a conferir em `vercel.com/legal/terms`).
2. **Proteção de acesso.** Nenhuma opção sem custo deixa a Upp entrar sem criar conta na Vercel. Opções: (a) **[PROPOSTA, recomendada]** sem proteção da Vercel em produção, confiando no link assinado, que já é a única entrada; (b) Password Protection no Pro, só no painel (US$ 20 por mês), mais o parâmetro de passagem no webhook; (c) Vercel Authentication, com a Upp criando conta (no Hobby, só uma pessoa de fora).
3. **Limite de envio de arquivos:** baixar `UPLOAD_MAX_MB` para 4 na homologação, ou construir o envio direto do navegador ao Blob (VER-3).
4. **Tempo real por consulta periódica** (VER-5, opção 3): aceita trocar a regra "o painel nunca faz polling" na Vercel?
5. **Meta de velocidade** da resposta do agente na homologação (p95 do webhook até a resposta enviada), para o VER-6 ter critério de aceite.
6. **Região:** São Paulo para funções, banco e Blob, se disponível nos três (a conferir).
7. **Limite de gasto:** valor do limite no projeto da OpenAI e teto de gasto na Vercel.
8. **Plano do Neon** pela integração: o gratuito basta para a homologação? (prazo de restauração e limites a conferir).
9. **Assinatura com horário entre API e motor** (VER-7): construir agora ou ficar só com o token na homologação.

## Perguntas abertas

1. O Neon aceita `CREATE ROLE` e `ALTER ROLE ... SET search_path` por SQL? O pool aplica o `search_path` do papel `motor_app`?
2. A migração 0001 aplica no Neon sem superusuário?
3. O envio ao Uppchannel (`canais.enviar_mensagem`) é idempotente se o job rodar duas vezes? Se não for, o VER-6 precisa disso antes.
4. Os dados do evento `teste.respondido` levam o texto da resposta? Se levarem, a tabela de avisos do VER-5 guarda só o id.
5. Quanto tempo leva, na Queues, entre publicar e a função consumir?
6. O "Schedules", que vai substituir o Cron Jobs, muda limite ou preço?
7. O *rewrite* do Next para outro domínio, na Vercel, repassa cookies e aceita um cabeçalho fixo?
8. O `langgraph-checkpoint-postgres` funciona com o preparo de comandos do `psycopg` desligado?
9. Qual o limite de tamanho do envio direto do navegador ao Blob?
10. Os termos de uso do Hobby permitem esta homologação?
11. Com o Wesley (item 78, corrigido pelo 85): se existe página dele dentro do UppChannel e onde ela roda. O endereço já está decidido (item 81).
12. Como a página do UppChannel gera um link de entrada novo para o botão "Abrir em nova aba" (VER-10, plano B), já que o link é de uso único?
13. A borda da Vercel mexe em `X-Frame-Options` ou `Content-Security-Policy` nas respostas do painel?
