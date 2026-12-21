// Copiar, prévia, cortar, reverter e descartar os produtos da empresa na base (especificação dev-363-produtos-na-base, seções 4.2, 4.3, 4.6, 5.1 a 5.3; casos 12 a 25).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CenarioProdutos, PESSOA_UPP, type RespostaLivre } from '../../agentes/tests/cenario-produtos';

const TEXTO = 'Colchão Exemplo: R$ 300';
let c: CenarioProdutos;
let proxima = 0;

beforeAll(async () => {
  c = await CenarioProdutos.subir(17);
}, 240_000);
afterAll(async () => {
  await c?.encerrar();
}, 90_000);

/** Empresa só deste teste, com o texto de produtos já no cadastro. */
async function empresa(texto = TEXTO): Promise<string> {
  const id = c.a.clientes[proxima++] as string;
  expect(id, 'faltam empresas no cenário').toBeDefined();
  await c.definirProdutos(texto, id);
  return id;
}
const rota = (t: string, acao = '') => `/tenants/${t}/produtos-na-base${acao ? `/${acao}` : ''}`;
const acao = (t: string, nome: string, corpo: unknown = {}): Promise<RespostaLivre> => c.http(c.upp(), 'POST', rota(t, nome), corpo);
const feito = async (t: string, nome: string, corpo: unknown = {}) => {
  const r = await acao(t, nome, corpo);
  expect(r.status, `${nome}: ${JSON.stringify(r.corpo)}`).toBe(200);
  return r.corpo;
};
const estado = (t: string) => c.ok(c.gestor(t), 'GET', '/tenants/atual/produtos-na-base');
const previa = (t: string) => c.ok(c.upp(), 'GET', rota(t, 'previa-corte'));
const contar = async (t: string) => {
  const n = async (sql: string) => (await c.a.dono.query(sql, [t])).rows[0].n as number;
  return {
    bases: await n('SELECT count(*)::int n FROM knowledge_bases WHERE tenant_id = $1'),
    itens: await n('SELECT count(*)::int n FROM knowledge_items WHERE tenant_id = $1'),
    revisoes: await n('SELECT count(*)::int n FROM knowledge_revisions WHERE tenant_id = $1'),
  };
};
const itens = async (t: string, baseId: string) => (await c.ok(c.gestor(t), 'GET', `/knowledge-bases/${baseId}`)).itens as any[];
/** Tudo o que uma recusa não pode mudar. */
const retrato = async (t: string) => ({
  linha: (await c.a.dono.query('SELECT * FROM produtos_na_base WHERE tenant_id = $1', [t])).rows,
  produtos: await c.produtos(t),
  bases: (await c.a.dono.query('SELECT * FROM knowledge_bases WHERE tenant_id = $1 ORDER BY id', [t])).rows,
  contagem: await contar(t),
});

/** Empresa copiada, com um agente publicado na revisão da cópia. */
async function copiadaComAgente(texto = TEXTO) {
  const t = await empresa(texto);
  const copia = await feito(t, 'copiar');
  await c.processar();
  const agente = await c.criarAgente('Agente A', c.perfis.comCard, c.gestor(t));
  await c.vincular(agente, [{ baseId: copia.baseId, revisaoId: copia.revisaoId }], c.gestor(t));
  await c.publicar(agente, 'Com a base', c.gestor(t));
  return { t, agente, baseId: copia.baseId as string, revisaoId: copia.revisaoId as string };
}
async function cortada(texto = TEXTO) {
  const e = await copiadaComAgente(texto);
  const p = await previa(e.t);
  expect(p, JSON.stringify(p)).toMatchObject({ pronto: true, bloqueios: [] });
  await feito(e.t, 'cortar', { assinatura: p.assinatura });
  return e;
}

describe('copiar', () => {
  it('casos 12, 16 e 25: a 1ª cria uma base, um item e uma revisão; repetir não faz nada; a origem fica igual; autor "Equipe Upp"; auditoria sem texto', async () => {
    const t = await empresa(`  ${TEXTO}\n`);
    expect(await estado(t)).toEqual({ estado: 'ORIGEM', origemPreservada: true });
    const r = await feito(t, 'copiar');
    expect(r).toEqual({ acao: 'criada', baseId: expect.any(String), revisaoId: expect.any(String), numeroRevisao: 1 });
    expect(await feito(t, 'copiar')).toEqual({ ...r, acao: 'nenhuma' });
    expect(await contar(t)).toEqual({ bases: 1, itens: 1, revisoes: 1 });
    expect(await c.produtos(t)).toBe(`  ${TEXTO}\n`);

    await c.processar();
    const [item] = await itens(t, r.baseId);
    expect(item).toMatchObject({ tipo: 'DOCUMENTO', cardId: 'produtos-servicos', status: 'PRONTO', titulo: 'Produtos e serviços' });
    expect(item.origem).toMatch(/^copia-produtos:[0-9a-f]{12}$/);
    expect(await c.textoDasRevisoes([r.revisaoId])).toBe(TEXTO);

    expect(await estado(t)).toEqual({ estado: 'COPIADO', baseId: r.baseId, itemLogicoId: expect.any(String), numeroRevisaoDaCopia: 1, copiadoEm: expect.any(String), origemPreservada: true });
    const revisoes = await c.ok(c.gestor(t), 'GET', `/knowledge-bases/${r.baseId}/revisions`);
    expect(revisoes[0].autor.nome).toBe('Equipe Upp');
    expect(JSON.stringify([revisoes, await estado(t)])).not.toContain(PESSOA_UPP.rotulo);
    const linha = (await c.a.dono.query('SELECT atualizado_por_nome FROM produtos_na_base WHERE tenant_id = $1', [t])).rows[0];
    expect(linha.atualizado_por_nome).toContain(PESSOA_UPP.rotulo);
  });

  it('dois cliques ao mesmo tempo não criam duas bases', async () => {
    const t = await empresa();
    const r = await Promise.all([1, 2, 3].map(() => feito(t, 'copiar')));
    expect(r.map((x) => x.acao).sort()).toEqual(['criada', 'nenhuma', 'nenhuma']);
    expect(await contar(t)).toEqual({ bases: 1, itens: 1, revisoes: 1 });
  });

  it('caso 14: sem texto não cria nada e a empresa segue em ORIGEM', async () => {
    const t = await empresa('   ');
    expect(await feito(t, 'copiar')).toEqual({ acao: 'sem_texto', baseId: null, revisaoId: null, numeroRevisao: null });
    expect(await contar(t)).toEqual({ bases: 0, itens: 0, revisoes: 0 });
    expect(await estado(t)).toEqual({ estado: 'ORIGEM', origemPreservada: true });
  });

  it('caso 13: descartar destrava a origem; copiar de novo reaproveita a base e o item, com revisão nova só se o texto mudou', async () => {
    const t = await empresa();
    const g = c.gestor(t);
    const r1 = await feito(t, 'copiar');
    await c.processar();
    const logico = (await estado(t)).itemLogicoId;
    const mudar = (produtos: string) => c.http(g, 'PATCH', '/tenants/atual/dados', { produtos });

    expect(await mudar('Outro')).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_NA_BASE', mensagem: 'Os produtos e serviços agora ficam na base de conhecimento. Edite o card Produtos e serviços.' } });
    expect(await c.http(c.upp(), 'PATCH', `/tenants/${t}/dados`, { produtos: 'Outro' })).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_NA_BASE' } });
    expect((await c.http(c.upp(), 'PATCH', `/tenants/${t}/dados`, { nome: 'Nome interno novo' })).status).toBe(200);
    expect(await c.produtos(t)).toBe(TEXTO);

    await feito(t, 'descartar');
    expect(await estado(t)).toEqual({ estado: 'ORIGEM', origemPreservada: true });
    expect((await c.ok(g, 'GET', `/knowledge-bases/${r1.baseId}`)).arquivadaEm).not.toBeNull();
    expect((await acao(t, 'descartar')).corpo.codigo).toBe('PRODUTOS_NAO_COPIADOS');

    // Mesmo texto: continua em R1.
    expect(await feito(t, 'copiar')).toEqual({ ...r1, acao: 'atualizada' });
    expect(await contar(t)).toEqual({ bases: 1, itens: 1, revisoes: 1 });
    await feito(t, 'descartar');

    // Texto novo: R2, na mesma base e no mesmo item.
    expect((await mudar('Colchão Exemplo: R$ 330')).status).toBe(200);
    const r2 = await feito(t, 'copiar');
    expect(r2).toMatchObject({ acao: 'atualizada', baseId: r1.baseId, numeroRevisao: 2 });
    await c.processar();
    expect(await estado(t)).toMatchObject({ estado: 'COPIADO', itemLogicoId: logico, numeroRevisaoDaCopia: 2 });
    expect(await c.textoDasRevisoes([r2.revisaoId])).toBe('Colchão Exemplo: R$ 330');
    expect((await c.ok(g, 'GET', `/knowledge-bases/${r1.baseId}`)).arquivadaEm).toBeNull();
  });

  it('item arquivado depois do descarte volta uma única vez, com o mesmo item lógico', async () => {
    const t = await empresa();
    const g = c.gestor(t);
    const r1 = await feito(t, 'copiar');
    await c.processar();
    const logico = (await estado(t)).itemLogicoId;
    await feito(t, 'descartar');
    await c.ok(g, 'POST', `/knowledge-bases/${r1.baseId}/restore`);
    await c.ok(g, 'POST', `/knowledge-bases/${r1.baseId}/items/${(await itens(t, r1.baseId))[0].id}/archive`);
    expect(await feito(t, 'copiar')).toMatchObject({ acao: 'atualizada', baseId: r1.baseId, numeroRevisao: 3 });
    await c.processar();
    const agora = await itens(t, r1.baseId);
    expect(agora).toHaveLength(1);
    expect(agora[0]).toMatchObject({ cardId: 'produtos-servicos', status: 'PRONTO' });
    expect((await estado(t)).itemLogicoId).toBe(logico);
  });

  it('item com erro ganha revisão nova mesmo com o texto igual', async () => {
    const t = await empresa();
    const r1 = await feito(t, 'copiar');
    await c.processar();
    await feito(t, 'descartar');
    await c.a.dono.query(`UPDATE knowledge_items SET status = 'ERRO', erro = 'x' WHERE base_id = $1`, [r1.baseId]);
    expect(await feito(t, 'copiar')).toMatchObject({ acao: 'atualizada', baseId: r1.baseId, numeroRevisao: 2 });
  });
});

describe('congelamento em COPIADO', () => {
  it('casos 21 e 22: editar ou arquivar o item e arquivar a base dão 409 PRODUTOS_EM_MIGRACAO; adicionar outro item continua podendo', async () => {
    const t = await empresa();
    const g = c.gestor(t);
    const { baseId } = await feito(t, 'copiar');
    await c.processar();
    const item = (await itens(t, baseId))[0];
    const antes = await retrato(t);
    for (const r of [
      await c.http(g, 'PUT', `/knowledge-bases/${baseId}/items/${item.id}`, { pergunta: 'P', resposta: 'R' }),
      await c.http(g, 'POST', `/knowledge-bases/${baseId}/items/${item.id}/archive`),
      await c.http(g, 'POST', `/knowledge-bases/${baseId}/archive`),
    ]) expect(r).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_EM_MIGRACAO', mensagem: 'Este conteúdo está sendo levado para a base. Tente de novo em instantes.' } });
    expect(await retrato(t)).toEqual(antes);
    expect((await c.http(g, 'POST', `/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Entrega?', resposta: 'Sim.' })).status).toBe(202);
    const outra = await c.baseComFaq('Outra base', 'P', 'R', g);
    expect((await c.http(g, 'POST', `/knowledge-bases/${outra.baseId}/archive`)).status).toBe(200);
  });
});

describe('prévia e corte', () => {
  it('casos 17, 18 e 16: bloqueia agente publicado sem a base, recusa assinatura velha e corta só com tudo pronto', async () => {
    const t = await empresa();
    const g = c.gestor(t);
    expect((await c.http(c.upp(), 'GET', rota(t, 'previa-corte'))).corpo.codigo).toBe('PRODUTOS_NAO_COPIADOS');
    expect((await acao(t, 'cortar', { assinatura: 'x'.repeat(64) })).corpo.codigo).toBe('PRODUTOS_NAO_COPIADOS');
    const a = await c.criarAgente('Agente A', c.perfis.comCard, g);
    const semCard = await c.criarAgente('Sem card', c.perfis.semCard, g);
    const rascunho = await c.criarAgente('Só rascunho', c.perfis.comCard, g);
    await c.publicar(a, 'Antes da base', g);
    await c.publicar(semCard, 'Sem card', g);
    const copia = await feito(t, 'copiar');

    // Item ainda sendo processado e agente publicado sem a base.
    const p1 = await previa(t);
    expect(p1.pronto).toBe(false);
    expect(p1.bloqueios.map((b: any) => [b.codigo, b.agenteNome])).toEqual([['ITEM_NAO_PRONTO', undefined], ['AGENTE_SEM_A_BASE', 'Agente A']]);
    expect(p1.bloqueios.every((b: any) => b.orientacao.length > 10)).toBe(true);
    expect(p1.agentes).toEqual([
      { agenteId: a, nome: 'Agente A', status: 'PUBLICADO', publicada: { vinculada: false, numeroRevisao: null }, rascunho: { vinculada: false, numeroRevisao: null } },
      { agenteId: rascunho, nome: 'Só rascunho', status: 'RASCUNHO', publicada: { vinculada: false, numeroRevisao: null }, rascunho: { vinculada: false, numeroRevisao: null } },
    ]);
    await c.processar();
    expect((await acao(t, 'cortar', { assinatura: p1.assinatura })).corpo.codigo).toBe('PREVIA_DESATUALIZADA');

    // Só no rascunho não basta.
    const p2 = await previa(t);
    await c.vincular(a, [{ baseId: copia.baseId, revisaoId: copia.revisaoId }], g);
    expect(await acao(t, 'cortar', { assinatura: p2.assinatura })).toMatchObject({ status: 409, corpo: { codigo: 'PREVIA_DESATUALIZADA', mensagem: 'Algo mudou depois da prévia. Veja a prévia de novo antes de continuar.' } });
    const p3 = await previa(t);
    expect(p3.agentes[0]).toMatchObject({ publicada: { vinculada: false }, rascunho: { vinculada: true, numeroRevisao: 1 } });
    const bloqueado = await acao(t, 'cortar', { assinatura: p3.assinatura });
    expect(bloqueado).toMatchObject({ status: 409, corpo: { codigo: 'CORTE_BLOQUEADO', detalhes: [{ codigo: 'AGENTE_SEM_A_BASE', agenteId: a, agenteNome: 'Agente A' }] } });
    expect((await estado(t)).estado).toBe('COPIADO');

    await c.publicar(a, 'Com a base', g);
    expect((await acao(t, 'cortar', { assinatura: p3.assinatura })).corpo.codigo).toBe('PREVIA_DESATUALIZADA');
    const p4 = await previa(t);
    expect(p4).toMatchObject({ pronto: true, bloqueios: [] });
    expect((await previa(t)).assinatura).toBe(p4.assinatura);
    await feito(t, 'cortar', { assinatura: p4.assinatura });
    expect(await estado(t)).toMatchObject({ estado: 'CORTADO', baseId: copia.baseId, numeroRevisaoDaCopia: 1, origemPreservada: true });
    expect(await c.produtos(t)).toBe(TEXTO);
    const [auditoria] = (await c.auditoriaDe('empresa.produtos_cortados')).filter((x) => x.tenant_id === t);
    expect(auditoria.mudancas).toEqual({ quantidadeAgentes: 2, assinatura: p4.assinatura });

    // Caso 15 e 21: em CORTADO, copiar, cortar de novo, descartar e editar a origem são recusados.
    for (const r of [await acao(t, 'copiar'), await acao(t, 'cortar', { assinatura: p4.assinatura }), await acao(t, 'descartar'), await c.http(c.upp(), 'GET', rota(t, 'previa-corte'))]) {
      expect(r).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_JA_NA_BASE' } });
    }
    expect((await c.http(g, 'PATCH', '/tenants/atual/dados', { produtos: 'x' })).corpo.codigo).toBe('PRODUTOS_NA_BASE');
    expect((await c.http(c.upp(), 'POST', rota(t, 'cortar'), {})).status).toBe(400);
  });

  it('agente publicado numa revisão anterior à da cópia bloqueia', async () => {
    const e = await cortada();
    const g = c.gestor(e.t);
    // Base com R2 e R3 (adiciona e tira uma pergunta); a reversão faz a cópia apontar R3 e o agente continua publicado em R1.
    const faq = await c.ok(g, 'POST', `/knowledge-bases/${e.baseId}/items/faq`, { pergunta: 'Entrega?', resposta: 'Sim.' });
    await c.ok(g, 'POST', `/knowledge-bases/${e.baseId}/items/${faq.item.id}/archive`);
    await feito(e.t, 'reverter');
    expect((await previa(e.t)).bloqueios).toEqual([{ codigo: 'AGENTE_EM_REVISAO_ANTERIOR', agenteId: e.agente, agenteNome: 'Agente A', orientacao: expect.stringContaining('3') }]);
  });
});

describe('agente publicado sem o card de produtos', () => {
  const aviso = (agenteId: string, agenteNome: string) => ({
    codigo: 'AGENTE_SEM_O_CARD',
    agenteId,
    agenteNome,
    orientacao: 'Este agente não tem o card Produtos e serviços. Depois da mudança, ele deixa de receber os produtos do cadastro da empresa.',
  });

  it('aparece como aviso, não bloqueia e entra na assinatura: se a lista mudar, o corte é recusado', async () => {
    const e = await copiadaComAgente();
    const g = c.gestor(e.t);
    const b = await c.criarAgente('Sem card B', c.perfis.semCard, g);
    const a = await c.criarAgente('Sem card A', c.perfis.semCard, g);
    // Só rascunho: ainda não responde ninguém, então não há o que avisar.
    const p1 = await previa(e.t);
    expect(p1).toMatchObject({ pronto: true, bloqueios: [], avisos: [] });

    await c.publicar(b, 'Entra na lista', g);
    expect(await acao(e.t, 'cortar', { assinatura: p1.assinatura })).toMatchObject({ status: 409, corpo: { codigo: 'PREVIA_DESATUALIZADA' } });
    await c.publicar(a, 'Entra também', g);
    const p2 = await previa(e.t);
    expect(p2).toMatchObject({ pronto: true, bloqueios: [] });
    expect(p2.avisos).toEqual([aviso(a, 'Sem card A'), aviso(b, 'Sem card B')]);
    expect(p2.agentes.map((x: any) => x.nome)).toEqual(['Agente A']);

    // Sair da lista também muda a assinatura.
    await c.ok(g, 'POST', `/agents/${a}/archive`);
    expect((await acao(e.t, 'cortar', { assinatura: p2.assinatura })).corpo.codigo).toBe('PREVIA_DESATUALIZADA');
    expect((await estado(e.t)).estado).toBe('COPIADO');
    const p3 = await previa(e.t);
    expect(p3.avisos).toEqual([aviso(b, 'Sem card B')]);
    await feito(e.t, 'cortar', { assinatura: p3.assinatura });
    expect((await estado(e.t)).estado).toBe('CORTADO');
  });
});

describe('reverter', () => {
  it('caso 19: sem edição na base, volta a COPIADO, com o cadastro igual e nada apagado', async () => {
    const e = await cortada();
    const antes = await contar(e.t);
    expect(await acao(e.t, 'reverter')).toMatchObject({ status: 200, corpo: { estado: 'COPIADO', baseId: e.baseId, numeroRevisaoDaCopia: 1 } });
    expect(await c.produtos(e.t)).toBe(TEXTO);
    expect(await contar(e.t)).toEqual(antes);
    expect(await acao(e.t, 'reverter')).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_NAO_CORTADOS' } });
    const [auditoria] = (await c.auditoriaDe('empresa.produtos_revertidos')).filter((x) => x.tenant_id === e.t);
    expect(auditoria.mudancas).toMatchObject({ baseId: e.baseId, revisaoId: e.revisaoId, cadastroMudou: false });
    // Dá para cortar de novo.
    expect((await previa(e.t)).pronto).toBe(true);
  });

  it('caso 19b: não cabe no cadastro: 409 com o motivo e nada muda', async () => {
    const e = await cortada();
    const g = c.gestor(e.t);
    const recusada = async (motivo: string) => {
      const antes = await retrato(e.t);
      const r = await acao(e.t, 'reverter');
      expect(r).toMatchObject({ status: 409, corpo: { codigo: 'PRODUTOS_NAO_CABEM_NO_CADASTRO', detalhes: { motivo } } });
      expect(r.corpo.mensagem).toBe('O conteúdo da base não cabe no cadastro da empresa. Nada foi alterado. Deixe na base só o texto de produtos e serviços, com até 5.000 caracteres, e tente de novo.');
      expect(await retrato(e.t)).toEqual(antes);
      expect((await estado(e.t)).estado).toBe('CORTADO');
    };
    const faq = await c.ok(g, 'POST', `/knowledge-bases/${e.baseId}/items/faq`, { pergunta: 'Entrega?', resposta: 'Sim.' });
    await recusada('MAIS_DE_UM_ITEM');
    await c.ok(g, 'POST', `/knowledge-bases/${e.baseId}/items/${faq.item.id}/archive`);

    const item = (await itens(e.t, e.baseId))[0];
    const conteudo = (texto: string) => c.a.dono.query('UPDATE knowledge_items SET conteudo = $2 WHERE id = $1', [item.id, texto]);
    await conteudo('x'.repeat(5001));
    await recusada('PASSA_DO_LIMITE');
    await conteudo('  ');
    await recusada('SEM_O_ITEM');
    await conteudo('y'.repeat(5000));
    await c.ok(g, 'POST', `/knowledge-bases/${e.baseId}/items/${item.id}/archive`);
    await recusada('SEM_O_ITEM');
  });

  it('base arquivada em CORTADO: a reversão leva o texto e o corte seguinte bloqueia por BASE_ARQUIVADA', async () => {
    const e = await cortada();
    await c.ok(c.gestor(e.t), 'POST', `/knowledge-bases/${e.baseId}/archive`);
    await feito(e.t, 'reverter');
    const p = await previa(e.t);
    expect(p.pronto).toBe(false);
    expect(p.bloqueios.map((b: any) => b.codigo)).toContain('BASE_ARQUIVADA');
  });
});

describe('descartar', () => {
  it('com agente usando a base (rascunho ou versão publicada) é recusado com a lista', async () => {
    const e = await copiadaComAgente();
    const g = c.gestor(e.t);
    const esperado = { status: 409, corpo: { codigo: 'PRODUTOS_VINCULADOS', detalhes: [{ agenteId: e.agente, nome: 'Agente A' }] } };
    expect(await acao(e.t, 'descartar')).toMatchObject(esperado);
    await c.vincular(e.agente, [], g);
    expect(await acao(e.t, 'descartar')).toMatchObject(esperado);
    await c.publicar(e.agente, 'Sem a base', g);
    await feito(e.t, 'descartar');
    expect(await c.produtos(e.t)).toBe(TEXTO);
    const [auditoria] = (await c.auditoriaDe('empresa.produtos_copia_descartada')).filter((x) => x.tenant_id === e.t);
    expect(auditoria.mudancas).toEqual({ baseId: e.baseId, revisaoId: e.revisaoId });
  });
});

describe('quem pode e isolamento', () => {
  it('caso 24: gestor e leitor só leem a própria empresa; só a Upp age; empresa inexistente é 404', async () => {
    const t = await empresa();
    const outra = c.a.clientes[0] as string;
    await feito(t, 'copiar');
    for (const cookie of [c.gestor(t), c.leitor(t)]) {
      expect((await c.http(cookie, 'GET', '/tenants/atual/produtos-na-base')).corpo.estado).toBe('COPIADO');
      for (const nome of ['copiar', 'cortar', 'reverter', 'descartar']) expect((await c.http(cookie, 'POST', rota(t, nome), {})).status, nome).toBe(403);
      expect((await c.http(cookie, 'GET', rota(t, 'previa-corte'))).status).toBe(403);
      expect((await c.http(cookie, 'GET', rota(t))).status).toBe(403);
    }
    expect((await c.http(c.upp(), 'GET', '/tenants/atual/produtos-na-base')).status).toBe(403);
    expect((await c.ok(c.upp(), 'GET', rota(t))).estado).toBe('COPIADO');
    const { baseId } = await estado(t);
    expect((await c.http(c.gestor(outra), 'GET', `/knowledge-bases/${baseId}`)).status).toBe(404);
    const nada = randomUUID();
    for (const nome of ['copiar', 'reverter', 'descartar']) expect((await acao(nada, nome)).status, nome).toBe(404);
    expect((await acao(nada, 'cortar', { assinatura: 'x' })).status).toBe(404);
    expect((await c.http(c.upp(), 'GET', rota(nada))).status).toBe(404);
    expect((await c.http(c.upp(), 'GET', rota(nada, 'previa-corte'))).status).toBe(404);
  });

  it('a conta Upp não é empresa: todas as rotas com o id dela são 404 e nada é criado', async () => {
    const upp = c.a.upp;
    await c.definirProdutos(TEXTO, upp);
    const antes = await retrato(upp);
    const naoEncontrada = { status: 404, corpo: { mensagem: 'Empresa não encontrada.' } };
    for (const nome of ['copiar', 'reverter', 'descartar']) expect(await acao(upp, nome), nome).toMatchObject(naoEncontrada);
    expect(await acao(upp, 'cortar', { assinatura: 'x' })).toMatchObject(naoEncontrada);
    for (const r of [rota(upp), rota(upp, 'previa-corte')]) expect(await c.http(c.upp(), 'GET', r), r).toMatchObject(naoEncontrada);
    expect(await retrato(upp)).toEqual(antes);
  });

  it('caso 25: nenhum evento de auditoria leva o texto dos produtos', async () => {
    const r = await c.a.dono.query('SELECT tipo, resumo, mudancas FROM audit_logs');
    expect(r.rows.some((x) => x.tipo === 'empresa.produtos_copiados')).toBe(true);
    expect(JSON.stringify(r.rows)).not.toContain('Colchão Exemplo');
  });
});
