// Guia da equipe Upp: cada passo tem de bater com a tela de hoje. Este teste percorre as tarefas nas telas de verdade e, no fim, confere
// que TODO nome de tela, aba, botão ou campo citado entre aspas no guia foi visto. Mudou um rótulo na tela? O teste aponta a tarefa.
// Cria uma empresa e um perfil próprios (o perfil fica inativo no fim). Nada é enviado para fora: canal simulado e motor em demonstração.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComo, entrarComoEmpresa, guiaDaUpp, irParaEtapa, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

/** O guia escreve o nome do canal com C maiúsculo no meio (regra do João para os textos do guia); as telas, não. Compara sem caixa. */
const dobrar = (t: string) => t.toLowerCase();
const vistos = new Set<string>();
/** Citações que não são rótulo de tela: arquivos e pastas da régua (UPP-10), conferidos em regua/README.md, e o botão de três pontos. */
const FORA_DA_TELA = ['regua/README.md', 'relatorio.md', 'var/regua/ensaio-demo', '...'];

/** O rótulo aparece na tela agora. */
async function ver(page: Page, ...rotulos: string[]) {
  for (const r of rotulos) {
    const alvo = page.getByText(r).or(page.getByLabel(r)).or(page.getByRole('button', { name: r })).filter({ visible: true });
    await expect(alvo.first(), `"${r}" não está na tela`).toBeVisible();
    vistos.add(dobrar(r));
  }
}
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
async function clicar(page: Page, nome: string) {
  await botao(page, nome).first().click();
  vistos.add(dobrar(nome));
}
async function aba(page: Page, nome: string) {
  await page.getByRole('tab', { name: new RegExp(`^${nome}`) }).click();
  vistos.add(dobrar(nome));
}
async function menu(page: Page, nome: string) {
  await page.getByRole('complementary', { name: 'Menu principal' }).getByRole('link', { name: nome, exact: true }).click();
  vistos.add(dobrar(nome));
}
/** Itens do menu da conta, no fim da barra lateral. */
async function menuDaConta(page: Page, nome: string) {
  await page.getByRole('complementary', { name: 'Menu principal' }).getByRole('button', { name: /^Menu da conta/ }).click();
  await page.getByRole('group', { name: 'Conta', exact: true }).getByRole('link', { name: nome }).click();
  vistos.add(dobrar(nome));
}

test.describe.configure({ mode: 'serial' });

/**
 * Entrada de verdade pela tela. A API aceita 10 entradas por minuto por IP, e na suite completa os testes anteriores (mesmo IP) podem ter
 * gastado o limite: só nesse caso (429) espera a janela e tenta com um link novo. Qualquer outra recusa falha na hora.
 */
async function entrarPelaTela(page: Page, link: () => string) {
  for (let tentativa = 1; ; tentativa++) {
    const resposta = page.waitForResponse((r) => r.url().endsWith('/auth/entrar') && r.request().method() === 'POST');
    await page.goto(link());
    const status = (await resposta).status();
    if (status !== 429 || tentativa === 8) return expect(status, 'POST /auth/entrar').toBe(200);
    test.info().annotations.push({ type: 'limite de entradas', description: `429 na tentativa ${tentativa}` });
    console.log(`UPP-02: 429 na tentativa ${tentativa}, aguardando a janela do limite`);
    await page.waitForTimeout(10_000);
  }
}

test.describe('guia da Upp: os passos batem com a tela', () => {
  const s = sufixo();
  const empresa = { id: randomUUID(), nome: `E2E Guia Upp ${s}` };
  const nomePerfil = `E2E Modelo do guia ${s}`;
  let upp: ClienteApi;
  let gestor: ClienteApi;
  let perfilId = '';
  let agenteId = '';
  let nomeAgente = '';

  test.beforeAll(async () => {
    upp = await clienteApi('upp');
  });
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
  });
  test.afterAll(async () => {
    if (!perfilId) return;
    const p = (await upp.get(`/profiles/${perfilId}`)).corpo;
    const { id: _i, criadoEm: _c, atualizadoEm: _a, tenantIds: _t, todasEmpresas: _e, ...definicao } = p;
    await upp.put(`/profiles/${perfilId}`, { ...definicao, ativo: false, situacaoCatalogo: 'RASCUNHO' });
  });

  test('UPP-02: pessoa sem acesso, administradores e concessão', async ({ page, context }) => {
    test.setTimeout(150_000);
    await entrarPelaTela(page, () => linkDeEntrada('upp', { pessoaId: `sem-acesso-${s}`, pessoaNome: 'Pessoa sem acesso' }));
    await ver(page, 'Sem acesso administrativo');
    await expect(page.getByText(`sem-acesso-${s}`)).toBeVisible();
    await context.clearCookies();
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await aguardarCasca(page);
    await menu(page, 'Administradores');
    await expect(page.getByRole('button', { name: /^Revogar o acesso de/ }).first()).toHaveText('Revogar');
    vistos.add('revogar');
    await clicar(page, 'Conceder acesso');
    const modal = page.getByRole('dialog', { name: 'Conceder acesso' });
    for (const campo of ['Identificador da pessoa', 'Nome da pessoa', 'Motivo da concessão']) {
      await expect(modal.getByLabel(campo)).toBeVisible();
      vistos.add(dobrar(campo));
    }
    for (const acesso of ['Equipe', 'Administrador']) {
      await expect(modal.getByRole('radio', { name: new RegExp(`^${acesso}`) })).toBeAttached();
      vistos.add(dobrar(acesso));
    }
    // Não concede de verdade: o livro de concessões é permanente. O envio é coberto por administradores.spec.ts.
    await expect(modal.getByRole('button', { name: 'Conceder acesso' })).toBeVisible();
  });

  test('UPP-03: cadastrar a empresa, publicar os dados e liberar o acesso', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/perfis');
    await aguardarCasca(page);
    await menu(page, 'Empresas');
    await clicar(page, 'Nova empresa');
    const modal = page.getByRole('dialog', { name: 'Nova empresa' });
    await modal.getByLabel('Identificador da conta no Uppchannel').fill(empresa.id);
    await modal.getByLabel('Nome da empresa').fill(empresa.nome);
    vistos.add('identificador da conta no uppchannel').add('nome da empresa');
    await clicar(page, 'Criar empresa');
    await expect(page.getByRole('heading', { level: 1, name: empresa.nome })).toBeVisible();
    await expect(page.getByText('Acesso desligado', { exact: true })).toBeVisible();

    await aba(page, 'Dados da empresa');
    await page.getByLabel('Razão social').fill('Guia Upp Ltda');
    // Depois de publicada, a empresa aparece nas listas pelo nome fantasia.
    await page.getByLabel('Nome fantasia').fill(empresa.nome);
    await page.getByLabel('CNPJ').fill('11222333000181');
    vistos.add('razão social').add('nome fantasia').add('cnpj');
    await clicar(page, 'Salvar alterações');
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await clicar(page, 'Publicar');
    const publicar = page.getByRole('dialog', { name: 'Publicar os dados da empresa?' });
    await publicar.getByLabel('Nota da publicação').fill('Primeira publicação');
    vistos.add('nota da publicação');
    await publicar.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(publicar).toHaveCount(0);
    const historico = page.locator('section', { has: page.getByRole('heading', { name: 'Histórico de versões' }) });
    await expect(historico.getByText('Versão 1', { exact: true })).toBeVisible();
    await expect(historico.getByText('Vigente', { exact: true })).toBeVisible();
    vistos.add('histórico de versões').add('versão 1').add('vigente');

    await aba(page, 'Acesso');
    await page.getByRole('switch', { name: 'Acesso liberado' }).click();
    await expect(page.getByText('Acesso liberado', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Acesso desligado', { exact: true })).toHaveCount(0);
    vistos.add('acesso liberado');
    gestor = await clienteApiDaEmpresa(empresa.id);
  });

  test('UPP-04 e UPP-08: criar o modelo, objetivos, obrigatórios, habilidade, catálogo e empresas', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await aguardarCasca(page);
    await menu(page, 'Perfis');
    await page.getByRole('link', { name: 'Novo perfil' }).click();
    vistos.add('novo perfil');
    await ver(page, 'Copiar de');
    await page.getByLabel('Perfil usado como modelo').click();
    await page.getByRole('option', { name: 'Atendimento geral', exact: true }).click();
    await aba(page, 'Geral');
    await page.getByLabel('Nome do perfil').fill(nomePerfil);
    vistos.add('nome do perfil');
    await ver(page, 'Função');
    await aba(page, 'Permissões');
    await expect(page.getByRole('tabpanel').getByText('não ver (Oculto), ver sem mudar (Somente leitura) ou editar (Edição)')).toBeVisible();
    await clicar(page, 'Criar perfil');
    await page.waitForURL(/\/upp\/perfis\/[0-9a-f-]{36}$/);
    perfilId = page.url().split('/').pop()!;
    expect((await upp.get(`/profiles/${perfilId}`)).corpo.situacaoCatalogo).toBe('RASCUNHO');

    await aba(page, 'Catálogo');
    await ver(page, 'Campos obrigatórios', 'Objetivos que o cliente pode escolher');
    await clicar(page, 'Adicionar objetivo');
    await page.getByLabel('Título').last().fill('Tirar dúvidas do guia');
    await clicar(page, 'Adicionar pergunta');
    await page.getByRole('textbox', { name: /^Pergunta/ }).last().fill('O que mais perguntam?');
    await ver(page, 'Tipo de resposta');
    await page.getByRole('checkbox', { name: 'Obrigatória' }).check({ force: true });
    vistos.add('obrigatória');
    await clicar(page, 'Salvar perfil');
    await expect(page.getByText('Perfil salvo.')).toBeVisible();
    // A pergunta obrigatória provou o passo; sai para o agente do teste poder ser publicado.
    await page.getByRole('button', { name: /^Remover Tirar dúvidas do guia/ }).click();

    await page.getByRole('switch', { name: 'Publicado no catálogo' }).click();
    vistos.add('publicado no catálogo');
    await aba(page, 'Habilidades');
    await page.getByRole('radiogroup', { name: /Nível de Transferir para equipe/ }).or(page.getByRole('group', { name: /Nível de Transferir para equipe/ })).getByText('Edição').click();
    vistos.add('edição');
    await clicar(page, 'Salvar perfil');
    await expect(page.getByText('Há alterações não salvas.')).toHaveCount(0);
    await aba(page, 'Empresas');
    await expect(page.getByRole('switch', { name: 'Disponível para todas as empresas' })).toBeVisible();
    vistos.add('disponível para todas as empresas');
    if (await page.getByRole('switch', { name: 'Disponível para todas as empresas' }).isChecked()) await page.getByRole('switch', { name: 'Disponível para todas as empresas' }).click();
    await page.getByRole('checkbox', { name: new RegExp(empresa.nome) }).check({ force: true });
    await clicar(page, 'Salvar disponibilidade');
    await expect(page.getByText('Disponibilidade do perfil atualizada.')).toBeVisible();
    const visiveis = (await gestor.get('/profiles')).corpo.itens.map((p: { nome: string }) => p.nome);
    expect(visiveis).toContain(nomePerfil);
  });

  test('UPP-05 e UPP-08: provedores e habilidades ficam no menu da conta', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await aguardarCasca(page);
    await menuDaConta(page, 'Habilidades (catálogo global)');
    await ver(page, 'Liberada para as empresas');
    await menuDaConta(page, 'Provedores de IA (catálogo global)');
    await clicar(page, 'Novo provedor');
    const gaveta = page.getByRole('dialog', { name: 'Adicionar provedor' });
    await expect(gaveta.getByLabel('Chave da API')).toHaveAttribute('type', 'password');
    vistos.add('chave da api');
    await expect(gaveta.getByLabel('Nome', { exact: false }).first()).toBeVisible();
    vistos.add('nome');
    await ver(page, 'Modelos disponíveis');
    await gaveta.getByRole('group', { name: 'Modelos disponíveis' }).getByRole('checkbox').first().check({ force: true });
    await ver(page, 'Faixas do Modelo de IA');
    await gaveta.getByRole('switch', { name: 'Escolha por faixas' }).click();
    vistos.add('escolha por faixas');
    await expect(gaveta.getByText('Modelo da faixa Econômica')).toBeVisible();
    await expect(gaveta.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
    vistos.add('salvar');
    // Nenhuma chave é gravada. A troca de chave aparece ao editar um provedor da lista.
    await gaveta.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Editar OpenAI' }).or(page.getByRole('button', { name: /^Editar / })).first().click();
    await ver(page, 'Trocar chave da API');
  });

  test('UPP-06: token na conta da empresa e o selo na Área da Upp', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await page.goto('/agentes');
    await aguardarCasca(page);
    await menu(page, 'Integração');
    await page.getByLabel('Token do Uppchannel').fill('token-ficticio-do-guia');
    vistos.add('token do uppchannel');
    await clicar(page, 'Guardar token');
    await expect(page.getByText('Termina em guia')).toBeVisible();
    await context.clearCookies();
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await aguardarCasca(page);
    await page.getByRole('searchbox').fill(empresa.nome);
    const linha = page.getByRole('row').filter({ hasText: empresa.nome });
    await expect(linha.getByText('Uppchannel configurado')).toBeVisible();
    vistos.add('uppchannel configurado');
    await linha.getByRole('link', { name: empresa.nome }).click();
    await ver(page, 'Token Uppchannel configurado');
  });

  test('UPP-08 e UPP-09: transferência simulada, processamento e revisão usada pelo agente', async ({ page, context }) => {
    nomeAgente = `E2E Agente do guia ${s}`;
    const a = await gestor.post('/agents', { perfilId, nome: nomeAgente });
    expect(a.status, JSON.stringify(a.corpo)).toBe(201);
    agenteId = a.corpo.id;
    const b = (await gestor.post('/knowledge-bases', { nome: `Base do guia ${s}`, tipo: 'FAQ', descricao: '' })).corpo;
    const baseId = b.id ?? b.base.id;
    const novoItem = (pergunta: string) => gestor.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta, resposta: 'Das 8h às 18h.' });
    const pronta = () => expect.poll(async () => ((await gestor.get(`/knowledge-bases/${baseId}`)).corpo.itens ?? []).every((i: { status: string }) => i.status === 'PRONTO'), { timeout: 30_000 }).toBe(true);
    await novoItem('Qual é o horário?');
    await pronta();
    const det = (await gestor.get(`/agents/${agenteId}`)).corpo;
    expect((await gestor.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: det.revisaoRascunho })).status).toBe(200);
    await novoItem('Abre no sábado?');
    await pronta();

    await entrarComoEmpresa(context, empresa.id);
    await page.goto('/agentes');
    await aguardarCasca(page);
    await menu(page, 'Base de conhecimento');
    await page.getByRole('link', { name: `Base do guia ${s}` }).click();
    await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
    vistos.add('status');
    await ver(page, 'Pronto');
    await aba(page, 'Histórico de revisões');
    await expect(page.getByText('Revisão 2', { exact: true })).toBeVisible();
    await aba(page, 'Testar base');

    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await irParaEtapa(page, 'Regras');
    vistos.add('regras');
    await irParaEtapa(page, 'Conhecimento');
    vistos.add('conhecimento');
    await ver(page, 'Bases do agente', 'Usando a revisão', 'Revisão nova disponível');
    await clicar(page, 'Usar a revisão mais recente');
    await expect(page.getByText('Revisão nova disponível')).toHaveCount(0);
    await irParaEtapa(page, 'Habilidades');
    const transferir = page.getByRole('switch', { name: 'Transferir para equipe' });
    await transferir.click();
    vistos.add('transferir para equipe');
    await ver(page, 'Falta dizer quando transferir', 'Limitar o que o agente pode usar (opcional)', 'No teste, as ações do agente são apenas simuladas.');
    await clicar(page, 'Limitar o que o agente pode usar (opcional)');
    await expect(page.getByRole('button', { name: /Adicionar (equipe|destino)/ }).first()).toBeVisible();
    // O painel de teste: em tela larga já abre ao lado ("Ocultar teste"); o botão que o guia cita é o mesmo.
    const testar = page.getByRole('button', { name: /^(Testar|Ocultar teste)$/ });
    if ((await testar.innerText()).includes('Ocultar')) await testar.click();
    await clicar(page, 'Testar');
    await expect(page.getByRole('textbox', { name: 'Mensagem para o agente' })).toBeVisible();
  });

  test('UPP-05 e UPP-09: avisos que só aparecem com falha (respostas simuladas)', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    // Item com erro na base.
    await page.route('**/knowledge-bases/*', async (rota) => {
      if (rota.request().method() !== 'GET') return rota.continue();
      const r = await rota.fetch();
      const corpo = await r.json();
      if (!corpo.itens?.length) return rota.fulfill({ response: r });
      corpo.itens[0] = { ...corpo.itens[0], status: 'ERRO', erro: 'arquivo ilegível' };
      corpo.itens[1] = { ...corpo.itens[1], status: 'PROCESSANDO' };
      await rota.fulfill({ response: r, json: corpo });
    });
    await page.goto('/bases');
    await page.getByRole('link', { name: `Base do guia ${s}` }).click();
    await ver(page, 'Com erro', 'Processando', 'Não foi possível processar: arquivo ilegível', 'Tentar de novo');
    // Falha do provedor no chat de teste.
    await page.route('**/test/messages', async (rota) => {
      const r = await rota.fetch();
      await rota.fulfill({ response: r, json: { ...(await r.json()), status: 'falha', mensagemFalha: 'O provedor recusou a chave.' } });
    });
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    const caixa = page.getByRole('textbox', { name: 'Mensagem para o agente' });
    // Em tela larga o painel de teste já abre ao lado do editor.
    await caixa.fill('Olá');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await ver(page, 'O agente não conseguiu responder');
  });

  test('UPP-07: gerar, trocar e revogar o webhook', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await aguardarCasca(page);
    await page.getByRole('searchbox').fill(empresa.nome);
    await page.getByRole('link', { name: empresa.nome }).click();
    await aba(page, 'Agentes e webhooks');
    const linha = page.getByRole('row').filter({ hasText: nomeAgente });
    await expect(linha.getByRole('button', { name: `Gerar webhook de ${nomeAgente}` })).toHaveText('Gerar webhook');
    await linha.getByRole('button', { name: `Gerar webhook de ${nomeAgente}` }).click();
    const gerar = page.getByRole('dialog', { name: 'Gerar webhook' });
    await gerar.getByText('Canal simulado').click();
    await gerar.getByRole('button', { name: 'Gerar webhook' }).click();
    vistos.add('gerar webhook');
    await ver(page, 'Endereço do webhook');
    await page.getByRole('dialog', { name: 'Webhook pronto' }).getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(linha.getByText('Configurado', { exact: true })).toBeVisible();
    vistos.add('configurado');
    const abrirMenu = () => linha.getByRole('button', { name: `Ações do webhook de ${nomeAgente}` }).click();
    await abrirMenu();
    await page.getByRole('menuitem', { name: 'Trocar caminho' }).click();
    vistos.add('trocar caminho');
    await expect(page.getByText('O caminho atual para de funcionar na hora.')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Trocar caminho' }).click();
    await page.getByRole('dialog', { name: 'Webhook pronto' }).getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await abrirMenu();
    await page.getByRole('menuitem', { name: 'Revogar webhook' }).click();
    vistos.add('revogar webhook');
    await page.getByRole('dialog').getByRole('button', { name: 'Revogar webhook' }).click();
    await expect(linha.getByText('Não configurado')).toBeVisible();
  });

  test('todo nome citado entre aspas no guia foi visto na tela', async () => {
    const { tarefas } = await guiaDaUpp();
    const faltando = tarefas.flatMap((t) => t.blocos.flatMap((b) => (b.tipo === 'passos' ? b.passos : [])).flatMap((p) => [...p.matchAll(/"([^"]+)"/g)].map((m) => m[1])).filter((r) => !FORA_DA_TELA.includes(r) && !vistos.has(dobrar(r))).map((r) => `${t.id}: ${r}`));
    expect(faltando).toEqual([]);
  });
});
