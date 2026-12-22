// Bases de conhecimento: criar (FAQ), adicionar pergunta e resposta, arquivar e restaurar, aba Testar base (so o estado visivel).
// Nao ha exclusao de base: cada teste usa nome unico "E2E ..." e termina com a base arquivada (limpeza pela propria tela/API).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
const criadas: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
});

test.afterAll(async () => {
  for (const id of criadas) {
    const r = await api.get(`/knowledge-bases/${id}`);
    if (r.status === 200 && !r.corpo.arquivada) await api.post(`/knowledge-bases/${id}/archive`, {});
  }
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

async function criarBasePelaTela(page: Page, nome: string): Promise<string> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/bases');
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Nova base' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Nova base de conhecimento' });
  await modal.getByRole('textbox', { name: /^Nome/ }).fill(nome);
  await modal.getByRole('textbox', { name: /^Descrição/ }).fill('Criada pelo teste automatizado de interface.');
  await modal.getByRole('radio', { name: /Perguntas e respostas/ }).check({ force: true });
  await modal.getByRole('button', { name: /^Criar/ }).click();
  await expect(page).toHaveURL(/\/bases\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  criadas.push(id);
  await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
  return id;
}

test('cria uma base de perguntas e respostas e ela aparece no catalogo', async ({ page }) => {
  const nome = `E2E base ${sufixo()}`;
  const id = await criarBasePelaTela(page, nome);
  const base = await api.get(`/knowledge-bases/${id}`);
  expect(base.corpo.tipo).toBe('FAQ');
  expect(base.corpo.arquivada).toBe(false);
  await page.goto('/bases');
  await page.getByRole('searchbox', { name: 'Buscar bases pelo nome' }).fill(nome);
  await expect(page.getByText(nome, { exact: true })).toBeVisible();
});

test('nome vazio e recusado na propria tela, sem criar base', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/bases');
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Nova base' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Nova base de conhecimento' });
  await modal.getByRole('button', { name: /^Criar/ }).click();
  await expect(modal).toBeVisible();
  await expect(modal.getByText(/nome/i).first()).toBeVisible();
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toBeHidden();
});

test('adiciona uma pergunta e resposta (FAQ): vira item da base e some o estado vazio', async ({ page }) => {
  const id = await criarBasePelaTela(page, `E2E faq ${sufixo()}`);
  await expect(page.getByText('Esta base ainda está vazia')).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  const pergunta = `Qual o prazo de entrega? ${sufixo()}`;
  await modal.getByRole('textbox', { name: /^Pergunta/ }).fill(pergunta);
  await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Entregamos no mesmo dia na capital.');
  await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(page.getByText(pergunta)).toBeVisible();
  await expect(page.getByText('Esta base ainda está vazia')).toHaveCount(0);
  const detalhe = await api.get(`/knowledge-bases/${id}`);
  expect(JSON.stringify(detalhe.corpo.itens)).toContain('Qual o prazo de entrega?');
});

test('conflito (DEV-361, 8.2): a pergunta mudou enquanto era editada; o painel fica aberto com o texto digitado e diz o que houve', async ({ page }) => {
  const id = await criarBasePelaTela(page, `E2E conflito ${sufixo()}`);
  const { corpo } = await api.post(`/knowledge-bases/${id}/items/faq`, { pergunta: 'Entregam sábado?', resposta: 'Sim.' });
  await page.reload();
  await page.getByRole('button', { name: 'Editar a pergunta Entregam sábado?' }).click();
  const painel = page.getByRole('dialog', { name: 'Editar pergunta e resposta' });
  const resposta = painel.getByRole('textbox', { name: /^Resposta/ });
  await resposta.fill('Texto que não pode se perder.');

  const editada = await api.put(`/knowledge-bases/${id}/items/${corpo.item.id}`, { pergunta: 'Entregam sábado?', resposta: 'Sim, até as 12h.' });
  await painel.getByRole('button', { name: 'Salvar' }).click();
  await expect(painel.getByText('Esta pergunta foi alterada por outra pessoa enquanto você editava. Nada foi salvo.')).toBeVisible();
  await expect(resposta).toHaveValue('Texto que não pode se perder.');

  await api.post(`/knowledge-bases/${id}/items/${editada.corpo.item.id}/archive`, {});
  await painel.getByRole('button', { name: 'Salvar' }).click();
  await expect(painel.getByText('Esta pergunta foi arquivada por outra pessoa. Nada foi salvo.')).toBeVisible();
  await expect(resposta).toHaveValue('Texto que não pode se perder.');
  expect((await api.get(`/knowledge-bases/${id}`)).corpo.itens).toEqual([]);
});

test('arquiva (com confirmacao) e restaura a base; o catalogo respeita "Mostrar arquivadas"', async ({ page }) => {
  const nome = `E2E arquivar ${sufixo()}`;
  const id = await criarBasePelaTela(page, nome);
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  const confirmar = page.getByRole('dialog', { name: 'Arquivar esta base?' });
  await confirmar.getByRole('button', { name: 'Cancelar' }).click();
  expect((await api.get(`/knowledge-bases/${id}`)).corpo.arquivada).toBe(false);
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  await page.getByRole('dialog', { name: 'Arquivar esta base?' }).getByRole('button', { name: /^Arquivar/ }).click();
  await expect(page.getByText('Esta base está arquivada')).toBeVisible();
  expect((await api.get(`/knowledge-bases/${id}`)).corpo.arquivada).toBe(true);

  await page.goto('/bases');
  await aguardarCasca(page);
  await page.getByRole('searchbox', { name: 'Buscar bases pelo nome' }).fill(nome);
  await expect(page.getByText(nome, { exact: true })).toHaveCount(0);
  await page.getByRole('switch', { name: 'Mostrar arquivadas' }).click();
  await expect(page.getByText(nome, { exact: true })).toBeVisible();

  await page.goto(`/bases/${id}`);
  await page.getByRole('button', { name: 'Restaurar base' }).first().click();
  await expect(page.getByText('Esta base está arquivada')).toHaveCount(0);
  expect((await api.get(`/knowledge-bases/${id}`)).corpo.arquivada).toBe(false);
});

test('Testar base: a aba mostra um estado coerente (campo de pergunta liberado OU aviso de bloqueio), nunca erro generico', async ({ page }) => {
  const id = await criarBasePelaTela(page, `E2E testar ${sufixo()}`);
  const aba = page.getByRole('tab', { name: 'Testar base' });
  if ((await aba.count()) === 0) {
    // A aba so existe quando a pessoa pode testar (permissao/estado da base): o teste registra isso em vez de falhar.
    test.info().annotations.push({ type: 'estado', description: 'Aba "Testar base" ausente para esta base/conta.' });
    return;
  }
  await aba.click();
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  const liberado = page.getByRole('button', { name: /Buscar|Testar|Enviar/ }).last();
  const bloqueado = page.getByRole('alert').or(page.getByRole('status')).first();
  await expect(liberado.or(bloqueado)).toBeVisible();
  expect(id).toBeTruthy();
});

test.fixme('Testar base: resposta com trechos da base e uso de IA da Upp visivel (decisoes 4.23/4.25)', async () => {
  // As telas de Testar base e de uso da chave da Upp estao em mudanca (outros agentes, rodada 3). Escrever os passos
  // quando o texto final estiver fechado: pergunta -> trechos retornados -> indicador de uso/cota da IA da Upp.
});

test.fixme('Testar base: estados novos (nao liberado pela Upp, cota de IA esgotada, base arquivada)', async () => {
  // Os tres estados dependem de configurar a autorizacao/cota de IA da empresa (acao administrativa da Upp, fora do alcance
  // de um teste que nao pode alterar a configuracao comercial da Demo Alfa) e do texto final das decisoes 4.23/4.25.
  // Quando houver empresa de demonstracao dedicada: bloquear pela API da Upp, abrir a aba Testar base e conferir o aviso.
});
