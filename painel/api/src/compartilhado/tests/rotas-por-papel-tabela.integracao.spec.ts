// DEV-361, P13: a tabela rota x papel, escrita à mão, conferida por HTTP real com a sessão de cada papel. Rota nova que não esteja aqui falha:
// quem a cria decide quem passa. Os papéis MASTER, UPP e sem acesso são os de verdade (livro `upp_role_grants`), num banco DESCARTÁVEL.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { descobrirRotas, type RotaDescoberta } from './descobrir-rotas';
import { simularLeitor } from './leitor-simulado';

/** Colunas: M administrador (MASTER), U equipe (UPP), G gestor, L leitor. Quem não está na linha recebe 403. Sem acesso (`UPP_SEM_ACESSO`) não passa em nenhuma. */
const TABELA: Record<string, string> = {
  // A equipe trabalha nos agentes, nas bases e nos dados da empresa dos clientes.
  'GET /tenants': 'MU',
  'GET /tenants/:id': 'MU',
  'GET /tenants/:id/agents': 'MU',
  'POST /tenants/:id/agents': 'MU',
  'GET /tenants/:id/agents/:agentId': 'MU',
  'POST /tenants/:id/agents/:agentId/archive': 'MU',
  'PATCH /tenants/:id/agents/:agentId/draft': 'MU',
  'POST /tenants/:id/agents/:agentId/duplicate': 'MU',
  'PUT /tenants/:id/agents/:agentId/knowledge': 'MU',
  'POST /tenants/:id/agents/:agentId/publish': 'MU',
  'POST /tenants/:id/agents/:agentId/restore': 'MU',
  'GET /tenants/:id/agents/:agentId/draft-revisions': 'MU',
  'POST /tenants/:id/agents/:agentId/token-estimate': 'MU',
  'GET /tenants/:id/agents/:agentId/registro': 'MU',
  'GET /tenants/:id/agents/:agentId/review': 'MU',
  'GET /tenants/:id/agents/:agentId/validation': 'MU',
  'GET /tenants/:id/agents/:agentId/versions': 'MU',
  'GET /tenants/:id/agents/:agentId/versions/:n': 'MU',
  'POST /tenants/:id/agents/:agentId/versions/:n/restore': 'MU',
  'GET /tenants/:id/agents/:agentId/versions/compare': 'MU',
  'GET /tenants/:id/channel/agents': 'MU',
  'GET /tenants/:id/channel/crm/panels': 'MU',
  'GET /tenants/:id/channel/crm/panels/:painelId': 'MU',
  'GET /tenants/:id/channel/tags': 'MU',
  'GET /tenants/:id/channel/teams': 'MU',
  'GET /tenants/:id/empresa': 'MU',
  'PATCH /tenants/:id/empresa': 'MU',
  'POST /tenants/:id/empresa/discard': 'MU',
  'POST /tenants/:id/empresa/publish': 'MU',
  'GET /tenants/:id/empresa/registro': 'MU',
  'GET /tenants/:id/empresa/versions': 'MU',
  'GET /tenants/:id/empresa/versions/:numero': 'MU',
  'POST /tenants/:id/empresa/versions/:numero/restore': 'MU',
  'GET /tenants/:id/empresa/versions/compare': 'MU',
  'GET /tenants/:id/knowledge-bases': 'MU',
  'GET /tenants/:id/knowledge-bases/:baseId': 'MU',
  'GET /tenants/:id/knowledge-bases/:baseId/registro': 'MU',
  'GET /tenants/:id/knowledge-bases/:baseId/uso': 'MU',
  'GET /tenants/:id/knowledge-bases/uso/agentes': 'MU',
  'GET /tenants/:id/knowledge-bases/:baseId/revisions': 'MU',
  // A conversa de teste do agente pela Upp (DEV-361, entrega 6).
  'GET /tenants/:id/agents/:agentId/test': 'MU',
  'POST /tenants/:id/agents/:agentId/test/messages': 'MU',
  'POST /tenants/:id/agents/:agentId/test/restart': 'MU',
  'GET /tenants/:id/knowledge-bases/:baseId/test': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/test/questions': 'MU',
  'POST /tenants/:id/knowledge-bases': 'MU',
  'PATCH /tenants/:id/knowledge-bases/:baseId': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/archive': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/restore': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/items/document': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/items/link': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/items/faq': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/items/:itemId/archive': 'MU',
  'POST /tenants/:id/knowledge-bases/:baseId/items/:itemId/retry': 'MU',
  'PUT /tenants/:id/knowledge-bases/:baseId/items/:itemId': 'MU',
  // Levar os produtos e serviços do cadastro para a base (DEV-363): só a Upp age.
  'GET /tenants/:id/produtos-na-base': 'MU',
  'GET /tenants/:id/produtos-na-base/previa-corte': 'MU',
  'POST /tenants/:id/produtos-na-base/copiar': 'MU',
  'POST /tenants/:id/produtos-na-base/cortar': 'MU',
  'POST /tenants/:id/produtos-na-base/descartar': 'MU',
  'POST /tenants/:id/produtos-na-base/reverter': 'MU',
  'GET /tenants/:id/profiles': 'MU',
  'GET /tenants/:id/providers/disponiveis': 'MU',
  'GET /tenants/:id/skills': 'MU',
  // Qualquer papel com acesso.
  'GET /eventos': 'MUGL',
  // Só o administrador.
  'GET /ambiente': 'M',
  'GET /motor/saude': 'M',
  'POST /profiles': 'M',
  'PUT /profiles/:id': 'M',
  'PUT /profiles/:id/tenants': 'M',
  'GET /profiles/modelo': 'M',
  'GET /providers': 'M',
  'POST /providers': 'M',
  'DELETE /providers/:id': 'M',
  'PATCH /providers/:id': 'M',
  'GET /skills': 'M',
  'PATCH /skills/:chave': 'M',
  'POST /tenants': 'M',
  'PATCH /tenants/:id/acesso': 'M',
  'GET /tenants/:id/agent-webhooks': 'M',
  'DELETE /tenants/:id/agents/:agentId/webhook': 'M',
  'POST /tenants/:id/agents/:agentId/webhook': 'M',
  'GET /tenants/:id/agents/:agentId/webhook/fila': 'M',
  'PATCH /tenants/:id/dados': 'M',
  'PATCH /tenants/:id/limite-visao': 'M',
  'GET /tenants/:id/failed-messages': 'M',
  'POST /tenants/:id/failed-messages/:falhaId/discard': 'M',
  'POST /tenants/:id/failed-messages/:falhaId/reprocess': 'M',
  'POST /tenants/:id/failed-messages/reprocess': 'M',
  'POST /tenants/:id/sessions/revoke': 'M',
  'GET /upp-admins': 'M',
  'POST /upp-admins': 'M',
  'GET /upp-admins/history': 'M',
  'POST /upp-admins/revoke': 'M',
  'POST /upp-admins/team': 'M',
  'POST /upp-admins/team/revoke': 'M',
  // O cliente e o administrador: a equipe não vê o catálogo de modelos da Upp.
  'GET /profiles': 'MGL',
  'GET /profiles/:id': 'MGL',
  // Dado do cliente: só o gestor.
  'POST /agents': 'G',
  'POST /agents/:id/archive': 'G',
  'PATCH /agents/:id/draft': 'G',
  'POST /agents/:id/duplicate': 'G',
  'PUT /agents/:id/knowledge': 'G',
  'POST /agents/:id/publish': 'G',
  'POST /agents/:id/restore': 'G',
  'GET /agents/:id/test': 'G',
  'POST /agents/:id/test/messages': 'G',
  'POST /agents/:id/test/restart': 'G',
  'POST /agents/:id/versions/:n/restore': 'G',
  'GET /agents/:id/webhook': 'G',
  'POST /agents/:id/webhook': 'G',
  'GET /agents/:id/webhook/fila': 'G',
  'GET /channel/agents': 'G',
  'GET /channel/crm/panels': 'G',
  'GET /channel/crm/panels/:painelId': 'G',
  'GET /channel/tags': 'G',
  'GET /channel/teams': 'G',
  'POST /knowledge-bases': 'G',
  'PATCH /knowledge-bases/:id': 'G',
  'POST /knowledge-bases/:id/archive': 'G',
  'PUT /knowledge-bases/:id/items/:itemId': 'G',
  'POST /knowledge-bases/:id/items/:itemId/archive': 'G',
  'POST /knowledge-bases/:id/items/:itemId/retry': 'G',
  'POST /knowledge-bases/:id/items/document': 'G',
  'POST /knowledge-bases/:id/items/faq': 'G',
  'POST /knowledge-bases/:id/items/link': 'G',
  'POST /knowledge-bases/:id/restore': 'G',
  'GET /knowledge-bases/:id/test': 'G',
  'POST /knowledge-bases/:id/test/questions': 'G',
  'GET /simulador/envios': 'G',
  'PUT /tenant/integration': 'G',
  'POST /tenant/integration/test': 'G',
  'PATCH /tenant/skills/:chave': 'G',
  'PATCH /tenants/atual/dados': 'G',
  'PATCH /tenants/atual/empresa': 'G',
  'POST /tenants/atual/empresa/discard': 'G',
  'POST /tenants/atual/empresa/publish': 'G',
  'POST /tenants/atual/empresa/versions/:numero/restore': 'G',
  // Dado do cliente: gestor e leitor.
  'GET /agents': 'GL',
  'GET /agents/:id': 'GL',
  'GET /agents/:id/draft-revisions': 'GL',
  'GET /agents/:id/review': 'GL',
  'POST /agents/:id/token-estimate': 'GL',
  'GET /agents/:id/validation': 'GL',
  'GET /agents/:id/versions': 'GL',
  'GET /agents/:id/versions/:n': 'GL',
  'GET /agents/:id/versions/compare': 'GL',
  'GET /agents/acesso': 'GL',
  'GET /knowledge-bases': 'GL',
  'GET /knowledge-bases/:id': 'GL',
  'GET /knowledge-bases/:id/items/:itemId/texto': 'GL',
  'GET /knowledge-bases/:id/revisions': 'GL',
  'GET /knowledge-bases/:id/uso': 'GL',
  'GET /knowledge-bases/uso/agentes': 'GL',
  'GET /providers/disponiveis': 'GL',
  'GET /tenant/integration': 'GL',
  'GET /tenant/skills': 'GL',
  'GET /tenants/atual/dados': 'GL',
  'GET /tenants/atual/empresa': 'GL',
  'GET /tenants/atual/empresa/versions': 'GL',
  'GET /tenants/atual/empresa/versions/:numero': 'GL',
  'GET /tenants/atual/empresa/versions/compare': 'GL',
  'GET /tenants/atual/produtos-na-base': 'GL',
  'GET /upp-guide': 'MU',
};
/** `@SessaoBasica`: a própria sessão, também para quem não tem acesso. */
const SESSAO_BASICA = 'GET /auth/sessao';

let a: AppDescartavel;
let rotas: RotaDescoberta[];
let cookies: Record<string, string>;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: 'paula', rotulo: 'Paula Admin' }], quantidadeDeClientes: 1 });
  const leitor = 'marcador-leitor-de-teste';
  simularLeitor(a.app, leitor);
  rotas = descobrirRotas(a.app).filter((r) => !r.publico && !r.caminho.startsWith('/internal/'));
  const dada = await chamar(a, cookieDaPessoa(a, 'paula'), 'POST', '/upp-admins/team', { pessoaId: 'eva', pessoaRotulo: 'Eva Equipe', motivo: 'motivo de teste' });
  cookies = {
    M: cookieDaPessoa(a, 'paula'),
    U: cookieDaPessoa(a, 'eva'),
    S: cookieDaPessoa(a, 'ninguem'),
    G: cookieDeCliente(a, a.clientes[0] as string),
    L: cookieDeCliente(a, a.clientes[0] as string, leitor),
  };
  expect(dada.status).toBe(201);
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

/** `true` se o guard deixou passar. Ids aleatórios e corpo vazio: quem passa recebe 400, 404 ou 200; nada é gravado. */
async function passa(r: RotaDescoberta, cookie: string): Promise<boolean> {
  const mutacao = r.metodo !== 'GET';
  const ctrl = new AbortController();
  const x = await fetch(`${a.base}${r.caminho.replace(/:[A-Za-z]+/g, () => randomUUID())}`, {
    method: r.metodo,
    signal: ctrl.signal,
    headers: { cookie, 'x-forwarded-for': `203.0.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`, ...(mutacao ? { origin: a.origem, 'content-type': 'application/json' } : {}) },
    ...(mutacao ? { body: '{}' } : {}),
  });
  const sse = String(x.headers.get('content-type')).includes('text/event-stream');
  const corpo = sse ? {} : ((await x.json().catch(() => ({}))) as { codigo?: string });
  ctrl.abort();
  if (x.status === 401 || x.status >= 500 && x.status !== 503) throw new Error(`${r.rotulo}: ${x.status} ${corpo.codigo ?? ''}`);
  return !(x.status === 403 && corpo.codigo === 'ACESSO_NEGADO');
}

describe('tabela rota x papel', () => {
  it('a tabela tem todas as rotas da API, e só elas', () => {
    const daApi = rotas.map((r) => r.rotulo);
    expect(daApi.filter((r) => r !== SESSAO_BASICA && !(r in TABELA)), 'rotas fora da tabela').toEqual([]);
    expect(Object.keys(TABELA).filter((r) => !daApi.includes(r)), 'linhas sem rota').toEqual([]);
  });

  it.each([
    ['administrador (MASTER)', 'M'],
    ['equipe (UPP)', 'U'],
    ['conta Upp sem acesso', 'S'],
    ['gestor do cliente', 'G'],
    ['leitor do cliente', 'L'],
  ])('%s passa só onde a tabela diz', async (_nome, papel) => {
    const obtido: Record<string, boolean> = {};
    const esperado: Record<string, boolean> = {};
    for (const r of rotas) {
      if (r.rotulo === SESSAO_BASICA) continue;
      obtido[r.rotulo] = await passa(r, cookies[papel] as string);
      esperado[r.rotulo] = (TABELA[r.rotulo] ?? '').includes(papel);
    }
    expect(obtido).toEqual(esperado);
  }, 180_000);

  it('a própria sessão responde a todos, com o papel certo', async () => {
    const papeis: Record<string, unknown> = {};
    for (const [k, c] of Object.entries(cookies)) papeis[k] = (await chamar(a, c, 'GET', '/auth/sessao')).corpo.papel;
    expect(papeis).toEqual({ M: 'MASTER', U: 'UPP', S: 'UPP_SEM_ACESSO', G: 'CLIENTE_GESTOR', L: 'CLIENTE_LEITOR' });
  });

  it('nenhuma linha dá à equipe o que o administrador não tem', () => {
    expect(Object.entries(TABELA).filter(([, q]) => q.includes('U') && !q.includes('M'))).toEqual([]);
  });
});

describe('a conta da própria Upp não é empresa cliente', () => {
  it('a equipe não lê nem edita os "dados da empresa" da conta Upp; o administrador continua podendo ler', async () => {
    const caminho = `/tenants/${a.upp}/empresa`;
    for (const [metodo, rota, corpo] of [
      ['GET', caminho, undefined],
      ['PATCH', caminho, { revisaoBase: 0, setor: 'Outro' }],
      ['GET', `${caminho}/versions`, undefined],
    ] as const) {
      expect((await chamar(a, cookies.U, metodo, rota, corpo)).status, `${metodo} ${rota}`).toBe(403);
    }
    expect((await chamar(a, cookies.M, 'GET', caminho)).status).toBe(200);
    expect((await chamar(a, cookies.U, 'GET', `/tenants/${a.clientes[0]}/empresa`)).status).toBe(200);
  });
});
