# Operação (implantação em servidor)

Guia curto de quem opera o servidor. Os scripts ficam em `implantacao/` e cada um explica o próprio uso nas primeiras linhas (`sed -n '2,15p' implantacao/<script>`).

Regras que valem para tudo abaixo:

- A entrada no painel é por **link assinado**: pelo Uppchannel nas contas de cliente e pelo `gerar-link.sh` na conta Upp. A **conta Upp entra sempre por link assinado**. As **contas cliente** também podem entrar sem assinatura, **só** com `ENTRADA_SEM_ASSINATURA=true` e o aceite (seção 4.1); o padrão é desligado.
- A conta Upp é criada pelo `preparar` com **id gerado pelo banco**, nunca com um id fixo.
- O `.env` de produção nasce no servidor pelo `gerar-env.sh`, com permissão 600, e **nunca** vai para o repositório. Guarde uma cópia fora do servidor: o backup é só do banco, e sem a `CHAVE_CREDENCIAIS` as credenciais cifradas não voltam.
- Nenhuma mensagem, registro ou ticket leva `pessoa_id`.
- **Migração aplicada é congelada** (desde 18/12/2026, quando a v2 entrou em produção com a `0001_inicial` de 794fc5c): a `0001_inicial` e toda migração que já entrou na `main` não são editadas. Mudança de esquema só em migração nova (`docs/migracoes.md`). O servidor marca a migração como aplicada e não relê o arquivo: uma edição nunca chega lá.

## 1. O que há em `implantacao/`

| Arquivo | Para quê | Onde roda |
|---|---|---|
| `instalar-servidor.sh` | Prepara um Ubuntu limpo: Docker, ufw, fail2ban, swap, bloqueio do endereço de metadados | Servidor, como root, uma vez |
| `desligar-senha-ssh.sh` | Deixa o SSH só com chave (recusa se não houver chave autorizada) | Servidor, como root, com autorização do dono |
| `enviar-codigo.sh` | Empacota o `HEAD` (`git archive`) e extrai em `/opt/uppia` | Seu computador |
| `enviar-imagens.sh` | Constrói as imagens aqui e as carrega no servidor (máquina com menos de 4 GB) | Seu computador |
| `gerar-env.sh` | Cria o `.env` a partir de `env.producao.exemplo`, com segredos aleatórios; nunca sobrescreve | Servidor |
| `implantar.sh` | Backup, imagens, migrações, travas e subida dos serviços, em duas fases | Servidor |
| `bootstrap-master.sh` (+ `.sql`) | Grava o primeiro MASTER da conta Upp | Servidor, operador humano em terminal |
| `quebra-de-vidro-master.sh` (+ `.sql`) | Concede MASTER quando nenhum MASTER vigente consegue agir | Servidor, operador humano, com autorização |
| `acessos-de-equipe.sh` (+ `.sql`) | Lista e retira os acessos de equipe da Upp. Obrigatório antes de voltar a API para uma versão sem a 0018 | Servidor, operador humano em terminal |
| `gerar-link.sh` | Gera um link de entrada assinado (conta Upp, ou teste no lugar do Uppchannel). Descobre no banco qual é a conta Upp: `--conta-upp` só é preciso com o banco parado | Servidor |
| `backup.sh` | `pg_dump -Fc` com rotação por rótulo | Servidor (pode ir no cron) |
| `restaurar.sh` | Restaura um dump da mesma versão de esquema; destrutivo | Servidor |
| `normalizar-tx-id.sql` | Acerta o `tx_id` do rastro depois de um restauro (o `restaurar.sh` já chama) | Servidor |
| `reconstruir-resumo-conversas.sql` | Refaz `conversation_trace_summaries` a partir de `execution_traces`, com a API parada | Servidor |
| `docker-compose.producao.yml`, `Caddyfile` | Serviços (banco, preparar, motor, api, web, proxy) e o proxy, único com portas publicadas | Servidor |

## 2. Primeira implantação

1. No servidor, como root: `./instalar-servidor.sh` (veja as opções no cabeçalho).
2. No seu computador: `implantacao/enviar-codigo.sh root@IP`. Se o servidor tiver menos de 4 GB, também `implantacao/enviar-imagens.sh root@IP`.
3. No servidor, em `/opt/uppia/implantacao`: `./gerar-env.sh --dominio painel.exemplo.com` (ou `--ip IP --aceito-http`, só homologação).
4. Combine com o Uppchannel o valor definitivo de `UPPCHANNEL_SEGREDO_ENTRADA` e grave no `.env`. O `SEGREDO_ENTRADA_ADMIN` é interno da Upp e nunca vai ao Uppchannel.
5. **Fase 1:** `./implantar.sh --ate-migracoes` (some `--sem-build` se enviou as imagens). Aplica as migrações e cria a conta Upp; motor, API, web e proxy não são tocados.
6. **Entre as fases:** `./bootstrap-master.sh` (ensaio) e depois `./bootstrap-master.sh aplicar=sim`, com o id da pessoa dado pelo responsável pelo produto. Registre na seção 7.
7. **Fase 2:** `./implantar.sh`. Antes de subir qualquer serviço, as travas da fase 2 (seção 3) conferem o banco; depois ele sobe motor, API, web e proxy e testa pela borda (saúde, bloqueio de `/internal` e de `/api/webhooks`).
8. Entre na conta Upp com `./gerar-link.sh upp --pessoa-id-terminal` e conceda um segundo MASTER pela tela. O script lê no banco o id da conta Upp e assina com o `SEGREDO_ENTRADA_ADMIN`; o uuid da conta no lugar de `upp` também serve.

Atualizar depois: `enviar-codigo.sh` e `./implantar.sh --pull`, com as imagens que o GitHub monta a cada merge na `main` (`docs/implantacao/registro-de-imagens.md`). Plano B: `enviar-imagens.sh` e `./implantar.sh --sem-build`. Ele faz backup antes, é idempotente e pode ser repetido.

**Atualização com a `0002_catalogo_e_cards_da_base`** (primeira depois da implantação de 18/12): o `implantar.sh` aplica a 0002 sobre o banco existente. Os 2 perfis padrão que o bootstrap de 18/12 gravou (`atendimento-geral` e `pre-vendas`) recebem os valores do catálogo de uma instalação nova (publicados, com os campos obrigatórios fixos), porque o bootstrap não atualiza perfil que já existe; perfil que a Upp editou não é tocado e fica em rascunho, com as listas vazias; a coluna `tenants.limite_agentes` sai (nenhum código a lia). Os modelos novos do catálogo entram em rascunho pelo bootstrap da fase 1.

**Atualização com a `0003_cards_dos_modelos_em_rascunho`** (só dados): o bootstrap gravou Vendedor, Customer Success, Suporte e Gestor de Atendimento com a lista de cards da base vazia e não atualiza perfil que já existe. A 0003 grava nesses 4 modelos os cards aprovados em 18/12 (`docs/especificacoes/cards-base-modelos-em-rascunho.md`), os mesmos de uma instalação nova. Só mexe no modelo que ainda está sem nenhum card; se a Upp já pôs card em algum deles pela tela, esse fica como está. Os 4 continuam em rascunho.

**Atualização com a `0018_acesso_de_equipe_upp`** (DEV-361, P13): o livro de administradores passa a aceitar o acesso de equipe (papel `UPP`). Nenhuma linha muda: quem é administrador continua sendo. **Antes de voltar a API para uma versão sem a 0018, retire todos os acessos de equipe:** passo a passo em "Voltar a API para uma versão sem a 0018", na seção 5.

**Atualização com a `0019_testar_base_pela_upp`** (DEV-361, entrega 6): `token_audits` ganha a coluna `da_upp`, que separa a cota de perguntas de "Testar base" da equipe Upp (100 por dia em cada empresa) da cota do cliente. Só acrescenta a coluna; o consumo que já existe fica como do cliente. Pode voltar a API para a versão anterior sem mexer no banco.

**Atualização com a `0020_conversa_de_teste_pela_upp`** (DEV-361, entrega 6): `test_sessions` ganha a coluna `da_upp`, que separa a cota de mensagens de teste da equipe Upp (200 por dia em cada empresa) da cota do cliente. Só acrescenta a coluna; as conversas que já existem ficam como do cliente. Pode voltar a API para a versão anterior sem mexer no banco.

## 3. Travas da fase 2

Rodam só leitura, como `upp_dono`, entre as migrações e a subida dos serviços. Qualquer recusa termina com erro e **nenhum serviço é tocado** (a versão anterior segue no ar):

1. o sinal de pessoas fictícias do banco precisa ser falso (banco ou dump de desenvolvimento é recusado);
2. o livro de administradores não pode ter linha de pessoa fictícia (prefixo reservado);
3. precisa haver pelo menos um MASTER vigente.

Se o banco não tiver o livro de administradores (migração inicial não aplicada), o `implantar.sh` também recusa.

Além das travas, o `implantar.sh` confere o `.env`: `NODE_ENV=production`, `MODO_DEMONSTRACAO=false`, `MOTOR_MODO=producao`, segredo de administrador com 32 caracteres ou mais e diferente do segredo do Uppchannel, `ENTRADA_SEM_ASSINATURA=true` só com `ENTRADA_SEM_ASSINATURA_ACEITO=sim` (seção 4.1), nenhuma variável conferida definida também no shell, e HTTP puro só com aceite explícito.

## 4. Segredos e rotação

- **Segredo de administrador:** mova o atual para `SEGREDO_ENTRADA_ADMIN_ANTERIOR`, grave o novo em `SEGREDO_ENTRADA_ADMIN`, rode `./implantar.sh --sem-build` e, depois de alguns minutos, esvazie o `_ANTERIOR` e rode de novo. Em suspeita de vazamento, **não** use o `_ANTERIOR`.
- **Segredo do Uppchannel:** o mesmo, com `UPPCHANNEL_SEGREDO_ENTRADA_ANTERIOR`, combinando a troca com o Uppchannel.
- **Domínio novo** (saindo de HTTP puro): troque `DOMINIO`, `WEB_URL` e `SESSAO_SEGREDO`, e gere webhooks novos para os agentes.

### 4.1 Entrada sem assinatura (só contas cliente)

O app do Uppchannel não assina o link de entrada. Por isso a entrada sem assinatura pode ser ligada para as contas cliente (decisão do João, respostas, seção 5.4, item 98).

- **Ligar:** no `.env`, `ENTRADA_SEM_ASSINATURA=true` **e** `ENTRADA_SEM_ASSINATURA_ACEITO=sim`; depois `./implantar.sh --sem-build`. Com `true` sem o aceite, o `implantar.sh` recusa antes de tocar em qualquer serviço e, em produção, a API não sobe. `.env` antigo, sem as duas linhas, vale como desligado.
- **Desligar:** `ENTRADA_SEM_ASSINATURA=false` e `./implantar.sh --sem-build`. Sessões já abertas seguem até vencer; para encerrá-las na hora, o MASTER chama `POST /tenants/<uuid-da-empresa>/sessions/revoke`.
- **Link que o Uppchannel abre:** `<WEB_URL>/entrar?company=<uuid-da-empresa>`. Pode levar `pessoaNome` (aparece como autor nos registros, sem verificação). Um link com `sig`, `exp` ou `nonce` continua seguindo o caminho assinado inteiro: assinatura errada é recusada mesmo com a variável ligada.
- **Risco aceito:** quem souber o id de uma empresa entra nela como gestor. O id não é segredo forte: trate-o como dado restrito.
- **O que reduz o risco:** cada entrada sem assinatura fica na auditoria da empresa (`acesso.entrada`, com `assinada: false` e o texto "Entrada sem assinatura"), e sem conseguir gravar esse registro a entrada não acontece; há limite de 10 entradas por minuto por IP (a 11ª recebe 429); a API avisa no log de subida que a variável está ligada; a empresa precisa estar ativa e com o acesso habilitado.
- **A conta Upp nunca entra sem assinatura**, com a variável ligada ou não: só pelo `gerar-link.sh`, com a pessoa. A recusa é auditada com o motivo `sem_assinatura`.
- A sessão sem assinatura não guarda o id da pessoa: o autor das gravações é a própria conta.

## 5. Backup e restauro

- `./backup.sh` grava em `BACKUP_DIR` (padrão `/opt/uppia/backups`). O cron sugerido sai no fim do `instalar-servidor.sh`.
- `./restaurar.sh <dump>` faz um backup de segurança, para proxy, web, API e motor, e só aceita dump da mesma versão de esquema. Depois do restauro ele recria o sinal de pessoas fictícias como falso e normaliza o `tx_id`. Em produção, recusa dump com pessoa fictícia no livro. No fim, suba de novo com `./implantar.sh --sem-backup --sem-build`.

### Voltar a API para uma versão sem a 0018

A API anterior à `0018_acesso_de_equipe_upp` não lê o papel do livro: **quem tem acesso de equipe entraria como administrador.** Por isso, antes de voltar:

1. Avise os administradores para não dar acesso de equipe até a volta terminar.
2. `./acessos-de-equipe.sh` lista quem tem acesso de equipe. Guarde os nomes fora do servidor, para devolver o acesso depois.
3. `./acessos-de-equipe.sh retirar=todos` faz o ensaio, sem gravar. Tenha em mãos o identificador de um administrador vigente, que é quem autoriza.
4. `./acessos-de-equipe.sh retirar=todos aplicar=sim` pede a confirmação digitada, faz o backup e grava. O fim tem de mostrar `Acessos de equipe vigentes: 0`.
5. Rode `./acessos-de-equipe.sh` de novo, logo antes de trocar a versão. Só siga com zero.
6. Volte a versão (`docs/implantacao/registro-de-imagens.md`, seção 3) e registre na seção 7.

Os administradores não mudam, e o banco continua com a 0018. Quando a versão nova voltar, dê os acessos outra vez pela tela "Administradores da Upp". Para tirar uma pessoa só, use `retirar=um`. O comando roda com a API no ar: quem perde o acesso sai em até 15 segundos.

## 6. Quebra de vidro do MASTER

Só quando nenhum MASTER vigente consegue agir, com autorização registrada. Sem nenhum MASTER vigente, o caminho é o bootstrap.

1. Pare API e motor. Rode `./quebra-de-vidro-master.sh` (ensaio) e depois `aplicar=sim`. Ele faz `pg_dump` antes e grava o marcador `implantacao/.quebra-de-vidro-pendente`.
2. Rotacione `SEGREDO_ENTRADA_ADMIN` sem guardar o antigo. Se a causa foi comprometimento, troque também `SESSAO_SEGREDO`; se não foi, grave `QUEBRA_DE_VIDRO_SEM_COMPROMETIMENTO=sim`.
3. `./implantar.sh --sem-build --sem-backup`. Ele recusa enquanto o marcador existir e os segredos não tiverem sido trocados.
4. O MASTER novo entra, chama `POST /tenants/<uuid-da-upp>/sessions/revoke`, revoga os comprometidos e concede os que faltarem. Só então apague o marcador.
5. Registre na seção 7.

## 7. Registro de operações

Data, operador e o que foi feito. Na quebra de vidro, também quem autorizou e o motivo. **Sem `pessoa_id`.**

| Data | Operador | Operação | Autorização e motivo |
|---|---|---|---|
| 18/12/2026 | João | Primeira implantação da v2 (`main` em 794fc5c) em `https://agents.absolutatecnologia.com.br`, no lugar da v1; bootstrap do primeiro MASTER feito pelo `bootstrap-master.sh` | Decisão do João (respostas, seção 5.4, itens 80, 82, 96 e 99) |

## 8. Pendências

- **Ponte temporária:** a API (`main.ts`) e o motor (`motor/__main__.py`) escutam só em `127.0.0.1`. Por isso as imagens sobem um `socat` (`painel/api/entrypoint.sh`, `motor/entrypoint.sh`) que expõe as portas 3102 e 8101 dentro da rede do Compose. Remover quando o endereço de escuta for configurável.
- **Nomes no servidor:** os nomes **não mudam**. Na troca de 18/12, a v2 ficou com o projeto do Compose `uppia`, a pasta `/opt/uppia`, as imagens `uppia/...` e os volumes `uppia_*` no servidor de `agents.absolutatecnologia.com.br`. Quem saiu do caminho foi a v1: código, `.env` e backups em `/opt/uppia-v1`, imagens com a etiqueta `:v1`, banco apagado depois do backup. A troca para nomes próprios (TRC-1 de `docs/planos/troca-v1-v2-servidor.md`) foi descartada (respostas, seção 5.4, itens 99 e 100). **Cuidado:** o compose da v1 em `/opt/uppia-v1` também diz `name: uppia`; subir a v1 sem outro nome de projeto pega os volumes da v2.
- **Nada disto foi executado em servidor.** A verificação local da etapa 5 está em `docs/fundacao.md`.
