// DEV-361, entrega 3 (decisão do João, 21/12): a equipe Upp PREENCHE as bases de uma empresa em `/tenants/:id/knowledge-bases/...`: cria, edita,
// adiciona, arquiva, restaura e reprocessa. Os números dos cenários são os da seção 9 da especificação; o conflito no mesmo item é o da 8.2.
// `AppModule` inteiro, HTTP real, banco DESCARTÁVEL e duas empresas. `MASTER` e `UPP` vêm do livro; só o leitor é simulado (`leitor-simulado.ts`).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, darAcessoDeEquipe, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { atorDaEntrada } from '../../modulos/acesso/domain/services/link-entrada';
import { AdicionarDocumentoUseCase } from '../../modulos/conhecimento/application/use-cases/adicionar-documento.use-case';
import { AdicionarFaqUseCase } from '../../modulos/conhecimento/application/use-cases/adicionar-faq.use-case';
import { AdicionarLinkUseCase } from '../../modulos/conhecimento/application/use-cases/adicionar-link.use-case';
import { AlterarArquivamentoBaseUseCase } from '../../modulos/conhecimento/application/use-cases/alterar-arquivamento-base.use-case';
import { ArquivarItemUseCase } from '../../modulos/conhecimento/application/use-cases/arquivar-item.use-case';
import { AtualizarBaseUseCase } from '../../modulos/conhecimento/application/use-cases/atualizar-base.use-case';
import { CriarBaseUseCase } from '../../modulos/conhecimento/application/use-cases/criar-base.use-case';
import { EditarItemUseCase } from '../../modulos/conhecimento/application/use-cases/editar-item.use-case';
import { ProcessarItemUseCase } from '../../modulos/conhecimento/application/use-cases/processar-item.use-case';
import { ReprocessarItemUseCase } from '../../modulos/conhecimento/application/use-cases/reprocessar-item.use-case';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { descobrirRotas, type RotaDescoberta } from './descobrir-rotas';
import { simularLeitor } from './leitor-simulado';

/** Escritas à mão de propósito: rota que some não deixa os laços vazios, e rota nova sem teste quebra a conferência. */
const ROTAS = [
  'PATCH /tenants/:id/knowledge-bases/:baseId',
  'POST /tenants/:id/knowledge-bases',
  'POST /tenants/:id/knowledge-bases/:baseId/archive',
  'POST /tenants/:id/knowledge-bases/:baseId/items/:itemId/archive',
  'POST /tenants/:id/knowledge-bases/:baseId/items/:itemId/retry',
  'POST /tenants/:id/knowledge-bases/:baseId/items/document',
  'POST /tenants/:id/knowledge-bases/:baseId/items/faq',
  'POST /tenants/:id/knowledge-bases/:baseId/items/link',
  'POST /tenants/:id/knowledge-bases/:baseId/restore',
  'PUT /tenants/:id/knowledge-bases/:baseId/items/:itemId',
] as const;
const DA_BASE = ROTAS.filter((r) => r.includes(':baseId'));
const DO_ITEM = ROTAS.filter((r) => r.includes(':itemId'));

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-3317', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-8850', nome: 'Ubiratan Fictício Moraes' },
] as const;
const NOME_GESTOR = 'Gestora Fictícia Prado';
const NOME_LEITOR = 'Leitor Fictício Barros';
const NEGADO = { status: 403, codigo: 'ACESSO_NEGADO' };

// Os corpos vêm da API como JSON; cada teste confere os campos que usa.
type Json = any;
interface Empresa {
  id: string;
  gestor: string;
  leitor: string;
  base: string;
  /** Pergunta que está na revisão atual da base. */
  item: string;
}

let a: AppDescartavel;
let rotas: RotaDescoberta[];
let A: Empresa;
let B: Empresa;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  simularLeitor(a.app, NOME_LEITOR);
  await darAcessoDeEquipe(a, PESSOAS[0].pessoaId, PESSOAS[1]);
  rotas = descobrirRotas(a.app);
  [A, B] = (await Promise.all(a.clientes.map(semear))) as [Empresa, Empresa];
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

async function semear(id: string): Promise<Empresa> {
  const gestor = cookieDeCliente(a, id, NOME_GESTOR);
  const base = await certo(chamar(a, gestor, 'POST', '/knowledge-bases', { nome: 'Base do cliente', tipo: 'MISTA' }));
  const faq = await certo(chamar(a, gestor, 'POST', `/knowledge-bases/${base.id}/items/faq`, { pergunta: 'Qual o prazo?', resposta: 'Dois dias.' }));
  return { id, gestor, leitor: cookieDeCliente(a, id, NOME_LEITOR), base: base.id, item: faq.item.id };
}

/** `chamar` manda qualquer verbo; o tipo dela é que só lista três. */
const verbo = (metodo: string) => metodo as 'GET' | 'POST' | 'PATCH';
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });
async function certo(pedido: Promise<Resposta>): Promise<Json> {
  const r = await pedido;
  expect(r.status, JSON.stringify(r.corpo)).toBeLessThan(300);
  return r.corpo;
}

async function enviarDocumento(cookie: string, caminho: string, nome: string, texto: string): Promise<Resposta> {
  const corpo = new FormData();
  corpo.append('arquivo', new Blob([texto], { type: 'text/plain' }), nome);
  const r = await fetch(`${a.base}${caminho}`, { method: 'POST', headers: { cookie, origin: a.origem, 'x-forwarded-for': '203.0.113.7' }, body: corpo });
  return { status: r.status, corpo: (await r.json()) as Resposta['corpo'] };
}

const CORPO: Partial<Record<(typeof ROTAS)[number], unknown>> = {
  'PATCH /tenants/:id/knowledge-bases/:baseId': { nome: 'Nome que não pode ficar' },
  'POST /tenants/:id/knowledge-bases': { nome: 'Base que não pode ficar', tipo: 'FAQ' },
  'POST /tenants/:id/knowledge-bases/:baseId/items/faq': { pergunta: 'Não pode ficar?', resposta: 'Não.' },
  'POST /tenants/:id/knowledge-bases/:baseId/items/link': { url: 'https://exemplo.com.br/nao-pode-ficar' },
  'PUT /tenants/:id/knowledge-bases/:baseId/items/:itemId': { pergunta: 'Não pode ficar?', resposta: 'Não.' },
};

/** Chama uma rota da lista com um corpo que ela aceitaria. */
function pedir(cookie: string, rota: (typeof ROTAS)[number], empresa: string, alvo: { base: string; item: string }): Promise<Resposta> {
  const [metodo, modelo] = rota.split(' ') as [string, string];
  const caminho = modelo.replace(':id', empresa).replace(':baseId', alvo.base).replace(':itemId', alvo.item);
  if (caminho.endsWith('/items/document')) return enviarDocumento(cookie, caminho, 'nao-pode-ficar.txt', 'Não pode ficar.');
  return chamar(a, cookie, verbo(metodo), caminho, CORPO[rota]);
}

/** Quantidade e resumo do conteúdo de cada tabela: igual antes e depois quer dizer que nada foi gravado. */
async function retrato(exceto: string[] = []): Promise<Record<string, string>> {
  const tabelas = (await a.dono.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => r.t);
  const saida: Record<string, string> = {};
  for (const t of tabelas.filter((x) => !exceto.includes(x))) {
    const r = await a.dono.query<{ n: number; h: string }>(`SELECT count(*)::int AS n, coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') AS h FROM "${t}" x`);
    saida[t] = `${r.rows[0]!.n} linhas, ${r.rows[0]!.h}`;
  }
  return saida;
}

/** Tudo o que uma empresa tem de base, item, revisão, trabalho na fila e registro. */
async function daEmpresa(tenantId: string): Promise<Record<string, number>> {
  const saida: Record<string, number> = {};
  for (const t of ['knowledge_bases', 'knowledge_items', 'knowledge_revisions', 'knowledge_revision_items', 'knowledge_chunks', 'jobs', 'audit_logs']) {
    saida[t] = (await a.dono.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE tenant_id = $1`, [tenantId])).rows[0]!.n;
  }
  return saida;
}

/** Roda o trabalho que ficou na fila para o item, na empresa que o próprio trabalho diz (o worker está desligado). */
async function processar(itemId: string): Promise<string> {
  const { rows } = await a.dono.query<{ id: string; tenant_id: string; payload: Record<string, unknown> }>(`SELECT id, tenant_id, payload FROM jobs WHERE payload->>'itemId' = $1 ORDER BY criado_em DESC LIMIT 1`, [itemId]);
  const job = rows[0]!;
  await a.app.get(ProcessarItemUseCase).executar(ContextoAcesso.doJob(job.tenant_id, job.id), job.payload, 1);
  return job.tenant_id;
}

it('as escritas em base são exatamente as da lista, só para MASTER e UPP', () => {
  // A pergunta do "Testar base" (entrega 6) não escreve na base; os cenários dela ficam em `upp-testar-base.integracao.spec.ts`.
  const daEntrega = rotas.filter((r) => r.caminho.startsWith('/tenants/:id/knowledge-bases') && r.metodo !== 'GET' && !r.caminho.endsWith('/test/questions'));
  expect(daEntrega.map((r) => r.rotulo).sort()).toEqual([...ROTAS].sort());
  for (const r of daEntrega) expect({ publico: r.publico, somenteCliente: r.somenteCliente, papeis: r.papeis }, r.rotulo).toEqual({ publico: false, somenteCliente: false, papeis: ['MASTER', 'UPP'] });
});

describe.each(PESSOAS)('$papel', ({ papel, pessoaId, nome }) => {
  let upp: string;
  let autorId: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
    autorId = atorDaEntrada(a.upp, pessoaId);
  });

  it('cenários 9 e 20: preenche uma base de A do começo ao fim; nada em B nem na conta Upp; o cliente lê só "Equipe Upp" e o registro tem a pessoa', async () => {
    const [antesB, antesUpp, registroAntes] = [await daEmpresa(B.id), await daEmpresa(a.upp), (await auditorias(a.dono, 'conhecimento.')).length];
    const url = `/tenants/${A.id}/knowledge-bases`;

    const base = await certo(chamar(a, upp, 'POST', url, { nome: `Base ${papel}`, tipo: 'MISTA' }));
    await certo(chamar(a, upp, 'PATCH', `${url}/${base.id}`, { descricao: 'Preços e prazos' }));
    const faq = await certo(chamar(a, upp, 'POST', `${url}/${base.id}/items/faq`, { pergunta: 'Entregam sábado?', resposta: 'Sim.' }));
    const doc = await certo(enviarDocumento(upp, `${url}/${base.id}/items/document`, 'precos.txt', 'O corte custa cinquenta reais.'));
    const link = await certo(chamar(a, upp, 'POST', `${url}/${base.id}/items/link`, { url: 'https://exemplo.com.br/ajuda' }));
    const editado = await certo(chamar(a, upp, verbo('PUT'), `${url}/${base.id}/items/${faq.item.id}`, { pergunta: 'Entregam sábado?', resposta: 'Sim, até as 12h.' }));

    // O processamento roda na empresa A: pergunta e documento ficam prontos, com os trechos guardados nela.
    for (const item of [editado.item, doc.item]) {
      expect(await processar(item.id)).toBe(A.id);
      const linha = (await a.dono.query(`SELECT i.tenant_id, i.status, (SELECT count(*)::int FROM knowledge_chunks c WHERE c.item_id = i.id AND c.tenant_id = i.tenant_id) AS trechos FROM knowledge_items i WHERE i.id = $1`, [item.id])).rows[0];
      expect(linha).toEqual({ tenant_id: A.id, status: 'PRONTO', trechos: 1 });
    }
    // Reprocessar só vale para item com erro.
    await a.dono.query(`UPDATE knowledge_items SET status = 'ERRO', erro = 'Falha simulada' WHERE id = $1`, [link.item.id]);
    expect((await certo(chamar(a, upp, 'POST', `${url}/${base.id}/items/${link.item.id}/retry`))).item.status).toBe('PROCESSANDO');
    await certo(chamar(a, upp, 'POST', `${url}/${base.id}/items/${link.item.id}/archive`));
    await certo(chamar(a, upp, 'POST', `${url}/${base.id}/archive`));
    const final = await certo(chamar(a, upp, 'POST', `${url}/${base.id}/restore`));
    expect(final.itens.map((i: Json) => [i.tipo, i.status, i.resposta])).toEqual(expect.arrayContaining([['FAQ', 'PRONTO', 'Sim, até as 12h.'], ['DOCUMENTO', 'PRONTO', '']]));
    expect(final.itens).toHaveLength(2);

    // O cliente vê a mesma base, com o autor "Equipe Upp"; nem o nome nem o id da pessoa saem em resposta nenhuma.
    for (const cookie of [A.gestor, A.leitor]) {
      const lidas = [
        await certo(chamar(a, cookie, 'GET', '/knowledge-bases?arquivadas=true')),
        await certo(chamar(a, cookie, 'GET', `/knowledge-bases/${base.id}`)),
        await certo(chamar(a, cookie, 'GET', `/knowledge-bases/${base.id}/revisions`)),
      ];
      expect(lidas[1]).toMatchObject({ nome: `Base ${papel}`, descricao: 'Preços e prazos' });
      expect(lidas[2].map((r: Json) => r.autor)).toEqual(Array.from({ length: 5 }, () => ({ nome: 'Equipe Upp' })));
      const texto = JSON.stringify(lidas);
      expect([nome, pessoaId, autorId].filter((x) => texto.includes(x))).toEqual([]);
    }

    // No registro da Upp, a pessoa verdadeira em cada passo, na empresa A e sem o conteúdo.
    const registro = (await auditorias(a.dono, 'conhecimento.')).slice(registroAntes);
    expect(registro.map((l) => l.tipo)).toEqual([
      'conhecimento.base_criada',
      'conhecimento.base_atualizada',
      'conhecimento.item_adicionado',
      'conhecimento.item_adicionado',
      'conhecimento.item_adicionado',
      'conhecimento.item_editado',
      'conhecimento.item_reprocessado',
      'conhecimento.item_arquivado',
      'conhecimento.base_arquivada',
      'conhecimento.base_restaurada',
    ]);
    for (const l of registro) expect(l).toMatchObject({ autor_id: autorId, autor_nome: nome, papel, tenant_id: A.id });
    expect(JSON.stringify(registro)).not.toMatch(/12h|cinquenta/);

    expect(await daEmpresa(B.id)).toEqual(antesB);
    expect(await daEmpresa(a.upp)).toEqual(antesUpp);
  });

  it('cenário 1: a Upp só grava na empresa da URL; base ou item de B pela URL de A (e o contrário) dá 404 e nada é gravado', async () => {
    const antes = await retrato();
    for (const [por, de] of [[A, B], [B, A]] as const) {
      for (const rota of DA_BASE) expect(resumo(await pedir(upp, rota, por.id, de)), `${rota}, base de outra empresa`).toEqual({ status: 404, codigo: 'BASE_NAO_ENCONTRADA' });
      // A base é da empresa da URL, mas o item é da outra.
      for (const rota of DO_ITEM) expect(resumo(await pedir(upp, rota, por.id, { base: por.base, item: de.item })), `${rota}, item de outra empresa`).toEqual({ status: 404, codigo: 'ITEM_NAO_ENCONTRADO' });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 7: empresa que não existe e a própria conta Upp dão 404 em todas as rotas, sem gravar', async () => {
    const antes = await retrato();
    for (const empresa of [randomUUID(), a.upp]) {
      for (const rota of ROTAS) {
        const r = await pedir(upp, rota, empresa, A);
        expect({ ...resumo(r), mensagem: r.corpo.mensagem }, rota).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO', mensagem: 'Empresa não encontrada.' });
      }
    }
    expect(await retrato()).toEqual(antes);
  });

  it('o corpo é conferido como o do cliente: 400 sem gravar', async () => {
    const antes = await retrato();
    const url = `/tenants/${A.id}/knowledge-bases`;
    for (const [metodo, caminho, corpo] of [
      ['POST', url, { nome: '', tipo: 'FAQ' }],
      ['PATCH', `${url}/${A.base}`, {}],
      ['POST', `${url}/${A.base}/items/faq`, { pergunta: 'Só a pergunta' }],
      ['POST', `${url}/${A.base}/items/document`, {}],
      ['PUT', `${url}/${A.base}/items/${A.item}`, { pergunta: '', resposta: '' }],
    ] as const) {
      expect((await chamar(a, upp, verbo(metodo), caminho, corpo)).status, `${metodo} ${caminho}`).toBe(400);
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 8: caso de uso chamado sem fechar o contexto na empresa é recusado, e nada é gravado na conta Upp', async () => {
    const antes = await retrato();
    const ctx = ContextoAcesso.deUsuario({ usuarioId: autorId, usuarioNome: nome, tenantId: a.upp, papel, requestId: 'teste-upp-escreve' });
    const faq = { pergunta: 'x', resposta: 'y' };
    for (const tentativa of [
      () => a.app.get(CriarBaseUseCase).executar(ctx, { nome: 'x', descricao: '', tipo: 'FAQ' }),
      () => a.app.get(AtualizarBaseUseCase).executar(ctx, A.base, { nome: 'x' }),
      () => a.app.get(AlterarArquivamentoBaseUseCase).arquivar(ctx, A.base),
      () => a.app.get(AlterarArquivamentoBaseUseCase).restaurar(ctx, A.base),
      () => a.app.get(AdicionarFaqUseCase).executar(ctx, A.base, faq),
      () => a.app.get(AdicionarLinkUseCase).executar(ctx, A.base, { url: 'https://exemplo.com.br' }),
      () => a.app.get(AdicionarDocumentoUseCase).executar(ctx, A.base, { nomeOriginal: 'x.txt', conteudo: Buffer.from('x'), cardId: null }),
      () => a.app.get(EditarItemUseCase).executar(ctx, A.base, A.item, faq),
      () => a.app.get(ArquivarItemUseCase).executar(ctx, A.base, A.item),
      () => a.app.get(ReprocessarItemUseCase).executar(ctx, A.base, A.item),
    ]) {
      await expect(tentativa()).rejects.toMatchObject({ status: 403 });
    }
    expect(await retrato()).toEqual(antes);
  });

  describe('cenário 21: a Upp e o cliente no mesmo item (seção 8.2)', () => {
    const EDITADO = 'Esta pergunta foi alterada por outra pessoa enquanto você editava. Nada foi salvo. Copie o seu texto e atualize a tela para ver a versão atual.';
    const ARQUIVADO = 'Esta pergunta foi arquivada por outra pessoa. Nada foi salvo. Se ainda precisar dela, adicione de novo.';
    const ITEM_ALTERADO = 'Este item foi alterado por outra pessoa. Nada foi feito. Atualize a tela para ver a versão atual.';
    const ITEM_JA_ARQUIVADO = 'Este item já foi arquivado por outra pessoa.';
    const nova = async () => (await certo(chamar(a, A.gestor, 'POST', `/knowledge-bases/${A.base}/items/faq`, { pergunta: 'Aceitam Pix?', resposta: 'Sim.' }))).item.id as string;

    // Cada lado chega primeiro uma vez.
    it.each(['a Upp chega primeiro', 'o cliente chega primeiro'])('%s: o segundo recebe 409 com o motivo certo, e nada é sobrescrito', async (ordem) => {
      const daUpp = { cookie: upp, url: `/tenants/${A.id}/knowledge-bases/${A.base}/items` };
      const doCliente = { cookie: A.gestor, url: `/knowledge-bases/${A.base}/items` };
      const [primeiro, segundo] = ordem.startsWith('a Upp') ? [daUpp, doCliente] : [doCliente, daUpp];
      const tentar = async (metodo: string, sufixo: string, corpo?: unknown) => {
        const r = await chamar(a, segundo.cookie, verbo(metodo), `${segundo.url}/${sufixo}`, corpo);
        return { ...resumo(r), mensagem: r.corpo.mensagem };
      };

      const editada = await nova();
      const atual = await certo(chamar(a, primeiro.cookie, verbo('PUT'), `${primeiro.url}/${editada}`, { pergunta: 'Aceitam Pix?', resposta: 'Sim, com desconto.' }));
      const depoisDeEditar = await retrato();
      expect(await tentar('PUT', editada, { pergunta: 'Aceitam Pix?', resposta: 'Não.' })).toEqual({ status: 409, codigo: 'ITEM_DESATUALIZADO', mensagem: EDITADO });
      for (const acao of ['archive', 'retry']) expect(await tentar('POST', `${editada}/${acao}`), acao).toEqual({ status: 409, codigo: 'ITEM_DESATUALIZADO', mensagem: ITEM_ALTERADO });
      expect(await retrato()).toEqual(depoisDeEditar);
      const itens = (await certo(chamar(a, A.gestor, 'GET', `/knowledge-bases/${A.base}`))).itens as Json[];
      expect(itens.find((i) => i.id === atual.item.id)).toMatchObject({ resposta: 'Sim, com desconto.' });

      await certo(chamar(a, primeiro.cookie, 'POST', `${primeiro.url}/${atual.item.id}/archive`));
      const depoisDeArquivar = await retrato();
      // Vale para a versão que estava na tela e para a mais antiga.
      for (const id of [atual.item.id, editada]) {
        expect(await tentar('PUT', id, { pergunta: 'Aceitam Pix?', resposta: 'Não.' })).toEqual({ status: 409, codigo: 'ITEM_ARQUIVADO', mensagem: ARQUIVADO });
        for (const acao of ['archive', 'retry']) expect(await tentar('POST', `${id}/${acao}`), acao).toEqual({ status: 409, codigo: 'ITEM_ARQUIVADO', mensagem: ITEM_JA_ARQUIVADO });
      }
      expect(await retrato()).toEqual(depoisDeArquivar);
      for (const [metodo, sufixo] of [['PUT', ''], ['POST', '/archive'], ['POST', '/retry']] as const) {
        expect(await tentar(metodo, `${randomUUID()}${sufixo}`, { pergunta: 'x', resposta: 'y' })).toEqual({ status: 404, codigo: 'ITEM_NAO_ENCONTRADO', mensagem: 'Não encontramos este item na base.' });
      }
    });

    it('as duas ao mesmo tempo: só uma grava', async () => {
      const item = await nova();
      const r = await Promise.all([
        chamar(a, upp, verbo('PUT'), `/tenants/${A.id}/knowledge-bases/${A.base}/items/${item}`, { pergunta: 'Aceitam Pix?', resposta: 'Da Upp.' }),
        chamar(a, A.gestor, verbo('PUT'), `/knowledge-bases/${A.base}/items/${item}`, { pergunta: 'Aceitam Pix?', resposta: 'Do cliente.' }),
      ]);
      expect(r.map((x) => `${x.status} ${x.corpo.codigo ?? ''}`.trim()).sort()).toEqual(['202', '409 ITEM_DESATUALIZADO']);
    });
  });
});

describe('quem não pode', () => {
  it.each(['gestor', 'leitor'] as const)('cenário 5: %s de A recebe 403 em todas as rotas, com a própria empresa e com a outra, e nada é gravado', async (quem) => {
    const antes = await retrato(['audit_logs']);
    for (const e of [A, B]) for (const rota of ROTAS) expect(resumo(await pedir(A[quem], rota, e.id, e)), rota).toEqual(NEGADO);
    expect(await retrato(['audit_logs'])).toEqual(antes);
  });

  it('o leitor continua recusado nas escritas do cliente', async () => {
    const antes = await retrato(['audit_logs']);
    const escritas = rotas.filter((r) => r.caminho.startsWith('/knowledge-bases') && r.metodo !== 'GET');
    expect(escritas.length).toBeGreaterThanOrEqual(ROTAS.length);
    for (const r of escritas) {
      const caminho = r.caminho.replace('/knowledge-bases/:id', `/knowledge-bases/${A.base}`).replace(':itemId', A.item);
      expect(resumo(await chamar(a, A.leitor, verbo(r.metodo), caminho)), r.rotulo).toEqual(NEGADO);
    }
    expect(await retrato(['audit_logs'])).toEqual(antes);
  });

  it.each([
    ['sem assinatura', () => ({ cookie: cookieRestrito(a), autor: a.upp })],
    ['de pessoa sem concessão', () => ({ cookie: cookieDaPessoa(a, 'pessoa-sem-concessao'), autor: atorDaEntrada(a.upp, 'pessoa-sem-concessao') })],
  ])('cenário 4: conta Upp %s recebe 403 em todas as rotas, com `acesso.negado` de cada uma', async (_, quem) => {
    const { cookie, autor } = quem();
    for (const rota of ROTAS) expect(resumo(await pedir(cookie, rota, A.id, A)), rota).toEqual(NEGADO);
    await vi.waitFor(async () => {
      const negadas = (await auditorias(a.dono, 'acesso.negado')).filter((l) => l.autor_id === autor);
      expect(negadas.map((l) => [l.entidade_id, l.mudancas?.motivo]).sort()).toEqual(ROTAS.map((r) => [r, 'upp_sem_acesso']).sort());
    }, { timeout: 10_000, interval: 50 });
  });
});
