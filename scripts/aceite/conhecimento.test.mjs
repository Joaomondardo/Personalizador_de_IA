// Aceite da F4 (bases de conhecimento) contra a API já em execução, em modo demonstração, com o seed aplicado.
// Entra nas contas de demo-alfa e demo-beta pelo link assinado (UPPCHANNEL_SEGREDO_ENTRADA do .env).
import assert from 'node:assert/strict';
import { lookup } from 'node:dns/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { COMPANY, corpoDeEntrada, exigirApi, lerEnv, ORIGEM, URL_API } from './ajudantes.mjs';

const env = lerEnv();
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const requirePainel = createRequire(join(raiz, 'painel', 'api', 'package.json'));
const sufixo = Date.now().toString(36);

/** Entra na conta pelo link assinado (POST /auth/entrar) e devolve o cookie `upp_sessao` para as chamadas seguintes. */
async function cookieDeEntrada(company) {
  const ip = `203.0.113.${1 + Math.floor(Math.random() * 254)}`;
  const r = await fetch(`${URL_API}/auth/entrar`, {
    method: 'POST',
    headers: { Origin: ORIGEM, 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify(corpoDeEntrada(company)),
  });
  assert.equal(r.status, 200, 'a entrada na conta falhou');
  const par = r.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('upp_sessao='));
  assert.ok(par, 'a entrada não devolveu o cookie de sessão');
  return par;
}

/** Chamada HTTP simples; `cookie` pode ser omitido para testar sem sessão e `origem: false` para testar sem Origin. */
async function chamar(metodo, caminho, { cookie, corpo, form, origem = true } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (origem) headers.Origin = ORIGEM;
  let body;
  if (form) body = form;
  else if (corpo !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(corpo);
  }
  const r = await fetch(`${URL_API}${caminho}`, { method: metodo, headers, body });
  const texto = await r.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    // resposta que não é JSON
  }
  return { status: r.status, corpo: json, texto };
}

const enviar = (cookie, baseId, nome, conteudo, tipo = 'application/octet-stream') => {
  const form = new FormData();
  form.append('arquivo', new Blob([conteudo], { type: tipo }), nome);
  return chamar('POST', `/knowledge-bases/${baseId}/items/document`, { cookie, form });
};

/** PDF mínimo e válido com uma linha de texto (xref calculado). */
function pdfMinimo(texto) {
  const stream = `BT /F1 12 Tf 72 720 Td (${texto}) Tj ET`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let saida = '%PDF-1.4\n';
  const posicoes = [];
  objetos.forEach((o, i) => {
    posicoes.push(saida.length);
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}

async function aguardarStatus(cookie, baseId, itemId, esperado, limiteMs = 45_000) {
  const fim = Date.now() + limiteMs;
  let ultimo;
  while (Date.now() < fim) {
    const r = await chamar('GET', `/knowledge-bases/${baseId}`, { cookie });
    assert.equal(r.status, 200);
    ultimo = r.corpo.itens.find((i) => i.id === itemId);
    if (ultimo && ultimo.status === esperado) return ultimo;
    if (ultimo && ultimo.status !== 'PROCESSANDO' && ultimo.status !== esperado) break;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  assert.fail(`Item ${itemId} não chegou a ${esperado}; último estado: ${JSON.stringify(ultimo)}`);
}

describe('Bases de conhecimento (F4)', () => {
  let alfa;
  let beta;
  const criadas = [];

  before(async () => {
    await exigirApi();
    alfa = { cookie: await cookieDeEntrada(COMPANY.alfa), tenantId: COMPANY.alfa };
    beta = { cookie: await cookieDeEntrada(COMPANY.beta), tenantId: COMPANY.beta };
  });

  after(async () => {
    // Arquivo é lógico: nada é apagado, mas as bases de teste saem do catálogo.
    for (const id of criadas) await chamar('POST', `/knowledge-bases/${id}/archive`, { cookie: alfa.cookie });
  });

  let baseId;
  const nomeBase = () => `Aceite conhecimento ${sufixo}`;

  it('exige sessão e Origin', async () => {
    assert.equal((await chamar('GET', '/knowledge-bases')).status, 401);
    const semOrigem = await chamar('POST', '/knowledge-bases', { cookie: alfa.cookie, corpo: { nome: 'x', tipo: 'FAQ' }, origem: false });
    assert.equal(semOrigem.status, 403);
  });

  it('cria a base e valida o corpo', async () => {
    const invalida = await chamar('POST', '/knowledge-bases', { cookie: alfa.cookie, corpo: { nome: '', tipo: 'OUTRO' } });
    assert.equal(invalida.status, 400);
    assert.equal(invalida.corpo.codigo, 'DADOS_INVALIDOS');
    assert.ok(invalida.corpo.campos.some((c) => c.campo === 'nome'));

    const r = await chamar('POST', '/knowledge-bases', { cookie: alfa.cookie, corpo: { nome: nomeBase(), descricao: 'Criada pelo aceite', tipo: 'MISTA' } });
    assert.equal(r.status, 201, r.texto);
    baseId = r.corpo.id;
    criadas.push(baseId);
    assert.deepEqual(
      { nome: r.corpo.nome, tipo: r.corpo.tipo, disponibilidade: r.corpo.disponibilidade, quantidadeItens: r.corpo.quantidadeItens, numeroRevisao: r.corpo.numeroRevisao, itens: r.corpo.itens },
      { nome: nomeBase(), tipo: 'MISTA', disponibilidade: 'vazia', quantidadeItens: 0, numeroRevisao: null, itens: [] },
    );
  });

  it('FAQ: responde 202 PROCESSANDO e chega a PRONTO em segundo plano', async () => {
    const r = await chamar('POST', `/knowledge-bases/${baseId}/items/faq`, { cookie: alfa.cookie, corpo: { pergunta: 'Qual o horário de atendimento?', resposta: 'De segunda a sexta, das 9h às 18h.' } });
    assert.equal(r.status, 202, r.texto);
    assert.equal(r.corpo.item.status, 'PROCESSANDO');
    assert.equal(r.corpo.item.tipo, 'FAQ');
    assert.equal(r.corpo.revisao.numero, 1);
    const pronto = await aguardarStatus(alfa.cookie, baseId, r.corpo.item.id, 'PRONTO');
    assert.equal(pronto.erro, null);
    const base = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo;
    assert.equal(base.disponibilidade, 'disponivel');
    assert.equal(base.itensProntos, 1);
  });

  it('TXT por upload (nome com acento) chega a PRONTO', async () => {
    const texto = 'Política de trocas. Aceitamos trocas em até trinta dias. '.repeat(12);
    const r = await enviar(alfa.cookie, baseId, 'Política de trocas.txt', Buffer.from(texto, 'utf8'), 'text/plain');
    assert.equal(r.status, 202, r.texto);
    assert.equal(r.corpo.item.tipo, 'DOCUMENTO');
    assert.equal(r.corpo.item.titulo, 'Política de trocas.txt');
    assert.equal(r.corpo.item.status, 'PROCESSANDO');
    await aguardarStatus(alfa.cookie, baseId, r.corpo.item.id, 'PRONTO');
  });

  it('PDF por upload é extraído com unpdf e chega a PRONTO', async () => {
    const r = await enviar(alfa.cookie, baseId, 'manual.pdf', pdfMinimo('Prazo de entrega de cinco dias uteis para capitais'), 'application/pdf');
    assert.equal(r.status, 202, r.texto);
    await aguardarStatus(alfa.cookie, baseId, r.corpo.item.id, 'PRONTO');
  });

  it('recusa formato fora da lista e conteúdo que não combina com a extensão, e arquivo grande demais', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    const gif = Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1');
    const antes = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao;
    for (const [nome, conteudo] of [
      // PNG e JPG são aceitos (leitura por visão); GIF e .sh não estão na lista.
      ['foto.gif', gif],
      ['script.sh', Buffer.from('echo oi')],
      // Extensão aceita com conteúdo de outro tipo.
      ['foto.png', Buffer.from('isto é só texto')],
      ['foto.txt', png],
      ['falso.pdf', Buffer.from('isto é só texto')],
      ['pdf-com-nome-txt.txt', pdfMinimo('oi')],
      ['falso.docx', Buffer.from('isto é só texto')],
    ]) {
      const r = await enviar(alfa.cookie, baseId, nome, conteudo);
      assert.equal(r.status, 415, `${nome}: ${r.texto}`);
      assert.equal(r.corpo.codigo, 'ARQUIVO_NAO_SUPORTADO');
    }
    const grande = await enviar(alfa.cookie, baseId, 'grande.txt', Buffer.alloc((Number(env.UPLOAD_MAX_MB ?? 20) + 1) * 1024 * 1024, 97));
    assert.equal(grande.status, 413, grande.texto);
    const semArquivo = await chamar('POST', `/knowledge-bases/${baseId}/items/document`, { cookie: alfa.cookie, form: new FormData() });
    assert.equal(semArquivo.status, 400);
    const depois = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao;
    assert.equal(depois, antes, 'recusas não podem criar revisão');
  });

  it('link para endereço local é recusado já no cadastro (guarda SSRF)', async () => {
    const antes = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao;
    for (const url of ['http://127.0.0.1:3113/saude', 'http://localhost/', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'file:///etc/passwd', 'ftp://exemplo.com/a']) {
      const r = await chamar('POST', `/knowledge-bases/${baseId}/items/link`, { cookie: alfa.cookie, corpo: { url } });
      assert.equal(r.status, 400, `${url}: ${r.texto}`);
      assert.equal(r.corpo.codigo, 'LINK_INVALIDO');
    }
    assert.equal((await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao, antes);
  });

  it('link cujo nome resolve para 127.0.0.1 passa no cadastro e vira ERRO no job (DNS validado na busca)', async (t) => {
    let resolve127 = false;
    try {
      resolve127 = (await lookup('localtest.me', { all: true })).some((e) => e.address === '127.0.0.1');
    } catch {
      // sem DNS público neste ambiente
    }
    if (!resolve127) return t.skip('localtest.me não resolve para 127.0.0.1 aqui (sem DNS público).');
    const r = await chamar('POST', `/knowledge-bases/${baseId}/items/link`, { cookie: alfa.cookie, corpo: { url: 'http://localtest.me:3113/saude', titulo: 'Link interno' } });
    assert.equal(r.status, 202, r.texto);
    const item = await aguardarStatus(alfa.cookie, baseId, r.corpo.item.id, 'ERRO');
    assert.match(item.erro, /não é público/);

    // Reprocessar um item em ERRO não cria revisão nova.
    const antes = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao;
    const retry = await chamar('POST', `/knowledge-bases/${baseId}/items/${item.id}/retry`, { cookie: alfa.cookie });
    assert.equal(retry.status, 202, retry.texto);
    assert.equal(retry.corpo.item.status, 'PROCESSANDO');
    await aguardarStatus(alfa.cookie, baseId, item.id, 'ERRO');
    assert.equal((await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.numeroRevisao, antes);
  });

  it('outra empresa recebe 404 em tudo da base e não a vê na lista', async () => {
    const leitura = await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: beta.cookie });
    assert.equal(leitura.status, 404);
    assert.equal(leitura.corpo.codigo, 'BASE_NAO_ENCONTRADA');
    for (const [metodo, caminho, corpo] of [
      ['GET', `/knowledge-bases/${baseId}/revisions`],
      ['PATCH', `/knowledge-bases/${baseId}`, { nome: 'invadida' }],
      ['POST', `/knowledge-bases/${baseId}/archive`],
      ['POST', `/knowledge-bases/${baseId}/items/faq`, { pergunta: 'x?', resposta: 'y' }],
      ['POST', `/knowledge-bases/${baseId}/items/link`, { url: 'https://exemplo.com' }],
    ]) {
      const r = await chamar(metodo, caminho, { cookie: beta.cookie, corpo });
      assert.equal(r.status, 404, `${metodo} ${caminho}: ${r.texto}`);
    }
    const upload = await enviar(beta.cookie, baseId, 'x.txt', Buffer.from('conteúdo de texto'));
    assert.equal(upload.status, 404);
    const lista = await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(nomeBase())}&arquivadas=true`, { cookie: beta.cookie });
    assert.equal(lista.status, 200);
    assert.deepEqual(lista.corpo, []);
    assert.equal((await chamar('GET', '/knowledge-bases/nao-e-um-uuid', { cookie: beta.cookie })).status, 404);
    // A base de alfa continua intacta.
    assert.equal((await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo.nome, nomeBase());
  });

  it('editar FAQ e arquivar item geram revisões; o histórico mostra autor, resumo e modelo', async () => {
    const detalhe = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo;
    const faq = detalhe.itens.find((i) => i.tipo === 'FAQ');
    const editado = await chamar('PUT', `/knowledge-bases/${baseId}/items/${faq.id}`, { cookie: alfa.cookie, corpo: { pergunta: 'Qual o horário da loja?', resposta: 'Das 9h às 20h.' } });
    assert.equal(editado.status, 202, editado.texto);
    assert.notEqual(editado.corpo.item.id, faq.id);
    assert.equal(editado.corpo.item.itemLogicoId, faq.itemLogicoId);
    await aguardarStatus(alfa.cookie, baseId, editado.corpo.item.id, 'PRONTO');

    const doc = detalhe.itens.find((i) => i.tipo === 'DOCUMENTO' && i.titulo.endsWith('.txt'));
    const naoEditavel = await chamar('PUT', `/knowledge-bases/${baseId}/items/${doc.id}`, { cookie: alfa.cookie, corpo: { pergunta: 'x', resposta: 'y' } });
    assert.equal(naoEditavel.status, 400);
    assert.equal(naoEditavel.corpo.codigo, 'ITEM_NAO_EDITAVEL');

    const arquivado = await chamar('POST', `/knowledge-bases/${baseId}/items/${doc.id}/archive`, { cookie: alfa.cookie });
    assert.equal(arquivado.status, 200, arquivado.texto);
    const depois = (await chamar('GET', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie })).corpo;
    assert.ok(!depois.itens.some((i) => i.id === doc.id), 'o item arquivado sai da revisão atual');
    assert.ok(!depois.itens.some((i) => i.id === faq.id), 'a versão antiga do FAQ sai da revisão atual');

    const revisoes = (await chamar('GET', `/knowledge-bases/${baseId}/revisions`, { cookie: alfa.cookie })).corpo;
    const numeros = revisoes.map((r) => r.numero);
    assert.deepEqual(numeros, [...numeros].sort((a, b) => b - a), 'mais recentes primeiro');
    assert.equal(revisoes[0].atual, true);
    assert.equal(revisoes[0].numero, depois.numeroRevisao);
    assert.equal(revisoes[0].modeloEmbedding, 'demo-hash-v1');
    assert.ok(revisoes[0].resumo.length > 0);
    assert.deepEqual(Object.keys(revisoes[0].autor), ['nome'], 'só o nome do autor, sem o id da pessoa');
    assert.ok(revisoes[0].autor.nome, 'autor presente');
    assert.equal(revisoes[revisoes.length - 1].numero, 1);
  });

  it('PATCH altera nome e descrição; arquivar tira da lista padrão; restaurar devolve', async () => {
    const novoNome = `${nomeBase()} (editada)`;
    const p = await chamar('PATCH', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie, corpo: { nome: novoNome, descricao: 'Nova descrição' } });
    assert.equal(p.status, 200, p.texto);
    assert.equal(p.corpo.nome, novoNome);
    assert.equal((await chamar('PATCH', `/knowledge-bases/${baseId}`, { cookie: alfa.cookie, corpo: {} })).status, 400);

    const filtrada = await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(sufixo)}&tipo=MISTA`, { cookie: alfa.cookie });
    assert.equal(filtrada.status, 200);
    assert.equal(filtrada.corpo.length, 1);
    assert.ok(filtrada.corpo[0].tamanhoBytes > 0);
    assert.equal((await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(sufixo)}&tipo=FAQ`, { cookie: alfa.cookie })).corpo.length, 0);
    assert.equal((await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(sufixo)}&tipo=TODOS`, { cookie: alfa.cookie })).corpo.length, 1);

    const arq = await chamar('POST', `/knowledge-bases/${baseId}/archive`, { cookie: alfa.cookie });
    assert.equal(arq.status, 200, arq.texto);
    assert.equal(arq.corpo.arquivada, true);
    assert.equal(arq.corpo.disponibilidade, 'arquivada');
    assert.equal((await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(sufixo)}`, { cookie: alfa.cookie })).corpo.length, 0);
    assert.equal((await chamar('GET', `/knowledge-bases?busca=${encodeURIComponent(sufixo)}&arquivadas=true`, { cookie: alfa.cookie })).corpo.length, 1);
    const emArquivada = await chamar('POST', `/knowledge-bases/${baseId}/items/faq`, { cookie: alfa.cookie, corpo: { pergunta: 'x?', resposta: 'y' } });
    assert.equal(emArquivada.status, 409);
    assert.equal(emArquivada.corpo.codigo, 'BASE_ARQUIVADA');

    const res = await chamar('POST', `/knowledge-bases/${baseId}/restore`, { cookie: alfa.cookie });
    assert.equal(res.status, 200, res.texto);
    assert.equal(res.corpo.arquivada, false);
    assert.equal(res.corpo.disponibilidade, 'disponivel');
  });
});
