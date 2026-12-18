import { registrarValidadorDeTeste } from '../../../compartilhado/tests/sessao-teste';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { type INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompartilhadoModule } from '../../../compartilhado/compartilhado.module';
import { configurarExpress } from '../../../compartilhado/http/configurar-express';
import { middlewareRequestId } from '../../../compartilhado/http/request-id.middleware';
import { ExecucaoApi, type SaudeMotor } from '../application/api/execucao.api';
import { MotorSaudeController } from '../presentation/controllers/motor-saude.controller';

let saude: SaudeMotor = { disponivel: true, modo: 'demonstracao', detalhe: 'O motor está respondendo.' };

@Module({
  imports: [CompartilhadoModule],
  controllers: [MotorSaudeController],
  providers: [{ provide: ExecucaoApi, useValue: { saudeMotor: async () => saude, executar: async () => { throw new Error('não usado'); } } }],
})
class ModuloTeste {}

let app: INestApplication;
let base: string;
let jwt: JwtService;
const cookie = (tipo: 'UPP' | 'CLIENTE') => `upp_sessao=${jwt.sign({ sub: randomUUID(), tid: randomUUID(), tipo, nome: 'Teste', ims: Date.now() }, { algorithm: 'HS256', expiresIn: 300 })}`;

beforeAll(async () => {
  const nest = await NestFactory.create<NestExpressApplication>(ModuloTeste, { logger: false });
  registrarValidadorDeTeste(nest);
  configurarExpress(nest, 1);
  nest.use(middlewareRequestId);
  nest.use(cookieParser());
  await nest.listen(0, '127.0.0.1');
  app = nest;
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
  jwt = nest.get(JwtService);
});

afterAll(async () => {
  await app?.close();
});

describe('GET /motor/saude', () => {
  it('só MASTER e UPP; devolve { disponivel, modo, detalhe }', async () => {
    expect((await fetch(`${base}/motor/saude`)).status).toBe(401);
    expect((await fetch(`${base}/motor/saude`, { headers: { cookie: cookie('CLIENTE') } })).status).toBe(403);
    const r = await fetch(`${base}/motor/saude`, { headers: { cookie: cookie('UPP') } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ disponivel: true, modo: 'demonstracao', detalhe: 'O motor está respondendo.' });
  });

  it('motor fora do ar volta 200 com disponivel = false (a tela mostra o aviso)', async () => {
    saude = { disponivel: false, modo: null, detalhe: 'O motor está fora do ar.' };
    const r = await fetch(`${base}/motor/saude`, { headers: { cookie: cookie('UPP') } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ disponivel: false, modo: null, detalhe: 'O motor está fora do ar.' });
  });
});
