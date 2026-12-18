# Motor de execução

Serviço Python que executa os agentes do Personalizador (contrato com o painel em `contrato/README.md`). Recebe uma
mensagem e o snapshot a usar, roda o loop modelo → ferramenta → modelo com a memória da conversa e
devolve resposta, ações, fontes e consumo. O contrato com o painel está em `../contrato/README.md`.

## Como rodar

Requer `uv` e o Postgres do projeto no ar (`docker compose up -d` na raiz).

```bash
cd motor
uv sync                  # instala o Python 3.12 e as dependências travadas em uv.lock
uv run python -m motor   # sobe em 127.0.0.1:MOTOR_PORTA
uv run pytest -q         # testes (modo demonstração, sem chave de API e sem rede externa)
```

Os testes exigem o `.env` da raiz do repositório (`DATABASE_URL_DONO`, `MOTOR_DATABASE_URL` e
`CHAVE_CREDENCIAIS`) e o Postgres do projeto no ar, com as migrações aplicadas. Eles inserem dados
com identificadores únicos usando o usuário dono e apagam tudo no final.

**Windows com o Controle Inteligente de Aplicativos ligado:** o lançador da venv (`.venv\Scripts\python.exe`) é bloqueado e
`uv run` falha ("Uma política de Controle de Aplicativo bloqueou este arquivo"). Sem desligar o controle, rode o Python que o
`uv` instalou com o site-packages da venv:

```bash
cd motor
uv sync --frozen
PY="$APPDATA/uv/python/cpython-3.12-windows-x86_64-none/python.exe"
PYTHONPATH="$PWD/.venv/Lib/site-packages" PYTHONDONTWRITEBYTECODE=1 "$PY" -m pytest -q -p no:cacheprovider
PYTHONPATH="$PWD/.venv/Lib/site-packages" "$PY" -m motor
```

Teste ponta a ponta com a API (`painel/api/src/modulos/acoes/tests/motor-e2e.spec.ts`): `E2E_MOTOR=1 npx vitest run
src/modulos/acoes/tests/motor-e2e.spec.ts` em `painel/api`, com as portas 3115 e 8100 livres. Ele sobe o motor com `uv run`; na
mesma situação do Windows, informe `E2E_MOTOR_PYTHON` (o Python do uv) e `E2E_MOTOR_PYTHONPATH` (o site-packages da venv).

Rotas, só na rede interna: `POST /v1/executar` (exige `Authorization: Bearer <MOTOR_TOKEN_SERVICO>`) e
`GET /saude`.

## Variáveis de ambiente

O motor lê o `.env` da raiz do repositório; o que já estiver no ambiente tem prioridade.

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `MOTOR_TOKEN_SERVICO` | sim | Token que o painel envia em `Authorization` |
| `MOTOR_DATABASE_URL` | sim | Conexão do papel `motor_app` (leitura e esquema `motor`) |
| `CHAVE_CREDENCIAIS` | sim | Chave AES-256 (32 bytes em base64) que decifra a credencial do provedor |
| `GATEWAY_URL` | sim | Gateway de ações do painel (`POST /internal/acoes`) |
| `GATEWAY_TOKEN_SERVICO` | sim | Token enviado ao gateway |
| `MOTOR_MODO` | não | `producao` (padrão) ou `demonstracao` |
| `MOTOR_MEMORIA` | não | `postgres` ou `memoria`. Padrão: `postgres` em produção, `memoria` na demonstração |
| `MOTOR_PORTA` | não | Porta em 127.0.0.1 (padrão 8100) |

Sem uma variável obrigatória o processo não sobe e o erro cita o nome dela. Não há valor padrão para
segredo. A chave da API do modelo nunca vem do ambiente: fica cifrada em `providers`.

## Modos

- **Produção (`MOTOR_MODO=producao`)**: modelo real do provedor do snapshot (OpenAI). Provedor sem
  chave, inativo ou inexistente devolve `erro_provedor` sem chamar o modelo. A memória fica no
  Postgres (`PostgresSaver`, esquema `motor`); `MOTOR_MEMORIA=memoria` é recusado.
- **Demonstração (`MOTOR_MODO=demonstracao`)**: só para desenvolvimento e testes. Um modelo simulado
  chama `consultar_base` uma vez e responde com o trecho encontrado, ou diz que não tem a informação.
  Ele não pede nenhuma ação (transferir, concluir, CRM). A resposta vem com `demonstracao=true`,
  prefixo `[Demonstração] ` e tokens zerados. O provedor não é consultado.

O modo de cada chamada (`producao` ou `teste`, no corpo) define o snapshot lido e a memória usada:
`prod:{tenant}:{agente}:sessao:{conversa}` (por sessão, padrão), `prod:{tenant}:{agente}:contato:{contato_id}` (agente por contato,
pelo `memoria.modo` do manifesto e o `contato_id` da entrada) ou `teste:{tenant}:{conversa}` (teste é sempre por sessão).

Retenção: `motor.threads_atividade` (criada na subida) guarda o último uso de cada thread, e a cada 1 h (só em `MOTOR_MODO=producao`)
a limpeza apaga os threads sem mensagem há mais de 30 dias (contato) ou 24 h (sessão e teste). Prazos em
`motor/domain/retencao.py`; detalhes no contrato, seção 5.

## Limites por mensagem

10 chamadas ao modelo (`ModelCallLimitMiddleware`, mais `recursion_limit`), teto de tokens do agente
quando definido e tempo total `tempo_limite_s`. Atingir um limite devolve `status = "falha"` com
`limite_iteracoes`, `teto_tokens` ou `tempo_esgotado`, sempre com HTTP 200. O modelo recebe só as 35
mensagens mais recentes; a memória salva não é cortada. O motor nunca repete uma execução sozinho.

Ações pelo gateway: uma ação só começa com pelo menos 3 s de prazo e entra em `acoes` antes da
chamada, como não confirmada (`sucesso = false`); a resposta do gateway atualiza o registro. Assim,
uma falha por tempo com a ação em voo ainda informa o painel. Transferir (por `transferir_para_equipe` ou
`transferir_para_atendente`, que no gateway são a ação `transferir_atendimento`) e concluir são pedidas no máximo uma vez
por execução.

## Estrutura

```
motor/domain/          regras puras: tipos, erros, limites, janela de 35 mensagens, embedding demo
motor/application/     caso de uso "executar agente", ferramentas, escolha do modelo e portas
motor/infrastructure/  repositórios psycopg (todo o SQL), gateway, checkpointer, modelos, cripto, logs
motor/presentation/    FastAPI: rotas, token de serviço, validação
motor/composicao.py    liga as implementações às portas
tests/                 pytest com Postgres real e gateway falso
```

## Logs

Uma linha JSON por execução em stdout: `request_id`, tenant, agente, snapshot, modo, duração, chamadas
ao modelo, tokens, status, código de falha e motivo. Texto de mensagens, prompt, chaves, dados do
contato e cabeçalhos nunca são registrados. O log de acesso do uvicorn fica desligado.
