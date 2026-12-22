# Migrações do banco: regras do time

Vale para todo mundo que cria migração neste repositório.

## 1. Numeração

- As migrações são numeradas em sequência: `0001_inicial`, `0002_...`, `0003_...`.
- **Antes de criar uma migração, atualize a `main`.** O número da sua é o próximo livre na `main` atualizada.
- **Se duas colidirem, quem entrar por último renumera** a sua pasta e confere que ela ainda aplica em cima da outra.
- Uma migração que já entrou na `main` não é editada. Correção é migração nova.
- **A exceção abaixo ACABOU em 18/12/2026:** a v2 entrou em produção com a `0001_inicial` de 794fc5c. Desde então a `0001_inicial` e toda migração já aplicada ficam **congeladas**; mudança de esquema só em migração nova (a primeira foi a `0002_catalogo_e_cards_da_base`). O teste `painel/api/src/compartilhado/tests/migracoes-congeladas.spec.ts` guarda o resumo (sha256) de cada migração e falha se uma delas mudar; a migração nova entra na lista dele no mesmo commit. Texto antigo, só como histórico:
- ~~Exceção enquanto a v2 não está em produção:~~ a v2 começa do zero e nenhum banco de produção aplicou a `0001_inicial`. Até a primeira implantação, mudança de esquema decidida para "desde o início" vai direto na `0001_inicial` (foi assim com o valor do canal, `agents.canal_tipo` = `'uppchannel'`, em 18/12/2026). Quem já tinha o banco local recria: `docker compose down -v`, `npm run banco:subir` e `npm run banco:preparar`. Toda edição na `0001_inicial` roda `npm run banco:conferir` e é avisada ao time. Depois da primeira implantação a exceção acaba.

## 2. Toda migração gerada pelo Prisma precisa de revisão à mão

O `schema.prisma` não descreve tudo o que existe no banco. Papéis, regras de isolamento por empresa (RLS), gatilhos, funções e parte dos índices existem só em SQL, na `0001_inicial`.

Por isso, **uma migração gerada automaticamente (`prisma migrate dev`, `prisma migrate diff`) tenta apagar 7 índices** e ainda mexe em uma chave estrangeira e em dois valores padrão que não mudaram. Antes de commitar:

1. Abra o `migration.sql` gerado.
2. Apague toda linha `DROP INDEX` de índice da lista abaixo.
3. Apague também, se aparecerem sem você ter pedido:
   - `DROP CONSTRAINT "providers_tenant_id_fkey"` e o `ADD CONSTRAINT` que vem em seguida;
   - `ALTER COLUMN "sessoes_validas_desde" SET DEFAULT` em `tenants`;
   - `ALTER COLUMN "tokens_entrada_cache" SET DEFAULT` em `token_audits`.
4. Tabela nova precisa, escritos à mão: `ENABLE ROW LEVEL SECURITY`, as políticas para `painel_app` e os `GRANT`. O Prisma não gera nada disso. Use uma tabela parecida da `0001_inicial` como modelo.
5. Rode `npm run banco:conferir`.

### Índices que o Prisma apagaria (grupo A)

| Índice | Tabela | Definição |
|---|---|---|
| `action_logs_criado_em_idx` | `action_logs` | `btree (criado_em)` |
| `audit_logs_criado_em_idx` | `audit_logs` | `btree (criado_em)` |
| `failed_messages_lista_idx` | `failed_messages` | `btree (tenant_id, criado_em DESC, id DESC)` |
| `knowledge_chunks_embedding_idx` | `knowledge_chunks` | `hnsw (embedding vector_cosine_ops)`: é a busca na base de conhecimento |
| `test_messages_criado_em_idx` | `test_messages` | `btree (criado_em)` |
| `token_audits_criado_em_idx` | `token_audits` | `btree (criado_em)` |
| `vision_usages_criado_em_idx` | `vision_usages` | `btree (criado_em)` |

Os cinco de `criado_em` servem à limpeza automática de registros antigos.

### Índices parciais (grupo B)

O Prisma não enxerga índice com `WHERE`: não tenta apagar, mas também não recria. Eles guardam regras de negócio e também são conferidos.

| Índice | O que garante |
|---|---|
| `tenants_um_master` | Só existe uma conta Upp |
| `agents_canal_unico` | Um canal ligado a um único agente ativo por empresa |
| `action_logs_idempotencia` | A mesma ação não é registrada duas vezes para a mesma mensagem |
| `checagens_conflito_agente_assinatura_key` | Uma checagem de conflito que rodou por agente e assinatura (a que não rodou não conta) |
| `jobs_agente_fila_idx` | Consulta da fila por agente |
| `failed_messages_expira_idx` | Limpeza das mensagens com falha |
| `conversation_trace_summaries_falhas_idx` | Lista de conversas com falha |

## 3. A conferência automática

```
npm run banco:conferir
```

O script `painel/api/scripts/conferir-indices.mjs` falha (código de saída 1) se:

- alguma migração depois da `0001_inicial` tiver `DROP INDEX` de um dos 14 índices acima;
- algum deles não existir no banco, ou existir com definição diferente.

Para conferir só os arquivos, sem banco: `npm --prefix painel/api run banco:conferir -- --sem-banco`.

Se a mudança for de propósito (trocar ou tirar um índice), atualize no mesmo commit a lista do script e a deste documento. Para o script aceitar o `DROP INDEX`, termine a linha com `-- indice-protegido: ok`.

## 4. Conferir o que protege o banco, antes e depois

Para ver se uma migração mudou papéis, RLS, políticas, gatilhos, funções ou privilégios sem querer:

```
docker exec -i personalizador-v2-banco psql -U upp_dono -X -q -d personalizador < scripts/verificacao/retrato-do-banco.sql > antes.txt
# aplique a migração
docker exec -i personalizador-v2-banco psql -U upp_dono -X -q -d personalizador < scripts/verificacao/retrato-do-banco.sql > depois.txt
```

Compare os dois arquivos. Só deve aparecer o que a sua migração quis mudar.
