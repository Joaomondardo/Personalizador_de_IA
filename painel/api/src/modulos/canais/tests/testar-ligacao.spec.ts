// "Testar ligação" (E7.2): uma leitura da lista de equipes com a chave guardada. A resposta, o log e a auditoria nunca trazem a chave, nomes
// de equipes nem o corpo do Uppchannel. Nenhuma chamada real: `fetch` de dublê.
import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Papel } from '../../../compartilhado/domain/papeis';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import { LIMITE_TESTES_POR_MINUTO, TestarLigacaoUseCase } from '../application/use-cases/testar-ligacao.use-case';
import type { Canal } from '../domain/canal';
import { CanalSimulado } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';
import { CanalUppchannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';

const CHAVE = 'chave-super-secreta-1234';
const EQUIPE = 'Equipe Sigilosa';
const FUNCIONOU = 'A ligação funcionou.';
const RECUSOU = 'O Uppchannel recusou a chave de acesso. Gere outra e guarde aqui.';
const INDISPONIVEL = 'Não foi possível falar com o Uppchannel agora. Tente de novo em instantes.';

type FetchFalso = (url: string, init: RequestInit) => Promise<Response>;
const responde = (status: number, corpo: unknown = { items: [{ id: 'e1', name: EQUIPE }], hasMorePages: true }) => vi.fn<FetchFalso>(async () => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status }));

function montar(m: { fetchFn?: ReturnType<typeof responde>; canal?: Canal; chave?: string | null; credenciais?: () => Promise<never> } = {}) {
  const fetchFn = m.fetchFn ?? responde(200);
  const canal = m.canal ?? new CanalUppchannel(new ClienteUppchannel(async () => undefined, fetchFn as unknown as typeof fetch));
  const obter = vi.fn(m.credenciais ?? (async (_c: ContextoAcesso, tenantId: string) => ({ tenantId, uppchannelToken: m.chave === undefined ? CHAVE : m.chave, uppchannelApiUrl: 'https://uppchannel.exemplo.test' })));
  const registrar = vi.fn(async () => undefined);
  const uc = new TestarLigacaoUseCase({ obter: () => canal }, { executar: obter } as unknown as ObterCredenciaisCanalUseCase, { registrar } as unknown as AuditoriaApi);
  return { uc, fetchFn, obter, registrar };
}
const ctxDe = (tenantId: string = randomUUID(), papel: Papel = 'CLIENTE_GESTOR') => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Pessoa', tenantId, papel, requestId: 'teste' });

// As falhas de propósito não sujam a saída dos testes.
beforeEach(() => void vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined));
afterEach(() => vi.restoreAllMocks());

describe('testar ligação: respostas', () => {
  it('chave aceita: uma leitura só, por GET, da lista de equipes, mesmo que o Uppchannel diga que há mais páginas', async () => {
    const { uc, fetchFn } = montar();
    expect(await uc.executar(ctxDe())).toEqual({ resultado: 'FUNCIONOU', mensagem: FUNCIONOU });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(new URL(url).pathname).toBe('/core/v2/department');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
  });

  it.each([401, 403])('chave recusada (%s)', async (status) => {
    expect(await montar({ fetchFn: responde(status) }).uc.executar(ctxDe())).toEqual({ resultado: 'RECUSADA', mensagem: RECUSOU });
  });

  it('chave guardada sem o prefixo "Bearer": a segunda forma é aceita, como no envio das respostas', async () => {
    const fetchFn = vi.fn<FetchFalso>(async (_u, init) => new Response('[]', { status: String((init.headers as Record<string, string>).Authorization).startsWith('Bearer ') ? 200 : 401 }));
    expect((await montar({ fetchFn }).uc.executar(ctxDe())).resultado).toBe('FUNCIONOU');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([404, 429, 500, 503])('erro do Uppchannel (%s): não diz que a chave é ruim', async (status) => {
    expect(await montar({ fetchFn: responde(status) }).uc.executar(ctxDe())).toEqual({ resultado: 'INDISPONIVEL', mensagem: INDISPONIVEL });
  });

  it('página que não é da API (200 sem JSON), rede fora do ar e chave que não pôde ser lida: indisponível', async () => {
    expect((await montar({ fetchFn: responde(200, '<html>manutenção</html>') }).uc.executar(ctxDe())).resultado).toBe('INDISPONIVEL');
    expect((await montar({ fetchFn: vi.fn<FetchFalso>(async () => { throw new TypeError('rede'); }) }).uc.executar(ctxDe())).resultado).toBe('INDISPONIVEL');
    expect((await montar({ credenciais: async () => { throw new Error(`falha ao decifrar ${CHAVE}`); } }).uc.executar(ctxDe())).resultado).toBe('INDISPONIVEL');
  });

  it('tempo esgotado: responde sem esperar o Uppchannel, mesmo parado antes da chamada (limite de taxa)', async () => {
    const parado = new CanalUppchannel(new ClienteUppchannel(() => new Promise(() => undefined), responde(200) as unknown as typeof fetch));
    const inicio = Date.now();
    expect(await montar({ canal: parado }).uc.executar(ctxDe(), { tempoLimiteMs: 40 })).toEqual({ resultado: 'INDISPONIVEL', mensagem: INDISPONIVEL });
    expect(Date.now() - inicio).toBeLessThan(2_000);
  });

  it('sem chave guardada: 409 com orientação, sem chamar o Uppchannel nem auditar', async () => {
    const { uc, fetchFn, registrar } = montar({ chave: null });
    await expect(uc.executar(ctxDe())).rejects.toMatchObject({ status: 409, codigo: 'SEM_CHAVE_DE_ACESSO' });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('demonstração: o canal simulado responde sem chamada externa', async () => {
    const rede = vi.spyOn(globalThis, 'fetch');
    expect((await montar({ canal: new CanalSimulado(new RegistroCanalSimulado()) }).uc.executar(ctxDe())).resultado).toBe('FUNCIONOU');
    expect(rede).not.toHaveBeenCalled();
  });
});

describe('testar ligação: frequência, permissão e isolamento', () => {
  it('limite por empresa: o excesso dá 429 com o tempo de espera e não chama o Uppchannel; outra empresa segue; a janela reabre', async () => {
    let agora = 1_000_000;
    const { uc, fetchFn } = montar();
    const a = randomUUID();
    for (let i = 0; i < LIMITE_TESTES_POR_MINUTO; i++) await uc.executar(ctxDe(a), { agora });
    await expect(uc.executar(ctxDe(a), { agora })).rejects.toMatchObject({ status: 429, codigo: 'LIMITE_POR_MINUTO', detalhes: { aguardarSegundos: 60 } });
    expect(fetchFn).toHaveBeenCalledTimes(LIMITE_TESTES_POR_MINUTO);
    expect((await uc.executar(ctxDe())).resultado).toBe('FUNCIONOU');
    agora += 60_000;
    expect((await uc.executar(ctxDe(a), { agora })).resultado).toBe('FUNCIONOU');
  });

  it('pedidos ao mesmo tempo não furam o limite', async () => {
    const { uc, fetchFn } = montar();
    const a = randomUUID();
    const r = await Promise.allSettled(Array.from({ length: LIMITE_TESTES_POR_MINUTO + 4 }, () => uc.executar(ctxDe(a))));
    expect(r.filter((x) => x.status === 'rejected')).toHaveLength(4);
    expect(fetchFn).toHaveBeenCalledTimes(LIMITE_TESTES_POR_MINUTO);
  });

  it.each(['CLIENTE_LEITOR', 'MASTER', 'UPP'] as const)('%s não testa: recusado antes de ler a chave', async (papel) => {
    const { uc, obter } = montar();
    await expect(uc.executar(ctxDe(randomUUID(), papel))).rejects.toMatchObject({ status: 403 });
    expect(obter).not.toHaveBeenCalled();
  });

  it('usa só a chave da empresa da sessão', async () => {
    const { uc, obter } = montar();
    const a = randomUUID();
    await uc.executar(ctxDe(a));
    expect(obter.mock.calls.map((c) => c[1])).toEqual([a]);
  });
});

describe('testar ligação: nada sensível', () => {
  it.each([
    ['funcionou', responde(200)],
    ['recusada', responde(401, { erro: `${EQUIPE} ${CHAVE}` })],
    ['indisponível', responde(500, { erro: `${EQUIPE} ${CHAVE}` })],
  ])('%s: chave, equipe e corpo não aparecem na resposta, no log nem na auditoria; a auditoria guarda só o resultado', async (_n, fetchFn) => {
    const log: unknown[] = [];
    for (const m of ['log', 'warn', 'error', 'debug', 'verbose'] as const) vi.spyOn(Logger.prototype, m).mockImplementation((...a: unknown[]) => void log.push(a));
    const { uc, registrar } = montar({ fetchFn });
    const a = randomUUID();
    const r = await uc.executar(ctxDe(a));
    expect(registrar).toHaveBeenCalledTimes(1);
    const evento = (registrar.mock.calls as unknown[][])[0]![1];
    expect(evento).toEqual({ tipo: 'tenant.integracao_testada', tenantId: a, entidade: 'tenant', entidadeId: a, resumo: 'Ligação com o Uppchannel testada.', mudancas: { resultado: r.resultado } });
    for (const alvo of [r, log, evento]) {
      expect(JSON.stringify(alvo)).not.toContain(CHAVE);
      expect(JSON.stringify(alvo)).not.toContain(EQUIPE);
    }
  });

  it('chave que não pôde ser lida: o log diz só o nome do erro', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await montar({ credenciais: async () => { throw new Error(`falha ao decifrar ${CHAVE}`); } }).uc.executar(ctxDe());
    expect(aviso).toHaveBeenCalled();
    expect(JSON.stringify(aviso.mock.calls)).not.toContain(CHAVE);
  });
});
