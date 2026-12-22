// Lista de atendimentos (GET /chat/v2/session) com respostas simuladas. Nada sai da máquina.
import { describe, expect, it, vi } from 'vitest';
import { CanalUppchannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';
import { CanalSimulado } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';

const cred = { tenantId: 't1', uppchannelToken: 'segredo-do-token', uppchannelApiUrl: 'https://api.exemplo.test' };
const sessao = (o: Record<string, unknown> = {}) => ({
  id: 's1', status: 'COMPLETED', type: 'INDIVIDUAL', origin: 'Contato', departmentId: 'd1', userId: null, channelId: 'c1', botId: 'b1',
  createdAt: '2026-12-10T12:00:00.1Z', startAt: '2026-12-10T12:00:00.123456Z', endAt: '2026-12-10T12:10:00Z', firstResponseAt: null, lastInteractionDate: '2026-12-10T12:09:00Z',
  unreadCount: 2, contactId: 'contato-secreto', contactDetails: { name: 'Fulano', phoneNumber: '+5548999991234' }, previewUrl: 'https://x/secreto', lastMessageText: 'texto secreto', ...o,
});
function canalCom(responder: (url: URL) => Response) {
  const fetchFalso = vi.fn(async (u: unknown, _init?: RequestInit) => responder(new URL(String(u))));
  return { canal: new CanalUppchannel(new ClienteUppchannel(async () => undefined, fetchFalso as unknown as typeof fetch)), fetchFalso };
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

describe('atendimentos do Uppchannel', () => {
  it('usa a v2, só GET, página de 100, com os nomes de filtro confirmados na sondagem', async () => {
    const { canal, fetchFalso } = canalCom(() => json({ items: [], hasMorePages: false }));
    await canal.atendimentos.listar(cred, { status: 'PENDING', criadoDe: new Date('2026-12-01T03:00:00Z'), criadoAte: new Date('2026-12-08T03:00:00Z') }, 3);
    const [url, init] = fetchFalso.mock.calls[0]!;
    const u = new URL(String(url));
    expect(init?.method).toBe('GET');
    expect(u.pathname).toBe('/chat/v2/session');
    expect(Object.fromEntries(u.searchParams)).toEqual({ PageSize: '100', PageNumber: '3', Status: 'PENDING', 'CreatedAt.After': '2026-12-01T03:00:00.000Z', 'CreatedAt.Before': '2026-12-08T03:00:00.000Z' });
  });
  it('lê só o que vira número, com datas de 1 a 6 dígitos de fração; contato, prévia e texto nunca saem do adaptador', async () => {
    const { canal } = canalCom(() => json({ items: [sessao()], hasMorePages: true }));
    const r = await canal.atendimentos.listar(cred, {}, 1);
    expect(r).toEqual({
      sucesso: true, temMais: true,
      itens: [{
        id: 's1', status: 'COMPLETED', tipo: 'INDIVIDUAL', origem: 'Contato', equipeId: 'd1', atendenteId: null, canalId: 'c1', comRobo: true,
        criadoEm: new Date('2026-12-10T12:00:00.100Z'), inicioEm: new Date('2026-12-10T12:00:00.123Z'), fimEm: new Date('2026-12-10T12:10:00Z'), primeiraRespostaEm: null,
        ultimaInteracaoEm: new Date('2026-12-10T12:09:00Z'), naoLidas: 2,
      }],
    });
    expect(JSON.stringify(r)).not.toMatch(/secret|Fulano|99999/);
  });
  it.each([
    ['status', { status: 'PENDING' }, sessao()],
    ['criado depois de', { criadoDe: new Date('2026-12-11T00:00:00Z') }, sessao()],
    ['criado antes de', { criadoAte: new Date('2026-12-10T00:00:00Z') }, sessao()],
  ])('item fora do filtro pedido (%s): o filtro foi ignorado, a página não vale', async (_n, filtro, item) => {
    const { canal } = canalCom(() => json({ items: [item], hasMorePages: false }));
    expect(await canal.atendimentos.listar(cred, filtro, 1)).toEqual({ sucesso: false, motivo: 'filtro_ignorado', tokenInvalido: false });
  });
  it.each([
    [500, 'http_500', false],
    [429, 'http_429', false],
    [401, 'http_401', true],
    [403, 'http_403', true],
  ])('HTTP %i vira o motivo %s', async (status, motivo, tokenInvalido) => {
    const { canal } = canalCom(() => json({ key: 'FORM_ERROR' }, status));
    expect(await canal.atendimentos.listar(cred, {}, 1)).toEqual({ sucesso: false, motivo, tokenInvalido });
  });
  it('tempo esgotado, queda de rede e formato inesperado têm motivo próprio; sem token nada é chamado', async () => {
    const lancar = (nome: string) => canalCom(() => { throw Object.assign(new Error('x'), { name: nome }); }).canal;
    expect(await lancar('TimeoutError').atendimentos.listar(cred, {}, 1)).toMatchObject({ motivo: 'tempo_esgotado' });
    expect(await lancar('TypeError').atendimentos.listar(cred, {}, 1)).toMatchObject({ motivo: 'sem_conexao' });
    for (const corpo of [{ outro: 1 }, { items: [{ id: 's' }] }, { items: [sessao({ createdAt: 'ontem' })] }]) {
      expect(await canalCom(() => json(corpo)).canal.atendimentos.listar(cred, {}, 1)).toMatchObject({ sucesso: false, motivo: 'formato_inesperado' });
    }
    const { canal, fetchFalso } = canalCom(() => json({ items: [] }));
    expect(await canal.atendimentos.listar({ ...cred, uppchannelToken: null }, {}, 1)).toMatchObject({ sucesso: false, motivo: 'sem_token' });
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe('nomes de atendentes e canais', () => {
  it('o atendente é ligado pelo userId, como na sessão; canal sem nome aparece assim, sem o número', async () => {
    const { canal, fetchFalso } = canalCom((u) => json(u.pathname.endsWith('/agent') ? [{ id: 'interno', userId: 'u1', name: 'Ana' }, { userId: 'u2' }] : [{ id: 'c1', identity: { displayName: 'Vendas' }, number: '5548999991234' }, { id: 'c2', number: '5548999991234' }]));
    expect(await canal.atendimentos.nomes(cred, 'atendentes')).toEqual({ sucesso: true, itens: [{ id: 'u1', nome: 'Ana' }] });
    expect(await canal.atendimentos.nomes(cred, 'canais')).toEqual({ sucesso: true, itens: [{ id: 'c1', nome: 'Vendas' }, { id: 'c2', nome: 'canal sem nome' }] });
    expect(fetchFalso.mock.calls.map((c) => new URL(String(c[0])).pathname)).toEqual(['/core/v1/agent', '/chat/v1/channel']);
  });
  it('falha ou formato inesperado: sem nomes', async () => {
    for (const r of [() => json({}, 500), () => json({ outro: 1 })]) expect(await canalCom(r).canal.atendimentos.nomes(cred, 'canais')).toEqual({ sucesso: false, itens: [] });
  });
});

describe('atendimentos do canal simulado (demonstração)', () => {
  const agora = new Date('2026-12-21T17:00:00Z');
  const canal = new CanalSimulado(new RegistroCanalSimulado());
  const todos = async (filtro: { status?: string; criadoDe?: Date; criadoAte?: Date }) => {
    const itens = [];
    for (let p = 1; ; p++) {
      const r = await canal.atendimentos.listar({ ...cred, uppchannelToken: null }, filtro, p, agora);
      if (!r.sucesso) throw new Error(r.motivo);
      expect(r.itens.length).toBeLessThanOrEqual(100);
      itens.push(...r.itens);
      if (!r.temMais) return itens;
    }
  };
  it('é estável, em ordem de criação, respeita os filtros e tem abertos e concluídos', async () => {
    const criados = await todos({ criadoDe: new Date('2026-12-01T03:00:00Z'), criadoAte: new Date('2026-12-15T03:00:00Z') });
    expect(criados.length).toBeGreaterThan(100);
    expect(criados.map((i) => i.criadoEm.getTime())).toEqual(criados.map((i) => i.criadoEm.getTime()).sort((a, b) => a - b));
    expect(criados).toEqual(await todos({ criadoDe: new Date('2026-12-01T03:00:00Z'), criadoAte: new Date('2026-12-15T03:00:00Z') }));
    const pendentes = await todos({ status: 'PENDING' });
    expect(pendentes.length).toBeGreaterThan(0);
    expect(pendentes.every((i) => i.status === 'PENDING' && i.fimEm === null && i.criadoEm <= agora)).toBe(true);
  });
});
