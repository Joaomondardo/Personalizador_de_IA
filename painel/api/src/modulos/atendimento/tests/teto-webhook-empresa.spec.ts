import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { CACHE_TETO_MS, TetoWebhookEmpresa } from '../application/services/teto-webhook-empresa';
import { ReceberWebhookUseCase } from '../application/use-cases/receber-webhook.use-case';
import { normalizarTetoEmpresa, TetoPorEmpresa } from '../domain/services/teto-por-empresa';
import { guardaEmMemoria } from './guarda-fake';

Logger.overrideLogger(false);

const UUID_A1 = '11111111-1111-4111-8111-111111111111';
const UUID_A2 = '22222222-2222-4222-8222-222222222222';
const UUID_B1 = '33333333-3333-4333-8333-333333333333';
const TENANT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TENANT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const agentesPorWebhook: Record<string, { agenteId: string; tenantId: string }> = {
  [UUID_A1]: { agenteId: 'ag-a1', tenantId: TENANT_A },
  [UUID_A2]: { agenteId: 'ag-a2', tenantId: TENANT_A },
  [UUID_B1]: { agenteId: 'ag-b1', tenantId: TENANT_B },
};

function montar(opcoes: { configurado?: () => unknown; validar?: () => { valido: boolean; motivo?: string }; normalizar?: () => unknown } = {}) {
  let contador = 0;
  const config = { tetoPorMinutoEmpresa: vi.fn(async () => (opcoes.configurado ? opcoes.configurado() : null)) };
  const teto = new TetoWebhookEmpresa(config);
  const fila = { enfileirar: vi.fn(async () => ({ id: `job-${++contador}`, duplicado: false })) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const agentes = {
    obterAgentePorWebhook: vi.fn(async (_c: unknown, id: string) => {
      const a = agentesPorWebhook[id];
      return a ? { ...a, status: 'PUBLICADO', versaoPublicadaId: 'v1', canalTipo: 'uppchannel' } : null;
    }),
  };
  const empresas = { obterTenant: vi.fn(async (_c: unknown, id: string) => ({ id, nome: 'X', ativo: true, acessoHabilitado: true })) };
  const canal = {
    entrada: {
      validar: opcoes.validar ?? (() => ({ valido: true })),
      normalizar:
        opcoes.normalizar ??
        (() => ({ canalRef: null, conversaId: 'c1', contato: { id: 'x', nome: 'Ana' }, mensagem: { id: `m-${++contador}`, texto: 'oi', tipo: 'texto' }, recebidoEm: new Date() })),
    },
  };
  const ctxSistema = { paraTenant: (t: string) => ({ tenantId: t }) } as unknown as ContextoAcesso;
  const uc = new ReceberWebhookUseCase(agentes as never, empresas as never, { obter: () => canal } as never, fila as never, auditoria as never, { MODO_DEMONSTRACAO: false, UPPCHANNEL_API_URL: 'https://x' } as never, teto, guardaEmMemoria().guarda);
  const enviar = (webhook: string) => uc.executar(ctxSistema, webhook, { headers: {}, corpo: {}, corpoBruto: null });
  return { uc, enviar, fila, auditoria, config, teto, agentes };
}

describe('TetoPorEmpresa (janela fixa de 60 s)', () => {
  it('aceita até o limite, recusa o resto com a espera exata e volta a aceitar na janela seguinte', () => {
    const t = new TetoPorEmpresa();
    const inicio = 1_000_000;
    for (let i = 0; i < 300; i++) expect(t.consumir('e', 300, inicio + i).permitido).toBe(true);
    const r = t.consumir('e', 300, inicio + 20_000);
    expect(r).toEqual({ permitido: false, aguardarSegundos: 40 });
    // Recusa não consome: continua recusando até a janela virar.
    expect(t.consumir('e', 300, inicio + 59_999).permitido).toBe(false);
    expect(t.consumir('e', 300, inicio + 59_999).aguardarSegundos).toBe(1);
    expect(t.consumir('e', 300, inicio + 60_000).permitido).toBe(true);
  });

  it('empresas diferentes não interferem; limpa janelas vencidas quando o mapa cresce', () => {
    const t = new TetoPorEmpresa();
    expect(t.consumir('a', 1, 0).permitido).toBe(true);
    expect(t.consumir('a', 1, 1).permitido).toBe(false);
    expect(t.consumir('b', 1, 1).permitido).toBe(true);
    for (let i = 0; i < 2500; i++) t.consumir(`e${i}`, 1, 10);
    const janelas = (t as unknown as { janelas: Map<string, unknown> }).janelas;
    expect(janelas.size).toBeGreaterThan(2000);
    t.consumir('novo', 1, 1_000_000);
    // As janelas vencidas saem: o estado não cresce sem fim.
    expect(janelas.size).toBe(1);
  });

  it('normaliza o valor do setting: inválido, zero, negativo, fracionário ou ausente cai em 300', () => {
    expect(normalizarTetoEmpresa(50)).toBe(50);
    expect(normalizarTetoEmpresa('120')).toBe(120);
    for (const ruim of [null, undefined, 0, -5, 1.5, 'abc', '', NaN, {}, [], true, 10_000_000]) expect(normalizarTetoEmpresa(ruim), String(ruim)).toBe(300);
  });
});

describe('teto de 300 mensagens por minuto por empresa no webhook', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('aceita 300 e recusa a 301ª com TETO_EMPRESA e espera; a recusa não enfileira', async () => {
    const m = montar();
    for (let i = 0; i < 300; i++) expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect(m.fila.enfileirar).toHaveBeenCalledTimes(300);
    vi.setSystemTime(new Date('2026-12-13T12:00:10Z'));
    const r = await m.enviar(UUID_A1);
    expect(r).toEqual({ aceito: false, motivo: 'TETO_EMPRESA', aguardarSegundos: 50 });
    expect(m.fila.enfileirar).toHaveBeenCalledTimes(300);
  });

  it('soma todos os agentes da mesma empresa; outra empresa não é afetada', async () => {
    const m = montar({ configurado: () => 4 });
    await m.enviar(UUID_A1);
    await m.enviar(UUID_A2);
    await m.enviar(UUID_A1);
    await m.enviar(UUID_A2);
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
    expect((await m.enviar(UUID_A2)).motivo).toBe('TETO_EMPRESA');
    expect(await m.enviar(UUID_B1)).toMatchObject({ aceito: true });
    expect(m.fila.enfileirar).toHaveBeenCalledTimes(5);
  });

  it('a janela vira e a empresa volta a ser aceita', async () => {
    const m = montar({ configurado: () => 2 });
    await m.enviar(UUID_A1);
    await m.enviar(UUID_A1);
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
    vi.setSystemTime(new Date('2026-12-13T12:01:00Z'));
    expect(await m.enviar(UUID_A1)).toMatchObject({ aceito: true });
  });

  it('webhook inexistente, formato inválido e payload inválido não consomem o teto', async () => {
    let invalido = true;
    const m = montar({
      configurado: () => 2,
      validar: () => (invalido ? { valido: false, motivo: 'PAYLOAD_INVALIDO' } : { valido: true }),
    });
    for (let i = 0; i < 20; i++) {
      expect(await m.enviar('99999999-9999-4999-8999-999999999999')).toEqual({ aceito: false, motivo: 'WEBHOOK_INVALIDO' });
      expect(await m.enviar(UUID_A1)).toMatchObject({ aceito: false, motivo: 'PAYLOAD_INVALIDO' });
    }
    invalido = false;
    expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
  });

  it('o setting muda o valor depois do cache curto (e o cache evita ler o banco a cada chamada)', async () => {
    let valor: unknown = 1;
    const m = montar({ configurado: () => valor });
    expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
    // Dentro do cache o valor antigo continua valendo e o banco não é lido de novo.
    valor = 5;
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
    expect(m.config.tetoPorMinutoEmpresa).toHaveBeenCalledTimes(1);
    // Passado o cache (ainda na mesma janela de 60 s) o novo teto vale: 1 já contada de 5.
    vi.setSystemTime(new Date(Date.now() + CACHE_TETO_MS + 1));
    for (let i = 0; i < 4; i++) expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect((await m.enviar(UUID_A1)).motivo).toBe('TETO_EMPRESA');
    expect(m.config.tetoPorMinutoEmpresa).toHaveBeenCalledTimes(2);
  });

  it('valor inválido no setting vale 300', async () => {
    const m = montar({ configurado: () => 'lixo' });
    for (let i = 0; i < 300; i++) expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect(await m.enviar(UUID_A1)).toMatchObject({ aceito: false, motivo: 'TETO_EMPRESA' });
  });

  it('falha ao ler o setting não derruba o webhook e vale o padrão (300)', async () => {
    const m = montar();
    m.config.tetoPorMinutoEmpresa.mockRejectedValue(new Error('banco fora'));
    expect((await m.enviar(UUID_A1)).aceito).toBe(true);
    expect(await m.teto.consumir({} as ContextoAcesso, TENANT_A)).toMatchObject({ permitido: true, limite: 300 });
  });

  it('audita webhook.teto_empresa uma vez por empresa por minuto, sem corpo, texto nem IP', async () => {
    const m = montar({ configurado: () => 1 });
    await m.enviar(UUID_A1);
    for (let i = 0; i < 10; i++) await m.enviar(UUID_A2);
    const chamadas = () => (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).filter(([, e]) => e.tipo === 'webhook.teto_empresa');
    expect(chamadas()).toHaveLength(1);
    expect(Object.keys(chamadas()[0]![1].mudancas).sort()).toEqual(['agenteId', 'aguardarSegundos', 'canalTipo', 'limite']);
    expect(chamadas()[0]![1].mudancas.limite).toBe(1);
    // Outra empresa tem a sua própria linha.
    await m.enviar(UUID_B1);
    await m.enviar(UUID_B1);
    expect(chamadas()).toHaveLength(2);
    // Um minuto depois, uma nova linha para a empresa A.
    vi.setSystemTime(new Date('2026-12-13T12:01:00Z'));
    await m.enviar(UUID_A1);
    await m.enviar(UUID_A1);
    expect(chamadas()).toHaveLength(3);
  });
});
