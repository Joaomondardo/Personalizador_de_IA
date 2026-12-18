import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { FilaApi } from '../../fila/application/api/fila.api';
import { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import { MAX_TENTATIVAS } from '../../fila/domain/job';
import { SequenciaJobFalhouListener } from '../infrastructure/adapters/job-falhou.listener';
import { ErroJobPermanente } from '../../fila/application/api/fila.api';
import { EnfileirarEnvioUseCase } from '../application/use-cases/enfileirar-envio.use-case';
import { EnviarMensagemUseCase } from '../application/use-cases/enviar-mensagem.use-case';
import type { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import { type Canal, type CredenciaisCanal, ErroPayloadInvalido, type RequisicaoBruta } from '../domain/canal';
import { JOB_ENVIAR_MENSAGEM } from '../domain/envio-job';
import { dentroDaJanela, JANELA_ANTI_REPLAY_MS } from '../domain/services/verificacoes-webhook';
import { CanalSimulado } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';
import { CanalUppChannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppChannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';
import { CanalFactoryImpl } from '../infrastructure/canal.factory';
// Os testes não precisam do ruído do logger do Nest.
Logger.overrideLogger(false);

const AGORA = new Date('2026-12-10T12:00:00.000Z');
const tenantId = randomUUID();

const cred = (mudancas: Partial<CredenciaisCanal> = {}): CredenciaisCanal => ({
  tenantId, uppchannelToken: 'token-uppchannel', uppchannelApiUrl: 'https://uppchannel.exemplo.test', ...mudancas,
});

const req = (cabecalhos: Record<string, string | string[]>, corpo: unknown): RequisicaoBruta => ({ headers: cabecalhos, corpo, corpoBruto: null });

const eventoSimulado = (mudancas: Record<string, unknown> = {}) => ({
  canalRef: 'canal-1', conversaId: 'conv-9', contato: { id: 'c-1', nome: 'Fulana', telefone: '+5511999990000' },
  mensagem: { id: 'm-1', texto: 'Oi', tipo: 'texto' }, recebidoEm: AGORA.toISOString(), ...mudancas,
});

describe('janela do webhook', () => {

  it('janela anti-replay simétrica', () => {
    expect(dentroDaJanela(new Date(AGORA.getTime() - JANELA_ANTI_REPLAY_MS + 1000), AGORA)).toBe(true);
    expect(dentroDaJanela(new Date(AGORA.getTime() - JANELA_ANTI_REPLAY_MS - 1000), AGORA)).toBe(false);
    expect(dentroDaJanela(new Date(AGORA.getTime() + JANELA_ANTI_REPLAY_MS + 1000), AGORA)).toBe(false);
  });
});

describe('canal simulado', () => {
  const canal = new CanalSimulado(new RegistroCanalSimulado());

  it('normaliza o evento para o formato único e é determinístico', () => {
    const a = canal.entrada.normalizar(eventoSimulado());
    expect(a).toEqual({
      canalRef: 'canal-1', conversaId: 'conv-9',
      contato: { id: 'c-1', nome: 'Fulana', telefone: '+5511999990000' },
      mensagem: { id: 'm-1', texto: 'Oi', tipo: 'texto' }, recebidoEm: AGORA,
    });
    expect(canal.entrada.normalizar(eventoSimulado())).toEqual(a);
  });

  it('telefone e canalRef são opcionais; payload inválido lança ErroPayloadInvalido', () => {
    const m = canal.entrada.normalizar(eventoSimulado({ canalRef: undefined, contato: { id: 'c', nome: 'F' } }));
    expect(m.canalRef).toBeNull();
    expect(m.contato).toEqual({ id: 'c', nome: 'F' });
    expect(() => canal.entrada.normalizar({ foo: 1 })).toThrow(ErroPayloadInvalido);
    expect(() => canal.entrada.normalizar(null)).toThrow(ErroPayloadInvalido);
    expect(() => canal.entrada.normalizar(eventoSimulado({ mensagem: { id: 'm', texto: 'x', tipo: 'video' } }))).toThrow(ErroPayloadInvalido);
  });

  it('validar: aceita sem cabeçalho de segredo (o caminho é a credencial); ignora cabeçalho antigo; payload ruim; fora da janela', () => {
    expect(canal.entrada.validar(req({}, eventoSimulado()), cred(), AGORA)).toEqual({ valido: true });
    expect(canal.entrada.validar(req({ 'x-upp-webhook-segredo': 'qualquer' }, eventoSimulado()), cred(), AGORA)).toEqual({ valido: true });
    expect(canal.entrada.validar(req({}, { x: 1 }), cred(), AGORA).motivo).toBe('PAYLOAD_INVALIDO');
    const velho = eventoSimulado({ recebidoEm: new Date(AGORA.getTime() - JANELA_ANTI_REPLAY_MS - 5000).toISOString() });
    expect(canal.entrada.validar(req({}, velho), cred(), AGORA).motivo).toBe('FORA_DA_JANELA');
  });

  it('envio e ações ficam registrados por empresa, em memória', async () => {
    const registro = new RegistroCanalSimulado();
    const c = new CanalSimulado(registro);
    expect((await c.saida.enviarMensagem(cred(), { conversaId: 'conv-1', texto: 'Olá' })).sucesso).toBe(true);
    await c.acoes.transferir(cred(), 'conv-1', { tipo: 'equipe', id: 'eq-h1' });
    await c.acoes.concluir(cred(), 'conv-1', 'INTERACTION_ONLY');
    expect((await c.acoes.consultarContato(cred(), 'conv-1', null)).dados).toEqual({ nome: 'Contato simulado', telefone: '+55 11 90000-0000' });
    expect(registro.listar(tenantId).map((r) => r.tipo)).toEqual(['mensagem', 'transferencia', 'conclusao']);
    expect(registro.listar(randomUUID())).toEqual([]);
  });
});

describe('equipes pelo UppChannel (GET /core/v2/department, formato A CONFIRMAR)', () => {
  const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
  const ctx = ContextoAcesso.sistema('t').paraTenant(tenantId);

  async function montarAdaptador(fetchFn: (...a: unknown[]) => Promise<Response>, credenciais: Partial<CredenciaisCanal> = {}) {
    const { EquipesUppChannelAdapter } = await import('../infrastructure/adapters/uppchannel/equipes-uppchannel.adapter');
    const cliente = new ClienteUppChannel(async () => undefined, fetchFn as unknown as typeof fetch, 50);
    const obterCredenciais = { executar: vi.fn(async () => cred(credenciais)) } as unknown as ObterCredenciaisCanalUseCase;
    return { adapter: new EquipesUppChannelAdapter(obterCredenciais, cliente), obterCredenciais };
  }
  const indisponivel = { codigo: 'EQUIPES_INDISPONIVEIS', status: 503, message: expect.stringContaining('não está disponível') };
  const urlsDe = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => (c as unknown as [string])[0]);

  it('lista direta: chama o caminho confirmado com o token da empresa e mapeia id e nome', async () => {
    const fetchFn = vi.fn(async () => resposta(200, [{ id: 'd-1', name: 'Comercial' }, { id: 7, name: 'Suporte' }]));
    const { adapter } = await montarAdaptador(fetchFn);
    const equipes = await adapter.listar(ctx);
    expect(equipes).toEqual([
      { id: 'd-1', tenantId, nome: 'Comercial', uppchannelId: 'd-1', ativa: true },
      { id: '7', tenantId, nome: 'Suporte', uppchannelId: '7', ativa: true },
    ]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://uppchannel.exemplo.test/core/v2/department?PageSize=100&PageNumber=1');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>).Authorization).toBe('token-uppchannel');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('envelope items ou data; item sem id ou sem nome é ignorado; sem indício de mais páginas lê só a primeira', async () => {
    const itens = [{ id: 'a', name: 'A' }, { id: 'b' }, { name: 'sem id' }, 'lixo', null];
    for (const corpo of [{ items: itens }, { data: itens, pageNumber: 1, totalPages: 1, hasMorePages: false }]) {
      const fetchFn = vi.fn(async () => resposta(200, corpo));
      const { adapter } = await montarAdaptador(fetchFn);
      expect((await adapter.listar(ctx)).map((e) => e.id)).toEqual(['a']);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }
    const { adapter } = await montarAdaptador(vi.fn(async () => resposta(200, { items: [] })));
    expect(await adapter.listar(ctx)).toEqual([]); // empresa sem equipes é resposta válida
  });

  it('segue as páginas só com indício claro (hasMorePages ou totalPages) e respeita o teto de 10 páginas e 500 equipes', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(resposta(200, { items: [{ id: '1', name: 'Um' }], pageNumber: 1, totalPages: 2 }))
      .mockResolvedValueOnce(resposta(200, { items: [{ id: '2', name: 'Dois' }], pageNumber: 2, totalPages: 2, hasMorePages: false }));
    const { adapter } = await montarAdaptador(f);
    expect((await adapter.listar(ctx)).map((e) => e.id)).toEqual(['1', '2']);
    expect(urlsDe(f)).toEqual(['https://uppchannel.exemplo.test/core/v2/department?PageSize=100&PageNumber=1', 'https://uppchannel.exemplo.test/core/v2/department?PageSize=100&PageNumber=2']);

    const sempre = vi.fn(async () => resposta(200, { items: [{ id: `${Math.random()}`, name: 'X' }], hasMorePages: true }));
    expect((await (await montarAdaptador(sempre)).adapter.listar(ctx)).length).toBe(10);
    expect(sempre).toHaveBeenCalledTimes(10);

    const grande = vi.fn(async () => resposta(200, { items: Array.from({ length: 300 }, (_, i) => ({ id: `${Math.random()}-${i}`, name: `E${i}` })), hasMorePages: true }));
    expect((await (await montarAdaptador(grande)).adapter.listar(ctx)).length).toBe(500);
    expect(grande).toHaveBeenCalledTimes(2);
  });

  it('página cheia (100 itens) sem indicação de fim leva à próxima; página com menos de 100 ou com fim explícito encerra', async () => {
    const cheia = (p: number) => Array.from({ length: 100 }, (_, i) => ({ id: `p${p}-${i}`, name: `E${i}` }));
    const f = vi.fn().mockResolvedValueOnce(resposta(200, cheia(1))).mockResolvedValueOnce(resposta(200, cheia(2).slice(0, 5)));
    expect((await (await montarAdaptador(f)).adapter.listar(ctx)).length).toBe(105);
    expect(f).toHaveBeenCalledTimes(2);
    const fim = vi.fn(async () => resposta(200, { items: cheia(1), hasMorePages: false }));
    expect((await (await montarAdaptador(fim)).adapter.listar(ctx)).length).toBe(100);
    expect(fim).toHaveBeenCalledTimes(1);
  });

  it('obter acha por id entre as equipes da empresa; inexistente é null', async () => {
    const { adapter } = await montarAdaptador(vi.fn(async () => resposta(200, [{ id: 'd-1', name: 'Comercial' }])));
    expect(await adapter.obter(ctx, 'd-1')).toMatchObject({ id: 'd-1', nome: 'Comercial' });
    expect(await adapter.obter(ctx, 'outra')).toBeNull();
  });

  it('sem token, rede, tempo, não-2xx, formato inesperado ou nada reconhecido: 503 EQUIPES_INDISPONIVEIS (nunca erro interno nem token no texto)', async () => {
    const chamar = vi.fn(async () => resposta(200, []));
    await expect((await montarAdaptador(chamar, { uppchannelToken: null })).adapter.listar(ctx)).rejects.toMatchObject(indisponivel);
    expect(chamar).not.toHaveBeenCalled();
    const falhas: Array<() => Promise<Response>> = [
      async () => { throw new TypeError('fetch failed'); },
      async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); },
      async () => resposta(500),
      async () => resposta(403),
      async () => resposta(200, { mensagem: 'outro formato' }),
      async () => resposta(200, 'texto'),
      async () => resposta(200, [{ foo: 1 }, { bar: 2 }]),
    ];
    for (const f of falhas) {
      const erro = await (await montarAdaptador(vi.fn(f))).adapter.listar(ctx).catch((e: unknown) => e);
      expect(erro).toMatchObject(indisponivel);
      expect(JSON.stringify(erro)).not.toContain('token-uppchannel');
    }
    const meio = vi.fn().mockResolvedValueOnce(resposta(200, { items: [{ id: '1', name: 'Um' }], hasMorePages: true })).mockResolvedValueOnce(resposta(500));
    await expect((await montarAdaptador(meio)).adapter.listar(ctx)).rejects.toMatchObject(indisponivel);
  });

  it('falha ao ler a configuração da empresa também vira equipes indisponíveis', async () => {
    const { EquipesUppChannelAdapter } = await import('../infrastructure/adapters/uppchannel/equipes-uppchannel.adapter');
    const cliente = new ClienteUppChannel(async () => undefined, vi.fn() as unknown as typeof fetch, 50);
    const adapter = new EquipesUppChannelAdapter({ executar: async () => { throw new Error('banco'); } } as unknown as ObterCredenciaisCanalUseCase, cliente);
    await expect(adapter.listar(ctx)).rejects.toMatchObject(indisponivel);
  });
});

describe('adaptador uppchannel/UppChannel (fetch de dublê, sem rede)', () => {
  const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
  const montar = (fetchFn: (...a: unknown[]) => Promise<Response>) => {
    const limitar = vi.fn(async () => undefined);
    const cliente = new ClienteUppChannel(limitar, fetchFn as unknown as typeof fetch, 50);
    return { canal: new CanalUppChannel(cliente), limitar, fetchFn };
  };

  it('aplica o limite de taxa por empresa antes de cada chamada e envia o token puro, como o fluxo em uso', async () => {
    const fetchFn = vi.fn(async () => resposta(200));
    const { canal, limitar } = montar(fetchFn);
    await canal.saida.enviarMensagem(cred(), { conversaId: 'conv:1#x', texto: 'Olá' });
    expect(limitar).toHaveBeenCalledWith(tenantId);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://uppchannel.exemplo.test/chat/v1/session/conv%3A1%23x/message');
    expect((init.headers as Record<string, string>).Authorization).toBe('token-uppchannel');
    expect(JSON.parse(init.body as string)).toEqual({ text: 'Olá' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('conversa_id que mudaria o caminho nunca chega ao fetch (enviar, transferir e concluir devolvem falha clara)', async () => {
    const fetchFn = vi.fn(async () => resposta(200));
    const { canal } = montar(fetchFn);
    for (const ruim of ['conv/../x', '..', '.', 'a\\b', 'a b']) {
      expect(await canal.saida.enviarMensagem(cred(), { conversaId: ruim, texto: 'Olá' })).toMatchObject({ sucesso: false });
      expect(await canal.acoes.transferir(cred(), ruim, { tipo: 'equipe', id: 'e1' })).toMatchObject({ sucesso: false });
      expect(await canal.acoes.concluir(cred(), ruim, 'INTERACTION_ONLY')).toMatchObject({ sucesso: false });
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('401 leva a uma única nova tentativa na outra forma do cabeçalho (com ou sem "Bearer ")', async () => {
    const autorizacoes = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => ((c as unknown as [string, RequestInit])[1].headers as Record<string, string>).Authorization);
    const f1 = vi.fn().mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(200));
    const m1 = montar(f1);
    expect((await m1.canal.saida.enviarMensagem(cred(), { conversaId: 'c', texto: 't' })).sucesso).toBe(true);
    expect(autorizacoes(f1)).toEqual(['token-uppchannel', 'Bearer token-uppchannel']);
    expect(m1.limitar).toHaveBeenCalledTimes(2);

    const f2 = vi.fn().mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(200));
    await montar(f2).canal.saida.enviarMensagem(cred({ uppchannelToken: 'Bearer abc' }), { conversaId: 'c', texto: 't' });
    expect(autorizacoes(f2)).toEqual(['Bearer abc', 'abc']);

    const f3 = vi.fn(async () => resposta(401));
    const r3 = await montar(f3).canal.saida.enviarMensagem(cred(), { conversaId: 'c', texto: 't' });
    expect(r3.sucesso).toBe(false);
    expect(f3).toHaveBeenCalledTimes(2);
    expect(r3.detalhe).not.toContain('token-uppchannel');
  });

  it('envio: 2xx ok; 4xx definitivo; 5xx, 429, rede e tempo transitórios; detalhe nunca leva o texto', async () => {
    const texto = 'TEXTO-SECRETO-DA-MENSAGEM';
    const casos: Array<[() => Promise<Response>, boolean, boolean | undefined]> = [
      [async () => resposta(200), true, undefined],
      [async () => resposta(400), false, false],
      [async () => resposta(401), false, false],
      [async () => resposta(404), false, false],
      [async () => resposta(429), false, true],
      [async () => resposta(500), false, true],
      [async () => resposta(503), false, true],
      [async () => { throw new TypeError('fetch failed'); }, false, true],
      [async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); }, false, true],
    ];
    for (const [f, sucesso, transitorio] of casos) {
      const r = await montar(vi.fn(f)).canal.saida.enviarMensagem(cred(), { conversaId: 'c', texto });
      expect(r.sucesso).toBe(sucesso);
      expect(r.transitorio).toBe(sucesso ? undefined : transitorio);
      expect(r.detalhe).not.toContain(texto);
      expect(r.detalhe).not.toContain('token-uppchannel');
    }
  });

  it('sem token UppChannel: falha definitiva sem chamar a rede', async () => {
    const fetchFn = vi.fn(async () => resposta(200));
    const r = await montar(fetchFn).canal.saida.enviarMensagem(cred({ uppchannelToken: null }), { conversaId: 'c', texto: 't' });
    expect(r.sucesso).toBe(false);
    expect(r.transitorio).toBeFalsy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('ações: 5xx, rede e tempo viram "não confirmada" (incerta); 4xx é recusa clara; 429 não executou', async () => {
    const t5 = await montar(vi.fn(async () => resposta(502))).canal.acoes.transferir(cred(), 'c', { tipo: 'equipe', id: 'eq' });
    expect(t5).toMatchObject({ sucesso: false, incerta: true });
    expect(t5.detalhe).toMatch(/^Ação não confirmada:/);
    const rede = await montar(vi.fn(async () => { throw new TypeError('x'); })).canal.acoes.concluir(cred(), 'c', 'NEVER');
    expect(rede).toMatchObject({ sucesso: false, incerta: true });
    const t4 = await montar(vi.fn(async () => resposta(422))).canal.acoes.transferir(cred(), 'c', { tipo: 'equipe', id: 'eq' });
    expect(t4.sucesso).toBe(false);
    expect(t4.incerta).toBeFalsy();
    expect(t4.detalhe).not.toMatch(/confirmad/i);
    const t429 = await montar(vi.fn(async () => resposta(429))).canal.acoes.transferir(cred(), 'c', { tipo: 'equipe', id: 'eq' });
    expect(t429.incerta).toBeFalsy();
    expect((await montar(vi.fn(async () => resposta(200))).canal.acoes.transferir(cred(), 'c', { tipo: 'equipe', id: 'eq-h1' })).sucesso).toBe(true);
  });

  it('ações: só 429 e conexão que não chegou a ser feita são marcados como seguros de repetir; 5xx, queda depois do envio, tempo esgotado, 408 e 4xx nunca', async () => {
    const chamar = (fetchFn: Parameters<typeof montar>[0]) => montar(fetchFn).canal.acoes.transferir(cred(), 'c', { tipo: 'equipe', id: 'eq' });
    const falhaDeRede = (codigo?: string) => () => {
      throw Object.assign(new TypeError('fetch failed'), codigo ? { cause: Object.assign(new Error(codigo), { code: codigo }) } : {});
    };
    expect(await chamar(vi.fn(async () => resposta(429)))).toMatchObject({ sucesso: false, repetivelComSeguranca: true });
    for (const status of [500, 502, 503, 504]) {
      const r = await chamar(vi.fn(async () => resposta(status)));
      expect(r, String(status)).toMatchObject({ sucesso: false, incerta: true });
      expect(r.repetivelComSeguranca, String(status)).toBeUndefined();
    }
    for (const codigo of ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']) {
      expect(await chamar(vi.fn(falhaDeRede(codigo))), codigo).toMatchObject({ incerta: true, repetivelComSeguranca: true });
    }
    // Conexão caída DEPOIS do envio (reset, socket fechado) ou erro sem causa conhecida: pode ter executado.
    for (const codigo of ['ECONNRESET', 'UND_ERR_SOCKET', undefined]) {
      const r = await chamar(vi.fn(falhaDeRede(codigo)));
      expect(r, String(codigo)).toMatchObject({ incerta: true });
      expect(r.repetivelComSeguranca, String(codigo)).toBeUndefined();
    }
    const tempo = await chamar(vi.fn(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); }));
    expect(tempo).toMatchObject({ sucesso: false, incerta: true });
    expect(tempo.repetivelComSeguranca).toBeUndefined();
    for (const status of [408, 400, 401, 404, 422]) expect((await chamar(vi.fn(async () => resposta(status)))).repetivelComSeguranca, String(status)).toBeUndefined();
    expect((await chamar(vi.fn(async () => resposta(200)))).repetivelComSeguranca).toBeUndefined();
  });

  it('consultarContato: GET /core/v1/contact/phonenumber/{só dígitos com DDI}; lê nome e telefone de forma tolerante', async () => {
    const fetchFn = vi.fn(async () => resposta(200, { id: 'ct-1', name: 'Ana', phoneNumber: '+5548999990000' }));
    const ok = await montar(fetchFn).canal.acoes.consultarContato(cred(), 'c', '+5548999990000');
    expect(ok).toMatchObject({ sucesso: true, dados: { nome: 'Ana', telefone: '+5548999990000' } });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://uppchannel.exemplo.test/core/v1/contact/phonenumber/5548999990000');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();

    // O evento chega como "+55|48999990000": a normalização tira "+", "|" e qualquer não dígito.
    const f2 = vi.fn(async () => resposta(200, { contact: { name: 'Bia', phonenumber: '5511988887777' } }));
    expect(await montar(f2).canal.acoes.consultarContato(cred(), 'c', '+55|11988887777')).toMatchObject({ sucesso: true, dados: { nome: 'Bia', telefone: '5511988887777' } });
    expect((f2.mock.calls[0] as unknown as [string])[0]).toBe('https://uppchannel.exemplo.test/core/v1/contact/phonenumber/5511988887777');

    // Resposta sem o telefone: vale o que a conversa já tinha. Tags não são pedidas nem repassadas.
    const f3 = vi.fn(async () => resposta(200, { data: { name: 'Caio', tags: ['vip'] } }));
    const r3 = await montar(f3).canal.acoes.consultarContato(cred(), 'c', '+5548999990000');
    expect(r3).toMatchObject({ sucesso: true, dados: { nome: 'Caio', telefone: '+5548999990000' } });
    expect(r3.dados).not.toHaveProperty('tags');
    expect((f3.mock.calls[0] as unknown as [string])[0]).not.toContain('IncludeDetails');

    const vazio = await montar(vi.fn(async () => resposta(200, {}))).canal.acoes.consultarContato(cred(), 'c', '+5548999990000');
    expect(vazio).toMatchObject({ sucesso: false, dados: null });
    const naoEncontrado = await montar(vi.fn(async () => resposta(404))).canal.acoes.consultarContato(cred(), 'c', '+5548999990000');
    expect(naoEncontrado).toMatchObject({ sucesso: false, dados: null });
  });

  it('consultarContato sem telefone utilizável: falha clara, a API não é chamada e o número nunca aparece no texto', async () => {
    for (const telefone of [null, '', '   ', '+55|', 'abc', '123', '1'.repeat(20)]) {
      const fetchFn = vi.fn(async () => resposta(200, { name: 'X' }));
      const r = await montar(fetchFn).canal.acoes.consultarContato(cred(), 'c', telefone);
      expect(r).toMatchObject({ sucesso: false, dados: null });
      expect(r.detalhe).toContain('telefone');
      expect(fetchFn).not.toHaveBeenCalled();
    }
    const falha = await montar(vi.fn(async () => resposta(500))).canal.acoes.consultarContato(cred(), 'c', '+5548999990000');
    expect(falha.sucesso).toBe(false);
    expect(falha.detalhe).not.toContain('5548999990000');
    const semToken = await montar(vi.fn(async () => resposta(200))).canal.acoes.consultarContato(cred({ uppchannelToken: null }), 'c', '+5548999990000');
    expect(semToken).toMatchObject({ sucesso: false, dados: null });
  });

  it('mapeamento do contato: telefone em dígitos, IncludeDetails opcional e tags lidas só quando pedidas', async () => {
    const { requisicaoConsultarContato, telefoneParaConsulta, lerContato } = await import('../infrastructure/adapters/uppchannel/mapeamento-uppchannel');
    expect(telefoneParaConsulta('+55|48999990000')).toBe('5548999990000');
    expect(telefoneParaConsulta('(48) 99999-0000')).toBe('48999990000');
    expect(telefoneParaConsulta('12345')).toBeNull();
    expect(requisicaoConsultarContato('5548999990000')).toEqual({ metodo: 'GET', caminho: '/core/v1/contact/phonenumber/5548999990000' });
    expect(requisicaoConsultarContato('5548999990000', ['Tags']).caminho).toBe('/core/v1/contact/phonenumber/5548999990000?IncludeDetails=Tags');
    expect(requisicaoConsultarContato('5548999990000', ['Tags', 'CustomFields']).caminho).toContain('?IncludeDetails=Tags&IncludeDetails=CustomFields');
    const corpo = { name: 'Ana', phone: '5548999990000', tags: [{ name: 'vip' }, 'novo', { id: 3 }, 7] };
    expect(lerContato(corpo)).toEqual({ nome: 'Ana', telefone: '5548999990000' });
    expect(lerContato(corpo, { comTags: true })).toEqual({ nome: 'Ana', telefone: '5548999990000', tags: ['vip', 'novo'] });
    expect(lerContato('texto')).toBeNull();
    expect(lerContato([])).toBeNull();
  });

  it('entrada: normaliza o formato (a confirmar) e valida formato e janela, sem segredo', () => {
    const { canal } = montar(vi.fn(async () => resposta(200)));
    const payload = { timestamp: AGORA.toISOString(), channelId: 'ch-1', session: { id: 's-1', contact: { id: 'ct-1', name: 'Ana', phone: '+5511' } }, message: { id: 'mm-1', text: 'Oi', type: 'text' } };
    expect(canal.entrada.normalizar(payload)).toEqual({
      canalRef: 'ch-1', conversaId: 's-1', contato: { id: 'ct-1', nome: 'Ana', telefone: '+5511' },
      mensagem: { id: 'mm-1', texto: 'Oi', tipo: 'texto' }, recebidoEm: AGORA,
    });
    expect(canal.entrada.validar(req({}, payload), cred(), AGORA)).toEqual({ valido: true });
    expect(canal.entrada.validar(req({}, {}), cred(), AGORA).motivo).toBe('PAYLOAD_INVALIDO');
    const velho = { ...payload, timestamp: new Date(AGORA.getTime() - JANELA_ANTI_REPLAY_MS * 2).toISOString() };
    expect(canal.entrada.validar(req({}, velho), cred(), AGORA).motivo).toBe('FORA_DA_JANELA');
  });

  it('ids do payload que mudariam o caminho da URL (".", "..", "/", "\\", espaço, controle) dão PAYLOAD_INVALIDO; ids comuns e com outros símbolos passam', () => {
    const { canal } = montar(vi.fn(async () => resposta(200)));
    const base = { timestamp: AGORA.toISOString(), channelId: 'ch-1', session: { id: 's-1', contact: { id: 'ct-1', name: 'Ana' } }, message: { id: 'mm-1', text: 'Oi', type: 'text' } };
    const com = (campo: 'sessao' | 'contato' | 'mensagem', id: string) => ({
      ...base,
      session: { ...base.session, ...(campo === 'sessao' ? { id } : {}), contact: { ...base.session.contact, ...(campo === 'contato' ? { id } : {}) } },
      message: { ...base.message, ...(campo === 'mensagem' ? { id } : {}) },
    });
    for (const campo of ['sessao', 'contato', 'mensagem'] as const) {
      for (const ruim of ['..', '.', 'a/b', 'a\\b', 'a b', 'a\nb', 'a\u0000b', '\t']) {
        expect(() => canal.entrada.normalizar(com(campo, ruim)), `${campo}:${JSON.stringify(ruim)}`).toThrow(ErroPayloadInvalido);
        expect(canal.entrada.validar(req({}, com(campo, ruim)), cred(), AGORA).motivo).toBe('PAYLOAD_INVALIDO');
      }
      for (const bom of ['abc-123', 'a.b', '...', 'ç:é@x%20', 'a?b#c']) expect(() => canal.entrada.normalizar(com(campo, bom))).not.toThrow();
    }
  });
});

describe('CanalFactory', () => {
  const ambiente = (demo: boolean) => ({ MODO_DEMONSTRACAO: demo }) as Ambiente;
  const cliente = new ClienteUppChannel(async () => undefined, vi.fn() as unknown as typeof fetch);

  describe('evento real do UppChannel (formato confirmado em 13/12/2026, dados fictícios)', () => {
    const eventoReal = (mud: Record<string, unknown> = {}) => ({
      responseKeys: [], companyId: '11111111-1111-4111-8111-111111111111', sessionId: 'aaaaaaaa-0000-4000-8000-000000000001', callbackUrl: null, callbackId: null,
      session: { id: 'aaaaaaaa-0000-4000-8000-000000000001', createdAt: '2026-12-13T22:08:29.565345Z', departmentId: 'dep-1', userId: '00000000-0000-0000-0000-000000000000', number: '2026121300001', utm: null },
      channel: { id: 'canal-1', key: '5500000000000', platform: 'WhatsApp', displayName: '(00) 0000-0000' },
      contact: { id: 'contato-1', name: 'Fulano Teste', 'first-name': 'Fulano', phonenumber: '+55|48999990000', email: null, tags: ['x'], metadata: {} },
      questions: {}, menus: {}, templates: {}, metadata: {}, lastContactMessage: 'oi',
      lastMessage: { id: 'msg-1', createdAt: '2026-12-13T22:08:29.669Z', type: 'TEXT', text: 'oi', fileId: null, file: null },
      lastMessagesAggregated: { text: 'oi', files: [] }, senderId: null, ...mud,
    });
    const canal = new CanalUppChannel(cliente);

    it('normaliza sessão, canal, contato (telefone sem "|") e a última mensagem', () => {
      expect(canal.entrada.normalizar(eventoReal())).toEqual({
        canalRef: 'canal-1',
        conversaId: 'aaaaaaaa-0000-4000-8000-000000000001',
        contato: { id: 'contato-1', nome: 'Fulano Teste', telefone: '+5548999990000' },
        mensagem: { id: 'msg-1', texto: 'oi', tipo: 'texto' },
        recebidoEm: new Date('2026-12-13T22:08:29.669Z'),
      });
    });

    it('aceita contato sem nome e sem telefone, mensagem sem texto e tipo de mídia', () => {
      const m = canal.entrada.normalizar(eventoReal({ lastMessagesAggregated: { text: '', files: [] }, contact: { id: 'c-2', name: null, phonenumber: null }, lastMessage: { id: 'm-2', createdAt: '2026-12-13T22:08:29.669Z', type: 'AUDIO', text: null } }));
      expect(m.contato).toEqual({ id: 'c-2', nome: '' });
      expect(m.mensagem).toEqual({ id: 'm-2', texto: '', tipo: 'audio' });
      expect(canal.entrada.normalizar(eventoReal({ lastMessage: { id: 'm-3', type: 'IMAGE', text: null } })).mensagem.tipo).toBe('outro');
    });

    it('usa o texto agregado quando o contato mandou várias mensagens em sequência', () => {
      const m = canal.entrada.normalizar(eventoReal({ lastMessagesAggregated: { text: 'oi\ntudo bem?', files: [] }, lastMessage: { id: 'm-9', type: 'TEXT', text: 'tudo bem?' } }));
      expect(m.mensagem).toEqual({ id: 'm-9', texto: 'oi\ntudo bem?', tipo: 'texto' });
      expect(canal.entrada.normalizar(eventoReal({ lastMessagesAggregated: { text: '', files: [] } })).mensagem.texto).toBe('oi');
    });

    it('não aplica a janela de tempo ao evento real, mesmo com última mensagem antiga', () => {
      const antigo = eventoReal({ lastMessage: { id: 'm-velha', createdAt: '2020-01-01T00:00:00.000Z', type: 'TEXT', text: 'oi' } });
      expect(canal.entrada.validar({ cabecalhos: {}, corpo: antigo, corpoBruto: JSON.stringify(antigo) } as never, cred(), AGORA)).toMatchObject({ valido: true });
    });

    it('transferir: um único PUT /transfer (a despedida é do gateway), DEPARTMENT para equipe e USER para atendente', async () => {
      const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }));
      const c = new CanalUppChannel(new ClienteUppChannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
      expect((await c.acoes.transferir(cred(), 's-1', { tipo: 'equipe', id: 'equipe-1' })).sucesso).toBe(true);
      expect((await c.acoes.transferir(cred(), 's-1', { tipo: 'atendente', id: 'user-9' })).sucesso).toBe(true);
      const chamadas = fetchFn.mock.calls as unknown as Array<[string, RequestInit]>;
      expect(chamadas.map(([u, i]) => `${i.method} ${new URL(u).pathname}`)).toEqual(['PUT /chat/v1/session/s-1/transfer', 'PUT /chat/v1/session/s-1/transfer']);
      expect(JSON.parse(chamadas[0]![1].body as string)).toEqual({ type: 'DEPARTMENT', newDepartmentId: 'equipe-1' });
      expect(JSON.parse(chamadas[1]![1].body as string)).toEqual({ type: 'USER', newUserId: 'user-9' });
    });

    it('concluir: um único PUT /complete com a regra de CSAT escolhida', async () => {
      const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }));
      const c = new CanalUppChannel(new ClienteUppChannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
      for (const csat of ['INTERACTION_ONLY', 'ALWAYS', 'NEVER'] as const) expect((await c.acoes.concluir(cred(), 's-1', csat)).sucesso).toBe(true);
      const chamadas = fetchFn.mock.calls as unknown as Array<[string, RequestInit]>;
      expect(chamadas.map(([u, i]) => `${i.method} ${new URL(u).pathname}`)).toEqual(Array(3).fill('PUT /chat/v1/session/s-1/complete'));
      expect(chamadas.map(([, i]) => JSON.parse(i.body as string))).toEqual(
        ['INTERACTION_ONLY', 'ALWAYS', 'NEVER'].map((csatSurveyRule) => ({ reactivateOnNewMessage: false, stopBotInExecution: false, csatSurveyRule })),
      );
    });

    it('atualizarContato: PUT /core/v1/contact/phonenumber/{dígitos} com só o que muda, sem PhoneNumber, etiqueta só acrescenta', async () => {
      const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }));
      const c = new CanalUppChannel(new ClienteUppChannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
      const r = await c.acoes.atualizarContato(cred(), 's-1', '+55 (48) 99999-0000', { nome: 'Ana', etiquetaId: 'tag-1', campo: { chave: 'cidade', valor: 'Floripa' } });
      expect(r.sucesso).toBe(true);
      const [url, init] = (fetchFn.mock.calls as unknown as Array<[string, RequestInit]>)[0]!;
      expect(`${init.method} ${new URL(url).pathname}`).toBe('PUT /core/v1/contact/phonenumber/5548999990000');
      const corpo = JSON.parse(init.body as string);
      expect(corpo.fields).toEqual(['Name', 'Tags', 'CustomFields']);
      expect(corpo.fields).not.toContain('PhoneNumber');
      expect(corpo).toMatchObject({ name: 'Ana', tagIds: ['tag-1'], customFields: { cidade: 'Floripa' }, options: { tagsOperation: 'InsertIfNotExists' } });
      expect(corpo.email).toBeUndefined();
      // Sem telefone no evento: nada é chamado e a falha é definitiva (não se sabe de quem é o contato).
      fetchFn.mockClear();
      expect((await c.acoes.atualizarContato(cred(), 's-1', null, { nome: 'Ana' })).sucesso).toBe(false);
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('recusa ids que mudariam o caminho e evento sem última mensagem', () => {
      expect(() => canal.entrada.normalizar(eventoReal({ sessionId: '..' }))).toThrow(ErroPayloadInvalido);
      expect(() => canal.entrada.normalizar(eventoReal({ sessionId: 'a/b' }))).toThrow(ErroPayloadInvalido);
      expect(() => canal.entrada.normalizar(eventoReal({ lastMessage: undefined }))).toThrow(ErroPayloadInvalido);
    });
  });

  it('em demonstração devolve SEMPRE o canal simulado, mesmo para uppchannel e o valor gravado', () => {
    const f = new CanalFactoryImpl(ambiente(true), new RegistroCanalSimulado(), cliente);
    for (const t of ['uppchannel', CANAL_UPPCHANNEL_GRAVADO, 'simulado'] as const) expect(f.obter(t).tipo).toBe('simulado');
  });

  it('fora da demonstração resolve por tipo (o valor gravado e uppchannel usam o mesmo adaptador)', () => {
    const f = new CanalFactoryImpl(ambiente(false), new RegistroCanalSimulado(), cliente);
    expect(f.obter('uppchannel').tipo).toBe('uppchannel');
    expect(f.obter(CANAL_UPPCHANNEL_GRAVADO)).toBe(f.obter('uppchannel'));
    expect(f.obter('simulado').tipo).toBe('simulado');
    expect(() => f.obter('whatsapp' as never)).toThrow();
  });
});

describe('envio: enfileirar e executar o job', () => {
  const ctx = ContextoAcesso.doJob(tenantId, 'j1');

  it('enfileira com chave de idempotência prefixada, prioridade 0 e sem atraso por padrão', async () => {
    const enfileirar = vi.fn(async () => ({ id: 'job-1', duplicado: false }));
    const uc = new EnfileirarEnvioUseCase({ enfileirar } as unknown as FilaApi);
    const r = await uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: 'resposta:m-1' });
    expect(r).toEqual({ jobId: 'job-1', duplicado: false });
    const entrada = (enfileirar.mock.calls[0] as unknown as [unknown, Record<string, unknown>])[1];
    expect(entrada).toMatchObject({ tipo: JOB_ENVIAR_MENSAGEM, prioridade: 0, chaveIdempotencia: 'envio:resposta:m-1', payload: { canalTipo: CANAL_UPPCHANNEL_GRAVADO, conversaId: 'c1', texto: 'Olá' }, camposSensiveis: ['texto'] });
    expect(entrada).not.toHaveProperty('executarApos');
  });

  it('passa o agenteId explicitamente à fila (e não o inventa quando ele não vem)', async () => {
    const enfileirar = vi.fn(async () => ({ id: 'job-1', duplicado: false }));
    const uc = new EnfileirarEnvioUseCase({ enfileirar } as unknown as FilaApi);
    await uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: 'k1', agenteId: 'ag-1' });
    await uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: 'k2' });
    const [com, sem] = enfileirar.mock.calls.map((c) => (c as unknown as [unknown, Record<string, unknown>])[1]);
    expect(com).toMatchObject({ agenteId: 'ag-1' });
    expect(sem).not.toHaveProperty('agenteId');
  });

  it('com atraso agenda executarApos; atraso inválido ou chave vazia é recusado', async () => {
    const enfileirar = vi.fn(async () => ({ id: 'job-1', duplicado: false }));
    const uc = new EnfileirarEnvioUseCase({ enfileirar } as unknown as FilaApi);
    const antes = Date.now();
    await uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'Olá' }, { chaveIdempotencia: 'k', atrasoSegundos: 30 });
    const quando = ((enfileirar.mock.calls[0] as unknown as [unknown, { executarApos: Date }])[1]).executarApos.getTime();
    expect(quando).toBeGreaterThanOrEqual(antes + 30_000);
    expect(quando).toBeLessThan(antes + 31_000);
    await expect(uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'x' }, { chaveIdempotencia: 'k', atrasoSegundos: -1 })).rejects.toThrow();
    await expect(uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: 'x' }, { chaveIdempotencia: ' ' })).rejects.toThrow();
    await expect(uc.executar(ctx, CANAL_UPPCHANNEL_GRAVADO, { conversaId: 'c1', texto: '  ' }, { chaveIdempotencia: 'k' })).rejects.toThrow();
  });

  const credenciais = { executar: async () => cred() } as unknown as ObterCredenciaisCanalUseCase;
  const SEM_FILA = {} as unknown as EnfileirarEnvioUseCase;
  const FILA_VAZIA = { existeAtividadeNaConversa: async () => false } as unknown as FilaApi;
  const SEM_EVENTOS = { emitir: () => undefined } as unknown as EmissorEventos;
  const fabricaCom = (enviar: Canal['saida']['enviarMensagem']) => ({ obter: () => ({ saida: { enviarMensagem: enviar } }) as unknown as Canal });

  it('4xx vira ErroJobPermanente; transitório lança erro comum (a fila repete); sucesso não lança', async () => {
    const payload = { canalTipo: CANAL_UPPCHANNEL_GRAVADO, conversaId: 'c1', texto: 'SEGREDO-DA-MENSAGEM' };
    const permanente = new EnviarMensagemUseCase(fabricaCom(async () => ({ sucesso: false, detalhe: 'O UppChannel recusou (HTTP 400).' })), credenciais, SEM_FILA, SEM_EVENTOS, FILA_VAZIA);
    await expect(permanente.executar(ctx, payload)).rejects.toBeInstanceOf(ErroJobPermanente);
    const transitorio = new EnviarMensagemUseCase(fabricaCom(async () => ({ sucesso: false, detalhe: 'UppChannel fora (HTTP 503).', transitorio: true })), credenciais, SEM_FILA, SEM_EVENTOS, FILA_VAZIA);
    const erro = await transitorio.executar(ctx, payload).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(ErroJobPermanente);
    expect(String((erro as Error).message)).not.toContain('SEGREDO');
    const ok = new EnviarMensagemUseCase(fabricaCom(async () => ({ sucesso: true, detalhe: 'ok' })), credenciais, SEM_FILA, SEM_EVENTOS, FILA_VAZIA);
    await expect(ok.executar(ctx, payload)).resolves.toBeUndefined();
  });

  it('payload inválido é falha definitiva', async () => {
    const uc = new EnviarMensagemUseCase(fabricaCom(async () => ({ sucesso: true, detalhe: '' })), credenciais, SEM_FILA, SEM_EVENTOS, FILA_VAZIA);
    await expect(uc.executar(ctx, { canalTipo: 'x' })).rejects.toBeInstanceOf(ErroJobPermanente);
  });

  describe('sequência de mensagens (encadeada, em ordem)', () => {
    const credSeq = { executar: async () => cred() } as unknown as ObterCredenciaisCanalUseCase;
    const INICIO = new Date(Date.now() - 60_000).toISOString();
    const seq = (restantes: string[], indice = 0, extra: Record<string, unknown> = {}) => ({
      canalTipo: CANAL_UPPCHANNEL_GRAVADO, conversaId: 'c1', texto: 'SEGREDO-1', restantes,
      sequencia: { chave: 'resp:m1', indice, total: indice + 1 + restantes.length, atrasoSegundos: 5, inicio: INICIO, ...extra },
    });
    const montarSeq = (enviar: Canal['saida']['enviarMensagem'], atividadeNova = false) => {
      const enfileirar = vi.fn(async () => ({ id: 'j2', duplicado: false }));
      const eventos: unknown[] = [];
      const existe = vi.fn(async () => atividadeNova);
      const fila = new EnfileirarEnvioUseCase({ enfileirar } as unknown as FilaApi);
      const uc = new EnviarMensagemUseCase(
        { obter: () => ({ saida: { enviarMensagem: enviar } }) as unknown as Canal },
        credSeq,
        fila,
        { emitir: (e: unknown) => eventos.push(e) } as unknown as EmissorEventos,
        { existeAtividadeNaConversa: existe } as unknown as FilaApi,
      );
      return { uc, enfileirar, eventos, existe };
    };
    const ok = async () => ({ sucesso: true, detalhe: 'ok' });

    it('enfileira a próxima parte SÓ depois de enviar a atual, com atraso, chave encadeada e restantes sensíveis', async () => {
      const ordem: string[] = [];
      const { uc, enfileirar } = montarSeq(async () => { ordem.push('enviou'); return { sucesso: true, detalhe: 'ok' }; });
      enfileirar.mockImplementation(async () => { ordem.push('enfileirou'); return { id: 'j2', duplicado: false }; });
      const antes = Date.now();
      await uc.executar(ctx, seq(['SEGREDO-2', 'SEGREDO-3']));
      expect(ordem).toEqual(['enviou', 'enfileirou']);
      const [, entrada] = enfileirar.mock.calls[0] as unknown as [unknown, { payload: Record<string, any>; chaveIdempotencia: string; executarApos: Date; camposSensiveis: string[] }];
      expect(entrada.chaveIdempotencia).toBe('envio:seq:1:resp:m1');
      expect(entrada.payload.texto).toBe('SEGREDO-2');
      expect(entrada.payload.restantes).toEqual(['SEGREDO-3']);
      expect(entrada.payload.sequencia).toMatchObject({ indice: 1, total: 3, atrasoSegundos: 5 });
      expect(JSON.stringify(entrada.payload.sequencia)).not.toContain('SEGREDO');
      expect(entrada.camposSensiveis).toEqual(['texto', 'restantes']);
      expect(entrada.executarApos.getTime()).toBeGreaterThanOrEqual(antes + 5000);
    });

    it('a chave das partes seguintes não colide com uma resposta cujo id externo termina em `:<n>`', async () => {
      const { chaveDaParte } = await import('../domain/envio-job');
      expect(chaveDaParte('resp:m1', 0)).toBe('resp:m1');
      expect(chaveDaParte('resp:m1', 1)).not.toBe('resp:m1:1');
      expect(`envio:${chaveDaParte('resp:m1', 1)}`).not.toBe('envio:resp:m1:1');
    });

    it('com atividade mais nova na conversa, as partes restantes saem sem o atraso de digitação, em ordem e sem descartar nenhuma', async () => {
      const { uc, enfileirar, existe } = montarSeq(ok, true);
      const antes = Date.now();
      await uc.executar(ctx, seq(['SEGREDO-2', 'SEGREDO-3']));
      expect(existe).toHaveBeenCalledWith(expect.anything(), 'c1', new Date(INICIO), ['canais.enviar_mensagem']);
      const [, entrada] = enfileirar.mock.calls[0] as unknown as [unknown, { payload: Record<string, any>; executarApos?: Date }];
      expect(entrada.executarApos).toBeUndefined();
      expect(entrada.payload.texto).toBe('SEGREDO-2');
      expect(entrada.payload.restantes).toEqual(['SEGREDO-3']);
      expect(Date.now() - antes).toBeLessThan(2000);
    });

    it('a consulta de atividade nova que falha não atrapalha: vale o atraso normal', async () => {
      const t = montarSeq(ok);
      t.existe.mockRejectedValue(new Error('banco'));
      await t.uc.executar(ctx, seq(['SEGREDO-2']));
      expect((t.enfileirar.mock.calls[0] as unknown as [unknown, { executarApos: Date }])[1].executarApos).toBeInstanceOf(Date);
    });

    it('última parte não enfileira nada; sem `sequencia` o job é o de sempre', async () => {
      const { uc, enfileirar } = montarSeq(ok);
      await uc.executar(ctx, seq([], 2));
      await uc.executar(ctx, { canalTipo: CANAL_UPPCHANNEL_GRAVADO, conversaId: 'c1', texto: 'x' });
      expect(enfileirar).not.toHaveBeenCalled();
    });

    it('falha transitória repete só a parte (nada enfileirado); definitiva emite a interrupção sem texto e com a contagem', async () => {
      const t = montarSeq(async () => ({ sucesso: false, detalhe: 'fora (HTTP 503).', transitorio: true }));
      await expect(t.uc.executar(ctx, seq(['SEGREDO-2']), { id: 'j', tipo: 'x', tentativa: 2 })).rejects.toThrow();
      expect(t.enfileirar).not.toHaveBeenCalled();
      expect(t.eventos).toHaveLength(0);
      // Esgotou as tentativas: interrompe.
      await expect(t.uc.executar(ctx, seq(['SEGREDO-2', 'SEGREDO-3'], 1, { agenteId: '3f0c1d1e-0000-4000-8000-000000000001' }), { id: 'j', tipo: 'x', tentativa: MAX_TENTATIVAS })).rejects.toThrow();
      expect(t.eventos).toHaveLength(1);
      expect(JSON.stringify(t.eventos)).not.toContain('SEGREDO');
      expect(t.eventos[0]).toMatchObject({ nome: 'canais.sequencia_interrompida', dados: { indice: 1, total: 4, naoEnviadas: 2 } });
      const p = montarSeq(async () => ({ sucesso: false, detalhe: 'recusou (HTTP 400).' }));
      await expect(p.uc.executar(ctx, seq(['SEGREDO-2']))).rejects.toBeInstanceOf(ErroJobPermanente);
      expect(p.eventos).toHaveLength(1);
      expect(p.enfileirar).not.toHaveBeenCalled();
    });

    it('falha definitiva da ÚLTIMA parte não é interrupção (não há parte que deixe de sair)', async () => {
      const p = montarSeq(async () => ({ sucesso: false, detalhe: 'recusou (HTTP 400).' }));
      await expect(p.uc.executar(ctx, seq([], 2))).rejects.toBeInstanceOf(ErroJobPermanente);
      expect(p.eventos).toHaveLength(0);
    });

    it('falha ao enfileirar a próxima: repete a parte e, na última tentativa, audita a interrupção', async () => {
      const { uc, enfileirar, eventos } = montarSeq(ok);
      enfileirar.mockRejectedValue(new Error('banco fora'));
      await expect(uc.executar(ctx, seq(['SEGREDO-2']), { id: 'j', tipo: 'x', tentativa: 1 })).rejects.toThrow('banco fora');
      expect(enfileirar).toHaveBeenCalledTimes(3);
      expect(eventos).toHaveLength(0);
      await expect(uc.executar(ctx, seq(['SEGREDO-2']), { id: 'j', tipo: 'x', tentativa: MAX_TENTATIVAS })).rejects.toThrow('banco fora');
      expect(eventos).toHaveLength(1);
      expect(eventos[0]).toMatchObject({ dados: { naoEnviadas: 1 } });
    });

    it('lease expirado (a fila desiste do job): o listener emite a interrupção só se há partes seguintes', () => {
      const emitidos: unknown[] = [];
      const l = new SequenciaJobFalhouListener({ emitir: (e: unknown) => emitidos.push(e) } as unknown as EmissorEventos);
      const evento = (sequencia: unknown, tipo = 'canais.enviar_mensagem') => ({ nome: 'fila.job_falhou', tenantId: 't1', dados: { tipo, payloadResidual: { canalTipo: CANAL_UPPCHANNEL_GRAVADO, sequencia } } });
      const base = { chave: 'resp:m1', total: 3, atrasoSegundos: 0, inicio: INICIO };
      l.aoFalharJob(evento({ ...base, indice: 1 }) as never);
      expect(emitidos).toHaveLength(1);
      expect(emitidos[0]).toMatchObject({ nome: 'canais.sequencia_interrompida', tenantId: 't1', dados: { indice: 1, total: 3, naoEnviadas: 1 } });
      l.aoFalharJob(evento({ ...base, indice: 2 }) as never); // última parte: nada deixa de sair
      l.aoFalharJob(evento({ ...base, indice: 0 }, 'outro.tipo') as never);
      l.aoFalharJob(evento(undefined) as never);
      expect(emitidos).toHaveLength(1);
    });

    it('`sequencia` do EnfileirarEnvio: só o 1º job nasce, com a chave de hoje, a 1ª parte e metadados sem texto', async () => {
      const enfileirar = vi.fn(async () => ({ id: 'j1', duplicado: false }));
      const uc = new EnfileirarEnvioUseCase({ enfileirar } as unknown as FilaApi);
      await uc.sequencia(ctx, 'simulado', { conversaId: 'c1', partes: ['A', 'B', 'C'] }, { chaveIdempotencia: 'resp:m1', atrasoSegundos: 3 });
      expect(enfileirar).toHaveBeenCalledTimes(1);
      const [, e] = enfileirar.mock.calls[0] as unknown as [unknown, { payload: Record<string, any>; chaveIdempotencia: string }];
      expect(e.chaveIdempotencia).toBe('envio:resp:m1');
      expect(e.payload).toMatchObject({ texto: 'A', restantes: ['B', 'C'], sequencia: { indice: 0, total: 3, atrasoSegundos: 3 } });
      expect(JSON.stringify(e.payload.sequencia)).not.toMatch(/"[BC]"/);
      await uc.sequencia(ctx, 'simulado', { conversaId: 'c1', partes: ['só'] }, { chaveIdempotencia: 'resp:m2' });
      expect((enfileirar.mock.calls[1] as unknown as [unknown, { payload: Record<string, unknown> }])[1].payload).not.toHaveProperty('sequencia');
      await expect(uc.sequencia(ctx, 'simulado', { conversaId: 'c1', partes: [] }, { chaveIdempotencia: 'k' })).rejects.toThrow();
      await expect(uc.sequencia(ctx, 'simulado', { conversaId: 'c1', partes: Array(7).fill('x') }, { chaveIdempotencia: 'k' })).rejects.toThrow();
    });
  });
});
