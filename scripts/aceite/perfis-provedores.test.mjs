// Aceite F2 (perfis, permissões por campo, provedores e habilidades) contra a API em execução.
// A entrada nas contas é pelo link assinado (UPPCHANNEL_SEGREDO_ENTRADA do .env). Cobre também o escopo da conta
// de cliente: habilidades próprias (/tenant/skills). Provedor próprio da empresa saiu da v2 (tela cortada).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { COMPANY, consultarAuditoria, exigirApi, lerEnv } from './ajudantes.mjs';
import { entrarAlfa, entrarBeta, entrarUpp } from './ajudantes-acesso.mjs';

const env = lerEnv();
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// `pg` mora em painel/api (a raiz não tem dependências).
const pg = createRequire(join(raiz, 'painel', 'api', 'package.json'))('pg');

const unico = randomUUID().slice(0, 8);
const SEGREDO = `sk-aceite-${randomUUID().replace(/-/g, '')}`;

describe('F2: perfis, provedores e habilidades', () => {
  let banco;
  let upp;
  let alfa;
  let beta;
  let tenantAlfa;
  const criados = { provedores: [], perfis: [] };

  before(async () => {
    await exigirApi();
    banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
    await banco.connect();
    upp = await entrarUpp();
    alfa = await entrarAlfa();
    beta = await entrarBeta();
    tenantAlfa = COMPANY.alfa;
  });

  after(async () => {
    // Sem DELETE para o painel_app: o que o teste criou é desativado.
    for (const id of criados.provedores) {
      await upp?.patch(`/providers/${id}`, { ativo: false });
    }
    // Não deixa lixo no catálogo: o dono do banco remove o provedor criado aqui (falha em silêncio se algo o referenciar).
    for (const id of criados.provedores) {
      await banco?.query('DELETE FROM providers WHERE id = $1', [id]).catch(() => undefined);
    }
    for (const id of criados.perfis) {
      const r = await upp?.get(`/profiles/${id}`);
      if (r?.status === 200 && r.corpo.ativo) {
        const { id: _i, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...def } = r.corpo;
        await upp.put(`/profiles/${id}`, { ...def, ativo: false });
      }
    }
    await banco?.end();
  });

  describe('habilidades (/skills)', () => {
    it('a Upp lê o catálogo completo e o cliente não', async () => {
      const r = await upp.get('/skills');
      assert.equal(r.status, 200);
      assert.ok(r.corpo.itens.length >= 13);
      const base = r.corpo.itens.find((h) => h.chave === 'consultar_base');
      assert.deepEqual(Object.keys(base).sort(), ['chave', 'descricao', 'fase', 'habilitada', 'implementada', 'nome', 'ordem', 'tipo']);
      assert.equal((await alfa.get('/skills')).status, 403);
      assert.equal((await alfa.patch('/skills/consultar_base', { habilitada: false })).status, 403);
    });

    it('a Upp altera habilitada, nome e descrição, mas não marca implementada', async () => {
      const chave = 'acionar_fluxo_chatbot';
      try {
        const recusa = await upp.patch(`/skills/${chave}`, { implementada: true });
        assert.equal(recusa.status, 400);
        const r = await upp.patch(`/skills/${chave}`, { habilitada: false });
        assert.equal(r.status, 200);
        assert.equal(r.corpo.habilitada, false);
        assert.equal(r.corpo.implementada, false);
        assert.equal((await upp.patch('/skills/nao_existe_xyz', { habilitada: true })).status, 404);
        assert.equal((await upp.patch(`/skills/${chave}`, {})).status, 400);
      } finally {
        await upp.patch(`/skills/${chave}`, { habilitada: true });
      }
      const depois = (await upp.get('/skills')).corpo.itens.find((h) => h.chave === chave);
      assert.equal(depois.habilitada, true);
      assert.equal(depois.implementada, false);
    });
  });

  describe('provedores (/providers)', () => {
    it('o cliente não acessa /providers, mas acessa /providers/disponiveis (sem chave)', async () => {
      assert.equal((await alfa.get('/providers')).status, 403);
      assert.equal((await alfa.post('/providers', {})).status, 403);
      const r = await alfa.get('/providers/disponiveis');
      for (const p of r.corpo.itens ?? []) assert.ok(p.urlPrecos === null || /^https:\/\//.test(p.urlPrecos), 'urlPrecos só https ou null');
      assert.equal(r.status, 200);
      assert.ok(r.corpo.itens.length >= 1);
      for (const p of r.corpo.itens) {
        assert.deepEqual(Object.keys(p).sort(), ['faixas', 'id', 'modelos', 'nome', 'origem', 'temChave', 'tipo', 'urlPrecos']);
        // QA de 21/12, achado 8: a tela diz de quem é a chave de IA (da empresa ou da Upp), sem mostrar a chave.
        assert.ok(['EMPRESA', 'UPP'].includes(p.origem));
      }
      assert.ok(r.corpo.itens.some((p) => p.tipo === 'openai'));
      assert.doesNotMatch(r.texto, /credencial|v1:/i);
    });

    it('a Upp cria provedor; a resposta nunca traz a credencial e o banco guarda no formato v1', async () => {
      const r = await upp.post('/providers', {
        nome: `ZZ Aceite ${unico}`,
        tipo: 'openai',
        credencial: SEGREDO,
        modelos: [{ id: 'gpt-5-mini', nome: 'GPT-5 mini', esforcos: ['low', 'high'] }],
        urlPrecos: 'https://openai.com/api/pricing/',
      });
      assert.equal(r.status, 201, r.texto);
      criados.provedores.push(r.corpo.id);
      try {
        assert.equal(r.corpo.temChave, true);
        assert.equal(r.corpo.credencialFinal, SEGREDO.slice(-4));
        assert.equal(r.corpo.ativo, true);
        assert.equal(r.corpo.modelos[0].raciocinio, true);
        assert.ok(!r.texto.includes(SEGREDO), 'a resposta do POST vazou a credencial');
        assert.doesNotMatch(r.texto, /v1:/);

        const lista = await upp.get('/providers');
        assert.equal(lista.status, 200);
        assert.ok(lista.corpo.itens.some((p) => p.id === r.corpo.id));
        assert.ok(!lista.texto.includes(SEGREDO) && !/v1:/.test(lista.texto), 'a listagem vazou a credencial');

        const { rows } = await banco.query('SELECT credencial_cifrada, credencial_final FROM providers WHERE id = $1', [r.corpo.id]);
        assert.match(rows[0].credencial_cifrada, /^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
        assert.ok(!rows[0].credencial_cifrada.includes(SEGREDO));
        assert.equal(rows[0].credencial_final, SEGREDO.slice(-4));

        const visivel = await alfa.get('/providers/disponiveis');
        assert.ok(visivel.corpo.itens.some((p) => p.id === r.corpo.id && p.temChave === true));
        assert.ok(!visivel.texto.includes(SEGREDO));
      } finally {
        // Provedor OpenAI ativo com chave passaria a ser o da ingestão de outros testes: desativa já.
        const off = await upp.patch(`/providers/${r.corpo.id}`, { ativo: false });
        assert.equal(off.status, 200);
        assert.equal(off.corpo.ativo, false);
        assert.ok(!off.texto.includes(SEGREDO));
      }
      assert.ok(!(await alfa.get('/providers/disponiveis')).corpo.itens.some((p) => p.id === r.corpo.id));

      const auditoria = await consultarAuditoria({ tipo: 'provedor.' });
      const eventos = auditoria.filter((e) => e.entidadeId === r.corpo.id);
      assert.ok(eventos.some((e) => e.tipo === 'provedor.criado'));
      assert.ok(eventos.some((e) => e.tipo === 'provedor.atualizado'));
      assert.ok(!JSON.stringify(eventos).includes(SEGREDO), 'a auditoria vazou a credencial');
    });

    it('troca de credencial, validações e remoção bloqueada sem o módulo de agentes', async () => {
      const novo = await upp.post('/providers', {
        nome: `ZZ Aceite troca ${unico}`, tipo: 'openai', credencial: SEGREDO,
        modelos: [{ id: 'gpt-5', nome: 'GPT-5', esforcos: ['medium'] }],
      });
      assert.equal(novo.status, 201, novo.texto);
      const id = novo.corpo.id;
      criados.provedores.push(id);
      try {
        const outraChave = `${SEGREDO}-troca`;
        const troca = await upp.patch(`/providers/${id}`, { credencial: outraChave, modelos: [{ id: 'gpt-5', nome: 'GPT-5', esforcos: ['low', 'medium', 'high'] }] });
        assert.equal(troca.status, 200, troca.texto);
        assert.equal(troca.corpo.credencialFinal, outraChave.slice(-4));
        assert.ok(!troca.texto.includes(outraChave));
        assert.deepEqual(troca.corpo.modelos[0].esforcos, ['low', 'medium', 'high']);

        assert.equal((await upp.post('/providers', { nome: 'x', tipo: 'demonstracao', credencial: SEGREDO, modelos: [{ id: 'a', nome: 'A' }] })).status, 400);
        assert.equal((await upp.post('/providers', { nome: 'x', tipo: 'openai', credencial: 'curta', modelos: [{ id: 'a', nome: 'A' }] })).status, 400);
        assert.equal((await upp.patch(`/providers/${id}`, { modelos: [{ id: 'a', nome: 'A', esforcos: ['extremo'] }] })).status, 400);
        assert.equal((await upp.patch(`/providers/${randomUUID()}`, { nome: 'x' })).status, 404);
        assert.equal((await alfa.patch(`/providers/${id}`, { nome: 'x' })).status, 403);
        assert.equal((await alfa.delete(`/providers/${id}`)).status, 403);

        // Até o módulo agentes registrar a consulta de uso, remover é recusado com mensagem clara.
        const remocao = await upp.delete(`/providers/${id}`);
        if (remocao.status === 409) {
          assert.ok(['REMOCAO_INDISPONIVEL', 'PROVEDOR_EM_USO'].includes(remocao.corpo.codigo), remocao.texto);
        } else {
          assert.equal(remocao.status, 200, remocao.texto);
          assert.equal(remocao.corpo.ativo, false);
          assert.equal(remocao.corpo.temChave, false);
        }
      } finally {
        await upp.patch(`/providers/${id}`, { ativo: false });
      }
    });
  });

  describe('faixas do Modelo de IA (Frente F)', () => {
    const modelos = [
      { id: 'gpt-6-luna', nome: 'GPT-6 Luna', esforcos: ['low', 'medium', 'high'] },
      { id: 'gpt-6.2-sol', nome: 'GPT-6.2 Sol', esforcos: ['low', 'medium', 'high'] },
    ];
    const faixas = {
      economica: { modelo: 'gpt-6-luna', esforco: 'low' },
      equilibrada: { modelo: 'gpt-6-luna', esforco: 'medium' },
      avancada: { modelo: 'gpt-6.2-sol', esforco: 'medium' },
    };

    it('a Upp cria o provedor com a tabela, a altera sem deploy e a apaga; o cliente a vê em /providers/disponiveis; valores fora do provedor são recusados', async () => {
      const r = await upp.post('/providers', { nome: `ZZ Aceite faixas ${unico}`, tipo: 'openai', credencial: SEGREDO, modelos, faixas });
      assert.equal(r.status, 201, r.texto);
      const id = r.corpo.id;
      criados.provedores.push(id);
      try {
        assert.deepEqual(r.corpo.faixas, faixas);
        assert.ok(!r.texto.includes(SEGREDO));
        // O cliente vê a tabela (só para escolher por faixa; o nome do modelo é da tela, que não o mostra) e nunca a chave.
        const visivel = (await alfa.get('/providers/disponiveis')).corpo.itens.find((p) => p.id === id);
        assert.deepEqual(visivel.faixas, faixas);
        // A Upp muda a tabela: vale na hora para o cliente.
        const trocada = { ...faixas, avancada: { modelo: 'gpt-6.2-sol', esforco: 'high' } };
        const troca = await upp.patch(`/providers/${id}`, { faixas: trocada });
        assert.equal(troca.status, 200, troca.texto);
        assert.deepEqual((await alfa.get('/providers/disponiveis')).corpo.itens.find((p) => p.id === id).faixas, trocada);
        // Validação: modelo que o provedor não tem, raciocínio que o modelo não aceita, faixa faltando.
        const ruim = (corpo) => upp.patch(`/providers/${id}`, { faixas: corpo });
        const fora = await ruim({ ...faixas, avancada: { modelo: 'gpt-9', esforco: 'medium' } });
        assert.equal(fora.status, 400, fora.texto);
        assert.equal(fora.corpo.codigo, 'FAIXAS_INVALIDAS');
        assert.equal((await ruim({ ...faixas, economica: { modelo: 'gpt-6-luna', esforco: null } })).status, 400);
        assert.equal((await ruim({ economica: faixas.economica })).status, 400);
        assert.equal((await alfa.patch(`/providers/${id}`, { faixas })).status, 403);
        // Tirar da lista um modelo que a tabela usa também é recusado.
        assert.equal((await upp.patch(`/providers/${id}`, { modelos: [modelos[0]] })).status, 400);
        // Nada disso mexeu na tabela; `null` apaga.
        assert.deepEqual((await alfa.get('/providers/disponiveis')).corpo.itens.find((p) => p.id === id).faixas, trocada);
        const apagada = await upp.patch(`/providers/${id}`, { faixas: null });
        assert.equal(apagada.status, 200, apagada.texto);
        assert.equal(apagada.corpo.faixas, null);
      } finally {
        await upp.patch(`/providers/${id}`, { ativo: false });
      }
    });

    it('o provedor do seed já vem com a tabela de faixas, apontando para modelos dele', async () => {
      const lista = (await upp.get('/providers')).corpo.itens;
      const semeado = lista.find((p) => p.tipo === 'openai' && p.nome === 'OpenAI');
      assert.ok(semeado?.faixas, 'o OpenAI do seed deveria ter a tabela de faixas');
      for (const f of ['economica', 'equilibrada', 'avancada']) assert.ok(semeado.modelos.some((m) => m.id === semeado.faixas[f].modelo), `a faixa ${f} aponta para um modelo que o provedor não tem`);
    });
  });

  describe('escopo da conta: habilidades e provedores próprios', () => {
    it('a empresa liga e desliga habilidade só para ela; o bloqueio da Upp vence; não implementada é recusada', async () => {
      const lista = await alfa.get('/tenant/skills');
      assert.equal(lista.status, 200);
      const base = lista.corpo.itens.find((h) => h.chave === 'consultar_base');
      assert.equal(base.habilitadaNaEmpresa, true);
      assert.equal((await upp.get('/tenant/skills')).status, 403, 'a conta Upp não usa a rota do cliente');
      try {
        const off = await alfa.patch('/tenant/skills/consultar_base', { habilitada: false });
        assert.equal(off.status, 200, off.texto);
        assert.equal(off.corpo.habilitadaNaEmpresa, false);
        // A decisão é da empresa: a outra empresa e o catálogo global não mudam.
        assert.equal((await beta.get('/tenant/skills')).corpo.itens.find((h) => h.chave === 'consultar_base').habilitadaNaEmpresa, true);
        assert.equal((await upp.get('/skills')).corpo.itens.find((h) => h.chave === 'consultar_base').habilitada, true);
      } finally {
        await alfa.patch('/tenant/skills/consultar_base', { habilitada: true });
      }
      assert.equal((await alfa.get('/tenant/skills')).corpo.itens.find((h) => h.chave === 'consultar_base').habilitadaNaEmpresa, true);
      assert.equal((await alfa.patch('/tenant/skills/nao_existe_xyz', { habilitada: true })).status, 404);
      const naoImpl = await alfa.patch('/tenant/skills/acionar_fluxo_chatbot', { habilitada: true });
      assert.equal(naoImpl.status, 409);
      assert.equal(naoImpl.corpo.codigo, 'HABILIDADE_NAO_IMPLEMENTADA');
      try {
        await upp.patch('/skills/consultar_contato', { habilitada: false });
        const bloqueada = await alfa.patch('/tenant/skills/consultar_contato', { habilitada: true });
        assert.equal(bloqueada.status, 409);
        assert.equal(bloqueada.corpo.codigo, 'HABILIDADE_BLOQUEADA_PELA_UPP');
        assert.equal((await alfa.get('/tenant/skills')).corpo.itens.find((h) => h.chave === 'consultar_contato').efetiva, false);
      } finally {
        await upp.patch('/skills/consultar_contato', { habilitada: true });
      }
    });

    it('provedor da empresa saiu da v2 (tela cortada): /tenant/providers responde não encontrado', async () => {
      // docs/fundacao.md, seção 4.1 "Provedores do cliente". A empresa usa o catálogo da Upp pelo /providers/disponiveis.
      assert.equal((await alfa.get('/tenant/providers')).status, 404);
      assert.equal((await alfa.post('/tenant/providers', { nome: 'x' })).status, 404);
    });
  });

  describe('perfis (/profiles)', () => {
    const textoProibidoParaCliente = ['"funcao"', 'sem-invencao', 'sem-falso-sucesso', 'consultar_contato', 'ia.instrucoes', '"padroes"', 'oculto'];

    it('o cliente recebe o perfil projetado, sem nada do que está oculto', async () => {
      const r = await alfa.get('/profiles');
      assert.equal(r.status, 200);
      const pre = r.corpo.itens.find((p) => p.nome === 'Pré-vendas');
      assert.ok(pre, 'perfil Pré-vendas do seed não está disponível ao cliente');
      const json = JSON.stringify(pre);
      for (const proibido of textoProibidoParaCliente) assert.ok(!json.includes(proibido), `o JSON do cliente contém "${proibido}"`);
      // `objetivos` (catálogo de objetivos do agente), `obrigatorios` (campos obrigatórios, E1.1) e `cardsBase` (cards da base, E3) vão ao editor do cliente.
      assert.deepEqual(Object.keys(pre).sort(), ['cardsBase', 'descricao', 'habilidades', 'id', 'limites', 'nome', 'objetivos', 'obrigatorios', 'permissoes', 'regras', 'selos']);
      assert.equal(pre.permissoes['identidade.nome'], 'edicao');
      assert.equal(pre.permissoes['tom.preset'], 'edicao');
      assert.equal(pre.permissoes['identidade.saudacao'], 'edicao');
      assert.equal(pre.permissoes['identidade.encerramento'], 'edicao');
      assert.ok(!('ia.instrucoes' in pre.permissoes));
      // Decisão do João (19/12): o cliente edita a mensagem de problema em todos os perfis (seed 8bd0238).
      assert.equal(pre.permissoes['problemas.mensagem'], 'edicao');
      assert.deepEqual(pre.regras.map((x) => x.id), ['idioma', 'objetividade']);
      // 'habilidades.ativas' está em edição: vale o nível de cada habilidade.
      // Habilidades separadas por ação (14/12): a transferência virou duas, cada uma com o próprio nível. As ocultas não chegam ao cliente.
      assert.deepEqual(pre.habilidades.map((h) => [h.chave, h.nivel]).sort(), [['consultar_base', 'leitura'], ['transferir_para_atendente', 'edicao'], ['transferir_para_equipe', 'edicao']]);
      assert.ok(pre.habilidades.every((h) => h.nome && h.descricao && h.tipo));

      const detalhe = await alfa.get(`/profiles/${pre.id}`);
      assert.equal(detalhe.status, 200);
      assert.deepEqual(detalhe.corpo, pre);

      const geral = r.corpo.itens.find((p) => p.nome === 'Atendimento geral');
      assert.ok(geral);
      assert.ok(!JSON.stringify(geral).includes('ia.instrucoes'));
      assert.equal(geral.permissoes['ia.modelo'], 'edicao');
    });

    it('a Upp vê os perfis completos, com permissões, função e disponibilidade', async () => {
      const r = await upp.get('/profiles');
      assert.equal(r.status, 200);
      const pre = r.corpo.itens.find((p) => p.nome === 'Pré-vendas');
      assert.ok(pre.funcao && pre.padroes && pre.permissoes['ia.instrucoes'] === 'oculto');
      assert.equal(pre.regrasProtegidas.length, 4);
      assert.ok(Array.isArray(pre.tenantIds));
      const modelo = await upp.get('/profiles/modelo');
      assert.equal(modelo.status, 200);
      assert.equal(modelo.corpo.campos.length, 25); // `regras.temasEvitar` e `regras.informacoesMencionar` entraram no Passo 2 (respostas padrão); `memoria.modo` entrou em 13/12; `tom.exemplo`, `tom.formato` e `tom.notas` saíram no TOM-2; `identidade.saudacao` e `identidade.encerramento` entraram no SAU-2
      assert.ok(modelo.corpo.campos.some((c) => c.campo === 'memoria.modo'));
      assert.equal(modelo.corpo.camposSoDaUpp.length, 7); // temperatura, instruções, teto, memória e formatação (retorno do Luciano de 19/12)
      assert.ok(modelo.corpo.constantes.instrucoesFormatacaoPadrao.includes("WhatsApp"));
      assert.equal(modelo.corpo.regrasProtegidasPadrao.length, 4);
      assert.equal(modelo.corpo.catalogoTons.length, 6); // TOM-4: rótulos dos tons para a aba de padrões (sem cópia no web)
      assert.ok(modelo.corpo.catalogoTons.every((t) => t.chave && t.rotulo && t.exemplo));
      assert.deepEqual(modelo.corpo.catalogoConduta.map((r) => r.id), ['direta', 'foco', 'escopo', 'papel', 'linguagem', 'concorrentes']);
      assert.equal((await alfa.get('/profiles/modelo')).status, 403);
    });

    it('o cliente não cria nem edita perfil (403)', async () => {
      const { corpo } = await upp.get('/profiles');
      const pre = corpo.itens.find((p) => p.nome === 'Pré-vendas');
      const { id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...def } = pre;
      assert.equal((await alfa.post('/profiles', { ...def, nome: `ZZ ${unico} bloqueado` })).status, 403);
      assert.equal((await alfa.put(`/profiles/${id}`, def)).status, 403);
      assert.equal((await alfa.put(`/profiles/${id}/tenants`, { todasEmpresas: true, tenantIds: [] })).status, 403);
      const depois = (await upp.get(`/profiles/${id}`)).corpo;
      assert.equal(depois.nome, 'Pré-vendas');
    });

    it('a Upp cria, libera para uma empresa e desativa; cada empresa vê só o que é seu', async () => {
      const { corpo } = await upp.get('/profiles');
      const pre = corpo.itens.find((p) => p.nome === 'Pré-vendas');
      const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = pre;
      // DEV-364: `objetivo.id` é folha do rascunho (anulável); o Pré-vendas semeado antes do #18 ainda não a traz nos padrões.
      const def = { ...base, padroes: { ...base.padroes, objetivo: { respostas: {}, ...base.padroes?.objetivo, id: base.padroes?.objetivo?.id ?? null } } };
      const nome = `ZZ Aceite ${unico}`;
      const criado = await upp.post('/profiles', { ...def, nome });
      assert.equal(criado.status, 201, criado.texto);
      const id = criado.corpo.id;
      criados.perfis.push(id);
      assert.equal(criado.corpo.todasEmpresas, false);

      // Nasce indisponível: nenhum cliente enxerga.
      assert.equal((await alfa.get(`/profiles/${id}`)).status, 404);
      assert.ok(!(await alfa.get('/profiles')).corpo.itens.some((p) => p.id === id));

      const lib = await upp.put(`/profiles/${id}/tenants`, { todasEmpresas: false, tenantIds: [tenantAlfa] });
      assert.equal(lib.status, 200, lib.texto);
      assert.deepEqual(lib.corpo.tenantIds, [tenantAlfa]);
      assert.equal((await alfa.get(`/profiles/${id}`)).status, 200);
      assert.ok((await alfa.get('/profiles')).corpo.itens.some((p) => p.id === id && p.nome === nome));
      assert.equal((await beta.get(`/profiles/${id}`)).status, 404);
      assert.ok(!(await beta.get('/profiles')).corpo.itens.some((p) => p.id === id));

      assert.equal((await upp.put(`/profiles/${id}/tenants`, { todasEmpresas: false, tenantIds: [randomUUID()] })).status, 400);

      // P7: o PUT avisa que a mudança só vale na próxima publicação de cada agente.
      const altera = await upp.put(`/profiles/${id}`, { ...def, nome, descricao: 'Descrição alterada no aceite' });
      assert.equal(altera.status, 200, altera.texto);
      assert.match(altera.corpo.aviso, /pr[oó]xima publica/i);
      assert.equal(altera.corpo.perfil.descricao, 'Descrição alterada no aceite');

      const desativa = await upp.put(`/profiles/${id}`, { ...def, nome, ativo: false });
      assert.equal(desativa.status, 200);
      assert.equal(desativa.corpo.perfil.ativo, false);
      assert.equal((await alfa.get(`/profiles/${id}`)).status, 404);
      assert.equal((await upp.get(`/profiles/${id}`)).status, 200, 'desativar não apaga o perfil');

      const auditoria = await consultarAuditoria({ tipo: 'perfil.' });
      const tipos = auditoria.filter((e) => e.entidadeId === id).map((e) => e.tipo);
      for (const t of ['perfil.criado', 'perfil.empresas_atualizadas', 'perfil.atualizado', 'perfil.desativado']) assert.ok(tipos.includes(t), `faltou auditoria ${t}`);
    });

    it('a Upp não consegue salvar perfil inconsistente (400 com os campos)', async () => {
      const { corpo } = await upp.get('/profiles');
      const pre = corpo.itens.find((p) => p.nome === 'Pré-vendas');
      const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = pre;
      // DEV-364: `objetivo.id` é folha do rascunho (anulável); o Pré-vendas semeado antes do #18 ainda não a traz nos padrões.
      const def = { ...base, padroes: { ...base.padroes, objetivo: { respostas: {}, ...base.padroes?.objetivo, id: base.padroes?.objetivo?.id ?? null } } };
      const nome = `ZZ Aceite invalido ${unico}`;

      const semRegra = await upp.post('/profiles', { ...def, nome, regrasProtegidas: def.regrasProtegidas.filter((r) => r.id !== 'sem-invencao') });
      assert.equal(semRegra.status, 400);
      assert.equal(semRegra.corpo.codigo, 'DADOS_INVALIDOS');

      const { 'objetivo.respostas': _n, ...permissoesIncompletas } = def.permissoes;
      assert.equal((await upp.post('/profiles', { ...def, nome, permissoes: permissoesIncompletas })).status, 400);

      const habInexistente = await upp.post('/profiles', { ...def, nome, habilidades: { ...def.habilidades, habilidade_que_nao_existe: 'edicao' } });
      assert.equal(habInexistente.status, 400);
      assert.ok(habInexistente.corpo.campos.some((c) => c.campo === 'habilidades.habilidade_que_nao_existe'));

      const acimaDoLimite = structuredClone(def);
      acimaDoLimite.padroes.identidade.nome = 'x'.repeat(def.limites['identidade.nome'] + 1);
      const r = await upp.post('/profiles', { ...acimaDoLimite, nome });
      assert.equal(r.status, 400);
      assert.ok(r.corpo.campos.some((c) => c.campo === 'padroes.identidade.nome'));

      const lista = await upp.get('/profiles');
      assert.ok(!lista.corpo.itens.some((p) => p.nome === nome), 'perfil inválido foi gravado');
    });
  });
});
