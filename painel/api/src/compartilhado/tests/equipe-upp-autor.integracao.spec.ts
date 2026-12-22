// DEV-361, entrega 1 (decisão do João, 21/12): o que a equipe Upp grava aparece para o cliente como "Equipe Upp". O nome e o id da pessoa
// ficam só na auditoria, que o cliente não lê. `AppModule` inteiro, HTTP real e banco DESCARTÁVEL. `MASTER` e `UPP` são os de verdade: vêm do livro.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, darAcessoDeEquipe, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { comoPainel, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { atorDaEntrada } from '../../modulos/acesso/domain/services/link-entrada';
import { ServicoAgente } from '../../modulos/agentes/application/services/servico-agente';
import { gravarVersoes } from '../../modulos/agentes/tests/versoes-no-banco';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../../modulos/conhecimento/application/ports/conhecimento-repositorio.port';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { Transacao } from '../domain/transacao';
import { descobrirRotas, type RotaDescoberta } from './descobrir-rotas';
import { simularLeitor } from './leitor-simulado';

const PESSOAS = [
  { papel: 'MASTER', indice: 0, pessoaId: 'pessoa-7431', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', indice: 1, pessoaId: 'pessoa-9026', nome: 'Ubiratan Fictício Moraes' },
] as const;
const NOME_GESTOR = 'Gestora Fictícia Prado';
const NOME_LEITOR = 'Leitor Fictício Barros';
const COMPLETOS = { razaoSocial: 'Empresa Fictícia Ltda', nomeFantasia: 'Empresa Fictícia', cnpj: '11.222.333/0001-81', setor: 'Varejo' };

let a: AppDescartavel;
let rotas: RotaDescoberta[];
let perfilId: string;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: PESSOAS.length });
  simularLeitor(a.app, NOME_LEITOR);
  await darAcessoDeEquipe(a, PESSOAS[0].pessoaId, PESSOAS[1]);
  rotas = descobrirRotas(a.app);
  perfilId = await inserirPerfil(a.dono, { nome: 'Modelo de teste', todasEmpresas: true });
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

describe.each(PESSOAS)('gravado pela equipe Upp como $papel', ({ papel, indice, pessoaId, nome }) => {
  let empresa: string;
  let autorId: string;
  let cookieUpp: string;
  let clientes: Array<{ quem: string; papel: string; cookie: string }>;
  let agenteId: string;
  let baseId: string;

  beforeAll(async () => {
    empresa = a.clientes[indice]!;
    autorId = atorDaEntrada(a.upp, pessoaId);
    cookieUpp = cookieDaPessoa(a, pessoaId);
    clientes = [
      { quem: 'gestor', papel: 'CLIENTE_GESTOR', cookie: cookieDeCliente(a, empresa, NOME_GESTOR) },
      { quem: 'leitor', papel: 'CLIENTE_LEITOR', cookie: cookieDeCliente(a, empresa, NOME_LEITOR) },
    ];
    // Agente e base nascem pelo gestor do cliente, para conferir também o nome dele.
    agenteId = (await comoGestor('POST', '/agents', { perfilId, nome: 'Agente de teste' })).id as string;
    baseId = (await comoGestor('POST', '/knowledge-bases', { nome: 'Base de teste', tipo: 'FAQ' })).id as string;
    await comoGestor('POST', `/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Qual o prazo?', resposta: 'Dois dias.' });
  }, 60_000);

  async function comoGestor(metodo: 'POST' | 'PATCH', caminho: string, corpo: unknown): Promise<Record<string, any>> {
    const r = await chamar(a, clientes[0]!.cookie, metodo, caminho, corpo);
    expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
    return r.corpo;
  }

  /** O que aparece da pessoa da Upp num JSON que o cliente recebeu. */
  function daPessoa(json: unknown): string[] {
    const texto = JSON.stringify(json);
    return [
      ['o nome da pessoa', nome],
      ['o id da pessoa no link', pessoaId],
      ['o id do autor', autorId],
    ].flatMap(([rotulo, valor]) => (texto.includes(valor!) ? [rotulo!] : []));
  }

  /** Lê cada caminho como gestor e como leitor (sempre 200) e devolve onde a pessoa apareceu. */
  async function lerComoCliente(caminhos: string[], momento: string): Promise<string[]> {
    const achados: string[] = [];
    for (const { quem, cookie } of clientes) {
      for (const caminho of caminhos) {
        const r = await chamar(a, cookie, 'GET', caminho);
        expect(r.status, `${quem}: GET ${caminho}: ${JSON.stringify(r.corpo)}`).toBe(200);
        achados.push(...daPessoa(r.corpo).map((o) => `${momento}, ${quem}, GET ${caminho}: ${o}`));
      }
    }
    return achados;
  }

  it('dados da empresa: depois de cada passo da Upp (editar, publicar, restaurar, descartar), gestor e leitor leem tudo sem o nome nem o id da pessoa', async () => {
    const url = `/tenants/${empresa}/empresa`;
    const achados: string[] = [];
    let revisaoBase = 0;
    const passo = async (momento: string, metodo: 'POST' | 'PATCH', caminho: string, corpo: Record<string, unknown>) => {
      const r = await chamar(a, cookieUpp, metodo, caminho, corpo);
      expect(r.status, `${momento}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
      const visao = r.corpo as unknown as { rascunho: { revisao: number }; publicada: { numero: number } | null };
      revisaoBase = visao.rascunho.revisao;
      const numeros = Array.from({ length: visao.publicada?.numero ?? 0 }, (_, i) => i + 1);
      achados.push(
        ...(await lerComoCliente(
          [
            '/tenants/atual/empresa',
            '/tenants/atual/empresa/versions',
            ...numeros.map((n) => `/tenants/atual/empresa/versions/${n}`),
            ...(numeros.length > 1 ? ['/tenants/atual/empresa/versions/compare?a=1&b=2'] : []),
          ],
          momento,
        )),
      );
    };
    await passo('editou', 'PATCH', url, { revisaoBase, ...COMPLETOS });
    await passo('publicou a versão 1', 'POST', `${url}/publish`, { nota: 'Primeira publicação', revisaoBase });
    await passo('editou de novo', 'PATCH', url, { revisaoBase, setor: 'Varejo e serviços' });
    await passo('publicou a versão 2', 'POST', `${url}/publish`, { nota: 'Setor ajustado', revisaoBase });
    await passo('restaurou a versão 1', 'POST', `${url}/versions/1/restore`, { revisaoBase });
    await passo('descartou o rascunho', 'POST', `${url}/discard`, { revisaoBase });
    expect(achados, achados.join('\n')).toEqual([]);
  });

  it('dados da empresa: no lugar do nome, o cliente lê "Equipe Upp"', async () => {
    const ler = async (caminho: string) => (await chamar(a, clientes[0]!.cookie, 'GET', `/tenants/atual/empresa${caminho}`)).corpo as Record<string, any>;
    const visao = await ler('');
    const comparacao = await ler('/versions/compare?a=1&b=2');
    expect({
      rascunho: visao.rascunho.atualizadoPorNome,
      publicada: visao.publicada.autorNome,
      lista: (await ler('/versions')).itens.map((v: { autorNome: string }) => v.autorNome),
      versao: (await ler('/versions/1')).autorNome,
      comparacao: [comparacao.versaoA.autorNome, comparacao.versaoB.autorNome],
    }).toEqual({ rascunho: 'Equipe Upp', publicada: 'Equipe Upp', lista: ['Equipe Upp', 'Equipe Upp'], versao: 'Equipe Upp', comparacao: ['Equipe Upp', 'Equipe Upp'] });
  });

  it('a auditoria continua com a pessoa verdadeira: id, nome e papel nos quatro tipos de evento', async () => {
    const linhas = [...(await auditorias(a.dono, 'tenant.dados_alterados')), ...(await auditorias(a.dono, 'empresa.'))].filter((l) => l.tenant_id === empresa);
    expect(linhas.map((l) => l.tipo).sort()).toEqual([
      'empresa.publicada',
      'empresa.publicada',
      'empresa.rascunho_descartado',
      'empresa.versao_restaurada',
      'tenant.dados_alterados',
      'tenant.dados_alterados',
    ]);
    for (const l of linhas) expect(l).toMatchObject({ autor_id: autorId, autor_nome: nome, papel });
  });

  // A Upp ainda não escreve em agente por rota (entregas 4 e 5 da DEV-361); em base, a rota é testada em `upp-escreve-bases`. Aqui a gravação usa os mesmos serviços que as rotas do
  // cliente usam, com o contexto da Upp fechado na empresa: quando a rota chegar, o nome já não terá como sair.
  it('agente e base: versões, revisões do rascunho e revisões da base gravadas pela Upp saem como "Equipe Upp"', async () => {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: autorId, usuarioNome: nome, tenantId: a.upp, papel, requestId: 'teste-equipe-upp' }).paraTenant(empresa);
    const servico = a.app.get(ServicoAgente);
    await a.app.get(Transacao).executar(ctx, async (t) => {
      const agente = await servico.exigirAgente(ctx, agenteId, { bloquear: true }, t);
      await servico.registrarRevisao(ctx, agenteId, agente.rascunho, [], 'EDICAO', t);
      await a.app.get<ConhecimentoRepositorio>(CONHECIMENTO_REPOSITORIO).inserirRevisao(ctx, { baseId, numero: 2, modeloEmbedding: 'demo-hash-v1', resumo: 'Revisão da Upp', itens: [] }, t);
    });
    await gravarVersoes(a.app, ctx, agenteId, { id: perfilId, nome: 'Modelo de teste' }, ['Versão 1', 'Versão 2']);

    const ler = async (caminho: string) => (await chamar(a, clientes[0]!.cookie, 'GET', caminho)).corpo as Record<string, any>;
    const comparacao = await ler(`/agents/${agenteId}/versions/compare?a=1&b=2`);
    expect({
      detalhe: (await ler(`/agents/${agenteId}`)).versaoPublicada.autorNome,
      lista: (await ler(`/agents/${agenteId}/versions`)).map((v: { autorNome: string }) => v.autorNome),
      versao: (await ler(`/agents/${agenteId}/versions/1`)).autorNome,
      comparacao: [comparacao.versaoA.autorNome, comparacao.versaoB.autorNome],
      // Da mais nova para a mais antiga: a criação é do gestor do cliente, e o nome dele continua.
      revisoesDoRascunho: (await ler(`/agents/${agenteId}/draft-revisions`)).map((r: { autorNome: string }) => r.autorNome),
      revisoesDaBase: (await ler(`/knowledge-bases/${baseId}/revisions`)).map((r: { autor: { nome: string } }) => r.autor.nome),
    }).toEqual({
      detalhe: 'Equipe Upp',
      lista: ['Equipe Upp', 'Equipe Upp'],
      versao: 'Equipe Upp',
      comparacao: ['Equipe Upp', 'Equipe Upp'],
      revisoesDoRascunho: ['Equipe Upp', NOME_GESTOR],
      revisoesDaBase: ['Equipe Upp', NOME_GESTOR],
    });
  });

  it('a revisão de base devolve só o nome do autor, sem o id, também quando o autor é o gestor do cliente', async () => {
    for (const { quem, cookie } of clientes) {
      const revisoes = (await chamar(a, cookie, 'GET', `/knowledge-bases/${baseId}/revisions`)).corpo as unknown as Array<{ numero: number; autor: unknown }>;
      expect(revisoes.map((r) => ({ numero: r.numero, autor: r.autor })), quem).toEqual([
        { numero: 2, autor: { nome: 'Equipe Upp' } },
        { numero: 1, autor: { nome: NOME_GESTOR } },
      ]);
    }
  });

  it('TODAS as rotas GET abertas ao cliente, com os ids de verdade: nem o nome nem o id da pessoa', async () => {
    // A cópia dos produtos é feita pela Upp de verdade: a rota do texto só responde para o item copiado (DEV-363).
    await comoGestor('PATCH', '/tenants/atual/dados', { produtos: 'Limpeza de sofá: R$ 180.' });
    const copia = await chamar(a, cookieUpp, 'POST', `/tenants/${empresa}/produtos-na-base/copiar`, {});
    expect(copia.status, JSON.stringify(copia.corpo)).toBe(200);
    const baseDosProdutos = `/knowledge-bases/${copia.corpo.baseId as string}`;
    expect(await lerComoCliente([baseDosProdutos, `${baseDosProdutos}/revisions`, '/tenants/atual/produtos-na-base'], 'produtos copiados')).toEqual([]);
    const itemCopiado = ((await chamar(a, clientes[0]!.cookie, 'GET', baseDosProdutos)).corpo as Record<string, any>).itens[0].id as string;
    const real = (caminho: string) =>
      caminho
        .replace('/agents/:id', `/agents/${agenteId}`)
        .replace('/knowledge-bases/:id/items/:itemId', `${baseDosProdutos}/items/${itemCopiado}`)
        .replace('/knowledge-bases/:id', `/knowledge-bases/${baseId}`)
        .replace('/profiles/:id', `/profiles/${perfilId}`)
        .replace(/:(n|numero)$/, '1')
        .replace(/\/compare$/, '/compare?a=1&b=2');
    const naoLidas: string[] = [];
    const achados: string[] = [];
    for (const { quem, papel: papelDoCliente, cookie } of clientes) {
      // Fora da varredura: rotas públicas, as do motor (`/internal`) e o SSE (`/eventos`), cujos eventos não levam autor.
      const abertas = rotas.filter((r) => r.metodo === 'GET' && !r.publico && !r.caminho.startsWith('/internal/') && r.caminho !== '/eventos' && (!r.papeis?.length || r.papeis.includes(papelDoCliente)));
      expect(abertas.length, quem).toBeGreaterThan(20);
      for (const r of abertas) {
        const x = await chamar(a, cookie, 'GET', real(r.caminho));
        // Rota que não respondeu 200 não foi conferida. Só as do canal ficam isentas: a resposta delas depende do modo de demonstração.
        if (x.status !== 200 && !/^\/(channel|simulador)\//.test(r.caminho)) naoLidas.push(`${quem}, ${r.rotulo}: ${x.status}`);
        achados.push(...daPessoa(x.corpo).map((o) => `${quem}, ${r.rotulo}: ${o}`));
      }
    }
    expect(naoLidas, 'rota nova com parâmetro novo? Ponha o id de verdade em `real()`').toEqual([]);
    expect(achados, achados.join('\n')).toEqual([]);
  });

  it('no banco, nenhuma tabela que a empresa consegue ler guarda o nome da pessoa; o id do autor continua gravado', async () => {
    const painel = await conectar(a.banco.urlPainel);
    try {
      const comONome = await comoPainel(
        painel,
        async () => {
          const tabelas = await painel.query<{ t: string }>(
            `SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND has_table_privilege(current_user, format('%I.%I', schemaname, tablename), 'SELECT') ORDER BY 1`,
          );
          expect(tabelas.rows.map((r) => r.t)).toEqual(expect.arrayContaining(['agent_versions', 'draft_revisions', 'empresa_rascunhos', 'empresa_versoes', 'knowledge_revisions']));
          const achadas: string[] = [];
          for (const { t } of tabelas.rows) {
            const r = await painel.query(`SELECT 1 FROM "${t}" x WHERE strpos(x::text, $1) > 0 LIMIT 1`, [nome]);
            if (r.rowCount) achadas.push(t);
          }
          return achadas;
        },
        'tenant',
        empresa,
      );
      expect(comONome).toEqual([]);
    } finally {
      await painel.end();
    }
    const autores = async (sql: string, id: string) => (await a.dono.query<{ autor_id: string }>(sql, [id])).rows.map((r) => r.autor_id);
    expect(await autores('SELECT autor_id FROM empresa_versoes WHERE tenant_id = $1 ORDER BY numero', empresa)).toEqual([autorId, autorId]);
    expect(await autores('SELECT atualizado_por_id AS autor_id FROM empresa_rascunhos WHERE tenant_id = $1', empresa)).toEqual([autorId]);
    expect(await autores('SELECT autor_id FROM agent_versions WHERE tenant_id = $1 ORDER BY numero', empresa)).toEqual([autorId, autorId]);
    expect(await autores('SELECT autor_id FROM knowledge_revisions WHERE tenant_id = $1 AND numero = 2', empresa)).toEqual([autorId]);
  });

  it('o nome do gestor do cliente continua aparecendo: ele edita e publica por cima da Upp, e o histórico mostra os dois', async () => {
    const antes = (await chamar(a, clientes[0]!.cookie, 'GET', '/tenants/atual/empresa')).corpo as Record<string, any>;
    const editado = await comoGestor('PATCH', '/tenants/atual/empresa', { revisaoBase: antes.rascunho.revisao, setor: 'Serviços' });
    expect({ rascunho: editado.rascunho.atualizadoPorNome, publicada: editado.publicada.autorNome }).toEqual({ rascunho: NOME_GESTOR, publicada: 'Equipe Upp' });
    expect(daPessoa(editado)).toEqual([]);
    const publicado = await comoGestor('POST', '/tenants/atual/empresa/publish', { nota: 'Pelo gestor' });
    expect(publicado.publicada).toMatchObject({ numero: 3, autorNome: NOME_GESTOR });
    // O leitor lê os dois nomes no histórico.
    const lista = (await chamar(a, clientes[1]!.cookie, 'GET', '/tenants/atual/empresa/versions')).corpo.itens!;
    expect(lista.map((v) => v.autorNome)).toEqual([NOME_GESTOR, 'Equipe Upp', 'Equipe Upp']);
  });
});
