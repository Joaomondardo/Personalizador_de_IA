import { registrarValidadorDeTeste } from '../../../compartilhado/tests/sessao-teste';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompartilhadoModule } from '../../../compartilhado/compartilhado.module';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../compartilhado/domain/transacao';
import { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import { EVENTO_SESSAO_INVALIDADA } from '../../../compartilhado/domain/evento';
import { EVENTO_TENANT_ACESSO_ALTERADO } from '../../empresas/domain/eventos/tenant-acesso-alterado';
import { TempoRealModule } from '../tempo-real.module';

@Module({ imports: [CompartilhadoModule, TempoRealModule] })
class ModuloTeste {}

const A = randomUUID();
const B = randomUUID();
let app: INestApplication;
let base: string;
let transacao: Transacao;
let bus: EmissorEventos;
let jwt: JwtService;

beforeAll(async () => {
  const nest = await NestFactory.create(ModuloTeste, { logger: false });
  registrarValidadorDeTeste(nest);
  nest.use(cookieParser());
  await nest.listen(0, '127.0.0.1');
  app = nest;
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
  transacao = nest.get(Transacao);
  bus = nest.get(EmissorEventos);
  jwt = nest.get(JwtService);
});
afterAll(async () => app?.close());

/** Abre /eventos como cliente do tenant A e junta o texto recebido. */
async function abrir(opcoes: { usuarioId?: string; tenantId?: string; expiresIn?: number; ims?: number } = {}) {
  const token = jwt.sign(
    { sub: opcoes.usuarioId ?? randomUUID(), tid: opcoes.tenantId ?? A, tipo: 'CLIENTE', nome: 'T', ims: opcoes.ims ?? Date.now() },
    { algorithm: 'HS256', expiresIn: opcoes.expiresIn ?? 120 },
  );
  const ac = new AbortController();
  const r = await fetch(`${base}/eventos`, { headers: { cookie: `upp_sessao=${token}` }, signal: ac.signal });
  const rd = r.body!.getReader();
  let texto = '';
  let encerrada = false;
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await rd.read();
        if (done) {
          encerrada = true;
          return;
        }
        texto += Buffer.from(value).toString();
      }
    } catch {
      /* abortado */
    }
  })();
  return { recebido: () => texto, fechar: () => ac.abort(), encerrada: () => encerrada };
}
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('limite de conexões SSE por sessão (não por ator)', () => {
  /** Abre e devolve só o status; encerra logo (o limite conta conexões vivas, então segura as abertas). */
  async function abrirStatus(cookieToken: string, ac: AbortController): Promise<number> {
    const r = await fetch(`${base}/eventos`, { headers: { cookie: `upp_sessao=${cookieToken}` }, signal: ac.signal });
    if (r.status === 200) void r.body!.getReader().read().catch(() => undefined);
    else await r.body?.cancel();
    return r.status;
  }
  const token = (ator: string, ims: number) => jwt.sign({ sub: ator, tid: A, tipo: 'CLIENTE', nome: 'T', ims }, { algorithm: 'HS256', expiresIn: 120 });

  it('a 6ª conexão da MESMA sessão é recusada (429); outra sessão do mesmo ator (empresa sem pessoaId) tem as suas 5', async () => {
    const ator = randomUUID(); // conta sem pessoaId: todos os acessos da empresa têm o mesmo ator
    const ac = new AbortController();
    try {
      const sessao1 = token(ator, 1_000);
      for (let i = 0; i < 5; i++) expect(await abrirStatus(sessao1, ac)).toBe(200);
      expect(await abrirStatus(sessao1, ac)).toBe(429);
      const sessao2 = token(ator, 2_000); // outra entrada por link da mesma empresa
      for (let i = 0; i < 5; i++) expect(await abrirStatus(sessao2, ac)).toBe(200);
      expect(await abrirStatus(sessao2, ac)).toBe(429);
    } finally {
      ac.abort();
      await esperar(100);
    }
  });
});

describe('eventos pós-commit chegando por SSE', () => {
  it('entrega só após o commit, não entrega em rollback nem de outro tenant', async () => {
    const sse = await abrir();
    await esperar(100);
    const ctx = ContextoAcesso.sistema('teste-sse').paraTenant(A);

    let antesDoCommit = '';
    await transacao.executar(ctx, async (t) => {
      bus.emitir({ nome: 'item.status', tenantId: A, dados: { marca: 'commit' } }, t);
      await esperar(100);
      antesDoCommit = sse.recebido();
    });
    await esperar(150);
    expect(antesDoCommit).not.toContain('commit');
    expect(sse.recebido()).toContain('event: item.status');
    expect(sse.recebido()).toContain('"marca":"commit"');

    await expect(
      transacao.executar(ctx, async (t) => {
        bus.emitir({ nome: 'item.status', tenantId: A, dados: { marca: 'rollback' } }, t);
        throw new Error('falha');
      }),
    ).rejects.toThrow();
    bus.emitir({ nome: 'item.status', tenantId: B, dados: { marca: 'outro-tenant' } });
    bus.emitir({ nome: 'audit.qualquer', tenantId: A, dados: { marca: 'nao-publico' } });
    await esperar(200);
    const texto = sse.recebido();
    expect(texto).not.toContain('rollback');
    expect(texto).not.toContain('outro-tenant');
    expect(texto).not.toContain('nao-publico');
    sse.fechar();
  });

  it('SEC-04: fecha na expiração do cookie de sessão', async () => {
    const sse = await abrir({ expiresIn: 2 });
    await esperar(300);
    expect(sse.encerrada()).toBe(false);
    await esperar(2200);
    expect(sse.encerrada()).toBe(true);
  });

  it('SEC-04: sessao.invalidada fecha só as conexões do usuário afetado', async () => {
    const alvo = randomUUID();
    const dele1 = await abrir({ usuarioId: alvo });
    const dele2 = await abrir({ usuarioId: alvo });
    const outro = await abrir();
    await esperar(150);
    bus.emitir({ nome: EVENTO_SESSAO_INVALIDADA, tenantId: null, dados: { usuarioId: alvo } });
    await esperar(200);
    expect(dele1.encerrada()).toBe(true);
    expect(dele2.encerrada()).toBe(true);
    expect(outro.encerrada()).toBe(false);
    outro.fechar();
  });

  it('SEC-04: empresa que perde o acesso tem as conexões fechadas; liberar não fecha; outra empresa não é afetada', async () => {
    const daA = await abrir({ tenantId: A });
    const daB = await abrir({ tenantId: B });
    await esperar(150);
    bus.emitir({ nome: EVENTO_TENANT_ACESSO_ALTERADO, tenantId: A, dados: { acessoHabilitado: true } });
    await esperar(150);
    expect(daA.encerrada()).toBe(false);
    bus.emitir({ nome: EVENTO_TENANT_ACESSO_ALTERADO, tenantId: A, dados: { acessoHabilitado: false } });
    await esperar(200);
    expect(daA.encerrada()).toBe(true);
    expect(daB.encerrada()).toBe(false);
    daB.fechar();
  });
});
