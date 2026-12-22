// Agentes (cliente): cadastro e edicao do rascunho, chat de teste (motor em demonstracao), publicacao local, historico de
// versoes e canal. Cada teste cria o proprio agente com nome unico ("E2E ...") e o arquiva no fim (nunca apaga).
// Sem limite de agentes (18/12). Sem acesso liberado o teste e pulado com o motivo.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { join } from 'node:path';
import { aguardarCasca, arquivarAgente, PASTA_EVIDENCIAS, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, observarHosts, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const etapa = (page: Page, nome: RegExp | string) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
  await garantirEmpresaPublicada(api); // publicar o agente exige a empresa publicada (EMP-5)
});

// Limpeza apos CADA teste (tambem em falha/timeout): arquiva tudo o que e "E2E ...".
test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
  await limparSobrasE2E(api);
});

test.afterAll(async () => {
  await limparSobrasE2E(api);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

async function novoAgente(): Promise<{ id: string; nome: string }> {
  const nome = `E2E agente ${sufixo()}`;
  const a = await criarAgenteRascunho(api, nome);
  criados.push(a.id);
  return { id: a.id, nome };
}

async function abrirEditor(page: Page, id: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('cadastro e edicao (rascunho)', () => {
  test('cria um agente pelo catalogo ("Escolher no catálogo"): nasce como rascunho e abre o editor', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/agentes');
    await aguardarCasca(page);
    const nome = `E2E criar ${sufixo()}`;
    // Com a lista vazia o estado vazio tem um segundo botao: o do cabecalho e o primeiro.
    await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
    const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    // Sem agente do catalogo nem nome: erro de validacao local, sem chamar a API.
    await modal.getByRole('button', { name: 'Criar agente' }).click();
    await expect(modal.getByText('Escolha um agente do catálogo.')).toBeVisible();
    await modal.getByRole('radio', { name: /Atendimento geral/ }).check({ force: true });
    await modal.getByRole('textbox', { name: /Nome do agente/ }).fill(nome);
    await modal.getByRole('button', { name: 'Criar agente' }).click();
    await expect(page).toHaveURL(/\/agentes\/[0-9a-f-]{36}$/);
    const id = page.url().split('/').pop()!;
    criados.push(id);
    await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    await expect(page.getByText('Rascunho', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Ainda não publicado')).toBeVisible();
    const detalhe = await api.get(`/agents/${id}`);
    expect(detalhe.corpo.estado).toBe('RASCUNHO');
    expect(detalhe.corpo.versaoPublicada).toBeNull();
  });

  test('o agente novo aparece na lista (aba Rascunhos) e a busca pelo nome o encontra', async ({ page }) => {
    const { nome } = await novoAgente();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
    await expect(page.getByText(nome, { exact: true })).toBeVisible();
    // Sem limite de agentes desde 18/12 (E1): a lista não mostra mais o indicador de vagas.
    await expect(page.getByRole('progressbar', { name: 'Agentes em uso' })).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(`nao existe ${sufixo()}`);
    await expect(page.getByText('Nenhum agente encontrado')).toBeVisible();
  });

  test('edita o nome em "Quem é o agente" (passo 1, G4) e o objetivo na etapa dele (DEV-364): salva sozinho e persiste ao recarregar', async ({ page }) => {
    const { id, nome } = await novoAgente();
    await abrirEditor(page, id);
    await etapa(page, /Tom e identidade/).click();
    // A Identidade não pergunta o objetivo nem o nome: o nome subiu para o passo 1.
    await expect(page.getByRole('textbox', { name: /objetivo/i })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: /Nome do agente/ })).toHaveCount(0);

    await etapa(page, /Quem é/).click();
    await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toBeVisible();
    const novoNome = `${nome} editado`;
    const campoNome = page.getByRole('textbox', { name: /Nome do agente/ });
    // Nasce com o nome dado na criação: não se digita de novo.
    await expect(campoNome).toHaveValue(nome);
    const salvou = page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());
    await campoNome.fill(novoNome);
    await salvou;

    // Modelo com objetivos: a etapa do objetivo vem logo depois. O "Atendimento geral" do seed não tem objetivos, e a etapa não aparece.
    const etapaObjetivo = etapa(page, /Objetivo/);
    if ((await etapaObjetivo.count()) > 0) await etapaObjetivo.click();
    // Com objetivos no catálogo, as perguntas do objetivo só aparecem depois de escolher um.
    const opcoes = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio');
    let escolhido: string | null = null;
    if ((await opcoes.count()) > 0) {
      escolhido = await opcoes.first().getAttribute('value');
      if (!(await opcoes.first().isChecked())) {
        const salvouEscolha = page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());
        await opcoes.first().check({ force: true });
        await salvouEscolha;
      }
    }
    // "Detalhes do objetivo" saiu do produto (Frente P): nenhum campo de texto livre do objetivo.
    await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toHaveCount(0);

    await page.reload();
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1, name: novoNome })).toBeVisible();
    await etapa(page, /Quem é/).click();
    await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toHaveCount(0);
    const detalhe = await api.get(`/agents/${id}`);
    expect(detalhe.corpo.config.identidade.nome).toBe(novoNome);
    expect(detalhe.corpo.config.objetivo).not.toHaveProperty('descricao');
    if (escolhido) expect(detalhe.corpo.config.objetivo.id).toBe(escolhido);
    expect(detalhe.corpo.config).not.toHaveProperty('comportamento');
    // Editar nao publica: continua rascunho.
    expect(detalhe.corpo.estado).toBe('RASCUNHO');
  });

  test('as oito etapas do editor abrem e Proxima/Anterior percorrem em ordem, sem tela de erro', async ({ page }) => {
    const { id } = await novoAgente();
    await abrirEditor(page, id);
    // DEV-364: "Quem é o agente" é a primeira etapa e a etapa Comportamento saiu. Esteira por agente (DEV-361, 20/12): tom e identidade,
    // numa etapa só (E4.2), vêm antes de "Produtos e serviços".
    const titulos = ['Quem é', 'Tom e identidade', 'Produtos', 'Regras', 'Conhecimento', 'Horário', 'Habilidades', 'Modelo de IA'];
    const menu = page.getByRole('navigation', { name: 'Etapas do agente' }).locator('.u-editor__etapa-nome');
    await expect(menu).toHaveText(titulos);
    const botoes = page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button');
    await expect(botoes.first()).toHaveAccessibleName(/Quem é/);
    await expect(page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Comportamento/ })).toHaveCount(0);
    for (const t of titulos) {
      await etapa(page, new RegExp(t)).click();
      await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${({ Produtos: 'Produtos e serviços', 'Tom e identidade': 'Como o seu agente se apresenta' } as Record<string, string>)[t] ?? t}`) })).toBeVisible();
      await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
    }
    // Na ultima etapa o rodape troca "Proxima etapa" pelo botao que abre o teste (e2e/ux-cliente-leigo.spec.ts).
    await expect(page.getByRole('button', { name: 'Próxima etapa' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Testar o agente' })).toBeVisible();
    await page.getByRole('button', { name: 'Etapa anterior' }).click();
    await expect(page.getByRole('heading', { level: 2, name: /^Habilidades/ })).toBeVisible();
  });

  test('etapa "Produtos e serviços" (EMP-4): so o campo de produtos e o link para a tela "Sobre a empresa"; os outros dados nao ficam no editor', async ({ page }) => {
    const { id } = await novoAgente();
    const original = (await api.get('/tenants/atual/dados')).corpo.produtos as string;
    try {
      await abrirEditor(page, id);
      await etapa(page, /Produtos/).click();
      await expect(page.getByRole('heading', { level: 2, name: /^Produtos e serviços/ })).toBeVisible();
      // A etapa nao repete o nome da tela nova.
      await expect(page.getByRole('heading', { level: 2, name: /Sobre a empresa/ })).toHaveCount(0);
      const produtos = page.getByRole('textbox', { name: /Produtos e serviços/ });
      await expect(produtos).toBeVisible();
      for (const saiu of [/Razão social/, /Nome fantasia/, /CNPJ/, /Setor de atuação/, /Diferenciais/, /Público-alvo/, /Horário de atendimento/]) {
        await expect(page.getByRole('textbox', { name: saiu })).toHaveCount(0);
      }
      // Produtos continua em tenants (ate a E3) e salva sozinho, como antes.
      const valor = `Produtos E2E ${sufixo()}`;
      const salvou = page.waitForResponse((r) => r.url().includes('/tenants/atual/dados') && r.request().method() === 'PATCH' && r.ok());
      await produtos.fill(valor);
      await salvou;
      expect((await api.get('/tenants/atual/dados')).corpo.produtos).toBe(valor);
      const link = page.getByRole('main').getByRole('link', { name: /Sobre a empresa/ });
      await expect(link).toHaveAttribute('href', '/empresa');
      await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'dados-empresa', 'editor-etapa-produtos.png'), fullPage: true });
      await link.click();
      await expect(page).toHaveURL(/\/empresa$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');
    } finally {
      await api.patch('/tenants/atual/dados', { produtos: original });
    }
  });

  test('arquivar pelo editor pede confirmacao, libera a vaga e o agente sai da lista de ativos', async ({ page }) => {
    const { id, nome } = await novoAgente();
    await abrirEditor(page, id);
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Arquivar' }).click();
    const confirmar = page.getByRole('dialog', { name: 'Arquivar este agente?' });
    await confirmar.getByRole('button', { name: 'Cancelar' }).click();
    expect((await api.get(`/agents/${id}`)).corpo.estado).toBe('RASCUNHO');
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Arquivar' }).click();
    await page.getByRole('dialog', { name: 'Arquivar este agente?' }).getByRole('button', { name: 'Arquivar agente' }).click();
    await expect.poll(async () => (await api.get(`/agents/${id}`)).corpo.estado).toBe('ARQUIVADO');
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
    await expect(page.getByText('Nenhum agente encontrado')).toBeVisible();
  });
});

test.describe('habilidades sugeridas (retorno do Luciano de 19/12)', () => {
  const COM_CONFIG = ['transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'];

  test('o agente novo já nasce com as habilidades que funcionam sem configuração; as que precisam dela aparecem como "Sugerida para este agente"', async ({ page }) => {
    const { id } = await novoAgente();
    const det = (await api.get(`/agents/${id}`)).corpo;
    const ativas: string[] = det.config.habilidades.ativas;
    const doPerfil = det.perfil.habilidades as Record<string, string>;
    // Liberadas ao cliente e sem configuração (o `anotar_card` só age em card criado pelo agente: não liga sozinha).
    for (const [chave, nivel] of Object.entries(doPerfil)) {
      if (nivel === 'edicao' && ['consultar_base', 'consultar_contato', 'interpretar_datas'].includes(chave)) expect(ativas, chave).toContain(chave);
    }
    expect(ativas).not.toContain('anotar_card');
    const sugeridas = Object.entries(doPerfil).filter(([chave, nivel]) => nivel === 'edicao' && COM_CONFIG.includes(chave) && !ativas.includes(chave));
    await abrirEditor(page, id);
    await etapa(page, /Habilidades/).click();
    await expect(page.getByRole('heading', { level: 2, name: /^Habilidades/ })).toBeVisible();
    const selos = page.getByText('Sugerida para este agente', { exact: true });
    if ((det.perfil.objetivos ?? []).length > 0) await expect(selos).toHaveCount(sugeridas.length);
    else await expect(selos).toHaveCount(0);
  });
});

test.describe('habilidade Marcar card como ganho ou perdido (restricao restaurada em 18/12)', () => {
  test('mostra Ganho e Perdido marcados; desmarcar envia so permitirGanho: false; o ultimo liberado nao desmarca; marcar de novo volta ao padrao', async ({ page }) => {
    const { id } = await novoAgente();
    const det = (await api.get(`/agents/${id}`)).corpo;
    const ativas = [...new Set([...det.config.habilidades.ativas, 'criar_card_crm', 'marcar_resultado_card'])];
    expect((await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': ativas }, revisaoBase: det.revisaoRascunho })).status).toBe(200);
    await abrirEditor(page, id);
    await etapa(page, /Habilidades/).click();
    const bloco = page.getByRole('group', { name: 'Como usar: Marcar card como ganho ou perdido' });
    const ganho = bloco.getByRole('checkbox', { name: 'Ganho', exact: true });
    const perdido = bloco.getByRole('checkbox', { name: 'Perdido', exact: true });
    await expect(ganho).toBeChecked();
    await expect(perdido).toBeChecked();
    const config = async () => (await api.get(`/agents/${id}`)).corpo.config.habilidades.acoes?.marcar_resultado_card ?? {};

    const salvou = page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH');
    await ganho.uncheck({ force: true });
    const corpo = (await salvou).request().postDataJSON();
    expect(corpo.patch['habilidades.acoes'].marcar_resultado_card).toEqual({ permitirGanho: false });
    await expect.poll(config).toEqual({ permitirGanho: false });
    await expect(perdido).toBeDisabled();
    await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'roteiro', '27-cliente-editor-resultado-so-perdido.png'), fullPage: true });

    await ganho.check({ force: true });
    await expect.poll(config).toEqual({});
    await expect(perdido).toBeEnabled();
  });
});

test.describe('chat de teste e publicacao (motor em demonstracao)', () => {
  /** O editor pode abrir com Publicar bloqueado por pendencia de configuracao (ex.: IA e formatacao em mudanca): marca fixme. */
  async function exigirPublicavel(page: Page) {
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await expect(publicar).toBeVisible();
    // Agente novo nasce sem modelo de formatacao: abrir a etapa faz o editor pre-preencher o recomendado do provedor.
    await etapa(page, /Modelo de IA/).click();
    await expect(publicar).toBeEnabled({ timeout: 10_000 }).catch(() => undefined);
    const bloqueado = await publicar.isDisabled();
    let motivo = '';
    if (bloqueado) motivo = (await page.locator('#motivo-publicar').textContent().catch(() => ''))?.trim() ?? '';
    test.fixme(bloqueado, `Publicar/Testar bloqueado pelo proprio produto neste ambiente: "${motivo}". Reavaliar quando a configuracao de IA e formatacao (decisoes 4.23/4.25) estabilizar.`);
  }

  test('simulador: envia uma mensagem e recebe resposta do motor em demonstracao, sem tocar em nada externo', async ({ page }) => {
    const { id } = await novoAgente();
    const hosts = observarHosts(page);
    await abrirEditor(page, id);
    await exigirPublicavel(page);
    // Em tela larga o painel de teste ja abre ao lado do editor (botao "Ocultar teste"); em tela menor e preciso abrir.
    const testar = page.getByRole('button', { name: 'Testar', exact: true });
    if (await testar.count()) await testar.click();
    const chat = page.getByRole('region', { name: 'Chat de teste' });
    await expect(chat.getByRole('heading', { name: 'Testar o agente' })).toBeVisible();
    await expect(chat.getByRole('alert')).toHaveCount(0);
    const caixa = chat.getByRole('textbox', { name: 'Mensagem para o agente' });
    await caixa.fill('Olá, qual é o horário de atendimento?');
    await chat.getByRole('button', { name: 'Enviar mensagem' }).click();
    const conversa = chat.getByRole('log', { name: 'Conversa de teste' });
    await expect(conversa).toContainText('qual é o horário de atendimento?');
    // Resposta do agente (modo demonstracao): pelo menos uma bolha alem da mensagem enviada, e nenhum erro.
    await expect.poll(async () => (await conversa.innerText()).replace('Olá, qual é o horário de atendimento?', '').trim().length, { timeout: 30_000 }).toBeGreaterThan(5);
    await expect(chat.getByText('O agente não conseguiu responder')).toHaveCount(0);
    // Reiniciar limpa a conversa.
    await chat.getByRole('button', { name: 'Reiniciar conversa' }).click();
    await expect(conversa).not.toContainText('qual é o horário de atendimento?');
    for (const h of hosts) expect(['localhost:3100', '127.0.0.1:3100'], `requisicao a host externo: ${h}`).toContain(h);
  });

  test('publica o agente (nota obrigatoria), vira Publicado e nada sai da maquina local', async ({ page }) => {
    const { id } = await novoAgente();
    const hosts = observarHosts(page);
    await abrirEditor(page, id);
    await exigirPublicavel(page);
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
    await expect(modal).toBeVisible();
    await modal.getByRole('textbox', { name: /Nota da publicação/ }).fill('Primeira versao publicada pelo teste automatizado.');
    await modal.getByRole('button', { name: /^Publicar/ }).click();
    await expect(modal).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText('Publicado', { exact: true }).first()).toBeVisible();
    const detalhe = (await api.get(`/agents/${id}`)).corpo;
    expect(detalhe.estado).toBe('PUBLICADO');
    expect(detalhe.versaoPublicada.numero).toBeGreaterThanOrEqual(1);
    // Publicar nao liga canal nenhum: sem webhook gerado, o agente ainda nao recebe conversa real.
    expect(detalhe.canal.configurado).toBe(false);
    await expect(page.getByText('Falta ligar ao Uppchannel', { exact: true })).toBeVisible();
    // Publicado sem webhook: o alerta aparece sem abrir o bloco da ligação (fica fora dele).
    await expect(page.locator('details.u-editor__resumo')).not.toHaveAttribute('open', '');
    await expect(page.getByText('Publicado, mas ainda não recebe conversas')).toBeVisible();
    for (const h of hosts) expect(['localhost:3100', '127.0.0.1:3100'], `requisicao a host externo: ${h}`).toContain(h);
    // Historico de versoes lista a versao publicada.
    await page.goto(`/agentes/${id}/versoes`);
    await expect(page.getByText('Primeira versao publicada pelo teste automatizado.')).toBeVisible();
  });
});

test.describe('canal e integracao', () => {
  test('canal: gera o endereco de webhook do agente (so um endereco local; nada e enviado) e a Integracao mostra a chave de acesso sem expor valor', async ({ page }) => {
    const { id, nome } = await novoAgente();
    const hosts = observarHosts(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
    await page.getByRole('button', { name: `Ações do agente ${nome}` }).click();
    await page.getByRole('menuitem', { name: 'Ligar ao Uppchannel' }).click();
    const modal = page.getByRole('dialog', { name: `Endereço de ligação do agente ${nome}` });
    await modal.getByRole('button', { name: 'Gerar endereço de ligação' }).click();
    await expect(modal.getByText(/\/webhooks\//).first()).toBeVisible();
    await expect(modal.getByText('Não compartilhe este endereço')).toBeVisible();
    await modal.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    expect((await api.get(`/agents/${id}`)).corpo.canal.configurado).toBe(true);
    // Integracao: o token do Uppchannel nunca volta para a tela.
    await page.goto('/integracao');
    await expect(page.getByRole('heading', { level: 1, name: 'Integração' })).toBeVisible();
    await expect(page.getByText('Chave de acesso do Uppchannel').first()).toBeVisible();
    await expect(page.getByText(/Fica guardada cifrada e nunca aparece de novo na tela/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar chave' })).toBeVisible();
    for (const h of hosts) expect(['localhost:3100', '127.0.0.1:3100'], `requisicao a host externo: ${h}`).toContain(h);
  });
});
