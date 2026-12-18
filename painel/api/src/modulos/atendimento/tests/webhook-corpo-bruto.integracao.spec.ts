import { randomUUID } from 'node:crypto';
import { guardaEmMemoria } from './guarda-fake';
import type { AddressInfo } from 'node:net';
import { type INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompartilhadoModule } from '../../../compartilhado/compartilhado.module';
import { AMBIENTE, carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { configurarCorpo, configurarExpress } from '../../../compartilhado/http/configurar-express';
import { middlewareRequestId } from '../../../compartilhado/http/request-id.middleware';
import { AgentesApi } from '../../agentes/application/api/agentes.api';
import { EmpresasApi } from '../../empresas/application/api/empresas.api';
import { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import { CanaisApi, type RequisicaoBruta } from '../../canais/application/api/canais.api';
import { FilaApi } from '../../fila/application/api/fila.api';
import { AtendimentoApiService } from '../application/api/atendimento-api.service';
import { AtendimentoApi } from '../application/api/atendimento.api';
import { CONFIG_WEBHOOK } from '../application/ports/config-webhook.port';
import { GuardaConversaEncerrada } from '../application/services/guarda-conversa-encerrada';
import { TetoWebhookEmpresa } from '../application/services/teto-webhook-empresa';
import { ReceberWebhookUseCase } from '../application/use-cases/receber-webhook.use-case';
import { WebhookController } from '../presentation/controllers/webhook.controller';

const tenantId = randomUUID();
const webhookId = randomUUID();
const agenteId = randomUUID();
const recebidas: RequisicaoBruta[] = [];
// Empresa e agente à parte para o teste do teto por empresa (o contador de `tenantId` já foi usado pelos outros testes).
const tenantTeto = randomUUID();
const webhookTeto = randomUUID();
const agenteTeto = randomUUID();
const configTeto: { valor: unknown } = { valor: 100_000 };

const canal = {
  entrada: {
    // O canal recebe a requisição exatamente como o adaptador real receberia (é aqui que o HMAC seria conferido).
    validar: (req: RequisicaoBruta) => {
      recebidas.push(req);
      return { valido: true };
    },
    normalizar: () => ({ canalRef: null, conversaId: 'c1', contato: { id: 'x', nome: 'Ana' }, mensagem: { id: 'm1', texto: 'oi', tipo: 'texto' as const }, recebidoEm: new Date() }),
  },
};

@Module({
  imports: [CompartilhadoModule],
  controllers: [WebhookController],
  providers: [
    ReceberWebhookUseCase,
    AtendimentoApiService,
    // O canal `simulado` só existe na demonstração (SEC-07): este teste liga o modo, independente do .env.
    { provide: AMBIENTE, useValue: { ...carregarAmbiente(), MODO_DEMONSTRACAO: true } },
    { provide: AtendimentoApi, useExisting: AtendimentoApiService },
    TetoWebhookEmpresa,
    { provide: GuardaConversaEncerrada, useValue: guardaEmMemoria().guarda },
    // Teto por empresa lido do "setting" simulado: alto por padrão para não interferir nos outros testes.
    { provide: CONFIG_WEBHOOK, useValue: { tetoPorMinutoEmpresa: async () => configTeto.valor } },
    { provide: EmpresasApi, useValue: { obterTenant: async (_c: unknown, id: string) => ({ id, nome: 'X', ativo: true, acessoHabilitado: true }) } },
    {
      provide: AgentesApi,
      useValue: {
        obterAgentePorWebhook: async (_c: unknown, id: string) =>
          id === webhookId
            ? { agenteId, tenantId, status: 'PUBLICADO', versaoPublicadaId: randomUUID(), canalTipo: 'simulado' }
            : id === webhookTeto
              ? { agenteId: agenteTeto, tenantId: tenantTeto, status: 'PUBLICADO', versaoPublicadaId: randomUUID(), canalTipo: 'simulado' }
              : null,
      },
    },
    { provide: CanaisApi, useValue: { obter: () => canal, obterCredenciais: async () => ({ tenantId, uppchannelToken: null, uppchannelApiUrl: 'x' }) } },
    { provide: FilaApi, useValue: { enfileirar: async () => ({ id: 'j1', duplicado: false }) } },
    { provide: AuditoriaApi, useValue: { registrar: async () => undefined } },
  ],
})
class ModuloTeste {}

let app: INestApplication;
let base: string;

beforeAll(async () => {
  const nest = await NestFactory.create<NestExpressApplication>(ModuloTeste, { logger: false });
  configurarExpress(nest, 1);
  nest.use(middlewareRequestId);
  nest.use(cookieParser());
  configurarCorpo(nest);
  await nest.listen(0, '127.0.0.1');
  app = nest;
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
});

afterAll(async () => {
  await app?.close();
});

describe('webhook: corpo bruto para a assinatura', () => {
  it('o canal recebe os bytes exatos enviados (espaços, ordem das chaves e acentos intactos), além do JSON analisado', async () => {
    recebidas.length = 0;
    const bruto = '{ "mensagem":  {"id":"m1" ,"texto":"olá  mundo"},\n "z":1,"a":2 }';
    const r = await fetch(`${base}/webhooks/agent/${webhookId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: bruto });
    expect(r.status).toBe(202);
    expect(recebidas).toHaveLength(1);
    const req = recebidas[0] as RequisicaoBruta;
    expect(Buffer.isBuffer(req.corpoBruto)).toBe(true);
    expect((req.corpoBruto as Buffer).toString('utf8')).toBe(bruto);
    expect(Buffer.compare(req.corpoBruto as Buffer, Buffer.from(bruto, 'utf8'))).toBe(0);
    expect(req.corpo).toMatchObject({ z: 1, a: 2 });
  });

  it('o limite de corpo continua valendo no webhook (413 sem detalhe) e JSON malformado dá 400', async () => {
    recebidas.length = 0;
    const grande = await fetch(`${base}/webhooks/agent/${webhookId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 'a'.repeat(1_100_000) }) });
    expect(grande.status).toBe(413);
    expect(((await grande.json()) as { codigo: string }).codigo).toBe('CORPO_MUITO_GRANDE');
    const ruim = await fetch(`${base}/webhooks/agent/${webhookId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nao é json' });
    expect(ruim.status).toBe(400);
    expect(recebidas).toHaveLength(0);
  });
});

describe('webhook: limite de taxa por IP e webhook (SEC-05)', () => {
  it('um webhook que estoura o balde recebe 429 sem derrubar outro webhook do mesmo IP', async () => {
    const enviar = (id: string) => fetch(`${base}/webhooks/agent/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    let status = 0;
    for (let i = 0; i < 305 && status !== 429; i++) status = (await enviar(webhookId)).status;
    expect(status).toBe(429);
    // Mesmo IP, outro webhook (inexistente: 401): balde próprio, não 429.
    expect((await enviar(randomUUID())).status).toBe(401);
    // E o primeiro continua limitado.
    expect((await enviar(webhookId)).status).toBe(429);
  }, 30_000);
});

describe('webhook: teto por empresa (HTTP)', () => {
  it('estourado, responde 429 com Retry-After e o mesmo corpo genérico do limitador de taxa; a recusa não enfileira nem vaza dados da empresa', async () => {
    configTeto.valor = 3;
    app.get(TetoWebhookEmpresa).invalidarCache();
    try {
      const enviar = () => fetch(`${base}/webhooks/agent/${webhookTeto}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      for (let i = 0; i < 3; i++) expect((await enviar()).status).toBe(202);
      const r = await enviar();
      expect(r.status).toBe(429);
      const espera = Number(r.headers.get('retry-after'));
      expect(Number.isInteger(espera) && espera >= 1 && espera <= 60).toBe(true);
      // Corpo exato do 429 comum (`MUITAS_REQUISICOES`): nada sobre a empresa, o limite ou a espera.
      expect(await r.json()).toEqual({ codigo: 'MUITAS_REQUISICOES', mensagem: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.' });
    } finally {
      configTeto.valor = 100_000;
      app.get(TetoWebhookEmpresa).invalidarCache();
    }
  });
});

describe('webhook: canal simulado só na demonstração (SEC-07)', () => {
  it('sem MODO_DEMONSTRACAO um agente com canal simulado responde 401 (igual a webhook inexistente)', async () => {
    const fila = { enfileirar: async () => ({ id: 'j1', duplicado: false }) };
    const uc = new ReceberWebhookUseCase(
      { obterAgentePorWebhook: async () => ({ agenteId, tenantId, status: 'PUBLICADO', versaoPublicadaId: randomUUID(), canalTipo: 'simulado' }) } as never,
      {} as never,
      { obter: () => canal } as never,
      fila as never,
      { registrar: async () => undefined } as never,
      { ...carregarAmbiente(), MODO_DEMONSTRACAO: false },
      new TetoWebhookEmpresa({ tetoPorMinutoEmpresa: async () => null }),
      guardaEmMemoria().guarda,
    );
    const r = await uc.executar({ paraTenant: () => ({}) } as never, webhookId, { headers: {}, corpo: {}, corpoBruto: null });
    expect(r).toMatchObject({ aceito: false, motivo: 'WEBHOOK_INVALIDO' });
  });
});
