import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { afterAll, describe, expect, it } from 'vitest';
import { carregarAmbiente } from '../infrastructure/ambiente';
import { criarLogsDeRequisicao } from '../http/log-requisicoes';

const dir = mkdtempSync(join(tmpdir(), 'uppia-logs-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('log de requisições', () => {
  it('o caminho do webhook de agente é a credencial: o log guarda o padrão da rota, nunca o webhookId', async () => {
    const app = express();
    const logs = criarLogsDeRequisicao({ ...carregarAmbiente(), LOG_DIR: dir });
    for (const l of logs) app.use(l);
    const router = express.Router();
    router.post('/agent/:webhookId', (_req, res) => void res.status(401).json({}));
    app.use('/webhooks', router);
    const servidor = app.listen(0, '127.0.0.1');
    await new Promise((ok) => servidor.once('listening', ok));
    const webhookId = randomUUID();
    try {
      const r = await fetch(`http://127.0.0.1:${(servidor.address() as AddressInfo).port}/webhooks/agent/${webhookId}?x=1`, { method: 'POST' });
      expect(r.status).toBe(401);
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
    await new Promise((ok) => setTimeout(ok, 300));
    const acesso = readFileSync(join(dir, 'acesso.log'), 'utf8');
    expect(acesso).toContain('/webhooks/agent/:webhookId');
    expect(acesso).not.toContain(webhookId);
    expect(readFileSync(join(dir, 'erro.log'), 'utf8')).not.toContain(webhookId);
  });
});
