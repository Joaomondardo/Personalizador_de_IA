import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ListarCatalogoCanalUseCase, VALIDADE_CATALOGO_MS } from '../application/use-cases/listar-catalogo-canal.use-case';
import type { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import type { Canal, CredenciaisCanal } from '../domain/canal';
import { CanalSimulado, CATALOGO_SIMULADO } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';
import { CanalUppChannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppChannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';
import { lerPaginaItens, requisicaoListarCatalogo } from '../infrastructure/adapters/uppchannel/mapeamento-uppchannel';

Logger.overrideLogger(false);

const tenantId = randomUUID();
const cred = (m: Partial<CredenciaisCanal> = {}): CredenciaisCanal => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test', ...m });
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
const canalCom = (fetchFn: (...a: unknown[]) => Promise<Response>) => new CanalUppChannel(new ClienteUppChannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
const itensDe = (inicio: number, n: number, campo = 'name') => Array.from({ length: n }, (_, i) => ({ id: `id-${inicio + i}`, [campo]: `Item ${inicio + i}` }));

describe('catálogo do canal: mapeamento', () => {
  it('uma rota por recurso, com página de 100', () => {
    expect(requisicaoListarCatalogo('equipes', 2)).toEqual({ metodo: 'GET', caminho: '/core/v2/department?PageSize=100&PageNumber=2' });
    expect(requisicaoListarCatalogo('atendentes').caminho).toBe('/core/v1/agent?PageSize=100&PageNumber=1');
    expect(requisicaoListarCatalogo('etiquetas').caminho).toBe('/core/v1/tag?PageSize=100&PageNumber=1');
  });

  it('envelope tolerante: lista pura, items, data; nome cai para userName e e-mail; id numérico; descarta o que não serve', () => {
    expect(lerPaginaItens([{ id: 'a', name: 'A' }])?.itens).toEqual([{ id: 'a', nome: 'A' }]);
    expect(lerPaginaItens({ items: [{ id: 'a', name: 'A' }], hasMorePages: false })).toMatchObject({ itens: [{ id: 'a', nome: 'A' }], temMais: false });
    expect(lerPaginaItens({ data: [{ id: 7, userName: 'maria' }, { id: 'b', email: 'b@x.com' }] })?.itens).toEqual([{ id: '7', nome: 'maria' }, { id: 'b', nome: 'b@x.com' }]);
    expect(lerPaginaItens({ items: [{ id: 'sem-nome' }, { name: 'sem-id' }, { id: '../x', name: 'caminho perigoso' }, { id: 'ok', name: ' Ok ' }] })?.itens).toEqual([{ id: 'ok', nome: 'Ok' }]);
    expect(lerPaginaItens({ qualquer: 1 })).toBeNull();
    expect(lerPaginaItens('texto')).toBeNull();
  });

  it('paginação: segue com hasMorePages, totalPages ou página cheia; para quando a resposta diz que acabou', () => {
    expect(lerPaginaItens({ items: itensDe(0, 3), hasMorePages: true })?.temMais).toBe(true);
    expect(lerPaginaItens({ items: itensDe(0, 3), totalPages: 3, pageNumber: 1 })?.temMais).toBe(true);
    expect(lerPaginaItens({ items: itensDe(0, 3), totalPages: 1, pageNumber: 1 })?.temMais).toBe(false);
    expect(lerPaginaItens(itensDe(0, 100))?.temMais).toBe(true);
    expect(lerPaginaItens(itensDe(0, 99))?.temMais).toBe(false);
  });
});

describe('catálogo do canal: adaptador UppChannel', () => {
  it('lê as páginas em ordem com o token da empresa e junta tudo sem repetir', async () => {
    const paginas = [{ items: itensDe(0, 100), hasMorePages: true }, { items: itensDe(50, 100), hasMorePages: true }, { items: itensDe(150, 20), hasMorePages: false }];
    const fetchFn = vi.fn(async () => resposta(200, paginas[Math.min(fetchFn.mock.calls.length - 1, 2)]));
    const r = await canalCom(fetchFn).catalogo.listar(cred(), 'etiquetas');
    expect(r.sucesso).toBe(true);
    expect(r.itens).toHaveLength(170);
    const chamadas = fetchFn.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(chamadas.map(([u]) => new URL(u).searchParams.get('PageNumber'))).toEqual(['1', '2', '3']);
    expect(new URL(chamadas[0]![0]).pathname).toBe('/core/v1/tag');
  });

  it('lê no máximo 10 páginas, mesmo que o canal diga sempre que há mais', async () => {
    const fetchFn = vi.fn(async () => resposta(200, { items: itensDe(Math.random() * 1e6, 100), hasMorePages: true }));
    const r = await canalCom(fetchFn).catalogo.listar(cred(), 'atendentes');
    expect(fetchFn).toHaveBeenCalledTimes(10);
    expect(r.sucesso).toBe(true);
  });

  it('falha clara: sem token (nem chama), status de erro, rede, formato inesperado e lista de itens que ninguém reconhece', async () => {
    const semToken = vi.fn(async () => resposta(200, []));
    expect(await canalCom(semToken).catalogo.listar(cred({ uppchannelToken: null }), 'equipes')).toEqual({ sucesso: false, itens: [] });
    expect(semToken).not.toHaveBeenCalled();
    for (const f of [
      vi.fn(async () => resposta(500)),
      vi.fn(async () => resposta(401)),
      vi.fn(async () => { throw new TypeError('rede'); }),
      vi.fn(async () => resposta(200, { qualquer: 'coisa' })),
      vi.fn(async () => resposta(200, [{ foo: 1 }, { bar: 2 }])),
    ]) expect(await canalCom(f).catalogo.listar(cred(), 'equipes')).toEqual({ sucesso: false, itens: [] });
    // Lista realmente vazia é válida.
    expect(await canalCom(vi.fn(async () => resposta(200, []))).catalogo.listar(cred(), 'equipes')).toEqual({ sucesso: true, itens: [] });
  });
});

describe('catálogo do canal: canal simulado (demonstração)', () => {
  it('devolve uma lista fictícia pequena e estável, sem chamada externa', async () => {
    const c = new CanalSimulado(new RegistroCanalSimulado());
    for (const recurso of ['equipes', 'atendentes', 'etiquetas'] as const) {
      const a = await c.catalogo.listar(cred(), recurso);
      expect(a.sucesso).toBe(true);
      expect(a.itens.length).toBeGreaterThan(0);
      expect(a.itens.length).toBeLessThanOrEqual(5);
      expect(a.itens).toEqual((await c.catalogo.listar(cred(), recurso)).itens);
      expect(a.itens).toEqual(CATALOGO_SIMULADO[recurso]);
    }
  });
});

describe('ListarCatalogoCanalUseCase', () => {
  const ctx = (id = tenantId) => ContextoAcesso.sistema('t').paraTenant(id);
  function montar(listar: (c: CredenciaisCanal, r: string) => Promise<{ sucesso: boolean; itens: Array<{ id: string; nome: string }> }>, credenciais: () => Promise<CredenciaisCanal> = async () => cred(), tipo = CANAL_UPPCHANNEL_GRAVADO as string) {
    const canal = { tipo, catalogo: { listar: vi.fn(listar) } } as unknown as Canal;
    const fabrica = { obter: vi.fn(() => canal) };
    const uc = new ListarCatalogoCanalUseCase(fabrica as never, { executar: vi.fn(credenciais) } as unknown as ObterCredenciaisCanalUseCase);
    return { uc, canal, fabrica };
  }
  const ok = async () => ({ sucesso: true, itens: [{ id: 'e1', nome: 'Comercial' }] });

  it('devolve { itens: [{ id, nome }] } e guarda por 60 s por empresa e recurso', async () => {
    const m = montar(ok);
    const t0 = 1_000_000;
    expect(await m.uc.executar(ctx(), 'equipes', t0)).toEqual({ itens: [{ id: 'e1', nome: 'Comercial' }] });
    await m.uc.executar(ctx(), 'equipes', t0 + VALIDADE_CATALOGO_MS - 1);
    expect(m.canal.catalogo.listar).toHaveBeenCalledTimes(1);
    await m.uc.executar(ctx(), 'equipes', t0 + VALIDADE_CATALOGO_MS + 1);
    expect(m.canal.catalogo.listar).toHaveBeenCalledTimes(2);
    // Outro recurso e outra empresa não compartilham o cache.
    await m.uc.executar(ctx(), 'etiquetas', t0 + VALIDADE_CATALOGO_MS + 2);
    await m.uc.executar(ctx(randomUUID()), 'equipes', t0 + VALIDADE_CATALOGO_MS + 3);
    expect(m.canal.catalogo.listar).toHaveBeenCalledTimes(4);
  });

  it('falha do canal vira 503 com o código do recurso e não entra no cache', async () => {
    let falha = true;
    const m = montar(async () => (falha ? { sucesso: false, itens: [] } : { sucesso: true, itens: [] }));
    for (const [recurso, codigo] of [['equipes', 'EQUIPES_INDISPONIVEIS'], ['atendentes', 'ATENDENTES_INDISPONIVEIS'], ['etiquetas', 'ETIQUETAS_INDISPONIVEIS']] as const) {
      await expect(m.uc.executar(ctx(), recurso, 1)).rejects.toMatchObject({ codigo, status: 503, message: expect.stringContaining('não está disponível') });
    }
    falha = false;
    expect(await m.uc.executar(ctx(), 'equipes', 2)).toEqual({ itens: [] });
  });

  it('sem token, erro ao ler credenciais e exceção do canal: 503, nunca erro interno nem token na mensagem', async () => {
    const semToken = montar(ok, async () => cred({ uppchannelToken: null }));
    await expect(semToken.uc.executar(ctx(), 'equipes')).rejects.toMatchObject({ status: 503 });
    const quebrado = montar(ok, async () => { throw new Error('tok-secreto'); });
    const e1 = await quebrado.uc.executar(ctx(), 'equipes').catch((e) => e);
    expect(e1).toMatchObject({ codigo: 'EQUIPES_INDISPONIVEIS', status: 503 });
    expect(String(e1.message)).not.toContain('tok-secreto');
    const lanca = montar(async () => { throw new Error('boom'); });
    await expect(lanca.uc.executar(ctx(), 'etiquetas')).rejects.toMatchObject({ codigo: 'ETIQUETAS_INDISPONIVEIS', status: 503 });
  });

  it('no canal simulado (sem token) devolve a lista fictícia', async () => {
    const m = montar(async (_c, r) => ({ sucesso: true, itens: CATALOGO_SIMULADO[r as 'equipes'].map((i) => ({ ...i })) }), async () => cred({ uppchannelToken: null }), 'simulado');
    expect((await m.uc.executar(ctx(), 'equipes')).itens).toEqual(CATALOGO_SIMULADO.equipes);
  });
});
