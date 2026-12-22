# Registro de imagens: o GitHub monta, o servidor baixa

A cada merge na `main`, o GitHub monta as 4 imagens do sistema e as guarda no registro dele (`ghcr.io`). O servidor só baixa. O seu PC não monta nem envia imagem.

| Imagem | Para quê |
|---|---|
| `ghcr.io/joaomondardo/uppia-motor` | Motor (Python) |
| `ghcr.io/joaomondardo/uppia-api` | API do painel |
| `ghcr.io/joaomondardo/uppia-web` | Painel web |
| `ghcr.io/joaomondardo/uppia-preparar` | Migrações do banco; roda e termina |

Cada imagem recebe duas tags:

- **o SHA curto do commit** (7 caracteres, ex.: `3299b34`): não muda. É a que o servidor deve usar.
- **`main`**: sempre a última montada. Não use no servidor, porque ela não diz qual versão está no ar.

Quem faz isso é o arquivo `.github/workflows/imagens.yml`. Em pull request ele só monta, para conferir, e não envia nada.

## 1. Preparar uma vez

### 1.1 Ver se as imagens são privadas

Depois do primeiro merge, abra `https://github.com/Joaomondardo?tab=packages` e entre em cada um dos 4 pacotes `uppia-...`. A visibilidade (pública ou privada) aparece ao lado do nome.

O repositório está público, e um pacote criado pelo workflow pode nascer com a mesma visibilidade dele. Para mudar: **Package settings** > **Change visibility**. Atenção: o GitHub não deixa um pacote público voltar a ser privado.

- **Pacotes privados:** siga 1.2 e 1.3.
- **Pacotes públicos:** o servidor baixa sem chave. Pule para 1.4.

### 1.2 Criar a chave só de leitura, no GitHub

1. Abra `https://github.com/settings/tokens` (**Settings** > **Developer settings** > **Personal access tokens** > **Tokens (classic)**). Precisa ser a *classic*: o registro não aceita a *fine-grained*.
2. **Generate new token** > **Generate new token (classic)**.
3. Em **Note**, escreva `servidor uppia: baixar imagens`. Em **Expiration**, escolha um prazo e anote a data: quando vencer, o `--pull` para de funcionar até você trocar a chave.
4. Marque **só** `read:packages`. Se outra caixa ficar marcada, desmarque.
5. **Generate token**. Copie a chave e guarde no seu gerenciador de senhas. Ela não aparece de novo.

Não cole a chave em chat, e-mail, arquivo do projeto nem no `.env`.

### 1.3 Entrar no registro, no servidor

Entre por SSH com o mesmo usuário que roda o `implantar.sh` (o login vale só para esse usuário). Rode uma linha de cada vez:

```bash
read -rsp 'Chave do GitHub: ' CHAVE; echo
```

Cole a chave e aperte Enter. Nada aparece na tela, e ela não fica no histórico. Depois:

```bash
printf '%s' "$CHAVE" | docker login ghcr.io -u joaomondardo --password-stdin
unset CHAVE
```

Tem de aparecer `Login Succeeded`. O Docker guarda a chave em `~/.docker/config.json` sem criptografia, por isso ela é só de leitura. Não copie esse arquivo.

Se a chave vazar ou vencer: apague-a na página do passo 1.2, crie outra e repita este passo. Para tirar o acesso do servidor: `docker logout ghcr.io`.

### 1.4 Ajustar o `.env` do servidor

Antes de tudo, envie o código desta versão (passo 2 da seção 2): é ela que entende o `PREFIXO_IMAGEM`.

Em `/opt/uppia/implantacao/.env`, deixe estas três linhas assim. A segunda é nova:

```
REGISTRO=ghcr.io/joaomondardo
PREFIXO_IMAGEM=uppia-
VERSAO_IMAGEM=3299b34
```

Troque `3299b34` pelo SHA curto do commit que você vai implantar. Anote os valores antigos (`REGISTRO=uppia` e `VERSAO_IMAGEM=local`): são os do plano B.

## 2. Deploy novo, passo a passo

1. **No GitHub:** faça o merge. Abra a aba **Actions** > **Imagens** e espere os 4 itens (motor, api, web, preparar) ficarem verdes. O SHA curto é o código de 7 caracteres ao lado do commit do merge, na página de commits da `main`.
2. **No seu PC**, na pasta do projeto, com a `main` atualizada nesse mesmo commit:

   ```bash
   git switch main && git pull --ff-only
   git rev-parse --short=7 HEAD
   implantacao/enviar-codigo.sh root@IP
   ```

   O segundo comando tem de mostrar o SHA do passo 1. O envio é pequeno: leva os scripts, o Compose e o Caddyfile, que o servidor também usa. Nenhuma imagem sai do PC.
3. **No servidor:** em `/opt/uppia/implantacao/.env`, ponha o SHA em `VERSAO_IMAGEM`. Anote o anterior, para poder voltar.
4. **No servidor:**

   ```bash
   cd /opt/uppia/implantacao && ./implantar.sh --pull
   ```

   Ele faz o backup do banco, baixa as 4 imagens, aplica as migrações, sobe os serviços e testa. Se faltar alguma imagem, ele para antes das migrações e o que estava no ar continua.

Ponha a versão no `.env`, não na frente do comando: o `implantar.sh` recusa `VERSAO_IMAGEM=... ./implantar.sh`, porque os outros scripts leem só o `.env`.

Para só reaplicar o `.env`, sem trocar de versão (por exemplo, ao trocar um segredo), continua valendo `./implantar.sh --sem-build`: ele usa as imagens que o servidor já baixou.

### Se der erro

| Mensagem | O que é |
|---|---|
| `denied` ou `unauthorized` | A chave venceu, falta o login deste usuário (1.3) ou a chave não tem `read:packages` |
| `manifest unknown` ou `not found` | O SHA está errado, ou o workflow desse commit não terminou verde |
| `--pull exige REGISTRO...` | O `.env` ainda está com `REGISTRO=uppia` (1.4) |

Com vários merges seguidos, o GitHub pode cancelar a montagem de um commit do meio. Se precisar justamente dele, abra essa execução em **Actions** e use **Re-run all jobs**. Ao terminar, rode de novo também a execução do último commit, para a tag `main` voltar a ser a mais nova.

## 3. Voltar a uma versão anterior

1. Em `/opt/uppia/implantacao/.env`, ponha em `VERSAO_IMAGEM` o SHA anterior.
2. Rode `./implantar.sh --pull`.

**As migrações do banco não voltam.** Antes, veja se entrou alguma pasta em `painel/api/prisma/migrations` entre as duas versões. Se não entrou, pode voltar. Se entrou, a versão antiga pode não funcionar com o banco novo: confira com quem fez a migração. O `restaurar.sh` volta o banco a um backup, mas perde o que foi gravado depois dele.

**Versão sem a migração `0018_acesso_de_equipe_upp`: antes, retire todos os acessos de equipe** com `./acessos-de-equipe.sh retirar=todos aplicar=sim`. A versão anterior trataria a equipe como administradora. Passo a passo em `docs/operacao.md`, seção 5.

Se a versão nova também mudou algo em `implantacao/`, envie junto o código antigo: no PC, `git switch --detach <SHA>`, `implantacao/enviar-codigo.sh root@IP` e `git switch main`. Só dá para voltar a commits que já tinham o workflow. Para os de antes, use o plano B.

## 4. Quanto o servidor baixa

Uma imagem é feita de camadas, e o servidor baixa só as que mudaram. O código fica na última camada. Tamanhos comprimidos, medidos no GitHub em 19/12/2026, num commit que só muda código:

| Imagem | Inteira (primeira vez) | Commit só de código |
|---|---|---|
| motor | 85 MB | 0,08 MB |
| api | 164 MB | 0,5 MB |
| web | 186 MB | 1,3 MB |
| preparar | 390 MB | nada |

- **Deploy comum:** cerca de 2 MB, se mudar o motor, a API e a web.
- **Primeiro deploy:** cerca de 640 MB. É menos que a soma da tabela, porque as imagens dividem o sistema de base, que desce uma vez só.
- **Dependência nova** (`package-lock.json` ou `uv.lock`): baixa de novo as camadas de dependências daquela parte. Na API são cerca de 80 MB na imagem api e 305 MB na preparar; na web, 105 MB; no motor, 40 MB.
- **Migração nova:** refaz a geração do cliente do banco, cerca de 25 MB na preparar, e pode refazer 9 MB na api.

O GitHub apaga o cache parado há 7 dias. No deploy seguinte a uma pausa dessas, as dependências são montadas de novo e o servidor pode baixar quase tudo outra vez. É normal.

## 5. Espaço em disco

Cada versão baixada fica no servidor. Para ver: `docker image ls 'ghcr.io/joaomondardo/*'`. Guarde a atual e a anterior e apague as outras pelo nome, por exemplo `docker image rm ghcr.io/joaomondardo/uppia-web:<SHA antigo>`.

Não use `docker image prune -a`: ele apaga também a `preparar`, que o `gerar-link.sh` usa, e as imagens do plano B.

## 6. Plano B: enviar do PC

Se o GitHub estiver fora do ar ou a montagem falhar:

1. **No PC:**

   ```bash
   implantacao/enviar-codigo.sh root@IP
   implantacao/enviar-imagens.sh root@IP --construir
   ```

   O `--construir` é importante: sem ele, o script reaproveita a imagem antiga que já estiver no PC.
2. **No servidor**, no `.env`, volte aos valores antigos:

   ```
   REGISTRO=uppia
   PREFIXO_IMAGEM=
   VERSAO_IMAGEM=local
   ```
3. **No servidor:** `./implantar.sh --sem-build`.

## 7. Valores na hora de montar

Nenhuma imagem precisa de valor na hora de montar: os Dockerfiles não têm `ARG` e a web não usa `NEXT_PUBLIC_*`. Por isso a mesma imagem serve para qualquer servidor, e nenhum segredo entra nela; tudo vem do `.env` ao subir.

A web grava ao montar o destino interno de `/api` (`127.0.0.1:3101`), que só serve para desenvolvimento. Em produção, o proxy (Caddy) manda `/api` direto para a API.
