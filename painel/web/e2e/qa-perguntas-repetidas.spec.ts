// QA: percorre, como o cliente, todas as telas em que ele configura um agente (Sobre a empresa, criar agente e cada etapa do
// editor) e anota cada pergunta que a tela faz: o nome de cada campo, a legenda de cada grupo e todo texto que termina em "?".
// No fim cruza as perguntas e aponta as que pedem a mesma informação mais de uma vez (mesmo texto ou palavras-chave quase iguais).
// O resultado vai para PASTA_EVIDENCIAS/perguntas-repetidas (perguntas.json e relatorio.md), fora do repositório.
// O teste NAO falha por achar repetição: ele é um levantamento para decisão. Falha só se uma tela quebrar.
// Nada sai da máquina: só lê telas, liga interruptores de um agente rascunho de teste (para mostrar campos escondidos)
// e arquiva esse agente no fim. Não publica, não chama IA, não envia nada pelo Uppchannel.
//
// SÓ RODA QUANDO PEDIDO: é um levantamento, não um teste de regressão. Na suíte normal ele aparece como pulado.
// Para rodar: QA_PERGUNTAS=1 npx playwright test e2e/qa-perguntas-repetidas.spec.ts (em painel/web, com o painel local de pé).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, limparSobrasE2E, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'perguntas-repetidas');
/** Levantamento sob pedido: sem QA_PERGUNTAS=1, o teste é pulado (e os ganchos não rodam). */
const PEDIDO = process.env.QA_PERGUNTAS === '1';

export interface Pergunta {
  tela: string;
  tipo: 'campo' | 'grupo' | 'pergunta';
  texto: string;
  ajuda?: string;
}

/** Lê da tela tudo o que pede uma resposta ao cliente. Roda no navegador. */
async function lerPerguntas(page: Page, tela: string): Promise<Pergunta[]> {
  await expect(page.getByText('Algo deu errado nesta tela'), `a tela "${tela}" quebrou`).toHaveCount(0);
  const brutas = await page.evaluate(() => {
    const visivel = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const s = getComputedStyle(el as HTMLElement);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const limpo = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
    const porIds = (ids: string | null) => limpo((ids ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
    const fora = (el: Element) => el.closest('aside.u-sidebar, nav[aria-label="Etapas do agente"], section[aria-label="Chat de teste"], header, [role="dialog"][aria-label*="Guia"]');
    const saida: { tipo: string; texto: string; ajuda?: string }[] = [];
    const controles = document.querySelectorAll('input:not([type=hidden]):not([type=search]), textarea, select, [role=combobox], [role=switch], [role=checkbox], [role=radiogroup], [role=slider], [role=textbox]');
    for (const el of Array.from(controles)) {
      if (!visivel(el) || fora(el) || el.id.startsWith('teste-msg-')) continue; // a caixa do chat de teste não é configuração
      if ((el as HTMLInputElement).type === 'radio') continue; // o grupo (fieldset/radiogroup) é a pergunta
      let nome = limpo(el.getAttribute('aria-label')) || porIds(el.getAttribute('aria-labelledby'));
      if (!nome && el.id) nome = limpo(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent);
      if (!nome) nome = limpo(el.closest('label')?.textContent);
      if (!nome) nome = limpo(el.getAttribute('placeholder'));
      if (!nome) continue;
      saida.push({ tipo: 'campo', texto: nome, ajuda: porIds(el.getAttribute('aria-describedby')) || undefined });
    }
    for (const el of Array.from(document.querySelectorAll('fieldset > legend, [role=radiogroup][aria-labelledby], [role=group][aria-labelledby]'))) {
      if (!visivel(el) || fora(el)) continue;
      const texto = el.tagName === 'LEGEND' ? limpo(el.textContent) : porIds(el.getAttribute('aria-labelledby'));
      if (texto) saida.push({ tipo: 'grupo', texto });
    }
    // Perguntas escritas na tela (títulos e textos de apoio que terminam em "?").
    for (const el of Array.from(document.querySelectorAll('main h1, main h2, main h3, main h4, main p, main label, main legend, main span, [role=dialog] h2, [role=dialog] p'))) {
      if (!visivel(el) || fora(el) || el.querySelector('p, h2, h3, h4')) continue;
      const texto = limpo(el.textContent);
      if (texto.endsWith('?') && texto.length <= 200) saida.push({ tipo: 'pergunta', texto });
    }
    return saida;
  });
  const vistos = new Set<string>();
  return brutas
    .map((p) => ({ tela, ...p }) as Pergunta)
    .filter((p) => {
      const chave = `${p.tipo}|${p.texto}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

/** Liga cada interruptor/caixa desligado da tela, uma vez, para mostrar os campos que só aparecem quando a opção está ligada. */
async function abrirOpcoes(page: Page) {
  // Cada controle é tentado uma vez só (marcado com data-qa-tentado): um desligado ou escondido é pulado, sem parar os outros.
  const desligados = page.locator('main [role=switch][aria-checked=false]:not([data-qa-tentado]), main input[type=checkbox]:not(:checked):not([data-qa-tentado])');
  for (let i = 0; i < 60; i += 1) {
    const proximo = desligados.first();
    if (!(await proximo.count())) break;
    // A marca tira o controle do localizador `desligados`: daqui em diante ele é achado pela própria marca, com o número da tentativa.
    await proximo.evaluate((n, marca) => n.setAttribute('data-qa-tentado', marca), `s${i}`);
    const el = page.locator(`main [data-qa-tentado="s${i}"]`);
    // Logo depois de ligar o anterior, o editor salva e pode travar os controles por um instante: espera um pouco antes de pular.
    await expect(el).toBeEnabled({ timeout: 2_000 }).catch(() => undefined);
    if (!(await el.isVisible().catch(() => false)) || !(await el.isEnabled().catch(() => false))) continue;
    await el.click().catch(() => undefined);
    // Espera o editor gravar a mudança: um clique no meio da gravação anterior é desfeito quando a resposta chega.
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  }
  // Painéis recolhidos (configuração de cada habilidade, detalhes): abre um por um.
  await page.evaluate(() => document.querySelectorAll('main details:not([open])').forEach((d) => d.setAttribute('open', '')));
  const recolhidos = page.locator('main button[aria-expanded=false][aria-controls]:not([data-qa-tentado])');
  for (let i = 0; i < 30; i += 1) {
    const proximo = recolhidos.first();
    if (!(await proximo.count())) break;
    await proximo.evaluate((n, marca) => n.setAttribute('data-qa-tentado', marca), `r${i}`);
    const b = page.locator(`main [data-qa-tentado="r${i}"]`);
    if (!(await b.isVisible().catch(() => false))) continue;
    await b.click().catch(() => undefined);
    // Espera a tela mostrar o painel aberto (o botão passa a dizer aria-expanded=true); se não abrir, segue para o próximo.
    await expect(b).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 }).catch(() => undefined);
  }
}

// ---------- análise ----------

const PALAVRAS_VAZIAS = new Set(
  'a o as os e de da do das dos em no na nos nas um uma para por com que se ao aos sua seu suas seus voce você ele ela isso este esta esse essa como qual quais quando onde mais ou sobre ja já nao não sim deve vai ser ter tem pode usar opcional obrigatorio obrigatório'.split(' '),
);

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Palavras-chave da pergunta, reduzidas à raiz simples (plural e gênero), sem palavras vazias. */
export function chaves(texto: string): string[] {
  return [
    ...new Set(
      semAcento(texto)
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((p) => p.length > 2 && !PALAVRAS_VAZIAS.has(p))
        .map((p) => p.replace(/(oes|aes|ais|eis|res|s)$/, '').replace(/(a|o|e)$/, '')),
    ),
  ];
}

function jaccard(a: string[], b: string[]) {
  const sa = new Set(a);
  const inter = b.filter((x) => sa.has(x)).length;
  const uniao = new Set([...a, ...b]).size;
  return uniao ? inter / uniao : 0;
}

export interface Repeticao {
  motivo: 'mesmo texto' | 'palavras quase iguais';
  semelhanca: number;
  itens: Pergunta[];
}

/** Agrupa perguntas de telas diferentes (ou repetidas na mesma tela) que pedem a mesma coisa. */
export function acharRepeticoes(perguntas: Pergunta[], corte = 0.6): Repeticao[] {
  const saida: Repeticao[] = [];
  const porTexto = new Map<string, Pergunta[]>();
  for (const p of perguntas) {
    const k = semAcento(p.texto).replace(/[^a-z0-9]/g, '');
    porTexto.set(k, [...(porTexto.get(k) ?? []), p]);
  }
  for (const grupo of porTexto.values()) {
    if (grupo.length > 1) saida.push({ motivo: 'mesmo texto', semelhanca: 1, itens: grupo });
  }
  const unicos = [...porTexto.values()].map((g) => g[0]);
  for (let i = 0; i < unicos.length; i += 1) {
    for (let j = i + 1; j < unicos.length; j += 1) {
      const a = unicos[i];
      const b = unicos[j];
      const ca = chaves(a.texto);
      const cb = chaves(b.texto);
      if (ca.length < 2 && cb.length < 2) continue; // uma palavra só ("Nome", "Tipo") gera ruído
      const s = jaccard(ca, cb);
      if (s >= corte) saida.push({ motivo: 'palavras quase iguais', semelhanca: Math.round(s * 100) / 100, itens: [a, b] });
    }
  }
  return saida;
}

/**
 * Temas que o cliente não deveria responder em dois lugares. Cada tema junta palavras que pedem a mesma informação com
 * nomes diferentes (por isso a comparação de palavras não pega). Lê o nome do campo e o texto de ajuda.
 */
export const TEMAS: { tema: string; padrao: RegExp }[] = [
  { tema: 'Nome do agente', padrao: /^nome do agente/i },
  { tema: 'Saudação / começo da conversa', padrao: /sauda[cç]|cumpriment|boas-vindas/i },
  { tema: 'Encerramento / fim da conversa', padrao: /encerr|despe[dç]/i },
  { tema: 'Para que serve o agente (objetivo, modelo de conversa, catálogo)', padrao: /objetivo|ponto de partida|agente do cat[aá]logo/i },
  { tema: 'Tom e jeito de falar', padrao: /\btom\b|linguagem|cordial/i },
  { tema: 'Limite de tokens e consumo', padrao: /token|consumo/i },
  { tema: 'Instruções extras', padrao: /instru[cç]/i },
  { tema: 'Bases de conhecimento', padrao: /base(s)? de conhecimento|\bbases\b/i },
  { tema: 'Equipe / transferência', padrao: /equipe|atendente|transfer/i },
  { tema: 'Palavra "modelo" com dois sentidos', padrao: /\bmodelo\b/i },
];

export interface TemaRepetido {
  tema: string;
  itens: Pergunta[];
}

/** Temas que aparecem em mais de uma pergunta (em telas diferentes ou na mesma tela). */
export function acharTemas(perguntas: Pergunta[]): TemaRepetido[] {
  return TEMAS.map(({ tema, padrao }) => ({ tema, itens: perguntas.filter((p) => padrao.test(`${p.texto} ${p.ajuda ?? ''}`)) })).filter((t) => t.itens.length > 1);
}

function relatorio(perguntas: Pergunta[], repeticoes: Repeticao[], temas: TemaRepetido[] = acharTemas(perguntas)): string {
  const linhas: string[] = [];
  linhas.push('# QA: perguntas repetidas na configuração do agente', '');
  linhas.push(`Gerado em ${new Date().toISOString()} pelo teste e2e/qa-perguntas-repetidas.spec.ts.`, '');
  linhas.push(`Telas lidas: ${[...new Set(perguntas.map((p) => p.tela))].join(', ')}.`, '');
  linhas.push(`Perguntas encontradas: ${perguntas.length}. Possíveis repetições: ${repeticoes.length}.`, '');
  linhas.push('## Possíveis repetições', '');
  if (!repeticoes.length) linhas.push('Nenhuma.', '');
  for (const r of repeticoes) {
    linhas.push(`- **${r.motivo}** (${Math.round(r.semelhanca * 100)}%): ${r.itens.map((p) => `"${p.texto}" em *${p.tela}*`).join(' / ')}`);
  }
  linhas.push('', '## Mesmo tema em mais de um lugar (para revisar)', '');
  if (!temas.length) linhas.push('Nenhum.');
  for (const t of temas) {
    linhas.push(`- **${t.tema}**: ${t.itens.map((p) => `"${p.texto}" em *${p.tela}*`).join(' / ')}`);
  }
  linhas.push('', '## Todas as perguntas, por tela', '');
  for (const tela of [...new Set(perguntas.map((p) => p.tela))]) {
    linhas.push(`### ${tela}`, '');
    for (const p of perguntas.filter((x) => x.tela === tela)) linhas.push(`- (${p.tipo}) ${p.texto}${p.ajuda ? ` — ajuda: ${p.ajuda}` : ''}`);
    linhas.push('');
  }
  return linhas.join('\n');
}

// ---------- percurso ----------

test.describe.configure({ mode: 'serial' });

test.describe('QA: perguntas repetidas na configuração do agente', () => {
  test.skip(!PEDIDO, 'Levantamento sob pedido: rode com QA_PERGUNTAS=1.');
  let api: ClienteApi | undefined;
  let agenteId: string | undefined;

  test.beforeAll(async () => {
    if (!PEDIDO) return;
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
  });

  test.afterAll(async () => {
    if (api) await arquivarAgente(api, agenteId);
  });

  test('percorre a configuração como cliente e lista as perguntas repetidas', async ({ page, context }) => {
    test.setTimeout(300_000);
    if (!api) throw new Error('clienteApi não foi criado no beforeAll.');
    const cliente = api;
    test.skip(!(await acessoLiberado(cliente)), 'A Demo Alfa não tem o acesso liberado.');
    mkdirSync(PASTA, { recursive: true });
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 900 });
    const perguntas: Pergunta[] = [];

    await test.step('Sobre a empresa', async () => {
      await page.goto('/empresa');
      await aguardarCasca(page);
      await expect(page.getByLabel('Razão social', { exact: false })).toBeVisible();
      perguntas.push(...(await lerPerguntas(page, 'Sobre a empresa')));
    });

    await test.step('Criar agente (modal)', async () => {
      await page.goto('/agentes');
      await aguardarCasca(page);
      const criar = page.getByRole('button', { name: /Escolher no catálogo/ }).first();
      await criar.waitFor({ timeout: 20_000 }).catch(() => undefined);
      if (await criar.isEnabled().catch(() => false)) {
        await criar.click();
        const dialogo = page.getByRole('dialog', { name: 'Escolher no catálogo' });
        // Espera o catálogo carregar: os cartões dos agentes, o aviso de catálogo vazio ou o erro de carga.
        await expect(dialogo.locator('label.u-radiocard').or(dialogo.getByText('O catálogo está vazio')).or(dialogo.getByRole('alert')).first()).toBeVisible();
        perguntas.push(...(await lerPerguntas(page, 'Criar agente')));
        await page.keyboard.press('Escape');
      }
    });

    agenteId = (await criarAgenteRascunho(cliente, `E2E qa perguntas ${sufixo()}`)).id;
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    const nav = page.getByRole('navigation', { name: 'Etapas do agente' });
    await expect(nav).toBeVisible();
    const botoes = nav.getByRole('button');
    const total = await botoes.count();

    for (let i = 0; i < total; i += 1) {
      const nomeEtapa = ((await botoes.nth(i).getAttribute('aria-label')) || (await botoes.nth(i).innerText())).replace(/\s+/g, ' ').replace(/^\d+\s*/, '').trim();
      await test.step(`Editor: ${nomeEtapa}`, async () => {
        await botoes.nth(i).click({ timeout: 15_000 });
        // Espera a etapa ficar como a atual no menu e o cartão dela aparecer.
        await expect(botoes.nth(i)).toHaveAttribute('aria-current', 'step');
        await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
        // Com o modelo de formatação pendente o rascunho não grava e os interruptores voltam a desligar: escolhe como o cliente faria.
        const modeloFormatacao = page.getByRole('combobox', { name: /Modelo de formatação/ });
        if ((await modeloFormatacao.count()) && (await page.getByText('Escolha o modelo de formatação das mensagens.').count())) {
          await modeloFormatacao.click();
          await page.getByRole('option').first().click();
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
        }
        await abrirOpcoes(page);
        perguntas.push(...(await lerPerguntas(page, `Editor > ${nomeEtapa}`)));
        await page.screenshot({ path: join(PASTA, `${String(perguntas.length).padStart(3, '0')}-${nomeEtapa.replace(/\W+/g, '-')}.png`), fullPage: true });
      });
    }

    const repeticoes = acharRepeticoes(perguntas);
    const temas = acharTemas(perguntas);
    writeFileSync(join(PASTA, 'perguntas.json'), JSON.stringify({ perguntas, repeticoes, temas }, null, 2));
    writeFileSync(join(PASTA, 'relatorio.md'), relatorio(perguntas, repeticoes, temas));
    test.info().annotations.push({ type: 'repetições', description: `${repeticoes.length} por texto, ${temas.length} por tema` });
    expect(perguntas.length, 'nenhuma pergunta lida: a leitura das telas quebrou').toBeGreaterThan(10);
  });
});
