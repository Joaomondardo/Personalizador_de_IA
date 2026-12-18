import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ConsultarTelefoneSessaoUseCase } from '../application/use-cases/consultar-telefone-sessao.use-case';
import type { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import type { Canal, CredenciaisCanal } from '../domain/canal';
import { CanalSimulado } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';
import { CanalUppchannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';
import { lerTelefoneDaSessao, requisicaoObterSessao, telefoneExibivel } from '../infrastructure/adapters/uppchannel/mapeamento-uppchannel';

Logger.overrideLogger(false);

const tenantId = randomUUID();
const cred = (m: Partial<CredenciaisCanal> = {}): CredenciaisCanal => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test/', ...m });
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
const canalCom = (fetchFn: (...a: unknown[]) => Promise<Response>, tempoPadraoMs = 15_000) =>
  new CanalUppchannel(new ClienteUppchannel(async () => undefined, fetchFn as unknown as typeof fetch, tempoPadraoMs));
type Chamada = [string, RequestInit];

describe('sessão do Uppchannel: requisição e leitura tolerante do telefone (A CONFIRMAR)', () => {
  it('GET /chat/v1/session/{id} com o id codificado; id que mudaria o caminho nunca vira requisição', () => {
    expect(requisicaoObterSessao('abc-123')).toEqual({ metodo: 'GET', caminho: '/chat/v1/session/abc-123' });
    expect(() => requisicaoObterSessao('../x')).toThrow();
  });

  it.each([
    ['contact.phonenumber com "|"', { contact: { phonenumber: '+55|48999990000' } }],
    ['contact.phoneNumber', { contact: { phoneNumber: '+55 (48) 99999-0000' } }],
    ['customer.phone', { customer: { phone: '+55 48 99999-0000' } }],
    ['client.phone', { client: { phone: '+5548999990000' } }],
    ['campo plano contactPhonenumber', { contactPhonenumber: '+55|48999990000' }],
    ['campo plano contactPhoneNumber', { contactPhoneNumber: '+5548999990000' }],
    ['campo plano contactPhone', { contactPhone: '+5548999990000' }],
    ['envelope data', { data: { contact: { phonenumber: '+55|48999990000' } } }],
    ['envelope item', { item: { contactPhone: '+5548999990000' } }],
    ['envelope session', { session: { customer: { phoneNumber: '+5548999990000' } } }],
    ['envelope data.session', { data: { session: { contact: { phone: '+5548999990000' } } } }],
  ])('%s: só dígitos e "+"', (_nome, corpo) => {
    expect(lerTelefoneDaSessao(corpo)).toBe('+5548999990000');
  });

  it('sem "+" fica só com dígitos; número inteiro também vale', () => {
    expect(lerTelefoneDaSessao({ contact: { phone: '48 99999-0000' } })).toBe('4899999' + '0000');
    expect(lerTelefoneDaSessao({ contact: { phone: 5548999990000 } })).toBe('5548999990000');
  });

  it('formato desconhecido, vazio ou valor que não parece telefone: null', () => {
    for (const corpo of [null, 'texto', [], {}, { id: 's1' }, { contact: {} }, { contact: { phone: '' } }, { contact: { phone: '123' } }, { contact: { phone: '1'.repeat(20) } }, { contact: 'x' }, { phone: '+5548999990000' }]) {
      expect(lerTelefoneDaSessao(corpo)).toBeNull();
    }
    expect(telefoneExibivel({})).toBeNull();
  });
});

describe('CanalUppchannel.acoes.telefoneDaSessao', () => {
  it('consulta a sessão com o token da empresa e o tempo limite pedido; devolve o telefone', async () => {
    const fetchFn = vi.fn(async () => resposta(200, { contact: { phonenumber: '+55|48999990000' } }));
    const tel = await canalCom(fetchFn).acoes.telefoneDaSessao(cred(), 'sessao-1', { tempoLimiteMs: 4_000 });
    expect(tel).toBe('+5548999990000');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as Chamada;
    expect(url).toBe('https://uppchannel.exemplo.test/chat/v1/session/sessao-1');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>).Authorization).toBe('tok');
  });

  it('401 com o token puro: repete uma vez com "Bearer " (como as demais chamadas)', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(200, { contactPhone: '+5548999990000' }));
    expect(await canalCom(fetchFn).acoes.telefoneDaSessao(cred(), 'sessao-1')).toBe('+5548999990000');
    expect(((fetchFn.mock.calls[1] as unknown as Chamada)[1].headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it.each([
    ['404', async () => resposta(404, { message: 'not found' })],
    ['500', async () => resposta(500)],
    ['429', async () => resposta(429)],
    ['formato desconhecido', async () => resposta(200, { foo: 'bar' })],
    ['corpo que não é JSON', async () => new Response('<html>', { status: 200 })],
    [
      'queda de rede',
      async () => {
        throw new TypeError('fetch failed');
      },
    ],
  ])('%s: null, sem lançar', async (_nome, fn) => {
    await expect(canalCom(vi.fn(fn)).acoes.telefoneDaSessao(cred(), 'sessao-1')).resolves.toBeNull();
  });

  it('tempo esgotado: null (o tempo limite pedido vale para a chamada)', async () => {
    const lento = (...a: unknown[]) => {
      const sinal = (a[1] as RequestInit | undefined)?.signal;
      return new Promise<Response>((_r, rejeitar) => sinal?.addEventListener('abort', () => rejeitar(sinal.reason)));
    };
    await expect(canalCom(vi.fn(lento), 60_000).acoes.telefoneDaSessao(cred(), 'sessao-1', { tempoLimiteMs: 20 })).resolves.toBeNull();
  });

  it('sem token ou com id inseguro: a API nem é chamada', async () => {
    const fetchFn = vi.fn(async () => resposta(200, { contactPhone: '+5548999990000' }));
    expect(await canalCom(fetchFn).acoes.telefoneDaSessao(cred({ uppchannelToken: null }), 'sessao-1')).toBeNull();
    expect(await canalCom(fetchFn).acoes.telefoneDaSessao(cred(), '../x')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('limite de taxa que falha: null', async () => {
    const fetchFn = vi.fn(async () => resposta(200, { contactPhone: '+5548999990000' }));
    const canal = new CanalUppchannel(
      new ClienteUppchannel(
        async () => {
          throw new Error('fila fora');
        },
        fetchFn as unknown as typeof fetch,
      ),
    );
    await expect(canal.acoes.telefoneDaSessao(cred(), 'sessao-1')).resolves.toBeNull();
  });
});

describe('CanalSimulado.acoes.telefoneDaSessao', () => {
  it('devolve null (não há sessão de verdade)', async () => {
    expect(await new CanalSimulado(new RegistroCanalSimulado()).acoes.telefoneDaSessao(cred(), 'conv-1')).toBeNull();
  });
});

describe('ConsultarTelefoneSessaoUseCase', () => {
  const ctx = () =>
    ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'r' }).paraTenant(tenantId);
  const montar = (telefoneDaSessao: Canal['acoes']['telefoneDaSessao'], credenciais: () => Promise<CredenciaisCanal> = async () => cred()) => {
    const canal = { acoes: { telefoneDaSessao: vi.fn(telefoneDaSessao) } } as unknown as Canal;
    const fabrica = { obter: vi.fn(() => canal) };
    const obterCred = { executar: vi.fn(credenciais) };
    const uc = new ConsultarTelefoneSessaoUseCase(fabrica, obterCred as unknown as ObterCredenciaisCanalUseCase);
    return { uc, fabrica, obterCred, canal };
  };

  it('usa as credenciais da empresa do contexto e o canal da fábrica; repassa o tempo limite', async () => {
    const m = montar(async () => '+5548999990000');
    expect(await m.uc.executar(ctx(), 'uppchannel', 'sessao-1')).toBe('+5548999990000');
    expect(m.fabrica.obter).toHaveBeenCalledWith('uppchannel');
    expect(m.obterCred.executar).toHaveBeenCalledWith(expect.anything(), tenantId);
    expect(m.canal.acoes.telefoneDaSessao).toHaveBeenCalledWith(expect.objectContaining({ tenantId }), 'sessao-1', { tempoLimiteMs: 4_000 });
  });

  it('tipo de canal desconhecido: null sem buscar credenciais', async () => {
    const m = montar(async () => '+5548999990000');
    expect(await m.uc.executar(ctx(), 'whatsapp', 'sessao-1')).toBeNull();
    expect(m.obterCred.executar).not.toHaveBeenCalled();
    expect(m.fabrica.obter).not.toHaveBeenCalled();
  });

  it('credenciais que falham ou canal que lança: null', async () => {
    const semEmpresa = montar(async () => '+5548999990000', async () => {
      throw new Error('Empresa não encontrada.');
    });
    expect(await semEmpresa.uc.executar(ctx(), 'uppchannel', 'sessao-1')).toBeNull();
    const lanca = montar(async () => {
      throw new Error('x');
    });
    expect(await lanca.uc.executar(ctx(), 'uppchannel', 'sessao-1')).toBeNull();
  });

  it('passou do teto: null, sem esperar o canal', async () => {
    const m = montar(() => new Promise<string | null>(() => undefined));
    const inicio = Date.now();
    expect(await m.uc.executar(ctx(), 'uppchannel', 'sessao-1', 30)).toBeNull();
    expect(Date.now() - inicio).toBeLessThan(2_000);
  });
});
