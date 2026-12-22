// Produtos e serviços dentro da base de conhecimento (DEV-363, docs/especificacoes/dev-363-produtos-na-base.md): as telas da Upp e do cliente,
// do cadastro até a base e de volta. Uma empresa criada aqui percorre os três estados, para não mexer nas de demonstração.
// Todos os textos conferidos foram aprovados pelo João em 21/12 (seção 7 da especificação).
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, definirHorarioEquipe, entrarComo, entrarComoEmpresa, garantirEmpresaPublicada, irParaEtapa, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'produtos-na-base');
const TEXTO = 'Limpeza de sofá: R$ 180 por peça.';
const TEXTO_NOVO = 'Limpeza de sofá: R$ 210 por peça.';
const AVISO_ETAPA = 'Estamos levando este texto para a base de conhecimento. Por enquanto, ele não pode ser editado aqui.';
const ABA = 'Produtos e serviços';

test.describe.configure({ mode: 'serial' });

const empresa = randomUUID();
let upp: ClienteApi;
let api: ClienteApi;
let vendedor: string;
let semCard: string;
let baseApoio: string;

const estado = async () => (await upp.get(`/tenants/${empresa}/produtos-na-base`)).corpo as { estado: string; baseId: string };
const detalhe = async (id: string) => (await api.get(`/agents/${id}`)).corpo;
const vinculos = async (id: string) => (await detalhe(id)).conhecimento.vinculos as Array<{ baseId: string; revisaoId: string; numeroRevisao: number }>;

async function ok(r: Promise<{ status: number; corpo: any }>) {
  const { status, corpo } = await r;
  expect(status, JSON.stringify(corpo)).toBeLessThan(300);
  return corpo;
}
async function criarAgente(modelo: string, nome: string): Promise<string> {
  const perfil = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === modelo);
  expect(perfil, `${modelo} no catálogo`).toBeTruthy();
  const { id } = await ok(api.post('/agents', { perfilId: perfil.id, nome }));
  await definirHorarioEquipe(api, id);
  return id;
}
async function vincular(id: string, lista: Array<{ baseId: string; revisaoId?: string }>) {
  await ok(api.put(`/agents/${id}/knowledge`, { vinculos: lista, revisaoBase: (await detalhe(id)).revisaoRascunho }));
}
async function publicar(id: string, nota: string) {
  const r = await api.post(`/agents/${id}/publish`, { nota, revisaoBase: (await detalhe(id)).revisaoRascunho });
  expect(r.status, JSON.stringify([r.corpo, r.status < 300 ? null : (await api.get(`/agents/${id}/validation`)).corpo])).toBeLessThan(300);
}
async function itensProntos(baseId: string) {
  await expect.poll(async () => (await api.get(`/knowledge-bases/${baseId}`)).corpo.itens.every((i: { status: string }) => i.status === 'PRONTO'), { timeout: 30_000 }).toBe(true);
}

async function abrirNaUpp(page: Page, context: BrowserContext) {
  await entrarComo(context, 'upp');
  await page.goto(`/upp/empresas/${empresa}`);
  await aguardarCasca(page);
  await page.getByRole('tab', { name: ABA }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Situação');
}
async function abrirAgente(page: Page, context: BrowserContext, id = vendedor) {
  await entrarComoEmpresa(context, empresa);
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
}
const etapas = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' });
const confirmar = (page: Page, titulo: string, botao: string) => page.getByRole('dialog', { name: titulo }).getByRole('button', { name: botao, exact: true }).click();
/** Só as regras WCAG A e AA. `reducedMotion` (no beforeEach) evita medir o contraste no meio da animação da gaveta. */
async function semFalhasDeAcessibilidade(page: Page, dentro: string) {
  const { violations } = await new AxeBuilder({ page }).include(dentro).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}
const foto = (page: Page, nome: string) => page.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: true });

test.beforeAll(async () => {
  upp = await clienteApi('upp');
  await ok(upp.post('/tenants', { company: empresa, nome: `E2E Produtos na base ${sufixo()}`, produtos: TEXTO }));
  await ok(upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true }));
  api = await clienteApiDaEmpresa(empresa);
  await garantirEmpresaPublicada(api);

  // O Vendedor tem o card de produtos e outro card obrigatório, preenchido por uma base de apoio. O outro agente não tem card nenhum.
  baseApoio = (await ok(api.post('/knowledge-bases', { nome: 'Condições de venda', descricao: '', tipo: 'FAQ' }))).id;
  await ok(api.post(`/knowledge-bases/${baseApoio}/items/faq`, { pergunta: 'Tem desconto?', resposta: 'Não damos desconto.', cardId: 'condicoes-negociacao' }));
  await itensProntos(baseApoio);
  vendedor = await criarAgente('Vendedor', 'Vendedor da casa');
  await ok(
    api.patch(`/agents/${vendedor}/draft`, {
      patch: { 'objetivo.id': 'vender', 'objetivo.respostas': { 'como-compra': 'op-1', 'passa-preco': true, desconto: 'op-1' } },
      revisaoBase: (await detalhe(vendedor)).revisaoRascunho,
    }),
  );
  await vincular(vendedor, [{ baseId: baseApoio }]);
  await publicar(vendedor, 'Só o cadastro');
  semCard = await criarAgente('Atendimento geral', 'Recepção sem card');
  await publicar(semCard, 'Só o cadastro');
});
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Upp copia, com confirmação, e a prévia mostra o que impede e o aviso do agente sem o card', async ({ page, context }) => {
  await abrirNaUpp(page, context);
  await expect(page.getByText('No cadastro', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Copiar para a base' }).click();
  await page.getByRole('dialog', { name: 'Copiar para a base?' }).getByRole('button', { name: 'Cancelar' }).click();
  expect((await estado()).estado).toBe('ORIGEM');

  await page.getByRole('button', { name: 'Copiar para a base' }).click();
  await confirmar(page, 'Copiar para a base?', 'Copiar para a base');
  await expect(page.getByText('Copiado para a base', { exact: true })).toBeVisible();
  const { estado: agora, baseId } = await estado();
  expect(agora).toBe('COPIADO');
  await itensProntos(baseId);

  await page.getByRole('button', { name: 'Atualizar a prévia' }).click();
  const pendencias = page.getByRole('region', { name: 'O que falta resolver' });
  await expect(pendencias.getByRole('listitem')).toHaveCount(1);
  await expect(pendencias).toContainText('Vendedor da casa');
  await expect(pendencias).toContainText('Vincule a revisão 1 da base ao agente e publique.');
  const avisos = page.getByRole('region', { name: 'Agentes que deixam de receber os produtos' });
  await expect(avisos).toContainText('Recepção sem card');
  await expect(avisos).toContainText('Este agente não tem o card Produtos e serviços. Depois da mudança, ele deixa de receber os produtos do cadastro da empresa.');
  await expect(page.getByRole('button', { name: 'Passar a usar a base' })).toBeDisabled();
  await semFalhasDeAcessibilidade(page, '[role="tabpanel"]');
  await foto(page, 'upp-previa-com-pendencia');
});

test('cliente, durante a cópia: etapa, card, cadastro e base avisam e não deixam editar', async ({ page, context }) => {
  await abrirAgente(page, context);
  await etapas(page).getByRole('button', { name: /^Produtos/ }).click();
  await expect(page.getByText(AVISO_ETAPA)).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Produtos e serviços/ })).toHaveValue(TEXTO);
  await expect(page.getByRole('textbox', { name: /^Produtos e serviços/ })).not.toBeEditable();
  await foto(page, 'cliente-etapa-copiado');

  await etapas(page).getByRole('button', { name: /^Conhecimento/ }).click();
  const card = page.locator('#card-base-produtos-servicos');
  await expect(card.getByText('Estamos levando este texto para a base de conhecimento.')).toBeVisible();
  await expect(card.getByRole('button', { name: /^Editar/ })).toHaveCount(0);

  await page.goto('/empresa');
  await expect(page.getByText('Estamos levando os produtos e serviços para a base de conhecimento.')).toBeVisible();

  await page.goto(`/bases/${(await estado()).baseId}`);
  await expect(page.getByText('Este texto está sendo levado para a base. Por enquanto, ele não pode ser editado nem arquivado.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Editar|Arquivar) o (texto|item)/ })).toHaveCount(0);
});

test('Upp passa a usar a base: mudança depois da prévia é recusada; com a prévia nova, vale', async ({ page, context }) => {
  const { baseId } = await estado();
  await vincular(vendedor, [{ baseId: baseApoio }, { baseId }]);
  await publicar(vendedor, 'Com a base de produtos');

  await abrirNaUpp(page, context);
  const usar = page.getByRole('button', { name: 'Passar a usar a base' });
  await expect(usar).toBeEnabled();
  // Outra pessoa arquiva o agente do aviso com a prévia aberta: o que a Upp viu não vale mais.
  await ok(api.post(`/agents/${semCard}/archive`));
  await usar.click();
  const dialogo = page.getByRole('dialog', { name: 'Passar a usar a base?' });
  await expect(dialogo).toContainText('1 agente deixa de receber os produtos');
  await dialogo.getByRole('button', { name: 'Passar a usar a base' }).click();
  await expect(page.getByText('Algo mudou depois da prévia. Veja a prévia de novo antes de continuar.')).toBeVisible();
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Agentes que deixam de receber os produtos' })).toHaveCount(0);
  expect((await estado()).estado).toBe('COPIADO');

  await usar.click();
  await confirmar(page, 'Passar a usar a base?', 'Passar a usar a base');
  await expect(page.getByText('Na base de conhecimento', { exact: true })).toBeVisible();
  expect((await estado()).estado).toBe('CORTADO');
  await foto(page, 'upp-na-base');
});

test('cliente, com os produtos na base: a etapa sai, o card leva à base e salvar mostra antes quem usa', async ({ page, context }) => {
  const { baseId } = await estado();
  await abrirAgente(page, context);
  await expect(etapas(page).getByRole('button', { name: /^Conhecimento/ })).toBeVisible();
  await expect(etapas(page).getByRole('button', { name: /^Produtos/ })).toHaveCount(0);
  await etapas(page).getByRole('button', { name: /^Conhecimento/ }).click();
  const card = page.locator('#card-base-produtos-servicos');
  await expect(card.getByText('Com conteúdo')).toBeVisible();
  await expect(card.getByRole('button', { name: /^Adicionar resposta/ })).toHaveCount(0);
  await foto(page, 'cliente-card-na-base');
  await card.getByRole('link', { name: 'Editar na base o card Produtos e serviços' }).click();
  await page.waitForURL(`**/bases/${baseId}**`);

  const impacto = 'Esta base é usada por 1 agente. Ele continua na revisão que escolheu até você trocar. Nada muda sozinho.';
  for (const [abrir, titulo] of [['Enviar documento', 'Enviar documento'], ['Adicionar link', 'Adicionar link'], ['Adicionar pergunta e resposta', 'Adicionar pergunta e resposta']] as const) {
    await page.getByRole('button', { name: abrir }).click();
    const modal = page.getByRole('dialog', { name: titulo });
    await expect(modal).toContainText(impacto);
    await expect(modal).toContainText('Vendedor da casa: revisão 1, publicada');
    await modal.getByRole('button', { name: 'Cancelar' }).click();
  }
  await page.getByRole('button', { name: 'Arquivar o item Produtos e serviços' }).click();
  await expect(page.getByRole('dialog', { name: 'Arquivar este item?' })).toContainText(impacto);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('button', { name: 'Editar o texto Produtos e serviços' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Editar produtos e serviços' });
  const campo = gaveta.getByRole('textbox', { name: /^Produtos e serviços/ });
  await expect(campo).toHaveValue(TEXTO);
  await expect(gaveta).toContainText(impacto);
  await semFalhasDeAcessibilidade(page, '[role="dialog"]');
  await foto(page, 'cliente-previa-de-impacto');
  await campo.fill(TEXTO_NOVO);
  await gaveta.getByRole('button', { name: 'Salvar' }).click();
  await expect(gaveta).toHaveCount(0);
  await expect(page.getByText('Revisão atual: 2')).toBeVisible();
  await itensProntos(baseId);
  expect((await vinculos(vendedor)).find((v) => v.baseId === baseId)?.numeroRevisao).toBe(1);

  // Base que nenhum agente usa.
  const livre = (await ok(api.post('/knowledge-bases', { nome: 'Sem agente', descricao: '', tipo: 'FAQ' }))).id;
  await page.goto(`/bases/${livre}`);
  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).click();
  await expect(page.getByRole('dialog')).toContainText('Nenhum agente usa esta base ainda.');
});

test('agente: "Usar a revisão 2" é uma escolha, e o aviso diz o que falta para valer', async ({ page, context }) => {
  const { baseId } = await estado();
  await abrirAgente(page, context);
  await etapas(page).getByRole('button', { name: /^Conhecimento/ }).click();
  const linha = page.getByRole('region', { name: 'Bases do agente' }).getByRole('listitem').filter({ hasText: 'Produtos e serviços' });
  await expect(linha).toContainText('Usando a revisão 1.');
  await linha.getByRole('button', { name: 'Usar a revisão 2' }).click();
  await expect(linha).toContainText('O teste já usa a revisão 2. Publique para valer nas conversas.');
  await expect(linha.getByRole('button', { name: /^Usar a revisão/ })).toHaveCount(0);
  expect((await vinculos(vendedor)).find((v) => v.baseId === baseId)?.numeroRevisao).toBe(2);
  await foto(page, 'cliente-revisao-escolhida');
  await publicar(vendedor, 'Revisão 2');
});

test('Upp volta ao cadastro e descarta a cópia; as recusas dizem o motivo', async ({ page, context }) => {
  const { baseId } = await estado();
  const extra = (await ok(api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Atende sábado?', resposta: 'Sim.' }))).item.id;

  await abrirNaUpp(page, context);
  const voltar = async () => {
    await page.getByRole('button', { name: 'Voltar para o cadastro' }).click();
    await confirmar(page, 'Voltar para o cadastro?', 'Voltar para o cadastro');
  };
  await voltar();
  await expect(page.getByRole('dialog')).toContainText('O conteúdo da base não cabe no cadastro da empresa. Nada foi alterado.');
  await expect(page.getByRole('dialog')).toContainText('A base tem mais de um item.');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  expect((await estado()).estado).toBe('CORTADO');

  await ok(api.post(`/knowledge-bases/${baseId}/items/${extra}/archive`));
  await voltar();
  await expect(page.getByText('Copiado para a base', { exact: true })).toBeVisible();
  expect((await api.get('/tenants/atual/dados')).corpo.produtos).toBe(TEXTO_NOVO);

  const descartar = async () => {
    await page.getByRole('button', { name: 'Descartar a cópia' }).click();
    await confirmar(page, 'Descartar a cópia?', 'Descartar a cópia');
  };
  await descartar();
  await expect(page.getByRole('dialog')).toContainText('Há agentes usando esta base. Remova a base deles e publique antes de descartar a cópia.');
  await expect(page.getByRole('dialog')).toContainText('Vendedor da casa');
  await foto(page, 'upp-descartar-recusado');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

  await vincular(vendedor, (await vinculos(vendedor)).filter((v) => v.baseId !== baseId).map((v) => ({ baseId: v.baseId, revisaoId: v.revisaoId })));
  await publicar(vendedor, 'Sem a base de produtos');
  await descartar();
  await expect(page.getByText('No cadastro', { exact: true })).toBeVisible();
  expect((await estado()).estado).toBe('ORIGEM');
});

test('restaurar uma versão que usa a base arquivada avisa antes de abrir o rascunho', async ({ page, context }) => {
  await entrarComoEmpresa(context, empresa);
  await page.goto(`/agentes/${vendedor}/versoes`);
  await aguardarCasca(page);
  await page.getByRole('listitem').filter({ hasText: 'Com a base de produtos' }).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await expect(page.getByText('Uma base desta versão foi arquivada (Produtos e serviços). Troque ou remova a base para publicar.')).toBeVisible();
  await expect(page).toHaveURL(/\/versoes$/);
  await foto(page, 'cliente-restaurar-base-arquivada');

  // De volta ao cadastro: a etapa reaparece, com o texto que estava na base, e pode ser editada.
  await page.goto(`/agentes/${vendedor}`);
  await aguardarCasca(page);
  await etapas(page).getByRole('button', { name: /^Produtos/ }).click();
  await expect(page.getByRole('textbox', { name: /^Produtos e serviços/ })).toHaveValue(TEXTO_NOVO);
  await expect(page.getByRole('textbox', { name: /^Produtos e serviços/ })).toBeEditable();
  await expect(page.getByText(AVISO_ETAPA)).toHaveCount(0);
});

test('empresa sem texto no cadastro: copiar avisa e nada muda', async ({ page, context }) => {
  const vazia = randomUUID();
  await ok(upp.post('/tenants', { company: vazia, nome: `E2E Sem produtos ${sufixo()}` }));
  await entrarComo(context, 'upp');
  await page.goto(`/upp/empresas/${vazia}`);
  await aguardarCasca(page);
  await page.getByRole('tab', { name: ABA }).click();
  await page.getByRole('button', { name: 'Copiar para a base' }).click();
  await confirmar(page, 'Copiar para a base?', 'Copiar para a base');
  await expect(page.getByText('Esta empresa não tem texto de produtos e serviços no cadastro. Nada foi copiado.')).toBeVisible();
  await expect(page.getByText('No cadastro', { exact: true })).toBeVisible();
  expect((await upp.get(`/tenants/${vazia}/produtos-na-base`)).corpo.estado).toBe('ORIGEM');
});

test('a conta Upp não tem a aba de produtos', async ({ page, context }) => {
  await entrarComo(context, 'upp');
  await page.goto(`/upp/empresas/${process.env.E2E_COMPANY_UPP}`);
  await aguardarCasca(page);
  await expect(page.getByRole('tab', { name: /^Acesso/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: ABA })).toHaveCount(0);
});
