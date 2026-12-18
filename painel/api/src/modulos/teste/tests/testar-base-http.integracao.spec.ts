import { cookieMasterAssinado } from '../../../compartilhado/tests/sessao-teste';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { JwtService } from '@nestjs/jwt';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../app.module';
import { configurarCorpo, configurarExpress } from '../../../compartilhado/http/configurar-express';
import { CHAVE_PAPEIS, CHAVE_SOMENTE_CLIENTE } from '../../../compartilhado/http/decorators';
import { middlewareRequestId } from '../../../compartilhado/http/request-id.middleware';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { TesteBaseController } from '../presentation/controllers/teste-base.controller';

/**
 * Contrato HTTP do "Testar base" com o AppModule inteiro (guardas, filtro de erro, pipes). O motor NÃO é chamado: todos os casos recusam antes
 * dele (base sem itens prontos) ou nem chegam ao caso de uso. A conversa completa com o motor falso está em `testar-base.integracao.spec.ts`.
 */
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const baseVazia = randomUUID();
const baseDeB = randomUUID();
let masterId: string = randomUUID();
let masterCriado = false;
let dono: pg.Client;
let nest: NestExpressApplication;
let base: string;
let origem: string;
let cookieA: string;
let cookieUpp: string;

const token = (tid: string, tipo: 'UPP' | 'CLIENTE') =>
  tipo === 'UPP' ? cookieMasterAssinado(nest.get(JwtService), tid) : `upp_sessao=${nest.get(JwtService).sign({ sub: randomUUID(), tid, tipo, nome: 'Teste base http', ims: Date.now() }, { algorithm: 'HS256', expiresIn: 600 })}`;

async function chamar(metodo: string, caminho: string, cookie: string | null, corpo?: unknown) {
  const r = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { ...(cookie ? { cookie } : {}), origin: origem, ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const texto = await r.text();
  return { status: r.status, cache: r.headers.get('cache-control'), texto, json: (() => { try { return JSON.parse(texto) as Record<string, any>; } catch { return null; } })() };
}

beforeAll(async () => {
  process.env.WORKER_ATIVO = 'false';
  const ambiente = carregarAmbiente();
  origem = new URL(ambiente.WEB_URL).origin;
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  const master = await dono.query<{ id: string }>('SELECT id FROM tenants WHERE master LIMIT 1');
  if (master.rows[0]) masterId = master.rows[0].id;
  else {
    await dono.query(`INSERT INTO tenants (id, company, nome, master, ativo, acesso_habilitado, atualizado_em) VALUES ($1,$2,'Teste base master',true,true,true,now())`, [masterId, `teste-base-http-master-${sufixo}`]);
    masterCriado = true;
  }
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, ativo, acesso_habilitado, atualizado_em) VALUES ($1,$2,$3,true,true,now())`, [id, `teste-base-http-${n}-${sufixo}`, `Teste base http ${n}`]);
  }
  await dono.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, descricao, tipo, atualizado_em) VALUES ($1,$2,'Base vazia','', 'FAQ', now())`, [baseVazia, tenantA]);
  await dono.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, descricao, tipo, atualizado_em) VALUES ($1,$2,'Base da B','', 'FAQ', now())`, [baseDeB, tenantB]);

  nest = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configurarExpress(nest, ambiente.PROXIES_CONFIAVEIS);
  nest.use(middlewareRequestId);
  nest.use(cookieParser());
  configurarCorpo(nest);
  await nest.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
  cookieA = token(tenantA, 'CLIENTE');
  cookieUpp = token(masterId, 'UPP');
}, 120_000);

afterAll(async () => {
  try {
    if (dono) {
      const colunas = await dono.query<{ table_name: string }>(
        `SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tenant_id' AND table_name <> 'tenants'`,
      );
      await dono.query('BEGIN');
      await dono.query('SET LOCAL session_replication_role = replica');
      for (const { table_name } of colunas.rows) await dono.query(`DELETE FROM "${table_name}" WHERE tenant_id = ANY($1)`, [[tenantA, tenantB]]);
      await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
      // Os `acesso.negado` da conta Upp deste spec (o tenant master é o do banco, não é apagado).
      await dono.query(`DELETE FROM audit_logs WHERE tipo = 'acesso.negado' AND resumo LIKE 'Acesso negado a % /knowledge-bases/:id/test%' AND tenant_id = $1`, [masterId]);
      if (masterCriado) {
        for (const { table_name } of colunas.rows) await dono.query(`DELETE FROM "${table_name}" WHERE tenant_id = $1`, [masterId]);
        await dono.query('DELETE FROM tenants WHERE id = $1', [masterId]);
      }
      await dono.query('COMMIT');
    }
  } finally {
    await nest?.close();
    await dono?.end();
  }
}, 60_000);

describe('Testar base: contrato HTTP', () => {
  it('rotas só do gestor do cliente (metadados) e sem sessão = 401', async () => {
    expect(Reflect.getMetadata(CHAVE_SOMENTE_CLIENTE, TesteBaseController)).toBe(true);
    expect(Reflect.getMetadata(CHAVE_PAPEIS, TesteBaseController)).toEqual(['CLIENTE_GESTOR']);
    expect((await chamar('GET', `/knowledge-bases/${baseVazia}/test`, null)).status).toBe(401);
    expect((await chamar('POST', `/knowledge-bases/${baseVazia}/test/questions`, null, { pergunta: 'oi' })).status).toBe(401);
  });

  it('conta Upp: 403 nas duas rotas e evento acesso.negado auditado; nada de conteúdo', async () => {
    const get = await chamar('GET', `/knowledge-bases/${baseVazia}/test`, cookieUpp);
    const post = await chamar('POST', `/knowledge-bases/${baseVazia}/test/questions`, cookieUpp, { pergunta: 'oi' });
    expect(get).toMatchObject({ status: 403, json: { codigo: 'ACESSO_NEGADO' } });
    expect(post).toMatchObject({ status: 403, json: { codigo: 'ACESSO_NEGADO' } });
    await vi.waitFor(async () => {
      const r = await dono.query(`SELECT 1 FROM audit_logs WHERE tipo = 'acesso.negado' AND resumo LIKE 'Acesso negado a POST /knowledge-bases/:id/test/questions%' AND mudancas->>'motivo' = 'upp_em_rota_de_cliente' AND criado_em > now() - interval '1 minute'`);
      expect(r.rowCount).toBeGreaterThan(0);
    }, { timeout: 5000 });
  });

  it('GET: base sem revisão = 200 indisponível (SEM_ITENS_PRONTOS), com no-store e sem chamar IA', async () => {
    const r = await chamar('GET', `/knowledge-bases/${baseVazia}/test`, cookieA);
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.json).toMatchObject({ disponivel: false, motivo: 'SEM_ITENS_PRONTOS', arquivada: false, itens: { prontos: 0, processando: 0, comErro: 0 }, limiteDiario: 100 });
    expect(Object.keys(r.json!).sort()).toEqual(['arquivada', 'disponivel', 'itens', 'limiteDiario', 'motivo', 'provedor', 'restanteHoje']);
    expect(typeof r.json!.restanteHoje).toBe('number');
  });

  it('404: base de outra empresa, id inventado e id malformado, nas duas rotas', async () => {
    for (const id of [baseDeB, randomUUID(), 'nao-e-uuid']) {
      const get = await chamar('GET', `/knowledge-bases/${id}/test`, cookieA);
      expect(get.status, id).toBe(404);
      const post = await chamar('POST', `/knowledge-bases/${id}/test/questions`, cookieA, { pergunta: 'oi' });
      expect(post.status, id).toBe(404);
    }
  });

  it('POST: corpo inválido = 400 DADOS_INVALIDOS com campos (sem custo); sem itens prontos = 409 com a contagem', async () => {
    const url = `/knowledge-bases/${baseVazia}/test/questions`;
    for (const corpo of [{ pergunta: '' }, { pergunta: '   ' }, { pergunta: 'a'.repeat(501) }, {}, { pergunta: 'oi', extra: 1 }]) {
      const r = await chamar('POST', url, cookieA, corpo);
      expect(r.status, JSON.stringify(corpo).slice(0, 40)).toBe(400);
      expect(r.json).toMatchObject({ codigo: 'DADOS_INVALIDOS', campos: [expect.objectContaining({ campo: expect.any(String), mensagem: expect.any(String) })] });
    }
    const sem = await chamar('POST', url, cookieA, { pergunta: 'Qual o prazo?' });
    expect(sem.status).toBe(409);
    expect(sem.cache).toBe('no-store');
    expect(sem.json).toMatchObject({ codigo: 'BASE_SEM_ITENS_PRONTOS', detalhes: { itens: { prontos: 0, processando: 0, comErro: 0 } } });
    // Nada foi cobrado: nenhuma linha de consumo.
    expect((await dono.query('SELECT 1 FROM token_audits WHERE tenant_id = $1', [tenantA])).rowCount).toBe(0);
  });
});
