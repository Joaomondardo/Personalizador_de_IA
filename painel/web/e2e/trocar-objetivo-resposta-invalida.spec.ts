// Combinação do "trocar de objetivo" (#52) com as respostas pelo id (#54): uma pergunta repetida com "Outro" vazio ou link inválido não
// pode ir junto na troca. Antes, a API recusava a gravação (400) e o editor mostrava "Erro ao salvar".
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

const MULTIPLA = 'O que ele pergunta antes?';
const LINK = 'Página de status (link)';
const REPETIDAS = [
  { id: 'multi', texto: MULTIPLA, tipo: 'multipla', opcoes: ['Quando', 'Onde'], maximo: 2, permiteOutro: true },
  { id: 'status', texto: LINK, tipo: 'link' },
];

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E troca com resposta inválida ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: [
      { id: 'a', titulo: 'Objetivo Alfa', descricao: 'x', exemplos: [], perguntas: [...REPETIDAS, { id: 'extra', texto: 'Só do Alfa?', tipo: 'sim_nao' }] },
      { id: 'b', titulo: 'Objetivo Bravo', descricao: 'x', exemplos: [], perguntas: REPETIDAS },
    ],
    permissoes: { ...permissoes, 'objetivo.id': 'edicao', 'objetivo.respostas': 'edicao' },
    padroes: { ...base.padroes, objetivo: { id: null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  perfilId = criado.corpo.id;
  expect((await upp.put(`/profiles/${perfilId}/tenants`, { todasEmpresas: true, tenantIds: [] })).status).toBe(200);
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  if (perfilId) await upp.put(`/profiles/${perfilId}`, { ...definicao, ativo: false });
});

for (const caso of ['"Outro" vazio', 'link inválido'] as const) {
  test(`trocar de objetivo com ${caso}: grava o objetivo novo e só as respostas válidas, sem erro ao salvar`, async ({ context, page }) => {
    await entrarComo(context, 'alfa');
    const r = await api.post('/agents', { perfilId, nome: `E2E troca inválida ${sufixo()}` });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    const id = r.corpo.id as string;
    criados.push(id);
    const inicio = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.id': 'a', 'objetivo.respostas': { extra: true, multi: ['op-1'] } }, revisaoBase: r.corpo.revisaoRascunho });
    expect(inicio.status, JSON.stringify(inicio.corpo)).toBe(200);
    await page.goto(`/agentes/${id}`);
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Próxima etapa' }).click();
    if (caso === 'link inválido') await page.getByRole('textbox', { name: LINK }).fill('status da empresa');
    else await page.getByRole('group', { name: MULTIPLA }).getByRole('checkbox', { name: 'Outro', exact: true }).check({ force: true });

    const troca = page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && (x.request().postData() ?? '').includes('"objetivo.id"'));
    await page.getByRole('radio', { name: /Objetivo Bravo/ }).check({ force: true });
    expect((await troca).status()).toBe(200);
    await expect(page.getByText('Erro ao salvar')).toHaveCount(0);
    expect((await api.get(`/agents/${id}`)).corpo.config.objetivo).toEqual({ id: 'b', respostas: { multi: ['op-1'] } });
  });
}
