import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { CSAT_PADRAO } from '../../../compartilhado/domain/config-acoes';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ListarCatalogoCanalUseCase, VALIDADE_CATALOGO_MS } from '../application/use-cases/listar-catalogo-canal.use-case';
import type { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import type { Canal, CredenciaisCanal, ResultadoPainel } from '../domain/canal';
import { CanalSimulado, CATALOGO_SIMULADO, PAINEIS_SIMULADOS } from '../infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../infrastructure/adapters/simulado/registro-simulado';
import { CanalUppchannel } from '../infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../infrastructure/adapters/uppchannel/cliente-uppchannel';
import {
  lerIdDoCard,
  lerMotivosDePerda,
  lerPainel,
  requisicaoAnotarCard,
  requisicaoConcluir,
  requisicaoCriarCard,
  requisicaoEnviarMensagem,
  requisicaoListarCatalogo,
  requisicaoMotivosDePerda,
  requisicaoMoverCard,
  requisicaoObterPainel,
  requisicaoResultadoCard,
  requisicaoTransferir,
} from '../infrastructure/adapters/uppchannel/mapeamento-uppchannel';

Logger.overrideLogger(false);

const tenantId = randomUUID();
const cred = (m: Partial<CredenciaisCanal> = {}): CredenciaisCanal => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test', ...m });
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });
const canalCom = (fetchFn: (...a: unknown[]) => Promise<Response>) => new CanalUppchannel(new ClienteUppchannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
type Chamada = [string, RequestInit];
const corpoDe = (c: Chamada) => JSON.parse(String(c[1].body)) as Record<string, unknown>;

describe('CRM no Uppchannel: requisições', () => {
  it('listagem de painéis com página de 100; painel e motivos de perda por id (codificado)', () => {
    expect(requisicaoListarCatalogo('paineis', 2)).toEqual({ metodo: 'GET', caminho: '/crm/v2/panel?PageSize=100&PageNumber=2' });
    expect(requisicaoObterPainel('p 1/2')).toEqual({ metodo: 'GET', caminho: '/crm/v1/panel/p%201%2F2' });
    expect(requisicaoMotivosDePerda('p1')).toEqual({ metodo: 'GET', caminho: '/crm/v1/panel/p1/lost-reason' });
  });

  it('criar card: POST /crm/v2/panel/card com etapa, título, descrição, contato e sessão; sem etiquetas', () => {
    const r = requisicaoCriarCard({ etapaId: 'et-1', titulo: 'Lead', descricao: 'Quer proposta', contatoId: 'c-9', conversaId: 's-1' });
    expect(r).toEqual({ metodo: 'POST', caminho: '/crm/v2/panel/card', corpo: { stepId: 'et-1', title: 'Lead', description: 'Quer proposta', contactIds: ['c-9'], sessionId: 's-1' } });
    expect(JSON.stringify(r)).not.toMatch(/tag/i);
    expect(requisicaoCriarCard({ etapaId: 'e', titulo: 't', descricao: null, contatoId: null, conversaId: 's' }).corpo).toMatchObject({ description: '', contactIds: [] });
  });

  it('mover, ganho e perdido: PUT /crm/v3/panel/card/{id} só com os campos que mudam e NUNCA etiquetas ou opções', () => {
    expect(requisicaoMoverCard('card-1', 'et-3')).toEqual({ metodo: 'PUT', caminho: '/crm/v3/panel/card/card-1', corpo: { fields: ['StepId'], stepId: 'et-3' } });
    expect(requisicaoResultadoCard('card-1', 'ganho', null).corpo).toEqual({ fields: ['Status'], status: 'WON' });
    expect(requisicaoResultadoCard('card-1', 'perdido', 'mot-5').corpo).toEqual({ fields: ['Status', 'LostReasonId'], status: 'LOST', lostReasonId: 'mot-5' });
    for (const r of [requisicaoMoverCard('c', 'e'), requisicaoResultadoCard('c', 'ganho', null), requisicaoResultadoCard('c', 'perdido', 'm')]) {
      expect(JSON.stringify(r.corpo)).not.toMatch(/tag|options|upsert/i);
    }
  });

  it('anotar: POST /crm/v1/panel/card/{cardId}/note { text }', () => {
    expect(requisicaoAnotarCard('card-1', 'Nota')).toEqual({ metodo: 'POST', caminho: '/crm/v1/panel/card/card-1/note', corpo: { text: 'Nota' } });
  });
});

describe('CRM no Uppchannel: leitura tolerante (A CONFIRMAR)', () => {
  it('id do card na raiz, em data/item/card, número vira texto; sem id ou perigoso: null', () => {
    expect(lerIdDoCard({ id: 'c1' })).toBe('c1');
    expect(lerIdDoCard({ data: { id: 42 } })).toBe('42');
    expect(lerIdDoCard({ card: { id: 'c2' } })).toBe('c2');
    expect(lerIdDoCard({ nada: 1 })).toBeNull();
    expect(lerIdDoCard({ id: '../x' })).toBeNull();
    expect(lerIdDoCard(null)).toBeNull();
  });

  it('painel com steps (name ou title), na raiz ou em envelope; sem steps ou sem nome: null', () => {
    expect(lerPainel({ id: 'p1', name: 'Vendas', steps: [{ id: 's1', name: 'Novo' }, { id: 2, title: 'Fechado' }, { id: 's3' }] }, 'p1')).toEqual({
      id: 'p1',
      nome: 'Vendas',
      etapas: [{ id: 's1', nome: 'Novo' }, { id: '2', nome: 'Fechado' }],
    });
    expect(lerPainel({ data: { title: 'Pós-venda', steps: [] } }, 'px')).toEqual({ id: 'px', nome: 'Pós-venda', etapas: [] });
    expect(lerPainel({ id: 'p1', name: 'Vendas' }, 'p1')).toBeNull();
    expect(lerPainel({ steps: [] }, 'p1')).toBeNull();
    expect(lerPainel({ id: 'p', name: 'V', steps: [{ nome: 'sem id' }] }, 'p')).toBeNull();
    expect(lerPainel([], 'p')).toBeNull();
  });

  it('motivos de perda: lista direta, items, data ou lostReasons; formato inesperado: null; vazio é válido', () => {
    expect(lerMotivosDePerda([{ id: 'm1', name: 'Preço' }])).toEqual([{ id: 'm1', nome: 'Preço' }]);
    expect(lerMotivosDePerda({ items: [{ id: 'm1', title: 'Preço' }] })).toEqual([{ id: 'm1', nome: 'Preço' }]);
    expect(lerMotivosDePerda({ lostReasons: [{ id: 'm1', name: 'Preço' }] })).toHaveLength(1);
    expect(lerMotivosDePerda({ items: [] })).toEqual([]);
    expect(lerMotivosDePerda({ x: 1 })).toBeNull();
    expect(lerMotivosDePerda([{ semId: 1 }])).toBeNull();
  });
});

describe('CRM no Uppchannel: adaptador', () => {
  it('criar card: lê o id da resposta e devolve o cardId; 2xx sem id vira "não confirmada"; 4xx recusa clara; 5xx incerta', async () => {
    const ok = vi.fn(async () => resposta(200, { id: 'card-9' }));
    const r = await canalCom(ok).acoes.criarCard(cred(), { etapaId: 'et-1', titulo: 'T', descricao: null, contatoId: 'c-1', conversaId: 's-1' });
    expect(r).toMatchObject({ sucesso: true, cardId: 'card-9' });
    const c = ok.mock.calls[0] as unknown as Chamada;
    expect(c[0]).toBe('https://uppchannel.exemplo.test/crm/v2/panel/card');
    expect(c[1].method).toBe('POST');
    expect(corpoDe(c)).toMatchObject({ stepId: 'et-1', contactIds: ['c-1'], sessionId: 's-1' });

    const semId = await canalCom(async () => resposta(200, {})).acoes.criarCard(cred(), { etapaId: 'e', titulo: 'T', descricao: null, contatoId: null, conversaId: 's' });
    expect(semId).toMatchObject({ sucesso: false, incerta: true });
    expect(semId.detalhe).toMatch(/não confirmada/i);
    const recusa = await canalCom(async () => resposta(400, { erro: 'x' })).acoes.criarCard(cred(), { etapaId: 'e', titulo: 'T', descricao: null, contatoId: null, conversaId: 's' });
    expect(recusa).toMatchObject({ sucesso: false });
    expect(recusa.incerta).toBeUndefined();
    const incerta = await canalCom(async () => resposta(503)).acoes.criarCard(cred(), { etapaId: 'e', titulo: 'T', descricao: null, contatoId: null, conversaId: 's' });
    expect(incerta).toMatchObject({ sucesso: false, incerta: true });
  });

  it('mover, anotar e resultado chamam o caminho certo e recusam id de card perigoso sem chamar a rede; sem token não chama', async () => {
    const f = vi.fn(async () => resposta(200, {}));
    const canal = canalCom(f);
    expect((await canal.acoes.moverCard(cred(), 'card-1', 'et-3')).sucesso).toBe(true);
    expect((await canal.acoes.anotarCard(cred(), 'card-1', 'Nota')).sucesso).toBe(true);
    expect((await canal.acoes.marcarResultadoCard(cred(), 'card-1', 'perdido', 'm-1')).sucesso).toBe(true);
    const chamadas = f.mock.calls as unknown as Chamada[];
    expect(chamadas.map((c) => [c[1].method, new URL(c[0]).pathname])).toEqual([
      ['PUT', '/crm/v3/panel/card/card-1'],
      ['POST', '/crm/v1/panel/card/card-1/note'],
      ['PUT', '/crm/v3/panel/card/card-1'],
    ]);
    expect(corpoDe(chamadas[2]!)).toEqual({ fields: ['Status', 'LostReasonId'], status: 'LOST', lostReasonId: 'm-1' });
    f.mockClear();
    expect((await canal.acoes.moverCard(cred(), '../x', 'e')).sucesso).toBe(false);
    expect((await canal.acoes.anotarCard(cred({ uppchannelToken: null }), 'c', 't')).sucesso).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('obterPainel: duas consultas (painel e motivos) montadas em um painel; qualquer falha ou formato inesperado: sucesso false', async () => {
    const f = vi.fn(async (url: unknown) =>
      String(url).endsWith('/lost-reason') ? resposta(200, { items: [{ id: 'm1', name: 'Preço' }] }) : resposta(200, { id: 'p1', name: 'Vendas', steps: [{ id: 's1', name: 'Novo' }] }),
    );
    const r = await canalCom(f).catalogo.obterPainel(cred(), 'p1');
    expect(r).toEqual({ sucesso: true, painel: { id: 'p1', nome: 'Vendas', etapas: [{ id: 's1', nome: 'Novo' }], motivosPerda: [{ id: 'm1', nome: 'Preço' }] } });
    expect((f.mock.calls as unknown as Chamada[]).map((c) => new URL(c[0]).pathname)).toEqual(['/crm/v1/panel/p1', '/crm/v1/panel/p1/lost-reason']);

    const painelRuim = await canalCom(async () => resposta(200, { qualquer: 1 })).catalogo.obterPainel(cred(), 'p1');
    expect(painelRuim).toEqual({ sucesso: false, painel: null, falha: { etapa: 'painel', categoria: 'painel_formato', status: 200, duracaoMs: expect.any(Number) } });
    const semMotivos = await canalCom(async (url) => (String(url).endsWith('/lost-reason') ? resposta(500) : resposta(200, { name: 'V', steps: [] }))).catalogo.obterPainel(cred(), 'p1');
    expect(semMotivos.sucesso).toBe(false);
    const f2 = vi.fn(async () => resposta(200, {}));
    expect((await canalCom(f2).catalogo.obterPainel(cred({ uppchannelToken: null }), 'p1')).sucesso).toBe(false);
    expect((await canalCom(f2).catalogo.obterPainel(cred(), '../x')).sucesso).toBe(false);
    expect(f2).not.toHaveBeenCalled();
    expect((await canalCom(async () => { throw new Error('rede'); }).catalogo.obterPainel(cred(), 'p1')).sucesso).toBe(false);
  });

  it('obterPainel (4.12): a falha diz a etapa, a categoria, o status e o tempo, sem corpo nem id; sucesso e pré-checagens não trazem falha', async () => {
    const PAINEL_OK = { id: 'p1', name: 'Vendas', steps: [{ id: 's1', name: 'Novo' }] };
    const MOTIVOS_OK = { items: [{ id: 'm1', name: 'Preço' }] };
    const com = (painel: () => Promise<Response>, motivos: () => Promise<Response> = async () => resposta(200, MOTIVOS_OK)) =>
      canalCom(async (url) => (String(url).endsWith('/lost-reason') ? motivos() : painel())).catalogo.obterPainel(cred(), 'p1');
    const tempo = async () => {
      throw Object.assign(new Error('prazo'), { name: 'TimeoutError' });
    };
    const rede = async () => {
      throw new TypeError('fetch failed');
    };
    const casos: Array<[string, Promise<{ sucesso: boolean; falha?: unknown }>, { etapa: string; categoria: string; status: number | null }]> = [
      ['painel 401', com(async () => resposta(401)), { etapa: 'painel', categoria: 'painel_http', status: 401 }],
      ['painel 403', com(async () => resposta(403)), { etapa: 'painel', categoria: 'painel_http', status: 403 }],
      ['painel 404', com(async () => resposta(404)), { etapa: 'painel', categoria: 'painel_http', status: 404 }],
      ['painel 429', com(async () => resposta(429)), { etapa: 'painel', categoria: 'painel_http', status: 429 }],
      ['painel 500', com(async () => resposta(500)), { etapa: 'painel', categoria: 'painel_http', status: 500 }],
      ['painel sem steps', com(async () => resposta(200, { name: 'Vendas', stages: [] })), { etapa: 'painel', categoria: 'painel_formato', status: 200 }],
      ['painel sem prazo', com(tempo), { etapa: 'painel', categoria: 'timeout', status: null }],
      ['painel sem rede', com(rede), { etapa: 'painel', categoria: 'rede', status: null }],
      ['motivos 404', com(async () => resposta(200, PAINEL_OK), async () => resposta(404)), { etapa: 'motivos', categoria: 'motivos_http', status: 404 }],
      ['motivos 500', com(async () => resposta(200, PAINEL_OK), async () => resposta(500)), { etapa: 'motivos', categoria: 'motivos_http', status: 500 }],
      ['motivos fora do formato', com(async () => resposta(200, PAINEL_OK), async () => resposta(200, { reasons: 'x' })), { etapa: 'motivos', categoria: 'motivos_formato', status: 200 }],
      ['motivos sem prazo', com(async () => resposta(200, PAINEL_OK), tempo), { etapa: 'motivos', categoria: 'timeout', status: null }],
      ['motivos sem rede', com(async () => resposta(200, PAINEL_OK), rede), { etapa: 'motivos', categoria: 'rede', status: null }],
    ];
    for (const [nome, p, esperado] of casos) {
      const r = await p;
      expect(r, nome).toMatchObject({ sucesso: false, painel: null, falha: { ...esperado, duracaoMs: expect.any(Number) } });
      expect(Object.keys((r as { falha: object }).falha).sort(), nome).toEqual(['categoria', 'duracaoMs', 'etapa', 'status']);
    }
    // Retorno de sucesso e das pré-checagens: exatamente como antes (sem `falha`).
    expect(await com(async () => resposta(200, PAINEL_OK))).toEqual({ sucesso: true, painel: { id: 'p1', nome: 'Vendas', etapas: [{ id: 's1', nome: 'Novo' }], motivosPerda: [{ id: 'm1', nome: 'Preço' }] } });
    expect(await canalCom(async () => resposta(200)).catalogo.obterPainel(cred({ uppchannelToken: null }), 'p1')).toEqual({ sucesso: false, painel: null });
    expect(await canalCom(async () => resposta(200)).catalogo.obterPainel(cred(), '../x')).toEqual({ sucesso: false, painel: null });
  });

  it('listar painéis usa o mesmo leitor tolerante (name ou title)', async () => {
    const r = await canalCom(async () => resposta(200, { items: [{ id: 'p1', title: 'Vendas' }], hasMorePages: false })).catalogo.listar(cred(), 'paineis');
    expect(r).toEqual({ sucesso: true, itens: [{ id: 'p1', nome: 'Vendas' }] });
  });
});

describe('CRM no canal simulado (demonstração)', () => {
  it('lista fictícia: painel Vendas com Novo, Em negociação, Proposta enviada e motivos Preço e Sem interesse', async () => {
    const c = new CanalSimulado(new RegistroCanalSimulado());
    expect((await c.catalogo.listar(cred(), 'paineis')).itens).toEqual(CATALOGO_SIMULADO.paineis);
    const p = await c.catalogo.obterPainel(cred(), 'demo-painel-vendas');
    expect(p.painel?.nome).toBe('Vendas');
    expect(p.painel?.etapas.map((e) => e.nome)).toEqual(['Novo', 'Em negociação', 'Proposta enviada']);
    expect(p.painel?.motivosPerda.map((e) => e.nome)).toEqual(['Preço', 'Sem interesse']);
    expect((await c.catalogo.obterPainel(cred(), 'outro')).sucesso).toBe(false);
    expect((await c.catalogo.obterPainel(cred(), '__proto__')).sucesso).toBe(false);
    // A cópia devolvida não altera o catálogo fixo.
    p.painel!.etapas.pop();
    expect(PAINEIS_SIMULADOS['demo-painel-vendas']!.etapas).toHaveLength(3);
  });

  it('as ações do CRM respondem sempre com sucesso e um id fictício, sem chamada externa', async () => {
    const a = new CanalSimulado(new RegistroCanalSimulado()).acoes;
    const criado = await a.criarCard(cred(), { etapaId: 'e', titulo: 't', descricao: null, contatoId: null, conversaId: 's' });
    expect(criado.sucesso).toBe(true);
    expect(criado.cardId).toMatch(/^demo-card-/);
    expect((await a.moverCard(cred(), 'c', 'e')).sucesso).toBe(true);
    expect((await a.anotarCard(cred(), 'c', 't')).sucesso).toBe(true);
    expect((await a.marcarResultadoCard(cred(), 'c', 'ganho', null)).sucesso).toBe(true);
  });
});

describe('ListarCatalogoCanalUseCase: CRM', () => {
  const ctx = (id = tenantId) => ContextoAcesso.sistema('t').paraTenant(id);
  const painel = { id: 'p1', nome: 'Vendas', etapas: [{ id: 's1', nome: 'Novo' }], motivosPerda: [{ id: 'm1', nome: 'Preço' }] };
  function montar(obter: () => Promise<ResultadoPainel>, credenciais: () => Promise<CredenciaisCanal> = async () => cred(), tipo = CANAL_UPPCHANNEL as string) {
    const canal = { tipo, catalogo: { listar: vi.fn(async () => ({ sucesso: true, itens: [{ id: 'p1', nome: 'Vendas' }] })), obterPainel: vi.fn(obter) } } as unknown as Canal;
    const uc = new ListarCatalogoCanalUseCase({ obter: () => canal } as never, { executar: vi.fn(credenciais) } as unknown as ObterCredenciaisCanalUseCase);
    return { uc, canal };
  }

  it('lista de painéis: { itens } e falha vira 503 CRM_INDISPONIVEL', async () => {
    const m = montar(async () => ({ sucesso: true, painel }));
    expect(await m.uc.executar(ctx(), 'paineis')).toEqual({ itens: [{ id: 'p1', nome: 'Vendas' }] });
    (m.canal.catalogo.listar as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ sucesso: false, itens: [] });
    await expect(m.uc.executar(ctx(randomUUID()), 'paineis')).rejects.toMatchObject({ codigo: 'CRM_INDISPONIVEL', status: 503 });
  });

  it('painel: devolve etapas e motivos, guarda 60 s por empresa e painel; falha vira 503 CRM_INDISPONIVEL e não entra no cache', async () => {
    const m = montar(async () => ({ sucesso: true, painel }));
    const t0 = 5_000_000;
    expect(await m.uc.obterPainel(ctx(), 'p1', t0)).toEqual(painel);
    await m.uc.obterPainel(ctx(), 'p1', t0 + VALIDADE_CATALOGO_MS - 1);
    expect(m.canal.catalogo.obterPainel).toHaveBeenCalledTimes(1);
    await m.uc.obterPainel(ctx(), 'p2', t0);
    await m.uc.obterPainel(ctx(randomUUID()), 'p1', t0);
    expect(m.canal.catalogo.obterPainel).toHaveBeenCalledTimes(3);

    let falha = true;
    const f = montar(async () => (falha ? { sucesso: false, painel: null } : { sucesso: true, painel }));
    await expect(f.uc.obterPainel(ctx(), 'p1', 1)).rejects.toMatchObject({ codigo: 'CRM_INDISPONIVEL', status: 503 });
    falha = false;
    expect(await f.uc.obterPainel(ctx(), 'p1', 2)).toEqual(painel);
  });

  it('falha do painel (4.12): registra etapa, categoria, status e tempo, sem id do painel, empresa ou token; a resposta continua 503 igual', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const empresa = randomUUID();
      const painelId = `painel-${randomUUID()}`;
      const m = montar(async () => ({ sucesso: false, painel: null, falha: { etapa: 'motivos', categoria: 'motivos_http', status: 404, duracaoMs: 37 } }));
      await expect(m.uc.obterPainel(ctx(empresa), painelId, 1)).rejects.toMatchObject({
        codigo: 'CRM_INDISPONIVEL',
        status: 503,
        message: 'Não foi possível ler o painel do CRM no momento. Tente novamente mais tarde.',
      });
      expect(aviso).toHaveBeenCalledTimes(1);
      const linha = String(aviso.mock.calls[0]![0]);
      expect(linha).toBe('Painel do CRM indisponível: etapa=motivos categoria=motivos_http status=404 duracaoMs=37.');
      for (const proibido of [empresa, painelId, 'tok']) expect(linha).not.toContain(proibido);

      aviso.mockClear();
      const semResposta = montar(async () => ({ sucesso: false, painel: null, falha: { etapa: 'painel', categoria: 'timeout', status: null, duracaoMs: 15000 } }));
      await expect(semResposta.uc.obterPainel(ctx(), 'p1', 1)).rejects.toMatchObject({ status: 503 });
      expect(String(aviso.mock.calls[0]![0])).toBe('Painel do CRM indisponível: etapa=painel categoria=timeout status=sem_resposta duracaoMs=15000.');
    } finally {
      aviso.mockRestore();
    }
  });

  it('sem token, erro de credenciais e exceção do canal: 503 sem vazar o token; canal simulado sem token funciona', async () => {
    await expect(montar(async () => ({ sucesso: true, painel }), async () => cred({ uppchannelToken: null })).uc.obterPainel(ctx(), 'p1')).rejects.toMatchObject({ status: 503 });
    const e = await montar(async () => ({ sucesso: true, painel }), async () => { throw new Error('tok-secreto'); }).uc.obterPainel(ctx(), 'p1').catch((x) => x);
    expect(e).toMatchObject({ codigo: 'CRM_INDISPONIVEL', status: 503 });
    expect(String(e.message)).not.toContain('tok-secreto');
    await expect(montar(async () => { throw new Error('boom'); }).uc.obterPainel(ctx(), 'p1')).rejects.toMatchObject({ codigo: 'CRM_INDISPONIVEL' });
    expect(await montar(async () => ({ sucesso: true, painel }), async () => cred({ uppchannelToken: null }), 'simulado').uc.obterPainel(ctx(), 'p1')).toEqual(painel);
  });
});

describe('segmento de sessão no caminho (conversa_id)', () => {
  it('id comum vai codificado; id que mudaria o caminho nunca vira requisição', () => {
    expect(requisicaoConcluir('sess-1', CSAT_PADRAO).caminho).toBe('/chat/v1/session/sess-1/complete');
    // SAU-1: a pesquisa de satisfação saiu da v2; a conclusão monta sempre csatSurveyRule NEVER.
    expect(requisicaoConcluir('sess-1', CSAT_PADRAO).corpo).toEqual({ reactivateOnNewMessage: false, stopBotInExecution: false, csatSurveyRule: 'NEVER' });
    expect(requisicaoEnviarMensagem('a:b', 'oi').caminho).toBe('/chat/v1/session/a%3Ab/message');
    for (const ruim of ['.', '..', 'a/b', 'a\\b', '../x', 'a b', 'a\u0000b', '', 'x'.repeat(201)]) {
      expect(() => requisicaoEnviarMensagem(ruim, 'oi'), ruim).toThrow();
      expect(() => requisicaoTransferir(ruim, { tipo: 'equipe', id: 'e1' }), ruim).toThrow();
      expect(() => requisicaoConcluir(ruim, CSAT_PADRAO), ruim).toThrow();
    }
  });
});
