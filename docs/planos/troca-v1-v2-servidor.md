# Plano da troca da v1 pela v2 no servidor com Docker

> **FEITO em 18/12 (item 99 das respostas; vale sobre todo o texto abaixo).** A v2 (`main` em 794fc5c) está no ar em `https://agents.absolutatecnologia.com.br`, no lugar da v1. O João entrou como MASTER.
> - **Nomes:** a v2 ficou com `uppia` e `/opt/uppia`, **não** `personalizador` (o item 95 não foi seguido). Em vez de renomear a v2, a v1 saiu do caminho: código, `.env` e backups dela foram para **`/opt/uppia-v1`**, e as imagens dela foram marcadas com a etiqueta **`:v1`**. O TRC-1 deixou de ser necessário.
> - **Banco da v1: apagado depois do backup.** O dump e o `.env` da v1 estão no drive do João. Isso substitui o "parada, nunca apagada" do item 96 e a seção E da lista.
> - **Imagens:** montadas no PC do João com `enviar-imagens.sh`. O servidor continua com 1,9 GB (não foi aumentado); perfil de memória `2gb`.
> - **Primeiro MASTER:** o João, pelo `bootstrap-master.sh`. Registrado em `docs/operacao.md`, seção 7.
> - **Defeito achado:** o `gerar-link.sh` precisava de `--conta-upp`. **Corrigido pela FRENTE A:** o script descobre no banco qual é a conta Upp (`./gerar-link.sh upp --pessoa-id-terminal`); `--conta-upp` só é preciso com o banco parado. Chega ao servidor na próxima atualização (`enviar-codigo.sh` e `implantar.sh`).
> - **Voltar para a v1 agora** não é mais só `start`: veja a seção D da lista.

> Plano de trabalho para colocar a v2 no servidor com Docker onde hoje roda a v1 (`agents.absolutatecnologia.com.br`). Só documentação: nada aqui foi construído nem executado.
> Decisões de base (`docs/respostas-luciano-2026-12-17.md`, seção 5.4, João, 18/12): a v2 vai para esse servidor com os scripts de `implantacao/` (item 80); o painel pode aparecer dentro do UppChannel só em `https://app.uppchannel.com.br` (item 81); a v1 não tem clientes usando e pode ser substituída, **com backup antes** (item 82); o roteiro de homologação vale no servidor (item 83); a v1 é o repositório `UppIA-lab/uppia`, com Docker e sem Vercel nem Supabase (item 85).
> **Item 95 (João, 18/12; vale sobre o texto abaixo):** a v1 roda na **DigitalOcean** (IP `137.184.202.121`); o DNS do domínio é da **Ostec**; **ninguém da equipe tem SSH hoje** (o João está perguntando ao Wesley quem tem a conta). Nomes da v2: `personalizador` e `/opt/personalizador`. Backup e `.env` da v1 ficam **no drive do João**. A v1 só é apagada depois de **uma semana** da v2 sem problema. Se ninguém tiver a conta, vale o caminho do **TRC-10** (servidor novo do João).
> **Item 96 (João, 18/12; vale sobre o item 95 e o texto abaixo):** **troca direta no mesmo servidor da v1, sem segundo endereço de teste.** O TRC-3 e o TRC-10 saem do caminho principal e ficam só como alternativa. A conta da DigitalOcean é **da Upp**; o João está conferindo o acesso. DNS conferido na Ostec: os registros `agents` e `personalizador` **já apontam para o IP da v1**; nada a mudar no DNS. A v1 é **parada (`stop`), nunca apagada**, até a v2 rodar uma semana. O caminho a seguir é a **lista de conferência** no fim deste plano.
> **Item 97 (João, 18/12): reconhecimento só de leitura no servidor da v1.**
> - Ubuntu 26.04; **1,9 GB de RAM** (841 MB em uso), swap de 2 GB; disco de 67 GB, com 58 GB livres.
> - Projeto do Compose **`uppia`**, em `/opt/uppia/implantacao/docker-compose.producao.yml`; 5 contêineres (web, api, motor, proxy, banco), todos saudáveis. **Só a v1 roda no servidor.**
> - Proxy `caddy:2.11-alpine` nas portas **80 e 443**. Banco `pgvector/pgvector:pg16`.
> - Volumes: `uppia_banco-dados`, `uppia_api-uploads`, `uppia_api-logs`, `uppia_caddy-config`, `uppia_caddy-dados`. **O backup inclui o volume de uploads.**
> - O João tem SSH como root, por senha.
> - **Risco novo:** construir a v2 no servidor com 1,9 GB pode faltar memória. **Plano B:** aumentar o droplet para 4 GB antes da troca.
> Regras que continuam valendo (item 77): "sem chamada paga" e "nada em produção" **até o João liberar a publicação**.
> Formato dos blocos: o mesmo de `docs/planos/implantacao-vercel.md`. Tudo o que é sugestão deste documento está marcado **[PROPOSTA]**. O que depende de quem tem acesso ao servidor está marcado **PENDENTE** ou **a conferir**.
> Base usada: `main` em cb2853c. As linhas citadas são dessa base.

> **A v1 não foi lida.** Deste computador, `git clone https://github.com/UppIA-lab/uppia.git` responde "Repository not found" (sem acesso). O que este plano diz da v1 vem de duas fontes indiretas:
> - o commit d2dc1e1 da v2, que diz que `implantacao/` veio da tag `rodada-4-fechamento` do projeto antigo e lista o que saiu;
> - `docs/operacao.md`, seção 8, que diz que os nomes no servidor são os mesmos da implantação do projeto antigo.
>
> Se a v1 que está no ar é igual a essa tag fica **a conferir**, no repositório da v1 ou no próprio servidor. Nada na v1 é alterado por este plano: só lido.

## Como ler

**Princípio:** a v2 é preparada no mesmo servidor, com nomes próprios e banco novo, enquanto a v1 continua no ar. No dia da troca, a v1 é parada (`stop`, sem apagar nada) e a v2 assume as portas 80 e 443. A v1 volta com um comando, se for preciso.

Cada bloco traz:
- **Dono:** quem faz. "Quem opera o servidor" é PENDENTE (TRC-9).
- **Hoje:** o que existe, com arquivo e linha.
- **Fazer:** o que muda.
- **Conferir:** o que precisa ser visto no servidor ou na v1 antes.
- **Riscos.**

Mudança de código em `implantacao/` é da **FRENTE A** (ou do João). Esta frente só escreve o plano.

## TRC-1. Nomes próprios para a v2 [DESCARTADO]

> **DESCARTADO (João, 18/12).** A v2 foi implantada com `uppia` e `/opt/uppia` (item 99); a v1 foi movida para `/opt/uppia-v1`, com as imagens marcadas `:v1`. **Os nomes dos scripts de `implantacao/` não mudam:** com outro nome de projeto, a próxima atualização criaria volumes novos e a v2 subiria com um banco vazio. O texto abaixo fica só como histórico.

- **Dono:** FRENTE A (código em `implantacao/`); o João aprova os nomes.
- **Por quê:** `docs/operacao.md`, seção 8: "o projeto do Compose (`uppia`), a pasta `/opt/uppia`, as imagens (`uppia/...`) e os volumes têm os mesmos nomes da implantação do projeto antigo". Com os mesmos nomes, a v2 **pega o banco da v1** e outras coisas dela.
- **Hoje e o que acontece se nada mudar:**

| O quê | Onde está na v2 | Nome hoje | O que acontece no servidor da v1 |
|---|---|---|---|
| Projeto do Compose | `implantacao/docker-compose.producao.yml:13` (`name: uppia`) | `uppia` | O Compose trata a v2 como **o mesmo projeto** da v1: recria os contêineres dela e usa os volumes dela, inclusive o banco. |
| Volumes | `docker-compose.producao.yml:217-222` | `banco-dados`, `api-logs`, `api-uploads`, `caddy-dados`, `caddy-config` | O Docker prefixa com o nome do projeto (`uppia_banco-dados` etc.). Com o mesmo projeto, são **os volumes da v1**. |
| Redes | `docker-compose.producao.yml:209-216` | `borda_web`, `borda_api`, `servicos`, `dados` | Também prefixadas pelo projeto; mesmo efeito. |
| Pasta | `enviar-codigo.sh:3,46`; `enviar-imagens.sh:7,46`; `instalar-servidor.sh:85-93`; `restaurar.sh:3` (exemplo) | `/opt/uppia` | O `enviar-codigo.sh` faz `cd /opt/uppia; rm -rf painel motor contrato scripts docs` e extrai por cima: **apaga o código da v1** e mistura o `implantacao/` das duas. |
| Imagens | `docker-compose.producao.yml:64,82,109,166`; `_comum.sh:52`; `enviar-imagens.sh:8,23`; `env.producao.exemplo` (`REGISTRO=uppia`, `VERSAO_IMAGEM=local`) | `uppia/preparar`, `uppia/motor`, `uppia/api`, `uppia/web`, todas com a etiqueta `local` | Construir a v2 **sobrescreve as imagens da v1** com o mesmo nome e etiqueta. A volta para a v1 (TRC-7) deixa de funcionar sem reconstruir. |
| Pasta e nome dos backups | `backup.sh:4,15` (padrão); `env.producao.exemplo` (`BACKUP_DIR=/opt/uppia/backups`); `backup.sh:23` (`uppia-<data>-<rótulo>.dump`) | `/opt/uppia/backups`, prefixo `uppia-` | A rotação (`backup.sh:45`, `ls ... uppia-*-<rótulo>.dump | tail`) conta os arquivos das duas versões juntos e **apaga backups da v1**. |
| Trava entre operações | `_comum.sh:32` | `/tmp/uppia-operacao.lock` | Backup da v1 e implantação da v2 se bloqueiam. Não estraga dado, mas confunde. |
| Ajuste do sistema | `instalar-servidor.sh:112`; `desligar-senha-ssh.sh:12` | `/etc/sysctl.d/99-uppia.conf`, `/etc/ssh/sshd_config.d/99-uppia-sem-senha.conf` | Só se rodar esses scripts de novo. Ver abaixo. |

- **Fazer [PROPOSTA]:**
  - nomes novos: projeto `personalizador` e pasta `/opt/personalizador` (**decididos**, item 95); imagens `personalizador/...`, backups em `/opt/personalizador/backups` com prefixo `personalizador-`, trava `/tmp/personalizador-operacao.lock` (seguem o mesmo nome);
  - os volumes não precisam de nome escrito à mão: com o projeto novo, eles nascem como `personalizador_banco-dados` etc.;
  - o `docs/operacao.md` (seções 1, 2, 5 e 8) acompanha os nomes novos;
  - os nomes do `.tar` temporário (`enviar-codigo.sh:25,44`) e da variável `UPPIA_TRAVA` (`_comum.sh:30-34`) não batem com nada da v1 no disco; podem ficar.
- **Não rodar no servidor da v1:** `instalar-servidor.sh`. Ele foi feito para um Ubuntu limpo: Docker, ufw, fail2ban, swap e pastas. No servidor da v1 isso já existe (a conferir). Se faltar alguma parte, ela é feita à mão, com a pessoa que opera o servidor.
- **Conferir no servidor, antes de tudo (só leitura):**
  - `docker compose ls` e `docker volume ls`: nome real do projeto e dos volumes da v1;
  - `docker image ls`: nomes e etiquetas das imagens da v1;
  - `ls /opt`: pasta real da v1;
  - se o prefixo `uppia` da v1 é o mesmo desta tabela. Se a v1 usar outro nome, a tabela muda.
- **Riscos:** um nome esquecido só aparece na hora de subir. Por isso o TRC-3 começa com uma conferência dos nomes no `docker compose config` da v2, antes do primeiro `up`.

## TRC-2. Backup da v1

- **Dono:** quem opera o servidor (PENDENTE, TRC-9).
- **Fazer:**
  1. Conferir espaço: `df -h` (disco), `docker system df` (imagens e volumes) e `du -sh` da pasta de backups da v1.
  2. Rodar o backup **da própria v1**, com o `backup.sh` dela, na pasta dela: `cd /opt/uppia/implantacao && ./backup.sh antes-troca` (o caminho e o script da v1 são a conferir; ela pode não ter o mesmo `backup.sh`).
  3. Guardar uma cópia **fora do servidor e fora do repositório**: o dump (`.dump`) e o `.env` da v1. O backup é só do banco; sem o `.env` (e a `CHAVE_CREDENCIAIS` dele, se a v1 tiver) as credenciais cifradas não voltam.
  4. Conferir que o dump abre: `pg_restore --list <dump> | head` (só lista, não restaura).
  5. Registrar na tabela da seção 7 do `docs/operacao.md`: data, operador e onde a cópia ficou, sem caminho que exponha segredo.
- **Onde a cópia fica:** **no drive do João** (item 95). Nunca no repositório, nunca em pasta pública, nunca anexado em ticket.
- **Uploads da v1:** ficam no volume `uppia_api-uploads` (item 97), e o backup **inclui** esse volume. O `backup.sh` só leva o banco, então o volume é copiado à parte. [PROPOSTA], só leitura no volume:
  `docker run --rm -v uppia_api-uploads:/dados:ro -v /opt/uppia/backups:/saida alpine tar czf /saida/uppia-api-uploads-antes-troca.tar.gz -C /dados .`
  O arquivo vai para o drive do João junto com o dump. O nome não segue o padrão `uppia-<data>-<rótulo>.dump`, então a rotação do `backup.sh` não o apaga.
- **Riscos:**
  - disco cheio no meio do dump. O `backup.sh` da v2 grava em `.parcial` e só renomeia no fim (`backup.sh:24-38`); o da v1 é a conferir;
  - a rotação da v1 pode apagar este backup depois de alguns dias (14 automáticos e 5 por rótulo, se for igual à v2). A cópia fora do servidor resolve.

## TRC-3. Subida da v2 num segundo endereço [PROPOSTA] (alternativa)

> **Fora do caminho principal (item 96).** A troca é direta, sem endereço de teste. Este bloco fica só como alternativa.

- **Dono:** quem opera o servidor; a FRENTE A ajuda nos scripts.
- **Ideia:** a v2 sobe com banco novo, ao lado da v1, num endereço de teste. A homologação (`docs/planos/roteiro-homologacao-ver9.md`) roda nesse endereço. A v1 continua no ar no endereço principal até o TRC-7.
- **O que impede o jeito simples:** o proxy da v2 (Caddy) é o único serviço com portas publicadas e usa **80 e 443** (`docker-compose.producao.yml:190-192`). A v1 já ocupa essas portas (a conferir). Dois proxies não dividem as mesmas portas. `PORTA_HTTP` e `PORTA_HTTPS` existem só para ensaios locais (`env.producao.exemplo`, fim).
- **Opções:**

| Opção | Como | A favor | Contra |
|---|---|---|---|
| (a) Proxy da v1 encaminha um subdomínio para a v2 | Um subdomínio novo (por exemplo, um nome de teste sob o domínio da v1) aponta para o mesmo IP. O proxy da v1 ganha um bloco que encaminha esse nome para o web e a API da v2, numa rede Docker compartilhada. O proxy da v2 não sobe. | HTTPS normal; mesmo servidor; o volume da v1 não é tocado. | Mexe na configuração do proxy da v1 (não no banco). O `Caddyfile` da v2 tem regras próprias (bloqueio de `/internal`, `/api/webhooks`, cabeçalhos) que precisam ser repetidas no proxy da v1. A v1 não foi lida: a conferir se o proxy dela é Caddy. |
| (b) v2 em portas diferentes | `PORTA_HTTP=8080` (por exemplo), sem domínio, em HTTP puro (`--ip IP --aceito-http`). | Não mexe em nada da v1. | HTTP puro: o cookie não é `Secure` e o caminho do webhook trafega aberto; o próprio `env.producao.exemplo` proíbe dado real de cliente e chave real sem teto de gasto nesse modo. Com HTTPS em porta diferente, o Let's Encrypt não emite o certificado (precisa da porta 80 ou 443). O painel em HTTP também não pode aparecer dentro do `https://app.uppchannel.com.br`. Serve só para um teste de fumaça. |
| (c) Outro servidor, temporário | A v2 sobe num servidor novo com o `instalar-servidor.sh`, como na seção 2 do `docs/operacao.md`; na troca, migra para o servidor da v1 ou fica nele. | Nenhum risco para a v1; os scripts rodam como foram feitos. | Custo e conta de outro servidor (PENDENTE); a homologação não acontece no servidor final. |

- **Recomendação [PROPOSTA]:** (a), se o proxy da v1 for Caddy e a pessoa que opera o servidor topar a mudança nele. Se não, (c). A (b) só para um primeiro teste de fumaça, sem chave real.
- **Fazer, depois de escolhida a opção:**
  1. ~~TRC-1 pronto (nomes novos);~~ (TRC-1 descartado: os nomes ficam `uppia`) `docker compose config` da v2 mostra só nomes `personalizador`.
  2. Código em `/opt/personalizador` (`enviar-codigo.sh` com a pasta nova). Se o servidor tiver menos de 4 GB, imagens construídas fora (`enviar-imagens.sh`).
  3. `.env` novo (TRC-4) com o endereço de teste.
  4. Fase 1, `bootstrap-master.sh`, fase 2 e primeiro link, como na seção 2 do `docs/operacao.md` (passos 3 a 8), na pasta nova.
  5. Conferir que o volume da v1 não mudou: `docker volume ls` antes e depois; o banco da v2 é `personalizador_banco-dados`.
- **Item 97:** o servidor tem **1,9 GB de RAM** e swap de 2 GB. Na troca direta, as duas versões só convivem na fase 1 (v1 inteira mais o banco e o `preparar` da v2). O `gerar-env.sh` escolhe o perfil de 2 GB (soma dos tetos 1,4 GB). **Construir as imagens no servidor pode faltar memória:** o `docs/operacao.md` (seção 2) já manda construir fora com `enviar-imagens.sh` em servidor com menos de 4 GB; o plano B do João é aumentar o droplet para 4 GB antes da troca. Disco: 58 GB livres, sobra.
- **Memória e disco (texto original):** duas pilhas no mesmo servidor. No perfil de 4 GB, a soma dos tetos da v2 é 2,7 GB; no de 2 GB, 1,4 GB (`env.producao.exemplo`, bloco "Memória"). O `gerar-env.sh` escolhe o perfil pela RAM **total** (`gerar-env.sh:54-55`), sem descontar o que a v1 usa. Conferir `free -m` com a v1 no ar e, se preciso, escolher o perfil menor à mão. Disco: imagens das duas versões, dois bancos e os backups; conferir com `df -h`.
- **DNS:** o subdomínio de teste (opção a) e quem cria o registro são **PENDENTE**.

## TRC-4. Variáveis

- **Dono:** quem opera o servidor (gera o `.env`); o João decide os valores marcados PENDENTE.
- **O que o `gerar-env.sh` cria** (no servidor, a partir de `env.producao.exemplo`, com `chmod 600`, e nunca sobrescreve um `.env` que já existe):
  - segredos aleatórios: `BANCO_SENHA_DONO`, `BANCO_SENHA_PAINEL`, `BANCO_SENHA_MOTOR`, `SESSAO_SEGREDO`, `CHAVE_CREDENCIAIS` (chave AES, base64 de 32 bytes), `MOTOR_TOKEN_SERVICO`, `GATEWAY_TOKEN_SERVICO`, `UPPCHANNEL_SEGREDO_ENTRADA` (ponto de partida; ver TRC-5) e `SEGREDO_ENTRADA_ADMIN`;
  - as três URLs do banco com essas senhas;
  - `DOMINIO`, `WEB_URL` e `HOMOLOGACAO_HTTP` pelo modo escolhido (`--dominio` ou `--ip ... --aceito-http`);
  - o perfil de memória pela RAM.
- **A v2 não reaproveita segredo da v1.** Banco novo, segredos novos. A exceção possível é o segredo do UppChannel (TRC-5).
- **O que muda da v1 para a v2** (comparação pela tag `rodada-4-fechamento`, commit d2dc1e1; o `env.producao.exemplo` da v1 real é **a conferir**):

| Variável | v1 (tag) | v2 | Por quê |
|---|---|---|---|
| `ENTRADA_SEM_ASSINATURA`, `ENTRADA_SEM_ASSINATURA_ACEITO` | existiam | **voltaram, só para contas cliente** (item 98) | O app do UppChannel não assina o link. Desligada por padrão; em produção, `true` só sobe com o aceite `sim`. A conta Upp é sempre recusada sem assinatura (TRC-5). |
| `CONFIGURACAO_PREVIA_SEM_EMPRESAS` | existia | **saiu** | Saiu junto com a trava das autorizações da chave da Upp (migrações 0045 e 0046 da v1). |
| `HELENA_*` | existiam | **saíram** | A API da v2 não lê. |
| `COTACAO_USD_*` | existiam | **saíram** | A API da v2 não lê. |
| `PAINEL_EMBUTIR_EM` | não existia | **nova, ainda não implementada** | VER-10 (TRC-8). Valor decidido: `https://app.uppchannel.com.br` (item 81). |
| Nomes de operação (`BACKUP_DIR`, `REGISTRO`) | `/opt/uppia/backups`, `uppia` | ficam (TRC-1 descartado) | Não misturar com a v1. |

- **Valores a decidir no `.env` da v2:** `DOMINIO` e `WEB_URL` (endereço de teste no TRC-3, principal no TRC-7); `MODELO_VISAO_DOCUMENTOS` (`gpt-4o-mini` no modelo). Todos **PENDENTE** com o João.
- **Cópia do `.env`:** fora do servidor, no mesmo lugar seguro do TRC-2. Sem ela, um restauro perde as credenciais cifradas.

## TRC-5. Segredo de entrada do UppChannel

- **Dono:** **PENDENTE** (quem configura o link no UppChannel). O código é da FRENTE A.
- **Decidido (item 98, João, 18/12):** o app do UppChannel **não assina** o link de entrada. A v2 aceita a entrada sem assinatura **só para contas cliente**, pela variável `ENTRADA_SEM_ASSINATURA`, desligada por padrão. **Implementado** (FRENTE A).
- **Link que o UppChannel abre, sem assinatura:** `<WEB_URL>/entrar?company=<uuid-da-empresa>` (`painel/web/src/app/_sessao/PortaEntrada.tsx`). Pode levar `pessoaNome`, que não é verificado.
- **Para ligar no servidor:** `ENTRADA_SEM_ASSINATURA=true` e `ENTRADA_SEM_ASSINATURA_ACEITO=sim` no `.env` e `./implantar.sh --sem-build` (`docs/operacao.md`, seção 4.1). Em produção, `true` sem o aceite impede a API de subir, e o `implantar.sh` recusa antes de tocar nos serviços. Ligar no servidor é decisão do João: **PENDENTE**.
- **Conta Upp:** sempre recusada sem assinatura, com a variável ligada ou não. Entra só pelo `gerar-link.sh`, com a pessoa, assinado com `SEGREDO_ENTRADA_ADMIN`.
- **Risco aceito:** quem souber o id de uma empresa entra nela. **O que reduz:** cada entrada é auditada na empresa, com a marca de sem assinatura, e há limite de 10 entradas por minuto por IP.
- **O link assinado continua valendo** (`/entrar` com `company`, `exp`, `nonce` e `sig`, cada link uma vez). Se o UppChannel passar a assinar, basta desligar a variável. O segredo `UPPCHANNEL_SEGREDO_ENTRADA` segue obrigatório no `.env`, mesmo com a entrada sem assinatura ligada.
- **PENDENTE:**
  - quem cadastra o link no UppChannel e em qual conta (a de homologação que já existe, ou outra);
  - se o UppChannel consegue pôr o id da empresa da v2 (o uuid de `tenants`) no link, e de onde ele tira esse id.
- **Se um dia o UppChannel assinar:** combinar o valor do segredo; durante a troca, `UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR` aceita o antigo (`docs/operacao.md`, seção 4).
- **Regra:** segredo nunca vai para o repositório, para documento, ticket ou conversa. Passa só de pessoa para pessoa, por canal seguro, e entra direto no `.env`.

## TRC-6. Modo real

- **Dono:** quem opera o servidor; o João cadastra a chave.
- **O que precisa estar ligado** (o `implantar.sh` recusa subir sem isso; `docs/operacao.md`, seção 3):
  - `NODE_ENV=production`;
  - `MODO_DEMONSTRACAO=false`;
  - `MOTOR_MODO=producao`;
  - `SEGREDO_ENTRADA_ADMIN` com 32 caracteres ou mais e diferente de `UPPCHANNEL_SEGREDO_ENTRADA`;
  - nenhuma dessas variáveis definida também no shell;
  - HTTP puro só com aceite explícito (`HOMOLOGACAO_HTTP=sim`).
- **Também precisa:** `WORKER_ATIVO=true` (a fila de tarefas roda); o banco passar pelas três travas da fase 2 (sem pessoa fictícia; pelo menos um MASTER vigente).
- **Chave da OpenAI:** o João cadastra na tela **Provedores de IA** do painel (`painel/web/src/app/(app)/provedores`). A tela é só da conta Upp e só para MASTER, então o João precisa ser MASTER: o primeiro MASTER sai do `bootstrap-master.sh`, entre as fases (`docs/operacao.md`, seção 2, passo 6). A chave fica no banco, cifrada com a `CHAVE_CREDENCIAIS`. Nunca no `.env`, no repositório ou em documento.
- **Chamada paga:** a chave só é cadastrada **quando o João liberar** (item 77). Antes disso, a v2 sobe e passa pelos testes sem IA.
- **Quem é a pessoa do `bootstrap-master.sh`:** **PENDENTE** (o id é dado pelo responsável pelo produto; `docs/operacao.md`, seção 2).

## TRC-7. Troca do endereço principal e volta para a v1

> **Item 96:** na troca direta, os passos estão na **lista de conferência** no fim do plano. Não há endereço de teste antes, e o DNS não muda. O texto abaixo fica como referência.

- **Dono:** quem opera o servidor; o João autoriza o dia.
- **Antes:** homologação aprovada no endereço de teste (roteiro da VER-9); backup da v1 conferido (TRC-2); cópia dos dois `.env` fora do servidor.
- **Fazer [PROPOSTA]:**
  1. Avisar quem usa a v1 (não há clientes, item 82; a equipe interna, a conferir).
  2. Backup da v1 de novo, com rótulo próprio (TRC-2).
  3. Parar a v1 **sem apagar volume**: `docker compose -p uppia stop` (o nome do projeto é o conferido no TRC-1). **Nunca** `down -v`.
  4. No `.env` da v2: `DOMINIO` e `WEB_URL` passam para o endereço principal; troque também o `SESSAO_SEGREDO` (o domínio mudou; `docs/operacao.md`, seção 4).
  5. Opção (a) ou (b) do TRC-3: o proxy da v2 passa a usar as portas 80 e 443. Opção (c): o DNS do endereço principal passa a apontar para o servidor da v2.
  6. `./implantar.sh --sem-build` na pasta da v2. O certificado do endereço principal é pedido de novo pelo proxy da v2 (o volume `caddy-dados` é outro).
  7. Webhooks: a URL de webhook mostrada na v2 é endereço mais caminho. Com o endereço novo, os webhooks dos agentes são gerados de novo e cadastrados no UppChannel. Quem cadastra: **PENDENTE**.
  8. Link de entrada do UppChannel apontando para a v2 (TRC-5).
  9. Teste rápido: entrada pelo UppChannel, uma mensagem de teste, saúde (`/api/saude` pela borda, como o `implantar.sh:198`), logs (`docker compose logs`).
  10. Registrar na seção 7 do `docs/operacao.md`.
- **Como voltar para a v1:**
  1. Parar a v2: `docker compose -p personalizador stop` (sem `down -v`).
  2. Subir a v1: `docker compose -p uppia start` (ou o comando de subida da v1, a conferir).
  3. Webhooks e link de entrada do UppChannel voltam para os da v1 (por isso ficam anotados antes da troca, sem expor o valor).
  4. Funciona porque o volume e as imagens da v1 não foram tocados (TRC-1). Se a v1 tiver sido parada há muito tempo, o certificado dela é renovado pelo proxy dela ao subir.
- **Quando apagar a v1:** só depois de a v2 rodar **uma semana sem problema** (item 95), e com o backup no drive do João conferido. Apagar volume e imagens da v1 é irreversível.

## TRC-8. Painel dentro do UppChannel

- **Dono:** FRENTE A.
- **O bloco está escrito em `docs/planos/implantacao-vercel.md`, VER-10.** O plano da Vercel está em espera (item 80), mas o VER-10 não depende da Vercel e vale no servidor (item 81).
- **No servidor, o que muda em relação ao VER-10:**
  - endereço que pode exibir o painel: só `https://app.uppchannel.com.br` (item 81), em `PAINEL_EMBUTIR_EM`;
  - a dependência do VER-8 (painel e API no mesmo domínio) já está atendida: o Caddy serve os dois no mesmo endereço;
  - o `Caddyfile` deixa `Content-Security-Policy` e `X-Frame-Options` para a aplicação (`implantacao/Caddyfile:52`): a mudança fica só no `painel/web/next.config.ts:37,42` e no cookie (`sessao.service.ts:84-99`), como o VER-10 descreve;
  - precisa de HTTPS: com HTTP puro (opção b do TRC-3) o painel não aparece dentro do UppChannel.
- **Referência:** a v1 também proíbe ser exibida dentro de outro site (`frame-ancestors 'none'`, item 85). Não serve de exemplo para este bloco.
- **Teste:** a checagem manual nos quatro navegadores do VER-10 entra na evidência da homologação (roteiro da VER-9, seção 6).

## TRC-9. Servidor e acesso

- **Conferido (item 95):** a v1 roda num servidor da **DigitalOcean**, IP `137.184.202.121` (pelo DNS e pelo registro do IP). O DNS do domínio é da **Ostec**.
- **A conta da DigitalOcean é da Upp** (item 96); o João está conferindo o acesso. Até lá, ninguém da equipe tem SSH. Sem o acesso, vale o TRC-10.
- **DNS conferido na Ostec** (item 96): os registros `agents` e `personalizador` já apontam para o IP da v1. Nada a mudar no DNS.
- **Conferido (item 97):** Ubuntu 26.04, 1,9 GB de RAM, swap de 2 GB, disco de 67 GB com 58 GB livres. O João tem SSH como root, por senha.
- **[PROPOSTA] SSH por chave:** acesso de root por senha é alvo fácil de tentativa de senha. Cadastrar uma chave e depois rodar o `desligar-senha-ssh.sh` (ele recusa se não houver chave autorizada), com autorização do dono da conta. A senha nunca vai para documento ou conversa.
- **PENDENTE:**
  - quem opera a troca (TRC-2, TRC-3 e TRC-7) e quem autoriza.
- **Regra:** este plano não pede nem registra senha, chave SSH ou segredo. O IP acima entrou a pedido do João (item 95); ele é público, pelo DNS. O acesso é combinado direto com quem cuida do servidor.

## TRC-10. Caminho alternativo: servidor novo do João [PROPOSTA] (alternativa)

> **Fora do caminho principal (item 96).** A conta da DigitalOcean é da Upp e o João está conferindo o acesso. Este bloco só vale se esse acesso não vier.

- **Quando vale:** se ninguém tiver a conta da DigitalOcean da v1 (item 95). Quem decide é o João.
- **Dono:** o João (conta e servidor); a FRENTE A ajuda nos scripts.
- **Ideia:** a v2 sobe num servidor novo, na conta da DigitalOcean do João. A v1 fica **intacta**, no servidor dela, sem ninguém entrar nele.
- **O que deixa de ser necessário:**
  - **TRC-1 (troca de nomes):** sem a v1 no mesmo servidor, não há nome em comum. Os nomes `personalizador` e `/opt/personalizador` (item 95) podem entrar mesmo assim; não são pré-requisito;
  - **TRC-2 (backup da v1):** a v1 não é tocada;
  - **TRC-3 (segundo endereço):** é a opção (c). O servidor novo tem as portas 80 e 443 só para a v2.
- **Fazer:**
  1. O João cria o servidor (Ubuntu 22.04, 24.04 ou 26.04, que o `instalar-servidor.sh` aceita). Tamanho: **PENDENTE** com o João. Com menos de 4 GB, as imagens são construídas fora (`enviar-imagens.sh`; `docs/operacao.md`, seção 2).
  2. Segue a seção 2 do `docs/operacao.md` como está: `instalar-servidor.sh`, `enviar-codigo.sh`, `gerar-env.sh`, fase 1, `bootstrap-master.sh`, fase 2.
  3. Endereço de teste: um subdomínio apontado para o IP do servidor novo, no DNS da Ostec. Quem cria o registro: **PENDENTE**.
  4. TRC-4, TRC-5, TRC-6 e TRC-8 valem como estão.
  5. Homologação no endereço de teste (roteiro da VER-9).
- **Troca do endereço principal:** muda o registro do domínio na Ostec para o IP do servidor novo, com `DOMINIO` e `WEB_URL` da v2 trocados antes (TRC-7, passo 4). O certificado sai quando o DNS já aponta para o servidor novo. Webhooks e link de entrada no UppChannel: como no TRC-7.
- **Como voltar para a v1:** o registro do domínio volta para o IP da v1. A v1 continua no ar o tempo todo, então nada precisa subir de novo. A volta demora o tempo de expiração do registro (TTL), a conferir na Ostec.
- **Riscos:**
  - sem acesso à conta da v1, ela **não pode ser apagada** depois da semana (item 95) nem parada: continua no ar, no endereço de IP, até alguém achar a conta;
  - sem a conta, também não há backup da v1. Como a v1 não tem clientes (item 82), o João aceita isso ao escolher este caminho (a confirmar);
  - custo do servidor novo na conta do João (**PENDENTE**).

## Lista de conferência da troca direta (item 96)

> **Executada em 18/12 (item 99), com estas diferenças:** sem os nomes `personalizador` (passos 1, 11 e 15: a v1 foi movida para `/opt/uppia-v1`); imagens construídas fora (passo 5); banco da v1 apagado depois do backup (seção E). Quais caixas de C (passos 19 a 23) já foram feitas além da entrada do MASTER fica **a conferir** com o João.

Para quem executa no servidor. Marque cada caixa só depois de conferir. Se uma conferência falhar, **pare** e avise o João: nada abaixo dela roda.

**Regras da lista:**
- a v1 é **parada**, nunca apagada: só `stop`. Nada de `down`, `down -v`, `rm`, `volume rm`, `image rm` ou `system prune` em nada da v1;
- nenhum segredo, valor do `.env`, link de entrada, URL de webhook ou `pessoa_id` em chat, ticket ou documento;
- o nome do projeto da v1 abaixo é `uppia`, como diz a seção 8 do `docs/operacao.md`. Se o passo 4 mostrar outro, troque em todos os comandos.

### A. Antes do dia (nada é parado)

- [x] 1. **Descartado (TRC-1):** os nomes ficam `uppia` e `/opt/uppia`. Texto antigo: ~~A FRENTE A juntou na `main` os nomes novos em `implantacao/` (TRC-1: projeto `personalizador`, pasta `/opt/personalizador`). No seu computador, `docker compose -f implantacao/docker-compose.producao.yml config` mostra só `personalizador`, nunca `uppia`.~~
- [ ] 2. Decidido o endereço da v2: `agents` ou `personalizador` (os dois já apontam para o servidor). **PENDENTE** com o João.
- [ ] 3. Acesso SSH ao servidor funcionando (conta da DigitalOcean da Upp; o João confere).
- [x] 3 e 4 conferidos em 18/12 (item 97): SSH do João como root; projeto `uppia` em `/opt/uppia`; 5 contêineres saudáveis; volumes `uppia_*`; Caddy nas portas 80 e 443; 1,9 GB de RAM; 58 GB livres. No dia, repita o passo 4 para ver se nada mudou.
- [ ] 4. Conferência só de leitura no servidor, com o resultado anotado:
  - `docker compose ls` (nome do projeto da v1);
  - `docker volume ls` e `docker image ls` (volumes e imagens da v1);
  - `ls /opt` (pasta da v1; `/opt/personalizador` ainda não pode existir);
  - `free -m`, `df -h` e `docker system df` (memória e disco);
  - qual proxy a v1 usa e se ele ocupa as portas 80 e 443: `ss -ltnp | grep -E ':(80|443) '`.
- [ ] 5. Memória (item 97: 1,9 GB): imagens da v2 construídas fora com `enviar-imagens.sh`, ou o droplet aumentado para 4 GB antes da troca (plano B do João). Aumentar o droplet na DigitalOcean pode exigir desligar o servidor por alguns minutos, parando a v1 (a conferir na DigitalOcean). Disco: 58 GB livres, sobra.
- [ ] 6. Anotado, **sem os valores**, onde o UppChannel configura hoje o link de entrada e os webhooks da v1 (para trocar no passo 18 e voltar, se precisar).
- [ ] 7. Segredo de entrada do UppChannel resolvido (TRC-5): quem tem o valor ou quem reconfigura.
- [ ] 8. Pessoa do primeiro MASTER definida (TRC-6).
- [ ] 9. O João marcou o dia da troca.

### B. Preparar a v2 com a v1 no ar

- [ ] 10. Backup da v1 com o `backup.sh` dela (TRC-2) **e cópia do volume `uppia_api-uploads`** (comando no TRC-2). O dump, o arquivo dos uploads e o `.env` da v1 copiados para o **drive do João**. `pg_restore --list <dump> | head` abre o dump.
- [ ] 11. No seu computador: `implantacao/enviar-codigo.sh <usuario>@<servidor>`. Confira no servidor que o código foi para `/opt/personalizador` e que `/opt/uppia` não mudou (data dos arquivos).
- [ ] 12. Em `/opt/personalizador/implantacao`: `./gerar-env.sh --dominio <endereço do passo 2>`. Copie o `.env` novo para o drive do João.
- [ ] 13. Fase 1: `./implantar.sh --ate-migracoes` (com `--sem-build` se as imagens vieram de fora). Ela sobe só o banco novo e as migrações; motor, API, web e proxy da v2 não sobem, e as portas 80 e 443 continuam com a v1.
- [ ] 14. `./bootstrap-master.sh` (ensaio) e depois `./bootstrap-master.sh aplicar=sim`. Registre na seção 7 do `docs/operacao.md`.
- [ ] 15. `docker volume ls`: existe `personalizador_banco-dados`, e os volumes da v1 continuam lá, com os mesmos nomes.

### C. A troca (no dia marcado)

- [ ] 16. Backup da v1 de novo, com rótulo próprio (`antes-troca`), mais a cópia do volume de uploads, tudo copiado para o drive do João.
- [ ] 17. Parar a v1: `docker compose -p uppia stop`. Confira: `docker compose -p uppia ps` sem nada rodando, e `ss -ltnp | grep -E ':(80|443) '` sem nada nas portas.
- [ ] 18. Fase 2, em `/opt/personalizador/implantacao`: `./implantar.sh` (com `--sem-build` se for o caso; o backup que ele faz é do banco novo da v2). Ele roda as travas, sobe motor, API, web e proxy e testa pela borda. O certificado do endereço é pedido na subida.
- [ ] 19. Conferir: `/api/saude` responde pela borda; `./gerar-link.sh upp --pessoa-id-terminal` entra no painel; o MASTER concede um segundo MASTER pela tela.
- [ ] 20. UppChannel: link de entrada apontando para a v2, sem assinatura (TRC-5: `ENTRADA_SEM_ASSINATURA=true` com o aceite, e o link `/entrar?company=<uuid-da-empresa>`), e webhooks novos dos agentes (a URL da v2 é outra).
- [ ] 21. Chave da OpenAI: o João cadastra na tela Provedores de IA **só quando liberar** (item 77).
- [ ] 22. Homologação no endereço da v2 (`docs/planos/roteiro-homologacao-ver9.md`).
- [ ] 23. Registro na seção 7 do `docs/operacao.md`: data, operador, o que foi feito.

### D. Se der errado: voltar para a v1

> **Depois do item 99, os passos 24 e 25 abaixo não valem mais.** O banco da v1 foi apagado, e a v2 agora usa o projeto `uppia`. A volta, se um dia for preciso, fica assim [PROPOSTA], a conferir com a FRENTE A antes de usar:
> 1. parar a v2: `docker compose -p uppia stop` (nunca `down -v`: o banco da v2 está no volume `uppia_banco-dados`);
> 2. subir a v1 a partir de `/opt/uppia-v1`, com **outro nome de projeto** (por exemplo `-p uppia-v1`) e a etiqueta `:v1` das imagens. O compose da v1 também diz `name: uppia`: sem trocar o projeto, a v1 pegaria os volumes da v2;
> 3. restaurar o dump da v1 (no drive do João) no banco novo da v1;
> 4. se o volume de uploads da v1 também foi apagado, a cópia dele precisa existir no drive (**a conferir**);
> 5. UppChannel: link de entrada e webhooks de volta para os da v1.

- [ ] 24. Parar a v2: `docker compose -p personalizador stop` (nunca `down -v`).
- [ ] 25. Subir a v1: `docker compose -p uppia start` (ou o comando de subida da v1, conferido no passo 4).
- [ ] 26. UppChannel: link de entrada e webhooks de volta para os da v1 (anotados no passo 6).
- [ ] 27. Conferir a v1 no ar e registrar na seção 7 do `docs/operacao.md`.

### E. Depois de uma semana

> **Superado pelo item 99:** o banco da v1 já foi apagado, depois do backup. Ficam em `/opt/uppia-v1` o código, o `.env` e os backups, e as imagens `:v1`. Ficam **até 25/12** (item 100) e só são apagados com autorização do João.

- [ ] 28. A v2 rodou **uma semana sem problema**. Até aqui, a v1 fica parada, com volumes e imagens intactos (item 96).
- [ ] 29. Apagar a v1 só com o João autorizando, e com os backups do drive conferidos. É irreversível.

## O que não é feito por este plano

- Nenhuma alteração na v1 (código, banco, volumes, configuração) até o TRC-7, e mesmo ali só parar, sem apagar.
- Nenhum segredo, chave, link de entrada, URL de webhook ou `pessoa_id` em documento ou no repositório. O único IP registrado é o da v1, a pedido do João (item 95).
- Nenhuma chamada paga antes de o João liberar (item 77).

## Perguntas abertas

Depois do item 99:
- a. ~~Uploads da v1?~~ Respondido (item 100): o volume foi apagado; antes, copiado para `uppia-uploads-antes-v2.tar.gz` (87 bytes: estava vazio), em `/opt/uppia-v1/backups`. Não foi para o drive, por não ter conteúdo.
- b. Respondido (item 100): **ainda não**. Segundo MASTER (passo 19), link e webhooks no UppChannel (passo 20) e homologação (passo 22) ficam **PENDENTE**. O bloco da entrada sem assinatura (item 98, FRENTE A) está pronto na `main`; o link do UppChannel espera a atualização do servidor e a variável ligada (TRC-5).
- c. ~~`/opt/uppia-v1` e imagens `:v1`?~~ Respondido (item 100): ficam no servidor **até 25/12** e só são apagados com autorização do João.
- d. ~~`docs/operacao.md`, seção 8?~~ Feito (item 100): os nomes não mudam.

Lista anterior (as já respondidas pelo item 99 ficam como estão):

1. ~~Acesso SSH, RAM e disco?~~ Conferido (item 97): SSH do João como root; 1,9 GB de RAM; 58 GB livres.
1a. Imagens construídas fora (`enviar-imagens.sh`) ou droplet aumentado para 4 GB? (lista, passo 5)
1b. Trocar o SSH de root por senha por acesso só com chave? (TRC-9)
2. Quem opera a troca e quem autoriza cada passo? (TRC-9)
3. ~~Nomes reais da v1?~~ Conferido (item 97): projeto `uppia`, pasta `/opt/uppia`, volumes `uppia_*`.
4. ~~Quais nomes a v2 usa?~~ Decidido: `personalizador` e `/opt/personalizador` (item 95).
5. ~~Onde fica a cópia do backup e do `.env`?~~ Decidido: no drive do João (item 95).
6. ~~Uploads da v1?~~ Conferido (item 97): volume `uppia_api-uploads`, e o backup inclui esse volume.
7. ~~Qual opção de segundo endereço?~~ Decidido: nenhuma, troca direta (item 96).
8. ~~Subdomínio de teste e DNS?~~ Decidido: sem endereço de teste; o DNS não muda (item 96).
8a. A v2 usa o endereço `agents` ou o `personalizador`? (lista, passo 2)
9. ~~Proxy da v1?~~ Conferido (item 97): `caddy:2.11-alpine`, portas 80 e 443.
10. O `env.producao.exemplo` da v1 real é igual ao da tag `rodada-4-fechamento`? Deste computador o repositório `UppIA-lab/uppia` não abre. (TRC-4)
11. Qual valor de `MODELO_VISAO_DOCUMENTOS` na v2? (TRC-4) O `TETO_TOKENS_MODO` saiu: não há mais limite de consumo por mensagem (19/12/2026).
12. ~~Quem tem o segredo de entrada que o UppChannel usa hoje?~~ Deixou de valer (item 98): o UppChannel não assina o link; a entrada das contas cliente é sem assinatura (TRC-5). Fica: quem cadastra o link no UppChannel, e quando o João liga a variável no servidor.
13. O UppChannel consegue montar o link `/entrar?company=<uuid-da-empresa>` com o id da empresa da v2? De onde ele tira esse id? (TRC-5)
14. Quem é a pessoa do primeiro MASTER (`bootstrap-master.sh`)? (TRC-6)
15. Quem cadastra os webhooks novos e o link de entrada no UppChannel na troca? (TRC-7)
16. ~~Quando a v1 pode ser apagada de vez?~~ Decidido: depois de uma semana da v2 sem problema (item 95).
17. TRC-10 (só se o acesso à conta da Upp não vier): tamanho e custo do servidor novo; e, sem a conta, ficar sem backup da v1.
