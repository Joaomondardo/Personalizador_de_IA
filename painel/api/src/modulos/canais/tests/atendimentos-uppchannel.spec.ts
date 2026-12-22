import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { ConsultaAtendimentos } from '../application/api/atendimentos-canal.api';
import { LeitorAtendimentosUppchannel } from '../infrastructure/adapters/uppchannel/atendimentos-uppchannel.adapter';
import { LeitorAtendimentosSimulado } from '../infrastructure/adapters/simulado/atendimentos-simulados.adapter';
import { ClienteUppchannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';

const cred = { tenantId: randomUUID(), uppchannelToken: 'tok-secreto', uppchannelApiUrl: 'https://uppchannel.exemplo.test' };
const sessao = (x: Record<string, unknown> = {}) => ({
  id: 's1', status: 'COMPLETED', createdAt: '2026-12-20T10:00:00.1Z', startAt: '2026-12-20T10:01:00Z', endAt: '2026-12-20T10:11:00.123456Z',
  firstResponseAt: null, lastInteractionDate: '2026-12-20T10:10:00.12Z', updatedAt: '2026-12-20T10:11:00.123Z', departmentId: 'e1', userId: null, botId: 'b1',
  channelId: 'c1', origin: 'Contato', type: 'INDIVIDUAL', unreadCount: 2, timeWait: '00:10:00',
  contactId: 'contato-1', contactDetails: { name: 'Fulano', phonenumber: '+55|48999990000' }, previewUrl: 'https://x.test/conversa', lastMessageText: 'texto da conversa', title: 'Fulano', ...x,
});
const envelope = (items: unknown[], x: Record<string, unknown> = {}) => ({ items, totalItems: items.length, totalPages: 1, pageNumber: 1, pageSize: 100, hasMorePages: false, ...x });
const ler = async (resposta: () => Promise<Response>, consulta: ConsultaAtendimentos = { pagina: 1 }) => {
  const fetchFn = vi.fn(resposta);
  const r = await new LeitorAtendimentosUppchannel(cred, new ClienteUppchannel(async () => undefined, fetchFn as unknown as typeof fetch, 50)).listar(consulta);
  return { r, fetchFn, url: () => new URL((fetchFn.mock.calls as unknown as [string][])[0]![0]) };
};
const json = (corpo: unknown, status = 200) => async () => new Response(JSON.stringify(corpo), { status });

describe('lista de atendimentos do Uppchannel', () => {
  it('pede a rota v2 com página de 100 e só os filtros confirmados', async () => {
    const { url, fetchFn } = await ler(json(envelope([])), { pagina: 3, status: 'PENDING', criadoDepois: new Date('2026-12-15T03:00:00Z'), criadoAntes: new Date('2026-12-16T03:00:00Z') });
    expect(url().pathname).toBe('/chat/v2/session');
    expect(Object.fromEntries(url().searchParams)).toEqual({ PageNumber: '3', PageSize: '100', Status: 'PENDING', 'CreatedAt.After': '2026-12-15T03:00:00.000Z', 'CreatedAt.Before': '2026-12-16T03:00:00.000Z' });
    expect((fetchFn.mock.calls as unknown as [string, RequestInit][])[0]![1].method).toBe('GET');
  });

  it('lê datas com fração de 1 a 6 dígitos e devolve só os campos dos números, sem contato nem texto', async () => {
    const { r } = await ler(json(envelope([sessao()], { hasMorePages: true })));
    expect(r).toEqual({
      ok: true, temMais: true,
      itens: [{
        id: 's1', status: 'COMPLETED', criadoEm: new Date('2026-12-20T10:00:00.100Z'), iniciadoEm: new Date('2026-12-20T10:01:00Z'), terminadoEm: new Date('2026-12-20T10:11:00.123Z'),
        primeiraRespostaEm: null, ultimaInteracaoEm: new Date('2026-12-20T10:10:00.120Z'), atualizadoEm: new Date('2026-12-20T10:11:00.123Z'),
        equipeId: 'e1', atendenteId: '', canalId: 'c1', temRobo: true, origem: 'Contato', tipo: 'INDIVIDUAL', naoLidas: 2,
      }],
    });
  });

  it('filtro ignorado em silêncio: item fora do pedido faz a leitura falhar', async () => {
    expect((await ler(json(envelope([sessao({ status: 'COMPLETED' })])), { pagina: 1, status: 'PENDING' })).r).toEqual({ ok: false, motivo: 'filtro_ignorado' });
    expect((await ler(json(envelope([sessao()])), { pagina: 1, criadoDepois: new Date('2026-12-21T00:00:00Z') })).r).toEqual({ ok: false, motivo: 'filtro_ignorado' });
    expect((await ler(json(envelope([sessao()])), { pagina: 1, criadoAntes: new Date('2026-12-19T00:00:00Z') })).r).toEqual({ ok: false, motivo: 'filtro_ignorado' });
    expect((await ler(json(envelope([sessao()], { pageNumber: 1 })), { pagina: 2 })).r).toEqual({ ok: false, motivo: 'filtro_ignorado' });
  });

  it.each([
    ['500 FORM_ERROR', json({ key: 'FORM_ERROR' }, 500), 'http_500'],
    ['401', json({}, 401), 'token_invalido'],
    ['403', json({}, 403), 'token_invalido'],
    ['429', json({}, 429), 'http_429'],
    ['sem items', json({ data: [] }), 'formato_inesperado'],
    ['data sem fuso', json(envelope([sessao({ createdAt: '2026-12-20T10:00:00' })])), 'formato_inesperado'],
    ['sem dizer se há mais páginas', json({ items: [] }), 'formato_inesperado'],
    ['rede', async () => { throw new Error('queda'); }, 'sem_resposta'],
    ['tempo', async () => { throw new DOMException('x', 'TimeoutError'); }, 'tempo_esgotado'],
  ])('%s vira motivo curto, sem token nem corpo', async (_n, resposta, motivo) => {
    expect((await ler(resposta as () => Promise<Response>)).r).toEqual({ ok: false, motivo });
  });
});

describe('atendimentos fictícios da demonstração', () => {
  const agora = new Date('2026-12-22T15:00:00Z');
  it('mesma empresa e mesmo instante, mesmos atendimentos; respeita filtro, ordem e página', async () => {
    const leitor = () => new LeitorAtendimentosSimulado(cred.tenantId, () => agora);
    const depois = new Date('2026-12-10T03:00:00Z');
    const a = await leitor().listar({ pagina: 1, criadoDepois: depois });
    expect(a).toEqual(await leitor().listar({ pagina: 1, criadoDepois: depois }));
    if (!a.ok) throw new Error('falhou');
    expect(a.itens.length).toBeGreaterThan(10);
    expect(a.itens.every((i, n) => i.criadoEm >= depois && i.criadoEm <= agora && (n === 0 || i.criadoEm >= a.itens[n - 1]!.criadoEm))).toBe(true);
    const p = await leitor().listar({ pagina: 1, status: 'PENDING' });
    expect(p.ok && p.itens.length > 0 && p.itens.every((i) => i.status === 'PENDING' && i.terminadoEm === null)).toBe(true);
    const todas = await leitor().listar({ pagina: 1 });
    expect(todas).toMatchObject({ ok: true, temMais: true });
    expect(todas.ok && todas.itens.length).toBe(100);
  });
});
