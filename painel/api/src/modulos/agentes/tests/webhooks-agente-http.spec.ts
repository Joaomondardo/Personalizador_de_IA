import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import { CHAVE_PAPEIS, CHAVE_SOMENTE_CLIENTE } from '../../../compartilhado/http/decorators';
import { AgentesController } from '../presentation/controllers/agentes.controller';
import { gerarWebhookSchema, revogarWebhookQuerySchema, WebhooksAgenteController } from '../presentation/controllers/webhooks-agente.controller';
const cabecalhos = (metodo: (...args: never[]) => unknown): Array<{ name: string; value: string }> => Reflect.getMetadata('__headers__', metodo) ?? [];

describe('webhooks de agente: HTTP', () => {
  it('o caminho é a credencial: listar e gerar respondem com Cache-Control: no-store', () => {
    const p = WebhooksAgenteController.prototype;
    expect(cabecalhos(p.listar)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
    expect(cabecalhos(p.gerar)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
  });

  it('só MASTER: o controller inteiro exige o papel e a fila do webhook responde com no-store', () => {
    expect(Reflect.getMetadata(CHAVE_PAPEIS, WebhooksAgenteController)).toEqual(['MASTER']);
    expect(cabecalhos(WebhooksAgenteController.prototype.filaDoWebhook)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
  });

  it('cancelarFila: boolean no corpo de gerar; "true" ou "false" na query de revogar; o resto é recusado', () => {
    expect(gerarWebhookSchema.safeParse({ cancelarFila: true }).success).toBe(true);
    expect(gerarWebhookSchema.safeParse({ cancelarFila: 'sim' }).success).toBe(false);
    expect(revogarWebhookQuerySchema.safeParse({}).success).toBe(true);
    expect(revogarWebhookQuerySchema.safeParse({ cancelarFila: 'true' }).success).toBe(true);
    expect(revogarWebhookQuerySchema.safeParse({ cancelarFila: '1' }).success).toBe(false);
    expect(revogarWebhookQuerySchema.safeParse({ outro: 'x' }).success).toBe(false);
  });

  it('o corpo de gerar só aceita canalTipo; `rotacionar` (descontinuado) dá erro de validação', () => {
    expect(gerarWebhookSchema.safeParse({}).success).toBe(true);
    expect(gerarWebhookSchema.safeParse({ canalTipo: CANAL_UPPCHANNEL_GRAVADO }).success).toBe(true);
    expect(gerarWebhookSchema.safeParse({ rotacionar: 'segredo' }).success).toBe(false);
    expect(gerarWebhookSchema.safeParse({ rotacionar: 'ambos', canalTipo: CANAL_UPPCHANNEL_GRAVADO }).success).toBe(false);
  });

  it('GET /agents/:id/webhook (cliente): só CLIENTE_GESTOR, rota de cliente (a Upp usa a rota dela) e no-store', () => {
    const m = AgentesController.prototype.webhookDoAgente;
    expect(Reflect.getMetadata(CHAVE_PAPEIS, m)).toEqual(['CLIENTE_GESTOR']);
    expect(Reflect.getMetadata(CHAVE_SOMENTE_CLIENTE, AgentesController)).toBe(true);
    expect(cabecalhos(m)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
    expect(Reflect.getMetadata('path', m)).toBe(':id/webhook');
  });

  it('POST e GET fila do gestor: só CLIENTE_GESTOR, no-store, limite de frequência e sem rota de DELETE na rota de cliente', () => {
    const p = AgentesController.prototype;
    for (const m of [p.gerarWebhook, p.filaDoWebhook]) {
      expect(Reflect.getMetadata(CHAVE_PAPEIS, m)).toEqual(['CLIENTE_GESTOR']);
      expect(cabecalhos(m)).toContainEqual({ name: 'Cache-Control', value: 'no-store' });
    }
    expect(Reflect.getMetadata('path', p.gerarWebhook)).toBe(':id/webhook');
    expect(Reflect.getMetadata('path', p.filaDoWebhook)).toBe(':id/webhook/fila');
    expect(Reflect.getMetadata('THROTTLER:LIMITpadrao', p.gerarWebhook)).toBe(20);
    expect(Object.getOwnPropertyNames(p).filter((n) => /revog|desativ/i.test(n))).toEqual([]);
  });
});
