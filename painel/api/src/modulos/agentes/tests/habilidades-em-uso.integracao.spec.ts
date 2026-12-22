import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { HabilidadesEmUsoPrismaRepository } from '../infrastructure/repositories/habilidades-em-uso.prisma-repository';

/** Quais empresas têm ao menos um agente não arquivado com a habilidade ligada, no rascunho ou na versão publicada. */
const CHAVE = `teste_leitura_${randomUUID().slice(0, 8)}`;
const [noRascunho, naVersao, arquivado, outra] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()] as const;
const todas = [noRascunho, naVersao, arquivado, outra];
let dono: pg.Client;
let prisma: PrismaService;

async function agente(tenantId: string, rascunho: string[], opcoes: { publicada?: string[]; arquivado?: boolean } = {}) {
  const id = randomUUID();
  const { rows } = await dono.query('SELECT id FROM agent_profiles LIMIT 1');
  await dono.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, arquivado_em, atualizado_em) VALUES ($1, $2, $3, 'A', $4, 'h', $5, $6, now())`,
    [id, tenantId, rows[0].id, JSON.stringify({ habilidades: { ativas: rascunho } }), randomUUID(), opcoes.arquivado ? new Date() : null],
  );
  if (!opcoes.publicada) return;
  const versao = randomUUID();
  await dono.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES ($1, $2, $3, 1, $4, '', '{}', 'h', '', $5, 'T')`,
    [versao, id, tenantId, JSON.stringify({ habilidades: { ativas: opcoes.publicada } }), randomUUID()],
  );
  await dono.query('UPDATE agents SET versao_publicada_id = $1 WHERE id = $2', [versao, id]);
}

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const id of todas) await dono.query('INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $2, now())', [id, `teste-hab-${id.slice(0, 8)}`]);
  await agente(noRascunho, ['consultar_base', CHAVE]);
  await agente(noRascunho, [CHAVE]);
  await agente(naVersao, [], { publicada: [CHAVE] });
  await agente(arquivado, [CHAVE], { arquivado: true });
  await agente(outra, ['consultar_base', `${CHAVE}_x`]);
  prisma = new PrismaService(carregarAmbiente());
  await prisma.$connect();
});
afterAll(async () => {
  // Versão é imutável por gatilho: a limpeza (só das empresas criadas aqui) usa o recurso dos outros specs.
  await dono.query('BEGIN');
  await dono.query('SET LOCAL session_replication_role = replica');
  for (const t of ['agent_versions', 'agents']) await dono.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [todas]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [todas]);
  await dono.query('COMMIT');
  await prisma?.$disconnect();
  await dono?.end();
});

it('empresas com a habilidade ligada, uma vez cada; arquivado e chave parecida não contam', async () => {
  const r = await new HabilidadesEmUsoPrismaRepository(prisma).empresasCom(ContextoAcesso.sistema('teste'), CHAVE);
  expect([...r].sort()).toEqual([noRascunho, naVersao].sort());
});
