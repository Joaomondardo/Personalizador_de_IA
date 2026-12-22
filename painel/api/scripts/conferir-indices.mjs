// Confere os índices que existem só em SQL (o esquema do Prisma não os descreve). Veja docs/migracoes.md.
// 1) Sem banco: nenhuma migração depois da 0001 pode ter DROP INDEX de um deles (a não ser com a marca "-- indice-protegido: ok" na mesma linha).
// 2) Com banco (DATABASE_URL_DONO): cada índice existe e tem a definição esperada.
// Uso: npm run banco:conferir   (falha com código 1 se algo estiver errado; --sem-banco pula a parte 2)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const aqui = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(aqui, '..', '..', '..', '.env'), quiet: true });

// Grupo A: o Prisma enxerga a falta deles no esquema e GERA "DROP INDEX" numa migração automática.
export const INDICES_QUE_O_PRISMA_APAGARIA = [
  ['action_logs_criado_em_idx', "CREATE INDEX action_logs_criado_em_idx ON public.action_logs USING btree (criado_em)"],
  ['audit_logs_criado_em_idx', "CREATE INDEX audit_logs_criado_em_idx ON public.audit_logs USING btree (criado_em)"],
  ['failed_messages_lista_idx', "CREATE INDEX failed_messages_lista_idx ON public.failed_messages USING btree (tenant_id, criado_em DESC, id DESC)"],
  ['knowledge_chunks_embedding_idx', "CREATE INDEX knowledge_chunks_embedding_idx ON public.knowledge_chunks USING hnsw (embedding vector_cosine_ops)"],
  ['test_messages_criado_em_idx', "CREATE INDEX test_messages_criado_em_idx ON public.test_messages USING btree (criado_em)"],
  ['token_audits_criado_em_idx', "CREATE INDEX token_audits_criado_em_idx ON public.token_audits USING btree (criado_em)"],
  ['vision_usages_criado_em_idx', "CREATE INDEX vision_usages_criado_em_idx ON public.vision_usages USING btree (criado_em)"],
];

// Grupo B: índices parciais (com WHERE). O Prisma os ignora, mas eles guardam regras de negócio (ex.: uma única conta Upp).
export const INDICES_PARCIAIS = [
  ['action_logs_idempotencia', "CREATE UNIQUE INDEX action_logs_idempotencia ON public.action_logs USING btree (tenant_id, snapshot_id, conversa_id, acao, request_id) WHERE (acao = ANY (ARRAY['transferir_atendimento'::text, 'concluir_atendimento'::text, 'atualizar_contato'::text, 'criar_card_crm'::text, 'alterar_card_crm'::text, 'anotar_card'::text, 'marcar_resultado_card'::text]))"],
  ['agents_canal_unico', "CREATE UNIQUE INDEX agents_canal_unico ON public.agents USING btree (tenant_id, canal_tipo, canal_ref) WHERE ((arquivado_em IS NULL) AND (canal_ref IS NOT NULL))"],
  ['checagens_conflito_agente_assinatura_key', "CREATE UNIQUE INDEX checagens_conflito_agente_assinatura_key ON public.checagens_conflito USING btree (agent_id, assinatura) WHERE (situacao <> 'NAO_RODOU'::\"SituacaoChecagem\")"],
  ['conversation_trace_summaries_falhas_idx', "CREATE INDEX conversation_trace_summaries_falhas_idx ON public.conversation_trace_summaries USING btree (tenant_id, agent_id, ultima_em DESC, conversa_id DESC, canal_tipo DESC) WHERE (falhas > 0)"],
  ['failed_messages_expira_idx', "CREATE INDEX failed_messages_expira_idx ON public.failed_messages USING btree (expira_em) WHERE (payload_cifrado IS NOT NULL)"],
  ['jobs_agente_fila_idx', "CREATE INDEX jobs_agente_fila_idx ON public.jobs USING btree (tenant_id, agente_id) WHERE ((agente_id IS NOT NULL) AND (status = ANY (ARRAY['PENDENTE'::\"StatusJob\", 'EXECUTANDO'::\"StatusJob\"])))"],
  ['tenants_um_master', "CREATE UNIQUE INDEX tenants_um_master ON public.tenants USING btree (master) WHERE master"],
];

const TODOS = [...INDICES_QUE_O_PRISMA_APAGARIA, ...INDICES_PARCIAIS];
const problemas = [];

// ---------- 1) Migrações ----------
const pastaMigracoes = join(aqui, '..', 'prisma', 'migrations');
const pastas = readdirSync(pastaMigracoes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== '0001_inicial').map((d) => d.name).sort();
for (const pasta of pastas) {
  const linhas = readFileSync(join(pastaMigracoes, pasta, 'migration.sql'), 'utf8').split(/\r?\n/);
  linhas.forEach((linha, i) => {
    if (!/DROP\s+INDEX/i.test(linha) || /--\s*indice-protegido:\s*ok/i.test(linha)) return;
    for (const [nome] of TODOS) {
      if (new RegExp(`(^|[^A-Za-z0-9_])${nome}([^A-Za-z0-9_]|$)`).test(linha)) problemas.push(`${pasta}/migration.sql:${i + 1} apaga o índice protegido ${nome}`);
    }
  });
}
console.log(`Migrações conferidas (depois da 0001): ${pastas.length}.`);

// ---------- 2) Banco ----------
if (!process.argv.includes('--sem-banco')) {
  const url = process.env.DATABASE_URL_DONO;
  if (!url) {
    problemas.push('DATABASE_URL_DONO ausente: não deu para conferir o banco (use --sem-banco para conferir só as migrações).');
  } else {
    const cliente = new pg.Client({ connectionString: url });
    await cliente.connect();
    try {
      const { rows } = await cliente.query(`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'`);
      const noBanco = new Map(rows.map((r) => [r.indexname, r.indexdef]));
      for (const [nome, definicao] of TODOS) {
        if (!noBanco.has(nome)) problemas.push(`índice ausente no banco: ${nome}`);
        else if (noBanco.get(nome) !== definicao) problemas.push(`índice ${nome} com definição diferente da esperada:\n    banco:    ${noBanco.get(nome)}\n    esperado: ${definicao}`);
      }
      console.log(`Índices conferidos no banco: ${TODOS.length}.`);
    } finally {
      await cliente.end();
    }
  }
}

if (problemas.length) {
  console.error('FALHOU:\n  ' + problemas.join('\n  '));
  console.error('Se a mudança é intencional, atualize a lista neste arquivo e em docs/migracoes.md no mesmo commit.');
  process.exit(1);
}
console.log('Índices protegidos: tudo certo.');
