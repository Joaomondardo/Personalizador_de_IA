import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { INestApplication } from '@nestjs/common';
import { DiscoveryService, NestFactory, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SESSAO_BASICA, CHAVE_SOMENTE_CLIENTE } from '../http/decorators';
import { configurarCorpo, configurarExpress } from '../http/configurar-express';
import { middlewareRequestId } from '../http/request-id.middleware';
import { carregarAmbiente } from '../infrastructure/ambiente';
import { PrismaService } from '../infrastructure/prisma.service';

/**
 * ADR sessao-administrativa-e-papel-master: I4, I13 e I14. A descoberta de rotas vem do `DiscoveryService`, sem lista fixa:
 * uma rota nova da Upp nasce coberta. Cookie restrito (`UPP_SEM_ACESSO`) = conta Upp SEM assinatura, `sub = tid`.
 */
interface RotaDescoberta {
  rotulo: string;
  metodo: string;
  caminho: string;
  publico: boolean;
  sessaoBasica: boolean;
  somenteCliente: boolean;
  papeis: string[] | undefined;
}

const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
const juntar = (...partes: Array<string | undefined>) => '/' + partes.flatMap((p) => (p ?? '').split('/')).filter(Boolean).join('/');

let app: NestExpressApplication;
let base: string;
let rotas: RotaDescoberta[];
let cookieRestrito: string;
process.env.WORKER_ATIVO = 'false'; // antes da primeira leitura: `carregarAmbiente` guarda o primeiro resultado
const origem = new URL(carregarAmbiente().WEB_URL).origin;

beforeAll(async () => {
  app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configurarExpress(app, 1);
  app.use(middlewareRequestId);
  app.use(cookieParser());
  configurarCorpo(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;

  const descoberta = app.get(DiscoveryService);
  const refletor = app.get(Reflector);
  rotas = [];
  for (const { instance, metatype } of descoberta.getControllers()) {
    if (!instance || !metatype) continue;
    const prefixoBruto = Reflect.getMetadata(PATH_METADATA, metatype) as string | string[] | undefined;
    const prefixo = Array.isArray(prefixoBruto) ? prefixoBruto[0] : prefixoBruto;
    const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
    for (const nome of Object.getOwnPropertyNames(proto)) {
      const handler = proto[nome];
      if (nome === 'constructor' || typeof handler !== 'function') continue;
      const metodo = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
      if (metodo === undefined) continue;
      const caminhoBruto = Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined;
      const caminho = juntar(prefixo, Array.isArray(caminhoBruto) ? caminhoBruto[0] : caminhoBruto);
      const alvos = [handler as (...a: unknown[]) => unknown, metatype];
      rotas.push({
        rotulo: `${METODOS[metodo] ?? metodo} ${caminho}`,
        metodo: METODOS[metodo] ?? 'GET',
        caminho,
        publico: refletor.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos) === true,
        sessaoBasica: refletor.getAllAndOverride<boolean>(CHAVE_SESSAO_BASICA, alvos) === true,
        somenteCliente: refletor.getAllAndOverride<boolean>(CHAVE_SOMENTE_CLIENTE, alvos) === true,
        papeis: refletor.getAllAndOverride<string[] | undefined>(CHAVE_PAPEIS, alvos),
      });
    }
  }

  const upp = await app.get(PrismaService).comContexto(ContextoAcesso.sistema('teste-i4'), (tx) => tx.tenant.findFirstOrThrow({ where: { master: true }, select: { id: true } }));
  const token = app.get(JwtService).sign({ sub: upp.id, tid: upp.id, tipo: 'UPP', nome: 'Conta Upp', ass: false, ims: Date.now() }, { algorithm: 'HS256', expiresIn: 300 });
  cookieRestrito = `upp_sessao=${token}`;
}, 120_000);

afterAll(async () => {
  await (app as INestApplication | undefined)?.close();
});

/**
 * SEC-B9: lista FIXA das rotas `@Publico` (fora `/internal/*`, protegidas pelo GuardaServico). O I4 abaixo exclui as públicas; sem esta lista,
 * uma rota marcada `@Publico` por engano sumiria da varredura. Rota nova `@Publico` faz o teste falhar até alguém revisar e atualizar a lista.
 */
const ROTAS_PUBLICAS_CONHECIDAS = ['GET /saude', 'POST /auth/entrar', 'POST /auth/logout', 'POST /webhooks/agent/:webhookId'];

describe('I13: varredura de metadados das rotas (DiscoveryService)', () => {
  it('SEC-B9: as rotas @Publico são exatamente as da lista fixa', () => {
    const publicas = rotas.filter((r) => r.publico && !r.caminho.startsWith('/internal/')).map((r) => r.rotulo);
    expect([...publicas].sort()).toEqual([...ROTAS_PUBLICAS_CONHECIDAS].sort());
  });

  it('só @Publico e GET /auth/sessao (@SessaoBasica) aceitam a sessão restrita; @SessaoBasica só em GET /auth/sessao', () => {
    expect(rotas.length).toBeGreaterThan(60);
    const basicas = rotas.filter((r) => r.sessaoBasica).map((r) => r.rotulo);
    expect(basicas).toEqual(['GET /auth/sessao']);
  });

  it('todo @Papeis com UPP inclui MASTER', () => {
    const ruins = rotas.filter((r) => r.papeis?.includes('UPP') && !r.papeis.includes('MASTER')).map((r) => r.rotulo);
    expect(ruins).toEqual([]);
  });

  it('/upp-admins* têm @Papeis("MASTER") e não têm @SomenteCliente', () => {
    const admins = rotas.filter((r) => r.caminho === '/upp-admins' || r.caminho.startsWith('/upp-admins/'));
    expect(admins.map((r) => r.rotulo).sort()).toEqual(['GET /upp-admins', 'GET /upp-admins/history', 'POST /upp-admins', 'POST /upp-admins/revoke', 'POST /upp-admins/team', 'POST /upp-admins/team/revoke']);
    for (const r of admins) {
      expect(r.papeis, r.rotulo).toEqual(['MASTER']);
      expect(r.somenteCliente, r.rotulo).toBe(false);
      expect(r.publico, r.rotulo).toBe(false);
    }
  });
});

describe('I4 / I14: chamada HTTP real em TODA rota descoberta com o cookie restrito', () => {
  it('403 ACESSO_NEGADO em tudo, exceto @Publico e GET /auth/sessao', async () => {
    const naoPublicas = rotas.filter((r) => !r.publico && !r.caminho.startsWith('/internal/'));
    expect(naoPublicas.length).toBeGreaterThan(60);
    const falhas: string[] = [];
    for (const r of naoPublicas) {
      const url = `${base}${r.caminho.replace(/:[A-Za-z]+/g, () => randomUUID())}`;
      const ehMutacao = r.metodo !== 'GET';
      const resposta = await fetch(url, {
        method: r.metodo,
        headers: { cookie: cookieRestrito, ...(ehMutacao ? { origin: origem, 'content-type': 'application/json' } : {}) },
        ...(ehMutacao ? { body: '{}' } : {}),
      });
      if (r.sessaoBasica) {
        if (resposta.status !== 200) falhas.push(`${r.rotulo} deveria aceitar a sessão restrita (${resposta.status})`);
        const corpo = (await resposta.json()) as { papel?: string; assinada?: boolean; pessoa?: unknown };
        if (corpo.papel !== 'UPP_SEM_ACESSO' || corpo.assinada !== false) falhas.push(`${r.rotulo} devolveu ${JSON.stringify(corpo)}`);
        continue;
      }
      const corpo = (await resposta.json().catch(() => ({}))) as { codigo?: string };
      if (resposta.status !== 403 || corpo.codigo !== 'ACESSO_NEGADO') falhas.push(`${r.rotulo} -> ${resposta.status} ${corpo.codigo ?? ''}`);
      // SSE: a resposta de erro fecha a conexão; nada a drenar.
    }
    expect(falhas, falhas.join('\n')).toEqual([]);
  }, 120_000);
});
