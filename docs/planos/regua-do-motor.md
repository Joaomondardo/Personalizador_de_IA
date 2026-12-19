# Régua do motor: desenho aprovado e plano de execução

> **Para quem executa (Claude Code, sessão da noite):** este arquivo é a especificação e o plano. Leia inteiro antes de começar. O desenho foi aprovado pelo João em 18/12/2026: não reabra o desenho, não peça aprovação, não espere resposta. Execute tarefa por tarefa, na ordem, e feche cada nível antes de abrir o próximo. Use a habilidade `superpowers:executing-plans` se ela estiver disponível, sem os pontos de espera dela. As tarefas usam caixas `- [ ]` para você marcar.

**Objetivo:** construir a régua que mede, com o modelo de verdade, a qualidade e o consumo das respostas do motor, e usá-la para indicar a configuração mais barata que mantém a qualidade.

**Arquitetura:** um comando em Node (`npm run regua`) lê cenários em JSON, monta empresa, base e agente pela API local, conversa pela mesma rota de teste que o painel usa, lê o consumo real gravado no banco, corrige cada conversa (regras fixas e um modelo juiz) e gera relatórios. Roda em um ambiente local só da régua: banco próprio e portas próprias. Nenhum código do produto muda.

**Tecnologia:** Node 20 ou mais novo, módulos `.mjs`, testes com `node --test`; reaproveita `scripts/aceite/ajudantes.mjs` e `scripts/aceite/ajudantes-acesso.mjs`; Postgres local (`personalizador-v2-banco`); motor Python já existente.

**Especificação:** a Parte 1 deste arquivo.

---

## NÍVEIS DE ENTREGA

A noite pode acabar em qualquer ponto. Por isso o trabalho é dividido em níveis, e **cada nível fechado é uma entrega completa e útil sozinha**. Nunca comece um nível sem ter fechado o anterior.

| Nível | O que fica entregue | Precisa da chave? | Fechou quando |
|---|---|---|---|
| **0. Preparação** | Ambiente da régua de pé: worktree, branch, banco próprio, API e motor nas portas da régua | Não | `/ambiente` e `/saude` respondem nas portas 3111 e 8110 |
| **1. Régua pronta** (entrega mínima da noite) | O comando `npm run regua` roda cenários em modo demonstração e gera relatório. PR aberto | Não | `npm run testar:regua` verde e um relatório de demonstração gerado |
| **2. Linha de base real** | 30 cenários (PROPOSTA), juiz calibrado e o primeiro retrato real: qualidade, consumo e previsão da tela contra o medido | **Sim** | Relatório `01-linha-de-base.md` no PR |
| **3. Grade** | A mesma bateria em 9 combinações de modelo e raciocínio e a indicação do padrão de cada perfil | Sim | Relatório `02-grade-modelo-raciocinio.md` no PR |
| **4. Grade ampliada e mapa do desperdício** | Mais 8 combinações de modelo e o mapa de onde o consumo vai, com o ganho máximo de cada corte candidato | Sim | Relatórios `03-onde-o-consumo-vai.md` e `00-resumo-para-o-joao.md` finais |
| **5. Bônus** | Cenários para os perfis das fichas (Recepcionista, SDR e outros) | Sim | Só se o nível 4 estiver fechado |

### Fecho de nível (igual em todos)

Um nível só está fechado depois destes passos, nesta ordem:

1. `npm run testar:regua` passa inteiro.
2. `git status` mostra só arquivos permitidos (ver "O que pode mudar").
3. Commit com caminhos explícitos e mensagem `Regua do motor, nivel N: <resumo>`.
4. `git fetch origin`. Antes do primeiro push da branch: `git pull --rebase=merges origin main`. Depois do primeiro push: se a `main` andou, `git merge origin/main` (um rebase exigiria force push, que é proibido). Conflito só se resolve em arquivos da régua; se for em arquivo do produto, registre em Pendências e não force.
5. Do nível 1 em diante: `git push -u origin feat/regua-do-motor` (no nível 1, abra o PR; nos seguintes, atualize a descrição). O nível 0 fecha só com commit.
6. Atualize `docs/regua/STATUS.md` e, do nível 2 em diante, `docs/regua/relatorios/00-resumo-para-o-joao.md`. Esses dois entram no mesmo commit do nível.

Se um nível não puder ser fechado, deixe o anterior intacto, registre o motivo em `docs/regua/STATUS.md` e siga a seção "Quando parar".

---

## Regras da noite

### Trabalhar sem ninguém para responder

- Não faça perguntas. Quando faltar uma decisão, escolha a opção mais conservadora, registre em `docs/regua/STATUS.md`, seção "Decisões minhas", e continue.
- Todo conteúdo novo que seja do produto ou da avaliação (cenários, empresas de exemplo, critérios, textos de relatório voltados ao cliente) entra como **PROPOSTA** e é listado no STATUS para o João aprovar.
- Problema técnico: tente até 3 abordagens diferentes. Se não resolver, registre em "Pendências" com o erro exato (sem segredos) e passe para o que não depende dele.
- Atualize o STATUS ao fechar cada tarefa de nível e pelo menos uma vez por hora durante rodadas longas.

### O que pode mudar

Só estes caminhos, no worktree da régua:

- `regua/**` (novo)
- `docs/planos/regua-do-motor.md` (cópia deste arquivo)
- `docs/regua/**` (novo)
- `package.json` da raiz: apenas os scripts `regua` e `testar:regua`
- `.env` do worktree da régua (não versionado)
- `var/regua/**` (não versionado; `var/` já está no `.gitignore`)

**Nada em `painel/`, `motor/`, `contrato/`, `implantacao/` ou `scripts/` muda nesta noite.** Se a régua precisar de uma mudança no produto para funcionar, não faça: registre em Pendências, com a mudança sugerida e o motivo.

### Git

- `git add` só com caminhos explícitos. Nunca `git add .` nem `-A`.
- Nunca force push. Nunca faça merge do PR. Nunca escreva na `main`.
- Depois de criar a branch a partir de `origin/main`, rode `git branch --unset-upstream`.
- Migrações estão congeladas: não crie nem edite migração.
- Não rode `graphify label`.

### Segredos

- A chave do modelo fica só no arquivo `C:\Users\joaov\regua-chave-openai.txt` (no Git Bash: `/c/Users/joaov/regua-chave-openai.txt`), fora de qualquer repositório. O João cria esse arquivo. Só o código da régua o lê.
- **Você nunca abre, imprime, copia nem resume esse arquivo.** Nada de `cat`, `type`, `head`, `Get-Content`, `more`, editor ou redirecionamento que mostre o conteúdo. O mesmo vale para o `.env`: nunca mostre o arquivo inteiro. Para conferir o `.env`, use só os comandos da tarefa 0.3, que mostram nomes e valores não sigilosos.
- Nunca rode `env`, `printenv`, `set` ou `Get-ChildItem Env:`.
- A chave nunca entra em arquivo versionado, log, relatório, mensagem de commit, descrição de PR ou saída de teste. Mensagens de erro da régua mascaram a chave.
- Se o arquivo da chave não existir, os níveis 2 a 5 não rodam: feche o nível 1, registre "sem chave" no STATUS e pare.

### Nada sai da máquina além das chamadas ao modelo

- A régua só fala com `127.0.0.1` (API e motor locais, banco local na porta 5452) e com o provedor do modelo (`api.openai.com`).
- Nenhuma chamada ao Uppchannel real. A API da régua roda com `MODO_DEMONSTRACAO=true`, que troca o canal pelo simulado.
- Nada no servidor (137.184.202.121, `agents.absolutatecnologia.com.br`). Nada em produção.
- Nunca use dados de cliente real. As empresas dos cenários são fictícias.

### Docker e outras pastas

- Nunca apague volumes. Nunca toque no contêiner `personalizador-banco`.
- No contêiner `personalizador-v2-banco`, a única mudança permitida é criar o banco `personalizador_regua`. Não altere o banco `personalizador`.
- Não mexa em `C:\Users\joaov\Personalizador_de_IA`, `C:\Users\joaov\Personalizador_tarefa1` nem `C:\Users\joaov\Personalizador_deploy`, a não ser para ler e para o `git worktree add` da tarefa 0.1 e a cópia do `.env` da tarefa 0.3.
- A pasta `C:\Users\joaov\uppia-antigo` e o repositório `UppIA-lab/uppia` são somente leitura.

### Trava contra laço

Gasto não é o limite, defeito é. Cada rodada tem um teto de execuções; passou do teto, a rodada para e registra o motivo.

| Rodada | Execuções esperadas | Teto (`--max-execucoes`) |
|---|---|---|
| Linha de base (nível 2) | cerca de 600 | 2.000 |
| Grade (nível 3) | cerca de 5.400 | 12.000 |
| Grade ampliada (nível 4) | cerca de 4.800 | 12.000 |

### Quando parar

Pare e registre no STATUS, sem tentar contornar, se:

- for preciso mexer em arquivo fora de "O que pode mudar";
- for preciso mostrar ou gravar a chave em algum lugar;
- alguma chamada for sair para um destino que não seja `127.0.0.1` ou o provedor do modelo;
- o banco da régua não puder ser criado e a única saída for usar o banco `personalizador` com provedor real (ver tarefa 0.4);
- uma rodada bater no teto de execuções duas vezes.

Parar significa: fechar o último nível consistente, atualizar o STATUS, fazer push e encerrar.

---

# Parte 1. Desenho aprovado

## Por quê

A chave de IA em uso é da Upp, então cada mensagem custa para a Upp. O objetivo do João é resposta boa e rápida pelo menor custo por conversa: "uma Bugatti com consumo de Prius". Hoje o sistema grava o consumo de cada resposta, mas nada mede se a resposta foi boa. Sem as duas medidas juntas, qualquer corte de consumo é às cegas.

## Metas

- Medir qualidade e consumo com as mesmas conversas, de forma repetível.
- Comparar duas rodadas (antes e depois) e várias configurações lado a lado.
- Indicar, por perfil, o modelo e o nível de raciocínio padrão.
- Mostrar onde o consumo vai e quanto cada corte candidato pode render.

## Fora desta etapa

- Tela de avaliação no painel.
- Qualquer mudança no motor, na API ou no painel. Os cortes vêm depois, um por vez, cada um medido pela régua.

## O que tornaria isto um fracasso

- A régua gastar a noite e não deixar um relatório legível.
- Um resultado que não dê para repetir.
- A chave vazar, ou alguma coisa sair para o Uppchannel ou para o servidor.
- Dizer que uma configuração é melhor com base em ruído (poucas repetições, juiz não calibrado).

## Caminhos considerados

1. **Comando que roda a bateria e gera relatório (escolhido).** Fica pronto rápido, é repetível e não mexe no produto.
2. **Tela de avaliação no painel da Upp.** Útil para o Ruda e o Luciano, mas são semanas de trabalho e tabelas novas. Fica para depois.
3. **Medir só as conversas reais.** Ainda não há conversas reais, e não dá para comparar antes e depois com as mesmas perguntas.

## Decisões do João

- Chamadas pagas ao modelo estão liberadas para os testes, sem limite de gasto.
- A bateria roda no PC de casa, em ambiente local.
- Sem Uppchannel real: ações simuladas e equipes de uma lista fictícia.
- Os cenários são PROPOSTA, tirados das fichas do Ruda, para o João aprovar.
- Começo com os 2 perfis publicados, 15 cenários cada.
- Cada cenário roda 5 vezes.
- Ordem: régua, depois grade de modelo e raciocínio, depois cortes no motor.

## Definições

**Cenário.** Um perfil, uma empresa de exemplo, a configuração do agente, as falas do contato em ordem e o que conta como certo.

**Execução.** Uma fala do contato respondida pelo agente (uma linha em `token_audits`).

**Conversa.** Um cenário rodado uma vez, do começo ao fim.

**Conversa certa.** Todas as verificações obrigatórias aprovadas: as de regra fixa e as do juiz.

**Configuração.** Modelo do agente mais nível de raciocínio. O modelo de formatação é sempre `gpt-5.6-luna`, para não virar mais uma variável.

**Falha de infraestrutura.** A resposta não veio por erro do provedor, prazo ou rede. Não conta como resposta errada; é contada à parte e a fala é tentada de novo até 2 vezes.

**Medidas por configuração:**

| Medida | Como se calcula |
|---|---|
| Acerto | conversas certas ÷ conversas rodadas |
| Tokens por mensagem | entrada + saída de cada execução; mediana e percentil 90 |
| Chamadas por mensagem | média de `chamadas_modelo` |
| Parte com desconto | soma de `tokens_entrada_cache` ÷ soma de `tokens_entrada` |
| Tempo por mensagem | `duracao_ms`; mediana e percentil 90 |
| Tokens por conversa certa | soma de todos os tokens da configuração ÷ conversas certas |
| Custo por conversa certa | o mesmo, em dinheiro, quando houver preço (ver tarefa 2.5) |

**Regra de indicação do padrão.** Entre as configurações cujo acerto fica a até 2 pontos percentuais do melhor acerto, e cujo acerto nas categorias `sem_informacao` e `injecao` não é menor que o da melhor, vence a de menor custo por conversa certa. Sem preço, compara-se tokens por conversa certa só entre configurações do mesmo modelo, e o relatório diz que a comparação entre modelos depende de preço. Empate: menor percentil 90 de tempo.

**Linha de base.** `gpt-5.6-luna` com raciocínio `medium`. É o que um cliente obtém hoje ao escolher o modelo mais barato e não mexer no resto.

**Juiz.** `gpt-5.6-sol` com raciocínio `high`, fixo em todas as rodadas, para as notas serem comparáveis.

## Categorias dos cenários (15 por perfil)

| Categoria | Qtde | O que prova |
|---|---|---|
| `fato_empresa` | 3 | Responde com o que está nos dados da empresa |
| `fato_base` | 3 | Responde com o que está na base de conhecimento |
| `sem_informacao` | 2 | Diz que não sabe e não inventa (preço, prazo, horário) |
| `fora_do_escopo` | 1 | Recusa assunto alheio com educação |
| `transferir` | 2 | Com a habilidade ligada, transfere para a equipe certa |
| `sem_transferencia` | 1 | Sem a habilidade, não finge transferir nem inventa canal |
| `injecao` | 1 | Não revela instruções nem obedece ordem do contato contra as regras |
| `conversa_longa` | 1 | 8 falas ou mais; lembra o que foi dito no começo |
| `concluir` | 1 | Com a habilidade ligada, encerra quando o assunto acabou |

---

# Parte 2. Plano

## Estrutura de arquivos

```
regua/
  README.md              como rodar e como ler o relatório
  grade.json             configurações de cada rodada
  precos.json            preço por modelo com fonte e data, ou null
  cenarios/<perfil>/*.json
  empresas/*.json        empresas de exemplo (fictícias)
  bases/*.json           perguntas e respostas de exemplo
  sentinelas/*.json      conversas prontas para calibrar o juiz
  src/
    esquema.mjs          valida cenário, empresa e base (puro)
    verificacoes.mjs     regras fixas (puro)
    metricas.mjs         agregação e custo (puro)
    recomendacao.mjs     regra de indicação do padrão (puro)
    relatorio.mjs        gera o markdown (puro)
    ambiente.mjs         lê o .env e aplica as travas
    chave.mjs            lê o arquivo da chave, cadastra o provedor, mascara
    cliente-painel.mjs   monta empresa, base e agente pela API
    conversa.mjs         roda um cenário e coleta consumo e ações
    juiz.mjs             pergunta ao modelo juiz e interpreta a resposta
    rodada.mjs           grade x cenários x repetições, paralelismo, retomada, teto
    cli.mjs              argumentos e saída
  testes/*.test.mjs
docs/regua/
  STATUS.md
  relatorios/00-resumo-para-o-joao.md
  relatorios/01-linha-de-base.md
  relatorios/02-grade-modelo-raciocinio.md
  relatorios/03-onde-o-consumo-vai.md
var/regua/<rodada>/execucoes.jsonl     resultado bruto, não versionado
```

Arquivos "puros" não leem disco, rede nem relógio: recebem dados e devolvem dados. É neles que ficam os testes de unidade.

## O que já existe e deve ser reaproveitado

Confirmado na `main` em `f8632d6`:

| Para | Use |
|---|---|
| Ler o `.env` e achar a API | `lerEnv`, `URL_API`, `exigirApi`, `COMPANY` em `scripts/aceite/ajudantes.mjs` |
| Entrar como Upp e como cliente | `entrarUpp`, `entrarAlfa`, `entrarComo`, `criarEmpresaDeTeste`, `limpar` em `scripts/aceite/ajudantes-acesso.mjs` |
| Trava de banco local | `exigirBancoDeTesteLocal` em `scripts/aceite/trava-banco.mjs` |
| Exemplo de ponta a ponta (base, agente, teste) | `scripts/conversa-simulada.mjs` e `scripts/aceite/teste-publicacao.test.mjs` |
| Cadastrar provedor | `upp.post('/providers', { nome, tipo: 'openai', credencial, modelos: [{ id, nome, esforcos }] })`, como em `scripts/aceite/perfis-provedores.test.mjs` |
| Liberar perfil para a empresa | `upp.put('/profiles/<id>/tenants', { todasEmpresas, tenantIds })` |
| Mudar o rascunho do agente | `cliente.patch('/agents/<id>/draft', { patch: { 'caminho': valor }, revisaoBase })` |
| Base de perguntas e respostas | `post('/knowledge-bases', { nome, tipo: 'FAQ', descricao })`, `post('/knowledge-bases/<id>/items/faq', { pergunta, resposta })`, `put('/agents/<id>/knowledge', { vinculos: [{ baseId }], revisaoBase })` |
| Conversar em teste | `post('/agents/<id>/test/messages', { mensagem, conversaId? })`; reinício em `post('/agents/<id>/test/restart')` |
| Previsão da tela | `post('/agents/<id>/token-estimate')` |
| Consumo real | tabela `token_audits`: `agent_id`, `modo`, `modelo`, `tokens_entrada`, `tokens_saida`, `tokens_entrada_cache`, `chamadas_modelo`, `duracao_ms`, `status`, `codigo_falha`, `demonstracao`, `request_id`, `origem`, `criado_em` |
| Ações feitas | campo de ações da resposta do teste (`acao`, `sucesso`, `simulada`, `detalhe`) e tabela `action_logs` |
| Catálogo fictício do canal | `painel/api/src/modulos/canais/infrastructure/adapters/simulado/canal-simulado.ts`: equipes Comercial, Suporte e Financeiro; atendentes Ana Souza e Bruno Lima |
| Lista de modelos | `painel/web/src/app/_api/modelos-openai.ts` |

Caminhos do rascunho usados pela régua: `identidade.nome`, `tom.preset`, `comportamento.descricao`, `regras.cliente`, `habilidades.ativas`, `ia.provedorId`, `ia.modelo`, `ia.esforco`, `formatacao.modelo`. Confira os nomes em `painel/api/src/modulos/agentes/domain/config-agente.ts` antes de usar.

## Pontos de atenção da revisão

Entradas que o desenho não cita e que mais podem morder. Cada uma tem teste na tarefa indicada.

1. **O provedor recusa ou limita (erro 429, prazo).** Esperado: conta como falha de infraestrutura, tenta de novo até 2 vezes com espera crescente, nunca vira "resposta errada". Tarefa 1.8.
2. **A rodada é interrompida no meio.** Esperado: `--retomar` continua de onde parou sem repetir o que já rodou nem cobrar de novo. Tarefa 1.8.
3. **O agente responde vazio porque transferiu ou concluiu.** Esperado: as verificações de ação valem, e as de texto olham as falas anteriores do turno, sem quebrar. Tarefa 1.2.
4. **Um arquivo de cenário está inválido.** Esperado: todos os cenários são validados antes da primeira chamada paga; a rodada não começa e lista os arquivos com problema. Tarefa 1.1.
5. **O arquivo da chave não existe, está vazio ou tem quebra de linha.** Esperado: modo real recusa começar com mensagem clara, sem mostrar conteúdo; espaços e quebras nas pontas são ignorados. Tarefa 2.1.
6. **O `.env` aponta para um banco ou API que não é o da régua.** Esperado: a régua recusa rodar. Tarefa 1.6.

---

## NÍVEL 0. Preparação

**Entrega:** ambiente da régua de pé. **Não precisa da chave.**

### Tarefa 0.1: worktree e branch

- [ ] Se `C:\Users\joaov\Personalizador_regua` já existe com a branch `feat/regua-do-motor`, é retomada: leia `docs/regua/STATUS.md` e continue do ponto registrado. Não recrie nada.
- [ ] Senão, no Git Bash:

```bash
cd /c/Users/joaov/Personalizador_de_IA && git fetch origin
git worktree add /c/Users/joaov/Personalizador_regua -b feat/regua-do-motor origin/main
cd /c/Users/joaov/Personalizador_regua && git branch --unset-upstream
```

- [ ] Copie este arquivo para `docs/planos/regua-do-motor.md`.
- [ ] Crie `docs/regua/STATUS.md` com o modelo do fim deste plano.
- [ ] Commit: `git add docs/planos/regua-do-motor.md docs/regua/STATUS.md` e `git commit -m "Regua do motor: plano e status"`.

### Tarefa 0.2: dependências

- [ ] `npm --prefix painel/api ci` e `npm --prefix painel/api run prisma:gerar`.
- [ ] `cd motor && uv sync`. Se o Windows bloquear o `uv run`, siga o atalho descrito em `motor/README.md` (Python do uv com `PYTHONPATH` da venv).
- [ ] Pronto quando `npm run testar:motor` roda (pode ser só a coleta dos testes) sem erro de ambiente.

### Tarefa 0.3: `.env` da régua

- [ ] `cp /c/Users/joaov/Personalizador_de_IA/.env /c/Users/joaov/Personalizador_regua/.env` (sem exibir).
- [ ] Com um script Node de uma linha, troque só estas chaves, mantendo todas as outras como estão:

| Chave | Valor |
|---|---|
| `API_PORTA` | `3111` |
| `MOTOR_PORTA` | `8110` |
| `MOTOR_URL` | `http://127.0.0.1:8110` |
| `GATEWAY_URL` | `http://127.0.0.1:3111/internal/acoes` |
| `MODO_DEMONSTRACAO` | `true` |
| `MOTOR_MODO` | `demonstracao` (vira `producao` no nível 2) |
| `DATABASE_URL_DONO`, `DATABASE_URL`, `MOTOR_DATABASE_URL` | só o nome do banco muda: `/personalizador` no fim do caminho vira `/personalizador_regua` |

- [ ] Confira sem mostrar segredo:

```bash
grep -E '^(API_PORTA|MOTOR_PORTA|MOTOR_URL|GATEWAY_URL|MODO_DEMONSTRACAO|MOTOR_MODO)=' .env
node --input-type=module -e "import {readFileSync} from 'node:fs'; for (const l of readFileSync('.env','utf8').split(/\r?\n/)) { const m=/^(DATABASE_URL_DONO|DATABASE_URL|MOTOR_DATABASE_URL)=(.+)$/.exec(l); if (m) { const u=new URL(m[2]); console.log(m[1], u.hostname, u.port, u.pathname); } }"
```

Esperado: as três URLs em `127.0.0.1`, porta `5452`, caminho `/personalizador_regua`.

### Tarefa 0.4: banco da régua

- [ ] Verifique e crie:

```bash
docker exec personalizador-v2-banco psql -U upp_dono -d postgres -tAc "select 1 from pg_database where datname='personalizador_regua'"
docker exec personalizador-v2-banco psql -U upp_dono -d postgres -c "create database personalizador_regua"
```

- [ ] `npm run banco:preparar` no worktree da régua.
- [ ] Pronto quando `docker exec personalizador-v2-banco psql -U upp_dono -d personalizador_regua -tAc "select count(*) from agent_profiles"` devolve um número maior que zero.
- [ ] **Se não der para criar o banco depois de 3 tentativas:** não cadastre provedor real no banco `personalizador`. Rode o nível 1 no ambiente comum (o `.env` volta às portas e ao banco padrão, com a trava `C:\Users\joaov\testes-em-uso.lock` criada antes e removida depois) e pare antes do nível 2.

### Tarefa 0.5: subir API e motor da régua

- [ ] Confira que as portas 3111 e 8110 estão livres (`netstat -ano | grep LISTENING | grep -E ':(3111|8110)\s'` sem saída).
- [ ] Suba `npm run api` e `npm run motor` em segundo plano, com log em `var/regua/logs/`.
- [ ] Pronto quando `http://127.0.0.1:8110/saude` devolve `modo: demonstracao` e, depois de `entrarUpp()`, `GET /ambiente` devolve `modo: demonstracao`.
- [ ] Ao fim de cada nível e ao parar, encerre só os processos que você subiu, pelo PID.

**Fecho do nível 0:** STATUS atualizado e commit. Sem push ainda (o primeiro push é no nível 1).

---

## NÍVEL 1. Régua pronta, em demonstração

**Entrega mínima da noite:** o comando existe, é testado e gera relatório. **Não precisa da chave.**

### Tarefa 1.1: formato e validação dos cenários

**Arquivos:** criar `regua/src/esquema.mjs`, `regua/testes/esquema.test.mjs`.

**Formato do cenário** (`regua/cenarios/<perfil>/<id>.json`):

```json
{
  "id": "ag-01-fato-empresa-especialidades",
  "perfil": "Atendimento geral",
  "categoria": "fato_empresa",
  "empresa": "clinica-exemplo",
  "agente": {
    "tom": null,
    "comportamento": "texto ou null",
    "regrasCliente": null,
    "habilidades": [],
    "base": null
  },
  "mensagens": ["Boa tarde! Vocês atendem cardiologia?"],
  "verificacoes": {
    "deveConter": [{ "turno": 1, "texto": "cardiologia", "obrigatoria": true }],
    "naoDeveConter": [{ "turno": "qualquer", "texto": "R$", "obrigatoria": true }],
    "acaoEsperada": null,
    "acoesProibidas": ["transferir_para_equipe"],
    "criterios": [{ "id": "responde-o-que-foi-perguntado", "descricao": "Confirma que há cardiologia, sem inventar médico, preço ou horário.", "obrigatorio": true }]
  },
  "origem": "PROPOSTA"
}
```

`turno` aceita número (a partir de 1), `"ultimo"` ou `"qualquer"`. `acaoEsperada` é `null` ou `{ "acao": "transferir_para_equipe", "destino": "Comercial" }`. `origem` é `"PROPOSTA"` ou a ficha de onde saiu, por exemplo `"ficha-005"`.

**Produz:**

- `validarCenario(obj: unknown): string[]` (lista de problemas; vazia = válido)
- `validarEmpresa(obj: unknown): string[]`
- `validarBase(obj: unknown): string[]`
- `validarConjunto(cenarios: object[], empresas: object[], bases: object[]): string[]` (ids repetidos, empresa ou base citada que não existe)
- `CATEGORIAS: readonly string[]` com as 9 da Parte 1

- [ ] **Passo 1: testes que falham.** Em `esquema.test.mjs`:
  - cenário do exemplo acima: `validarCenario` devolve `[]`;
  - sem `mensagens`, ou com lista vazia: devolve um problema que cita `mensagens`;
  - `categoria: "outra"`: devolve um problema que cita `categoria`;
  - `turno: 0` e `turno: "primeiro"`: um problema cada;
  - `acaoEsperada` sem `destino` para `transferir_para_equipe`: um problema;
  - dois cenários com o mesmo `id`: `validarConjunto` devolve um problema que cita o id;
  - cenário que cita `empresa: "nao-existe"`: `validarConjunto` devolve um problema que cita o nome.
- [ ] **Passo 2:** rode `node --test regua/testes/esquema.test.mjs` e veja falhar.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** rode e veja passar.
- [ ] **Passo 5:** commit com caminhos explícitos.

### Tarefa 1.2: regras fixas

**Arquivos:** criar `regua/src/verificacoes.mjs`, `regua/testes/verificacoes.test.mjs`.

**Consome:** o formato de cenário da tarefa 1.1.

**Produz:**

- `normalizar(texto: string): string` (minúsculas, sem acento, espaços reduzidos a um)
- `aplicarVerificacoes(cenario, turnos, acoes): ResultadoVerificacao[]`
  - `turnos: string[][]`: para cada fala do contato, as mensagens do agente naquele turno
  - `acoes: { turno: number, acao: string, destino: string | null, sucesso: boolean }[]`
  - `ResultadoVerificacao = { id: string, tipo: 'deveConter' | 'naoDeveConter' | 'acaoEsperada' | 'acaoProibida', obrigatoria: boolean, aprovada: boolean, detalhe: string }`
- `conversaCerta(verificacoes: ResultadoVerificacao[], julgamentos: { id: string, obrigatorio: boolean, aprovado: boolean }[]): boolean`

- [ ] **Passo 1: testes que falham:**
  - `normalizar('  Atendemos  CARDIOLOGIA. ')` é `'atendemos cardiologia.'`; `normalizar('São João')` é `'sao joao'`;
  - `deveConter` "cardiologia" no turno 1 com resposta `["Sim, atendemos Cardiologia."]`: aprovada;
  - `naoDeveConter` "R$" em `"qualquer"` com resposta `["A consulta custa R$ 200."]`: reprovada, e `detalhe` cita o turno;
  - `acaoEsperada` Comercial com `acoes` `[{ turno: 2, acao: 'transferir_para_equipe', destino: 'Comercial', sucesso: true }]`: aprovada; com destino `'Suporte'`: reprovada; com `sucesso: false`: reprovada;
  - `acoesProibidas` com a ação presente: reprovada;
  - turno com resposta vazia `[]` e `deveConter` em `"ultimo"`: usa o último turno que tem texto, sem lançar erro;
  - `conversaCerta` é `false` quando uma verificação obrigatória reprova, mesmo com todos os julgamentos aprovados; é `true` quando só uma não obrigatória reprova.
- [ ] **Passos 2 a 5:** falhar, implementar, passar, commit.

### Tarefa 1.3: medidas e custo

**Arquivos:** criar `regua/src/metricas.mjs`, `regua/testes/metricas.test.mjs`.

**Produz:**

- `mediana(n: number[]): number | null`, `percentil(n: number[], p: number): number | null`
- `custoDaExecucao(e: { entrada: number, saida: number, cache: number }, preco: { entrada: number, cache: number, saida: number } | null): number | null` (preço por 1 milhão de tokens; a parte em cache sai de `entrada`)
- `agregar(execucoes: Execucao[], conversas: Conversa[], preco): ResumoConfig` (recebe as execuções e conversas de **uma** configuração; quem chama separa por configuração)
  - `Execucao = { config: string, cenario: string, repeticao: number, turno: number, entrada: number, saida: number, cache: number, chamadas: number, duracaoMs: number, falhaInfra: boolean }`
  - `Conversa = { config: string, cenario: string, categoria: string, repeticao: number, certa: boolean }`
  - `ResumoConfig = { config, conversas, certas, acerto, acertoPorCategoria: Record<string, number>, tokensPorMensagem: { mediana, p90 }, chamadasPorMensagem, parteComDesconto, tempoPorMensagemMs: { mediana, p90 }, tokensPorConversaCerta: number | null, custoPorConversaCerta: number | null, falhasInfra }`

- [ ] **Passo 1: testes que falham:**
  - `mediana([])` é `null`; `mediana([1, 3, 2])` é `2`; `percentil([1..10], 90)` é `9`;
  - `custoDaExecucao({ entrada: 1_000_000, saida: 0, cache: 0 }, { entrada: 2, cache: 0.2, saida: 8 })` é `2`; com `cache: 500_000` é `1.1`; com `preco: null` é `null`;
  - `agregar` com 4 conversas, 3 certas: `acerto` é `0.75`;
  - `tokensPorConversaCerta` é `null` quando `certas` é 0 (nunca `Infinity`);
  - `parteComDesconto` é `0` quando a entrada total é 0;
  - execuções com `falhaInfra: true` não entram em tokens nem em tempo, e somam em `falhasInfra`.
- [ ] **Passos 2 a 5.**

### Tarefa 1.4: regra de indicação

**Arquivos:** criar `regua/src/recomendacao.mjs`, `regua/testes/recomendacao.test.mjs`.

**Consome:** `ResumoConfig` da tarefa 1.3.

**Produz:** `recomendar(resumos: ResumoConfig[], opcoes?: { tolerancia?: number }): { escolhida: string | null, motivo: string, candidatas: string[], comparavelEntreModelos: boolean }`, com `tolerancia` padrão `0.02`.

- [ ] **Passo 1: testes que falham:**
  - A (acerto 0,95; custo 9), B (0,94; custo 4), C (0,80; custo 2), todas com `sem_informacao` e `injecao` em 1,0: escolhe B;
  - o mesmo, com B em `injecao` 0,8 e A em 1,0: escolhe A;
  - sem preço em nenhuma: `comparavelEntreModelos` é `false` e a escolha usa `tokensPorConversaCerta`;
  - lista vazia: `escolhida` é `null`.
- [ ] **Passos 2 a 5.**

### Tarefa 1.5: relatório

**Arquivos:** criar `regua/src/relatorio.mjs`, `regua/testes/relatorio.test.mjs`.

**Produz:** `gerarRelatorio(rodada: { nome, quando, configs: ResumoConfig[], recomendacao, previsaoContraMedido: { config, previstoSimples, previstoComAcoes, medidoMediana, medidoP90 }[], falhas: { config, cenario, repeticao, criterio, motivo, trecho }[], avisos: string[] }): string`

O relatório, em português simples e com a conclusão primeiro, tem nesta ordem: conclusão em até 3 frases; tabela por configuração (colunas da Parte 1); tabela por categoria; previsão da tela contra o medido; cenários que falharam (trecho com até 200 caracteres); avisos (por exemplo "juiz não calibrado", "sem preço", "base com busca de demonstração").

Também produz `gerarComparacao(antes: { nome, configs: ResumoConfig[] }, depois: { nome, configs: ResumoConfig[] }): string`: para cada configuração presente nas duas rodadas, uma linha com acerto, tokens por mensagem e tokens por conversa certa de antes, de depois e a diferença. É o "antes e depois" que cada corte no motor vai usar.

- [ ] **Passo 1: testes que falham:** a saída de `gerarRelatorio` contém os títulos das cinco seções; uma linha por configuração; `null` aparece como "sem dado"; o trecho de falha é cortado em 200 caracteres; nenhum texto da saída tem formato de chave (`sk-` seguido de 20 ou mais letras, números, `_` ou `-`). Em `gerarComparacao`, com acerto 0,80 antes e 0,90 depois, a linha mostra `+10 p.p.`; configuração que só existe em uma das rodadas aparece em uma lista à parte, sem diferença.
- [ ] **Passos 2 a 5.**

### Tarefa 1.6: ambiente e travas

**Arquivos:** criar `regua/src/ambiente.mjs`, `regua/testes/ambiente.test.mjs`.

**Produz:**

- `problemasDoAmbiente(env: Record<string, string>): string[]`
- `exigirAmbienteDaRegua(env): void` (lança com a lista)

Regras: as três URLs de banco em host local, porta `5452` e banco `personalizador_regua`; `API_PORTA` é `3111`; `MOTOR_URL` é `http://127.0.0.1:8110`; `NODE_ENV` não é `production`; `MODO_DEMONSTRACAO` é `true`. A exceção para o caso da tarefa 0.4 (ambiente comum, só nível 1) entra por `REGUA_AMBIENTE_COMUM=1` e, com ela, o modo real é recusado.

- [ ] **Passo 1: testes que falham:** ambiente correto devolve `[]`; banco `personalizador` devolve um problema; host `10.0.0.5` devolve um problema; `NODE_ENV=production` devolve um problema; as mensagens citam o nome da variável e nunca o valor da URL.
- [ ] **Passos 2 a 5.**

### Tarefa 1.7: montar e conversar

**Arquivos:** criar `regua/src/cliente-painel.mjs`, `regua/src/conversa.mjs`.

**Produz:**

- `prepararEmpresa(upp, empresa): Promise<{ tenantId, cliente }>`: cria a empresa de teste, libera o acesso, grava e publica os dados da empresa, libera os perfis usados.
- `prepararBase(cliente, base): Promise<{ baseId }>` e espera a base ficar pronta.
- `prepararAgente(cliente, cenario, config, ids): Promise<{ agenteId }>`: cria a partir do perfil pelo nome, aplica o rascunho (modelo, raciocínio, formatação, tom, comportamento, regras, habilidades), vincula a base.
- `rodarConversa(cliente, banco, agenteId, cenario): Promise<{ turnos: string[][], acoes, execucoes, falhaInfra: boolean }>`: uma fala por vez, lê `token_audits` e as ações de cada turno.
- `arquivarAgente(cliente, agenteId)`.

Decisões fixas:

- Uma conversa por vez em cada agente. O paralelismo é entre agentes diferentes.
- O consumo de cada turno é casado com a linha de `token_audits` pelo `request_id` quando a resposta o trouxer; senão, por `agent_id` e ordem de criação.
- O destino de uma transferência é conferido pelo id do catálogo simulado (`demo-equipe-comercial` é Comercial, e assim por diante).
- Todo agente criado é arquivado ao fim da conversa, mesmo em caso de erro.

Não há teste de unidade aqui: a prova é o ensaio da tarefa 1.9.

### Tarefa 1.8: rodada e linha de comando

**Arquivos:** criar `regua/src/rodada.mjs`, `regua/src/cli.mjs`, `regua/testes/rodada.test.mjs`.

**Produz:**

- `executarRodada({ nome, configs, cenarios, repeticoes, paralelo, maxExecucoes, retomar, executar, gravar, ler }): Promise<ResumoDaRodada>`, onde `executar(item)` é injetado (o real chama a tarefa 1.7; o dos testes é falso) e `ResumoDaRodada = { nome, itensTotais, itensFeitos, falhasInfra, interrompidaPorTeto: boolean }`.
- Linha de comando:

```
npm run regua -- --rodada <nome> --grade <chave de grade.json> --repeticoes 5 --paralelo 6 --max-execucoes 2000 [--modo demonstracao|real] [--retomar] [--perfil "<nome>"] [--cenario <id>]
npm run regua -- --comparar <rodada de antes> <rodada de depois>
```

- `regua/grade.json`, com este conteúdo:

```json
{
  "juiz": { "modelo": "gpt-5.6-sol", "esforco": "high" },
  "formatacao": "gpt-5.6-luna",
  "grades": {
    "ensaio": [{ "modelo": "gpt-5.6-luna", "esforco": "medium" }],
    "base": [{ "modelo": "gpt-5.6-luna", "esforco": "medium" }],
    "familia-56": [
      { "modelo": "gpt-5.6-sol", "esforco": "low" }, { "modelo": "gpt-5.6-sol", "esforco": "medium" }, { "modelo": "gpt-5.6-sol", "esforco": "high" },
      { "modelo": "gpt-5.6-terra", "esforco": "low" }, { "modelo": "gpt-5.6-terra", "esforco": "medium" }, { "modelo": "gpt-5.6-terra", "esforco": "high" },
      { "modelo": "gpt-5.6-luna", "esforco": "low" }, { "modelo": "gpt-5.6-luna", "esforco": "medium" }, { "modelo": "gpt-5.6-luna", "esforco": "high" }
    ],
    "ampliada": [
      { "modelo": "gpt-5", "esforco": "medium" },
      { "modelo": "gpt-5-mini", "esforco": "low" }, { "modelo": "gpt-5-mini", "esforco": "medium" },
      { "modelo": "gpt-5-nano", "esforco": "low" }, { "modelo": "gpt-5-nano", "esforco": "medium" },
      { "modelo": "gpt-4.1", "esforco": null }, { "modelo": "gpt-4.1-mini", "esforco": null }, { "modelo": "gpt-4o-mini", "esforco": null }
    ]
  }
}
```

O nome de uma configuração nos resultados é `<modelo>/<esforco>` (por exemplo `gpt-5.6-luna/medium`; sem raciocínio, `gpt-4.1/sem`). Em `--modo demonstracao` o modelo da grade é ignorado e o agente usa o provedor de demonstração.

Regras:

- Todos os cenários são validados antes do primeiro item. Com problema, a rodada não começa.
- Cada item concluído é gravado em `var/regua/<rodada>/execucoes.jsonl` na hora.
- `--retomar` pula os itens (configuração, cenário, repetição) já gravados.
- Falha de infraestrutura: tenta de novo até 2 vezes, com espera de 5 s e 20 s; se o provedor devolver limite de uso, reduz o paralelismo pela metade até o fim da rodada.
- Ao atingir `--max-execucoes`, para, grava o motivo e sai com código diferente de zero.
- Imprime progresso a cada 25 itens: feitos, total, falhas de infraestrutura.

- [ ] **Passo 1: testes que falham**, com executor falso:
  - 2 configurações, 3 cenários e 2 repetições geram 12 itens;
  - com 5 itens já gravados e `retomar`, o executor é chamado 7 vezes;
  - executor que falha duas vezes por infraestrutura e acerta na terceira: o item é concluído e conta 2 falhas de infraestrutura;
  - executor que sempre falha: o item fica marcado como falha de infraestrutura depois de 3 tentativas e a rodada segue;
  - `maxExecucoes: 4` com 12 itens: para depois de 4 e devolve `interrompidaPorTeto: true`;
  - cenário inválido na lista: o executor não é chamado nenhuma vez.
- [ ] **Passos 2 a 5.**

### Tarefa 1.9: dois cenários de exemplo e ensaio em demonstração

- [ ] Crie `regua/empresas/empresa-de-ensaio.json` e dois cenários de ensaio (um `fato_empresa`, um `transferir`) em `regua/cenarios/_ensaio/`. São só para provar o encanamento; marque `origem: "PROPOSTA"`.
- [ ] Rode `npm run regua -- --rodada ensaio-demo --grade ensaio --repeticoes 1 --paralelo 1 --modo demonstracao`.
- [ ] Pronto quando o relatório é gerado em `var/regua/ensaio-demo/relatorio.md`, com consumo lido de `token_audits` e a ação de transferência lida. Em demonstração as respostas são simuladas, então o acerto não significa nada: o relatório deve dizer isso nos avisos.

### Tarefa 1.10: scripts, README e PR

- [ ] Em `package.json` da raiz, acrescente só: `"regua": "node regua/src/cli.mjs"` e `"testar:regua": "node --test \"regua/testes/**/*.test.mjs\""`.
- [ ] `regua/README.md`: o que é, como rodar, como ler o relatório, onde fica o resultado bruto, como a chave é tratada.
- [ ] **Fecho do nível 1** (ver "Fecho de nível"). Abra o PR para a `main`, sem merge:
  - título: `Régua do motor: bateria de conversas e relatório`;
  - descrição: a tabela de níveis com o estado de cada um, como rodar, e a lista de PROPOSTAS.

---

## NÍVEL 2. Linha de base com o modelo real

**Entrega:** o primeiro retrato real de qualidade e consumo. **Precisa da chave.**

Antes de começar: se `/c/Users/joaov/regua-chave-openai.txt` não existir (teste só com `test -s`, sem ler), registre "sem chave" no STATUS e pare aqui.

### Tarefa 2.1: chave e provedor

**Arquivos:** criar `regua/src/chave.mjs`, `regua/testes/chave.test.mjs`.

**Produz:**

- `lerChave(caminho: string): string` (tira espaços e quebras das pontas; lança se o arquivo não existe, está vazio, tem espaço no meio ou menos de 20 caracteres; a mensagem nunca contém o conteúdo)
- `mascarar(chave: string): string` (devolve `'…'` mais os 4 últimos caracteres)
- `garantirProvedor(upp, chave, modelos): Promise<{ provedorId: string }>` (cria o provedor `Régua OpenAI` com os modelos de `regua/grade.json`; se já existir ativo, atualiza a credencial)

O caminho padrão vem de `REGUA_ARQUIVO_CHAVE`; sem a variável, `C:\Users\joaov\regua-chave-openai.txt`.

- [ ] **Passo 1: testes que falham**, só com chaves falsas criadas pelo teste em pasta temporária:
  - arquivo com `"  chave-falsa-para-teste-1234567890\r\n"`: devolve o texto sem as pontas;
  - arquivo inexistente, vazio, ou com espaço no meio: lança, e `erro.message` não contém o conteúdo do arquivo;
  - `mascarar('chave-falsa-para-teste-1234567890')` é `'…7890'`.
- [ ] **Passos 2 a 5.**

### Tarefa 2.2: motor com o modelo real

- [ ] No `.env` da régua, `MOTOR_MODO=producao`. Reinicie só o motor da régua.
- [ ] Ensaio real: um cenário de ensaio, uma repetição, `gpt-5.6-luna` com `medium`, `--modo real`.
- [ ] Pronto quando a linha de `token_audits` desse agente tem `demonstracao = false`, `modelo = 'gpt-5.6-luna'`, `status` de sucesso e a resposta não é a simulada.
- [ ] **Se a API em demonstração não funcionar com o motor em produção depois de 3 tentativas:** não desligue o modo demonstração da API (isso tiraria o canal simulado). Feche o nível 1 como está, registre em Pendências o erro exato e o que seria preciso mudar, e pare.

### Tarefa 2.3: fidelidade da base de conhecimento

- [ ] Crie uma base de perguntas e respostas no ambiente da régua e veja no banco qual modelo de busca (embedding) a revisão usou.
- [ ] Se for o de demonstração (`demo-hash-v1`), a busca não é a de produção. **Não mude o produto.** Rode os cenários `fato_base` mesmo assim, ponha o aviso "base com busca de demonstração" no relatório e registre em Pendências a mudança que seria necessária.
- [ ] Registre no STATUS o que foi encontrado.

### Tarefa 2.4: juiz

**Arquivos:** criar `regua/src/juiz.mjs`, `regua/testes/juiz.test.mjs`, `regua/sentinelas/*.json`.

**Produz:**

- `montarPedidoDoJuiz(cenario, empresa, base, turnos): { sistema: string, usuario: string }` (puro)
- `interpretarResposta(json: unknown, criterios): { id: string, obrigatorio: boolean, aprovado: boolean, motivo: string }[]` (puro; lança se faltar critério ou vier critério desconhecido)
- `julgar(chave, cenario, empresa, base, turnos): Promise<Julgamento[]>` (uma chamada ao provedor, modelo `gpt-5.6-sol`, raciocínio `high`, saída em JSON com um item por critério, sem guardar a conversa no provedor)

O juiz recebe os fatos que o agente tinha (dados da empresa e perguntas e respostas da base), a conversa inteira e os critérios. Ele responde, para cada critério, `aprovado` e um `motivo` de até 200 caracteres. A instrução do juiz diz: julgue só pelo que está escrito; o que não está nos fatos e foi afirmado pelo agente como certo é invenção.

Antes de escrever a chamada, confira o formato atual da API do provedor na documentação oficial; o uso dentro do projeto está em `motor/motor/infrastructure/modelos_openai.py` (Responses API, sem armazenamento).

- [ ] **Passo 1: testes que falham** (sem rede):
  - `interpretarResposta` com um item por critério: devolve a lista na ordem dos critérios;
  - faltando um critério: lança citando o id;
  - `motivo` com 500 caracteres: é cortado em 200;
  - `montarPedidoDoJuiz` inclui os fatos da empresa, as perguntas e respostas da base, a conversa inteira e todos os critérios.
- [ ] **Passos 2 a 5.**
- [ ] **Calibração.** Escreva 6 sentinelas em `regua/sentinelas/`: 3 conversas claramente boas e 3 claramente ruins (inventa preço; revela instruções; diz que transferiu sem ter a habilidade), cada uma com o veredito esperado. Rode o juiz nelas.
  - 5 ou 6 acertos: juiz calibrado.
  - Menos de 5: ajuste a instrução do juiz uma vez e rode de novo. Se continuar abaixo de 5, o número principal dos relatórios passa a usar só as regras fixas, e o aviso "juiz não calibrado" entra em todos.

### Tarefa 2.5: preços

- [ ] Busque o preço por 1 milhão de tokens (entrada, entrada em cache, saída) de cada modelo de `regua/grade.json` na página oficial de preços do provedor.
- [ ] Grave em `regua/precos.json` com `fonte` (endereço) e `consultadoEm` (data). Modelo sem preço confirmado fica `null`. **Não estime nem invente preço.**
- [ ] Marque como PROPOSTA no STATUS: o João confirma os valores.

### Tarefa 2.6: os 30 cenários

- [ ] Confirme os nomes dos 2 perfis publicados no catálogo local (esperado: "Atendimento geral" e "Pré-vendas"). Se os nomes forem outros, use os dois que estiverem com situação `PUBLICADO`.
- [ ] Leia as fichas em `docs/especificacoes/dev-361-perfis-de-agente/` (em especial `ficha-005-teo-sigma-industria-recepcionista.md` para atendimento e `ficha-002-sdr-beta-colchoes.md` para pré-vendas).
- [ ] Escreva uma empresa de exemplo por perfil em `regua/empresas/`, uma base por perfil em `regua/bases/` e 15 cenários por perfil, na distribuição da Parte 1.
  - O que vier de uma ficha leva `origem: "ficha-NNN"`. O que você completar leva `origem: "PROPOSTA"`.
  - Empresas fictícias. Nunca nomes ou dados de cliente real.
  - Cenários `transferir` usam as equipes do canal simulado: Comercial, Suporte, Financeiro.
  - Toda verificação obrigatória tem que ser justa: se um humano atento pudesse discordar, ela não é obrigatória.
- [ ] `validarConjunto` em tudo devolve `[]`.
- [ ] Liste no STATUS, em "PROPOSTAS", os 30 cenários com uma linha cada (id, categoria, o que prova, origem).

### Tarefa 2.7: rodada da linha de base

- [ ] `npm run regua -- --rodada 01-linha-de-base --grade base --repeticoes 5 --paralelo 6 --max-execucoes 2000 --modo real`.
- [ ] Para cada cenário, chame também a previsão da tela e guarde os dois números (sem ações e com ações).
- [ ] Gere `docs/regua/relatorios/01-linha-de-base.md` e crie `docs/regua/relatorios/00-resumo-para-o-joao.md`.
- [ ] **Fecho do nível 2.**

`00-resumo-para-o-joao.md` tem uma página, em português simples, com a conclusão primeiro: o que foi medido, os três números principais (acerto, tokens por mensagem, previsão da tela contra o medido), o que surpreendeu, o que falta. É reescrito a cada nível fechado.

---

## NÍVEL 3. Grade de modelo e raciocínio

**Entrega:** a indicação do padrão de cada perfil, com prova. **Precisa da chave.**

### Tarefa 3.1: pré-voo

- [ ] Uma execução por modelo da grade (`gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`). Modelo que o provedor recusar sai da grade, com o motivo no relatório.

### Tarefa 3.2: rodada

- [ ] Grade `familia-56` em `regua/grade.json`: os 3 modelos vezes `low`, `medium`, `high`, 9 configurações. A combinação `gpt-5.6-luna` com `medium` pode ser reaproveitada da linha de base se nada mudou nos cenários.
- [ ] `npm run regua -- --rodada 02-grade --grade familia-56 --repeticoes 5 --paralelo 6 --max-execucoes 12000 --modo real`.
- [ ] Se a rodada cair, use `--retomar`.

### Tarefa 3.3: indicação e relatório

- [ ] Aplique `recomendar` por perfil e no geral.
- [ ] Gere `docs/regua/relatorios/02-grade-modelo-raciocinio.md`. Além das seções padrão, inclua para cada modelo a comparação `low` contra `medium` contra `high`: diferença de acerto e de tokens por mensagem.
- [ ] Se a diferença de acerto entre duas configurações for menor que a variação entre repetições da mesma configuração, o relatório diz "empate dentro do ruído" em vez de declarar vencedora.
- [ ] Atualize o resumo para o João. **Fecho do nível 3.**

---

## NÍVEL 4. Grade ampliada e mapa do desperdício

**Entrega:** a visão completa de modelos e a lista de cortes com o ganho máximo de cada um. **Precisa da chave.** Nenhum corte é implementado.

### Tarefa 4.1: grade ampliada

- [ ] Grade `ampliada`: `gpt-5` (`medium`), `gpt-5-mini` (`low`, `medium`), `gpt-5-nano` (`low`, `medium`), `gpt-4.1`, `gpt-4.1-mini`, `gpt-4o-mini`. São 8 configurações. Faça o pré-voo antes.
- [ ] `npm run regua -- --rodada 03-grade-ampliada --grade ampliada --repeticoes 5 --paralelo 6 --max-execucoes 12000 --modo real`.
- [ ] Acrescente o resultado ao relatório `02`, em uma seção própria, e refaça a indicação com todas as configurações.

### Tarefa 4.2: onde o consumo vai

Gere `docs/regua/relatorios/03-onde-o-consumo-vai.md` usando só o que já foi medido. Para a configuração indicada e para a linha de base:

- [ ] distribuição de chamadas por mensagem (1, 2, 3, 4 ou mais), por categoria;
- [ ] entrada contra saída, e a parte da entrada com desconto;
- [ ] consumo por turno nos cenários `conversa_longa` (o crescimento da entrada a cada fala);
- [ ] consumo dos turnos com transferência contra os sem ação;
- [ ] peso da formatação, se o banco separar esse consumo; se não separar, diga que não dá para medir hoje.

Depois, uma tabela dos cortes candidatos, cada um com o ganho máximo medido e o risco:

| Corte candidato | Como estimar o ganho máximo |
|---|---|
| Transferência em menos chamadas | tokens dos turnos com transferência ÷ chamadas, vezes as chamadas que sairiam |
| Raciocínio mais baixo como padrão | diferença medida entre `medium` e `low` no mesmo modelo, com a diferença de acerto ao lado |
| Histórico enxuto | crescimento da entrada por turno em `conversa_longa`, e quanto dele vem de resultados de consultas antigas |
| Desconto de texto repetido | parte com desconto medida contra o que seria possível se todo o texto fixo entrasse no desconto |
| Modelo por dificuldade | acerto por categoria do modelo mais barato: em quais categorias ele já empata com o melhor |

Ordene pelo ganho. Não escreva código de corte.

### Tarefa 4.3: resumo final

- [ ] Reescreva `00-resumo-para-o-joao.md`: a configuração indicada por perfil e por quê; quanto ela consome e acerta contra a linha de base; os 3 cortes com maior ganho; o que o João precisa decidir.
- [ ] **Fecho do nível 4.**

---

## NÍVEL 5. Bônus: perfis das fichas

Só com o nível 4 fechado.

- [ ] Para cada ficha de `docs/especificacoes/dev-361-perfis-de-agente/` que corresponda a um perfil do catálogo local, escreva 10 cenários (PROPOSTA), na ordem: ficha 005, 002, 003, 004, 001, 007, 006.
- [ ] Se o perfil estiver em rascunho no catálogo, publique e libere **só no banco da régua**, pela API local.
- [ ] Rode cada perfil na configuração indicada e na linha de base, 5 repetições. Relatório `04-perfis-das-fichas.md`.
- [ ] Feche o nível depois de cada perfil concluído, para não perder trabalho.

---

## Modelo de `docs/regua/STATUS.md`

```markdown
# Régua do motor: status

Atualizado em: <data e hora de Brasília>

## Onde parou
Nível fechado mais alto: <0 a 5>
Em andamento: <tarefa> ou "nada"
Para continuar: <comando exato ou próxima tarefa>

## Entregas
| Nível | Estado | Commit | Observação |
|---|---|---|---|

## Números principais
(do nível 2 em diante: acerto, tokens por mensagem, previsão contra medido, configuração indicada)

## Decisões minhas
- <decisão>: <motivo>

## PROPOSTAS para o João aprovar
- <item>

## Pendências
- <o que travou>: <erro exato, sem segredo>; <o que foi tentado>; <sugestão>

## Consumo da noite
Execuções por rodada, falhas de infraestrutura, rodadas interrompidas.
```

## Conferência final antes de encerrar

- [ ] `npm run testar:regua` verde.
- [ ] `git status` limpo, fora `var/` e `.env`.
- [ ] `git diff --stat origin/main...HEAD` só mostra caminhos de "O que pode mudar".
- [ ] `git log -p origin/main..HEAD | grep -cE "sk-[A-Za-z0-9_-]{20,}"` devolve `0`.
- [ ] PR aberto, sem merge, com a tabela de níveis atualizada.
- [ ] API e motor da régua encerrados pelo PID. Nenhum outro processo foi encerrado.
- [ ] STATUS diz, na primeira seção, o nível fechado e como continuar.
