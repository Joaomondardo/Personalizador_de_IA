// DEV-361, entrega 2 (decisão do João, 21/12): a equipe Upp LÊ o trabalho de uma empresa em `/tenants/:id/...`: agentes, bases com itens e
// revisões, catálogo, provedores sem chave e habilidades. Aqui, só a leitura; sem chat de teste. Os números dos cenários são os da
// seção 9 da especificação da DEV-361, cada um em TODAS as rotas novas. `AppModule` inteiro, HTTP real, banco DESCARTÁVEL e duas empresas.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type AppDescartavel, auditorias, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, darAcessoDeEquipe, type Resposta, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { atorDaEntrada } from '../../modulos/acesso/domain/services/link-entrada';
import { gravarVersoes } from '../../modulos/agentes/tests/versoes-no-banco';
import { EmpresasApi } from '../../modulos/empresas/application/api/empresas.api';
import { inserirPerfil } from '../../modulos/perfis/tests/perfil-no-banco';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { CifraCredenciais } from '../infrastructure/cifra';
import { descobrirRotas, type RotaDescoberta } from './descobrir-rotas';
import { simularLeitor } from './leitor-simulado';

/** As rotas da entrega, escritas à mão de propósito: os laços abaixo não passam vazios se uma sumir, e rota nova sem teste quebra a conferência. */
const ROTAS = [
  'GET /tenants/:id/agents',
  'GET /tenants/:id/agents/:agentId',
  'GET /tenants/:id/agents/:agentId/draft-revisions',
  'GET /tenants/:id/agents/:agentId/registro',
  'GET /tenants/:id/agents/:agentId/review',
  'GET /tenants/:id/agents/:agentId/validation',
  'GET /tenants/:id/agents/:agentId/versions',
  'GET /tenants/:id/agents/:agentId/versions/:n',
  'GET /tenants/:id/agents/:agentId/versions/compare',
  'GET /tenants/:id/knowledge-bases',
  'GET /tenants/:id/knowledge-bases/:baseId',
  'GET /tenants/:id/knowledge-bases/:baseId/registro',
  'GET /tenants/:id/knowledge-bases/:baseId/revisions',
  'GET /tenants/:id/knowledge-bases/:baseId/uso',
  'GET /tenants/:id/knowledge-bases/uso/agentes',
  'GET /tenants/:id/agents/:agentId/test',
  'GET /tenants/:id/knowledge-bases/:baseId/test',
  'GET /tenants/:id/profiles',
  'GET /tenants/:id/providers/disponiveis',
  'GET /tenants/:id/skills',
  'POST /tenants/:id/agents/:agentId/token-estimate',
] as const;
/** Escritas de outras entregas: os cenários delas ficam em `upp-ciclo-dos-agentes`, `upp-edita-e-publica`, `upp-testar-base` e `upp-testa-agente`. */
const ESCRITAS = [
  'POST /tenants/:id/agents',
  'POST /tenants/:id/agents/:agentId/archive',
  'PATCH /tenants/:id/agents/:agentId/draft',
  'POST /tenants/:id/agents/:agentId/duplicate',
  'PUT /tenants/:id/agents/:agentId/knowledge',
  'POST /tenants/:id/agents/:agentId/publish',
  'POST /tenants/:id/agents/:agentId/versions/:n/restore',
  'POST /tenants/:id/agents/:agentId/restore',
  'POST /tenants/:id/agents/:agentId/test/messages',
  'POST /tenants/:id/agents/:agentId/test/restart',
  'POST /tenants/:id/knowledge-bases/:baseId/test/questions',
] as const;
const DO_AGENTE = ROTAS.filter((r) => r.includes(':agentId'));
const DA_BASE = ROTAS.filter((r) => r.includes(':baseId'));

const PESSOAS = [
  { papel: 'MASTER', pessoaId: 'pessoa-5518', nome: 'Marina Fictícia Azevedo' },
  { papel: 'UPP', pessoaId: 'pessoa-6204', nome: 'Ubiratan Fictício Moraes' },
] as const;
const NOME_LEITOR = 'Leitor Fictício Barros';
const NEGADO = { status: 403, codigo: 'ACESSO_NEGADO' };

// Os corpos vêm da API como JSON; cada teste confere os campos que usa.
type Json = any;

interface Empresa {
  id: string;
  /** Texto que está em tudo o que a empresa tem, e em nada da outra. */
  marca: string;
  gestor: string;
  leitor: string;
  agente: string;
  base: string;
  /** Outros ids da empresa. No lugar do id do agente ou da base, também não abrem nada. */
  outrosDoAgente: Record<string, string>;
  outrosDaBase: Record<string, string>;
  /** Endereço do webhook: é a credencial, e não pode sair em nenhuma destas respostas. */
  webhook: string;
}
type Alvo = { agente: string; base: string; n?: number };

let a: AppDescartavel;
let rotas: RotaDescoberta[];
let A: Empresa;
let B: Empresa;
let segredos: string[];

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: PESSOAS[0].pessoaId, rotulo: PESSOAS[0].nome }], quantidadeDeClientes: 2 });
  simularLeitor(a.app, NOME_LEITOR);
  await darAcessoDeEquipe(a, PESSOAS[0].pessoaId, PESSOAS[1]);
  rotas = descobrirRotas(a.app);
  const [idA, idB] = a.clientes as [string, string];

  for (const [i, chave] of ['consultar_base', 'consultar_contato'].entries()) {
    await a.dono.query(
      `INSERT INTO skills (chave, nome, descricao, tipo, fase, implementada, habilitada, ordem, atualizado_em) VALUES ($1, $1, '', 'leitura', 1, true, true, $2, now())`,
      [chave, i],
    );
  }
  await inserirPerfil(a.dono, { nome: 'Modelo de todas as empresas', todasEmpresas: true });
  const modeloA = await inserirPerfil(a.dono, { nome: 'Modelo MARCA-A', tenantIds: [idA] });
  const modeloB = await inserirPerfil(a.dono, { nome: 'Modelo MARCA-B', tenantIds: [idB] });
  await inserirPerfil(a.dono, { nome: 'Modelo de A fora do catálogo', tenantIds: [idA], situacaoCatalogo: 'RASCUNHO' });
  await inserirPerfil(a.dono, { nome: 'Modelo de A inativo', tenantIds: [idA], ativo: false });

  // B tem uma versão a mais: o número 3 só existe nela.
  A = await semear(idA, 'MARCA-A', { id: modeloA, nome: 'Modelo MARCA-A' }, 2);
  B = await semear(idB, 'MARCA-B', { id: modeloB, nome: 'Modelo MARCA-B' }, 3);
  await comoGestor(B.gestor, 'PATCH', '/tenant/skills/consultar_contato', { habilitada: false });

  // Provedores por último: nada do que foi semeado acima chega a usar uma chave (e o worker está desligado).
  const cifra = a.app.get(CifraCredenciais);
  segredos = [];
  for (const [tenantId, nome, final] of [[null, 'Provedor da Upp', '4471'], [idA, 'Provedor MARCA-A', '5582'], [idB, 'Provedor MARCA-B', '6693']] as const) {
    const chave = `sk-ficticia-${randomUUID()}-${final}`;
    const cifrada = cifra.cifrar(chave);
    segredos.push(chave, cifrada);
    await a.dono.query(
      `INSERT INTO providers (id, tenant_id, nome, tipo, credencial_cifrada, credencial_final, modelos, atualizado_em) VALUES ($1, $2, $3, 'openai', $4, $5, $6, now())`,
      [randomUUID(), tenantId, nome, cifrada, `final-${final}`, JSON.stringify([{ id: 'modelo-ficticio', nome: 'Modelo fictício', raciocinio: false, esforcos: [], oferecer: true }])],
    );
    segredos.push(`final-${final}`);
  }
  segredos.push(A.webhook, B.webhook);
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

/** `chamar` manda qualquer verbo; o tipo dela é que só lista três. */
const verbo = (metodo: string) => metodo as 'GET' | 'POST' | 'PATCH';

async function comoGestor(cookie: string, metodo: 'POST' | 'PUT' | 'PATCH', caminho: string, corpo: unknown = {}): Promise<Json> {
  const r = await chamar(a, cookie, verbo(metodo), caminho, corpo);
  expect(r.status, `${metodo} ${caminho}: ${JSON.stringify(r.corpo)}`).toBeLessThan(300);
  return r.corpo;
}

/** O trabalho de uma empresa, feito pelo gestor dela nas rotas do cliente. Só as versões publicadas são gravadas direto (publicar exige o motor). */
async function semear(id: string, marca: string, perfil: { id: string; nome: string }, versoes: number): Promise<Empresa> {
  const nomeGestor = `Gestora ${marca}`;
  const gestor = cookieDeCliente(a, id, nomeGestor);
  const agente = await comoGestor(gestor, 'POST', '/agents', { perfilId: perfil.id, nome: `Agente ${marca}` });
  const agenteArquivado = await comoGestor(gestor, 'POST', '/agents', { perfilId: perfil.id, nome: `Arquivado ${marca}` });
  await comoGestor(gestor, 'POST', `/agents/${agenteArquivado.id}/archive`);
  const base = await comoGestor(gestor, 'POST', '/knowledge-bases', { nome: `Base ${marca}`, tipo: 'FAQ' });
  const faq = await comoGestor(gestor, 'POST', `/knowledge-bases/${base.id}/items/faq`, { pergunta: `Pergunta ${marca}?`, resposta: `Resposta ${marca}.` });
  const baseArquivada = await comoGestor(gestor, 'POST', '/knowledge-bases', { nome: `Base arquivada ${marca}`, tipo: 'FAQ' });
  await comoGestor(gestor, 'POST', `/knowledge-bases/${baseArquivada.id}/archive`);
  await comoGestor(gestor, 'PUT', `/agents/${agente.id}/knowledge`, { vinculos: [{ baseId: base.id }], revisaoBase: agente.revisaoRascunho });
  const webhook = await comoGestor(gestor, 'POST', `/agents/${agente.id}/webhook`, { canalTipo: 'simulado' });
  const ctx = ContextoAcesso.deUsuario({ usuarioId: id, usuarioNome: nomeGestor, tenantId: id, papel: 'CLIENTE_GESTOR', requestId: 'teste-upp-le' });
  await gravarVersoes(a.app, ctx, agente.id, perfil, Array.from({ length: versoes }, (_, i) => `Versão ${i + 1} ${marca}`));
  const primeiroId = async (sql: string) => (await a.dono.query<{ id: string }>(sql, [agente.id])).rows[0]!.id;
  return {
    id,
    marca,
    gestor,
    leitor: cookieDeCliente(a, id, NOME_LEITOR),
    agente: agente.id,
    base: base.id,
    outrosDoAgente: {
      versão: await primeiroId('SELECT id FROM agent_versions WHERE agent_id = $1 LIMIT 1'),
      'revisão do rascunho': await primeiroId('SELECT id FROM draft_revisions WHERE agent_id = $1 LIMIT 1'),
    },
    outrosDaBase: { item: faq.item.id, 'item lógico': faq.item.itemLogicoId, revisão: faq.revisao.id },
    webhook: String(webhook.caminho).split('/').pop()!,
  };
}

/** Chama uma rota da lista com os ids pedidos. `n` é o número de versão (e o `b` da comparação). */
function pedir(cookie: string, rota: string, empresa: string, alvo: Alvo): Promise<Resposta> {
  const [metodo, modelo] = rota.split(' ') as ['GET' | 'POST', string];
  const n = String(alvo.n ?? 2);
  const caminho = modelo.replace(':id', empresa).replace(':agentId', alvo.agente).replace(':baseId', alvo.base).replace(':n', n).replace(/\/compare$/, `/compare?a=1&b=${n}`);
  return chamar(a, cookie, metodo, caminho);
}
const resumo = (r: Resposta) => ({ status: r.status, codigo: r.corpo.codigo });

/** Quantidade e resumo do conteúdo de cada tabela do banco: igual antes e depois quer dizer que nada foi gravado. */
async function retrato(exceto: string[] = []): Promise<Record<string, string>> {
  const tabelas = (await a.dono.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => r.t);
  const saida: Record<string, string> = {};
  for (const t of tabelas.filter((x) => !exceto.includes(x))) {
    const r = await a.dono.query<{ n: number; h: string }>(`SELECT count(*)::int AS n, coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') AS h FROM "${t}" x`);
    saida[t] = `${r.rows[0]!.n} linhas, ${r.rows[0]!.h}`;
  }
  return saida;
}

/** Espera o `acesso.negado` (gravado fora do pedido) de todas as rotas pedidas e devolve rota -> motivo, só do autor pedido. */
async function negadosDe(autorId: string, pedidas: readonly string[]): Promise<Record<string, unknown>> {
  return vi.waitFor(
    async () => {
      const linhas = (await auditorias(a.dono, 'acesso.negado')).filter((l) => l.autor_id === autorId && pedidas.includes(l.entidade_id as string));
      expect(linhas).toHaveLength(pedidas.length);
      return Object.fromEntries(linhas.map((l) => [l.entidade_id, l.mudancas?.motivo]));
    },
    { timeout: 10_000, interval: 50 },
  );
}

it('as rotas são exatamente as da lista, para MASTER e UPP; das de leitura, a única que não é GET é a estimativa, que só calcula', () => {
  const daEntrega = rotas.filter((r) => /^\/tenants\/:id\/(agents|knowledge-bases|profiles|providers|skills)(\/|$)/.test(r.caminho) && !r.caminho.includes('/webhook'))
    // As escritas em base (entrega 3) têm a lista e os testes delas em `upp-escreve-bases.integracao.spec.ts`.
    .filter((r) => !(r.caminho.startsWith('/tenants/:id/knowledge-bases') && r.metodo !== 'GET' && !r.caminho.includes('/test/')));
  expect(daEntrega.map((r) => r.rotulo).sort()).toEqual([...ROTAS, ...ESCRITAS].sort());
  for (const r of daEntrega) expect({ publico: r.publico, somenteCliente: r.somenteCliente, papeis: r.papeis }, r.rotulo).toEqual({ publico: false, somenteCliente: false, papeis: ['MASTER', 'UPP'] });
});

describe.each(PESSOAS)('$papel', ({ pessoaId, papel }) => {
  let upp: string;
  beforeAll(() => {
    upp = cookieDaPessoa(a, pessoaId);
  });
  const ler = async (rota: (typeof ROTAS)[number], e: Empresa): Promise<Json> => {
    const r = await pedir(upp, rota, e.id, e);
    expect(r.status, `${rota}: ${JSON.stringify(r.corpo)}`).toBe(200);
    return r.corpo;
  };

  it('lê todas as rotas, das duas empresas, sem gravar nada, nem na auditoria', async () => {
    const antes = await retrato();
    for (const e of [A, B]) for (const rota of ROTAS) await ler(rota, e);
    // A estimativa aceita um rascunho não salvo, inclusive de campo que só a Upp vê: ele entra na conta e não é gravado.
    const texto = 'Texto que entra na conta do consumo e que não pode ser gravado em lugar nenhum.';
    const semSalvar = await chamar(a, upp, 'POST', `/tenants/${A.id}/agents/${A.agente}/token-estimate`, { rascunho: { 'ia.instrucoes': { ativas: true, texto } } });
    expect(semSalvar.status, JSON.stringify(semSalvar.corpo)).toBe(200);
    const doSalvo = await ler('POST /tenants/:id/agents/:agentId/token-estimate', A);
    expect((semSalvar.corpo as Json).porCampo['ia.instrucoes']).toBeGreaterThan(doSalvo.porCampo['ia.instrucoes']);
    expect(await retrato()).toEqual(antes);
  });

  it('onde a resposta não depende do papel, lê o mesmo que o gestor da empresa, com os mesmos filtros', async () => {
    for (const e of [A, B]) {
      const pares: Array<[daUpp: string, doGestor?: string]> = [
        ['/agents'],
        ['/agents?estado=ARQUIVADO'],
        ['/agents?estado=TODOS&porPagina=1&pagina=2'],
        ['/agents?busca=arquivado&estado=TODOS'],
        [`/agents/${e.agente}/versions`],
        [`/agents/${e.agente}/versions/compare?a=1&b=2`],
        [`/agents/${e.agente}/draft-revisions`],
        ['/knowledge-bases'],
        ['/knowledge-bases?arquivadas=true'],
        ['/knowledge-bases?busca=arquivada&arquivadas=true'],
        ['/knowledge-bases?tipo=DOCUMENTOS'],
        [`/knowledge-bases/${e.base}`],
        [`/knowledge-bases/${e.base}/revisions`],
        ['/providers/disponiveis'],
        ['/skills', '/tenant/skills'],
      ];
      for (const [daUpp, doGestor = daUpp] of pares) {
        const esperado = await chamar(a, e.gestor, 'GET', doGestor);
        expect(esperado.status, `gestor, ${doGestor}: ${JSON.stringify(esperado.corpo)}`).toBe(200);
        // Cada busca acha uma coisa só: sem ela viriam duas, e a igualdade abaixo pega um filtro esquecido.
        if (daUpp.includes('busca=')) expect((esperado.corpo.itens ?? esperado.corpo) as unknown, daUpp).toHaveLength(1);
        expect(await chamar(a, upp, 'GET', `/tenants/${e.id}${daUpp}`), daUpp).toEqual(esperado);
      }
    }
  });

  it('vê o conteúdo da base: a pergunta, a resposta e quem gravou a revisão', async () => {
    const base = await ler('GET /tenants/:id/knowledge-bases/:baseId', A);
    expect(base.itens).toEqual([expect.objectContaining({ id: A.outrosDaBase.item, tipo: 'FAQ', pergunta: 'Pergunta MARCA-A?', resposta: 'Resposta MARCA-A.' })]);
    const revisoes = await ler('GET /tenants/:id/knowledge-bases/:baseId/revisions', A);
    expect(revisoes.map((r: Json) => [r.id, r.autor])).toEqual([[A.outrosDaBase.revisão, { nome: 'Gestora MARCA-A' }]]);
  });

  it('no agente, vê o que é só da Upp (campos, prompt e consumo) e as permissões de quem escreve', async () => {
    const [agente, versao, consumo] = [
      await ler('GET /tenants/:id/agents/:agentId', A),
      await ler('GET /tenants/:id/agents/:agentId/versions/:n', A),
      await ler('POST /tenants/:id/agents/:agentId/token-estimate', A),
    ];
    const doGestor = async (metodo: 'GET' | 'POST', caminho: string): Promise<Json> => (await chamar(a, A.gestor, metodo, `/agents/${A.agente}${caminho}`)).corpo;
    expect(agente.config.ia.instrucoes).toEqual({ ativas: true, texto: 'Instruções extras' });
    expect((await doGestor('GET', '')).config.ia).not.toHaveProperty('instrucoes');
    expect(versao.promptCompilado).toBe('prompt de teste: Versão 2 MARCA-A');
    expect(await doGestor('GET', '/versions/2')).not.toHaveProperty('promptCompilado');
    expect(consumo.porCampo).toHaveProperty(['ia.instrucoes']);
    expect((await doGestor('POST', '/token-estimate')).porCampo).not.toHaveProperty(['ia.instrucoes']);
    expect(agente.permissoes).toEqual({ editar: true, publicar: true, arquivar: true, restaurar: false });
    expect(agente.conhecimento.vinculos).toEqual([expect.objectContaining({ baseId: A.base, baseNome: 'Base MARCA-A' })]);
    expect((await ler('GET /tenants/:id/agents/:agentId/validation', A)).podePublicar).toBe(false);
  });

  it('a revisão final é a mesma do gestor, e diz que a Upp pode corrigir os dados da empresa', async () => {
    const doGestor = (await chamar(a, A.gestor, 'GET', `/agents/${A.agente}/review`)).corpo as Json;
    const daUpp = await ler('GET /tenants/:id/agents/:agentId/review', A);
    expect(daUpp).toMatchObject({ rascunhoRevisao: doGestor.rascunhoRevisao, vigente: doGestor.vigente, estado: doGestor.estado, empresa: { situacao: doGestor.empresa.situacao, podeEditar: true } });
  });

  it('nenhuma resposta traz chave de provedor (inteira, cifrada ou o final) nem o endereço do webhook', async () => {
    const achados: string[] = [];
    for (const e of [A, B]) {
      for (const rota of ROTAS) {
        const texto = JSON.stringify(await ler(rota, e));
        achados.push(...segredos.filter((s) => texto.includes(s)).map((s) => `${rota}: ${s}`));
      }
    }
    expect(achados).toEqual([]);
    // P14: a equipe também vê a lista. A tela só precisa saber que a chave existe e de quem é.
    const provedores = (await ler('GET /tenants/:id/providers/disponiveis', A)).itens;
    expect(provedores.map((p: Json) => [p.nome, p.origem, p.temChave])).toEqual([['Provedor da Upp', 'UPP', true], ['Provedor MARCA-A', 'EMPRESA', true]]);
  });

  it('cenário 1: pela empresa A, nenhum id de B abre agente nem base (e o contrário), e nada é gravado', async () => {
    const antes = await retrato();
    const falhas: string[] = [];
    const conferir = async (rotulo: string, r: Promise<Resposta>, codigo: string) => {
      const x = resumo(await r);
      if (x.status !== 404 || x.codigo !== codigo) falhas.push(`${rotulo}: ${x.status} ${x.codigo ?? ''}, esperado 404 ${codigo}`);
    };
    for (const [por, de] of [[A, B], [B, A]] as const) {
      for (const rota of DO_AGENTE) {
        for (const [oque, id] of Object.entries({ agente: de.agente, ...de.outrosDoAgente })) {
          await conferir(`${rota}, ${oque} de ${de.marca} por ${por.marca}`, pedir(upp, rota, por.id, { ...por, agente: id }), 'AGENTE_NAO_ENCONTRADO');
        }
        await ler(rota, de); // o mesmo id, pela empresa certa, abre
      }
      for (const rota of DA_BASE) {
        for (const [oque, id] of Object.entries({ base: de.base, ...de.outrosDaBase })) {
          await conferir(`${rota}, ${oque} de ${de.marca} por ${por.marca}`, pedir(upp, rota, por.id, { ...por, base: id }), 'BASE_NAO_ENCONTRADA');
        }
        await ler(rota, de);
      }
    }
    expect(falhas, falhas.join('\n')).toEqual([]);
    // Número de versão que só B tem, no agente de A.
    for (const rota of DO_AGENTE.filter((r) => /\/versions\/(:n|compare)$/.test(r))) {
      expect(resumo(await pedir(upp, rota, B.id, { ...B, n: 3 })), rota).toEqual({ status: 200, codigo: undefined });
      expect(resumo(await pedir(upp, rota, A.id, { ...A, n: 3 })), rota).toEqual({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
    }
    expect(await retrato()).toEqual(antes);
  });

  it('cenário 2: agentes, bases, provedores, habilidades e catálogo são só os da empresa; o catálogo de A não traz modelo que só B tem', async () => {
    const nomes = async (e: Empresa) => {
      const da = async (caminho: string): Promise<Json> => {
        const r = await chamar(a, upp, 'GET', `/tenants/${e.id}${caminho}`);
        expect(r.status, `${caminho}: ${JSON.stringify(r.corpo)}`).toBe(200);
        return r.corpo;
      };
      const deCada = (itens: Json[], campo = 'nome') => itens.map((x) => x[campo]).sort();
      return {
        agentes: deCada((await da('/agents?estado=TODOS')).itens),
        bases: deCada(await da('/knowledge-bases?arquivadas=true')),
        provedores: deCada((await da('/providers/disponiveis')).itens),
        catalogo: deCada((await da('/profiles')).itens),
        habilidadesLigadas: deCada((await da('/skills')).itens.filter((h: Json) => h.efetiva), 'chave'),
      };
    };
    const esperado = (marca: string, habilidadesLigadas: string[]) => ({
      agentes: [`Agente ${marca}`, `Arquivado ${marca}`],
      bases: [`Base ${marca}`, `Base arquivada ${marca}`],
      provedores: [`Provedor ${marca}`, 'Provedor da Upp'],
      catalogo: [`Modelo ${marca}`, 'Modelo de todas as empresas'],
      habilidadesLigadas,
    });
    // `ler_atividade_agentes` e `ler_numeros_atendimento` são do catálogo de todas as empresas: vêm das migrações 0012 e 0021.
    expect(await nomes(A)).toEqual(esperado('MARCA-A', ['consultar_base', 'consultar_contato', 'ler_atividade_agentes', 'ler_numeros_atendimento']));
    expect(await nomes(B)).toEqual(esperado('MARCA-B', ['consultar_base', 'ler_atividade_agentes', 'ler_numeros_atendimento']));

    const achados: string[] = [];
    for (const [e, outra] of [[A, B], [B, A]] as const) {
      for (const rota of ROTAS) {
        const texto = JSON.stringify(await ler(rota, e));
        achados.push(...[outra.marca, outra.id, outra.agente, outra.base, ...Object.values(outra.outrosDaBase)].filter((x) => texto.includes(x)).map((x) => `${rota} de ${e.marca}: ${x}`));
      }
    }
    expect(achados, achados.join('\n')).toEqual([]);
  });

  it('o catálogo da empresa traz os mesmos modelos que o gestor dela recebe; a tela de Perfis (`GET /profiles`) tem todos e é só do administrador', async () => {
    // Só id e nome: os campos de cada modelo dependem do papel (a Upp também vê os que o cliente não vê).
    const itens = (r: Resposta) => (r.corpo.itens ?? []).map((p) => ({ id: p.id, nome: p.nome }));
    for (const e of [A, B]) expect(itens(await chamar(a, upp, 'GET', `/tenants/${e.id}/profiles`)), e.marca).toEqual(itens(await chamar(a, e.gestor, 'GET', '/profiles')));
    if (papel === 'UPP') {
      expect(resumo(await chamar(a, upp, 'GET', '/profiles'))).toEqual(NEGADO);
      return;
    }
    const todos = (await a.dono.query<{ nome: string }>('SELECT nome FROM agent_profiles ORDER BY nome')).rows.map((r) => r.nome);
    expect(todos).toHaveLength(5);
    expect(itens(await chamar(a, upp, 'GET', '/profiles')).map((p) => p.nome).sort()).toEqual(todos.sort());
  });

  it('cenário 7: empresa que não existe e a própria conta Upp dão 404 em todas as rotas', async () => {
    for (const empresa of [randomUUID(), a.upp]) {
      for (const rota of ROTAS) {
        const r = await pedir(upp, rota, empresa, A);
        expect({ ...resumo(r), mensagem: r.corpo.mensagem }, `${rota}, ${empresa === a.upp ? 'conta Upp' : 'inexistente'}`).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO', mensagem: 'Empresa não encontrada.' });
      }
    }
  });

  it('id malformado não chega ao banco: 400 na empresa, como nas rotas vizinhas; 404 no agente, na base e na versão, como nas do cliente', async () => {
    for (const rota of ROTAS) expect(resumo(await pedir(upp, rota, 'nao-e-uuid', A)), rota).toEqual({ status: 400, codigo: 'DADOS_INVALIDOS' });
    for (const rota of DO_AGENTE) expect(resumo(await pedir(upp, rota, A.id, { ...A, agente: 'nao-e-uuid' })), rota).toEqual({ status: 404, codigo: 'AGENTE_NAO_ENCONTRADO' });
    for (const rota of DA_BASE) expect(resumo(await pedir(upp, rota, A.id, { ...A, base: 'nao-e-uuid' })), rota).toEqual({ status: 404, codigo: 'NAO_ENCONTRADO' });
    expect(resumo(await chamar(a, upp, 'GET', `/tenants/${A.id}/agents/${A.agente}/versions/zero`))).toEqual({ status: 404, codigo: 'VERSAO_NAO_ENCONTRADA' });
  });
});

describe('cenário 4: conta Upp sem acesso', () => {
  it.each([
    ['sem assinatura', () => ({ cookie: cookieRestrito(a), autorId: a.upp })],
    ['de pessoa sem concessão', () => ({ cookie: cookieDaPessoa(a, 'pessoa-sem-concessao'), autorId: atorDaEntrada(a.upp, 'pessoa-sem-concessao') })],
  ])('%s: 403 em todas as rotas, com `acesso.negado` de cada uma na auditoria', async (_, quem) => {
    const { cookie, autorId } = quem();
    for (const rota of ROTAS) expect(resumo(await pedir(cookie, rota, A.id, A)), rota).toEqual(NEGADO);
    expect(await negadosDe(autorId, ROTAS)).toEqual(Object.fromEntries(ROTAS.map((r) => [r, 'upp_sem_acesso'])));
  });
});

describe('cenário 5: o cliente não entra nas rotas da Upp', () => {
  it.each(['gestor', 'leitor'] as const)('%s de A: 403 em todas as rotas, com a própria empresa e com a outra', async (quem) => {
    for (const e of [A, B]) for (const rota of ROTAS) expect(resumo(await pedir(A[quem], rota, e.id, e)), `${rota}, empresa ${e.marca}`).toEqual(NEGADO);
  });
});

describe('cenário 6: as rotas do cliente continuam fechadas para a Upp', () => {
  it.each(PESSOAS)('$papel: 403 em todas as `/agents...` e `/knowledge-bases...`, com o motivo na auditoria e nada gravado', async ({ pessoaId }) => {
    const antigas = rotas.filter((r) => /^\/(agents|knowledge-bases)(\/|$)/.test(r.caminho));
    expect(antigas.length).toBeGreaterThan(30);
    expect(antigas.filter((r) => !r.somenteCliente).map((r) => r.rotulo)).toEqual([]);
    const antes = await retrato(['audit_logs']);
    for (const r of antigas) {
      const caminho = r.caminho.replace('/agents/:id', `/agents/${A.agente}`).replace('/knowledge-bases/:id', `/knowledge-bases/${A.base}`).replace(':itemId', A.outrosDaBase.item!).replace(':n', '1');
      expect(resumo(await chamar(a, cookieDaPessoa(a, pessoaId), verbo(r.metodo), caminho)), r.rotulo).toEqual(NEGADO);
    }
    expect(await negadosDe(atorDaEntrada(a.upp, pessoaId), antigas.map((r) => r.rotulo))).toEqual(Object.fromEntries(antigas.map((r) => [r.rotulo, 'upp_em_rota_de_cliente'])));
    expect(await retrato(['audit_logs'])).toEqual(antes);
  });
});

describe('`EmpresasApi.contextoDaEmpresa`: a conferência única das rotas novas', () => {
  const contexto = (papel: 'UPP' | 'CLIENTE_GESTOR', tenantId: string) => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Pessoa Fictícia', tenantId, papel, requestId: 'teste-contexto' });

  it('fecha o contexto na empresa (o RLS passa a valer) e mantém a pessoa e o papel', async () => {
    const ctx = contexto('UPP', a.upp);
    expect(ctx.escopo).toBe('global');
    expect(await a.app.get<EmpresasApi>(EmpresasApi).contextoDaEmpresa(ctx, A.id)).toMatchObject({ tenantId: A.id, escopo: 'tenant', papel: 'UPP', usuarioId: ctx.usuarioId, usuarioNome: 'Pessoa Fictícia' });
  });

  it('recusa o cliente, até na própria empresa: segunda trava, para o caso de uma rota nova esquecer o `@Papeis`', async () => {
    for (const e of [A, B]) await expect(a.app.get<EmpresasApi>(EmpresasApi).contextoDaEmpresa(contexto('CLIENTE_GESTOR', A.id), e.id)).rejects.toMatchObject({ status: 403, codigo: 'ACESSO_NEGADO' });
  });
});

describe('campos novos dos agentes: horário da equipe, temas a evitar e resumo por etapa', () => {
  const FAIXAS = [{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '13:00', fim: '18:00' }, { dia: 2, inicio: '09:00', fim: '17:00' }];
  const FORA = 'Avise que a equipe volta no próximo dia útil.';
  let agente: string;

  beforeAll(async () => {
    await a.dono.query(
      `INSERT INTO skills (chave, nome, descricao, tipo, fase, implementada, habilitada, ordem, atualizado_em) VALUES ('transferir_para_equipe', 'Transferir para uma equipe', '', 'acao', 1, true, true, 9, now())`,
    );
    const perfil = { id: await inserirPerfil(a.dono, { nome: 'Modelo dos campos novos', tenantIds: [A.id] }), nome: 'Modelo dos campos novos' };
    await a.dono.query(
      `UPDATE agent_profiles SET permissoes = permissoes || '{"habilidades.ativas":"edicao","regras.temasEvitar":"edicao","regras.informacoesMencionar":"edicao"}'::jsonb WHERE id = $1`,
      [perfil.id],
    );
    const criado = await comoGestor(A.gestor, 'POST', '/agents', { perfilId: perfil.id, nome: 'Campos novos' });
    agente = criado.id;
    const ctx = ContextoAcesso.deUsuario({ usuarioId: A.id, usuarioNome: 'Gestora MARCA-A', tenantId: A.id, papel: 'CLIENTE_GESTOR', requestId: 'teste-campos-novos' });
    await gravarVersoes(a.app, ctx, agente, perfil, ['Antes dos campos novos']);
    await comoGestor(A.gestor, 'PATCH', `/agents/${agente}/draft`, {
      patch: {
        'habilidades.ativas': ['transferir_para_equipe'],
        'regras.temasEvitar': ['Negociação de dívida', 'Cancelamento'],
        'regras.informacoesMencionar': ['Frete grátis acima de R$ 200'],
        'horarios.faixas': FAIXAS,
        'horarios.mensagemFora': FORA,
      },
      revisaoBase: criado.revisaoRascunho,
    });
    await gravarVersoes(a.app, ctx, agente, perfil, ['Com os campos novos'], 2);
  });

  const campos = (etapas: Json[], lista: 'itens' | 'mudancas') => Object.fromEntries(etapas.flatMap((e: Json) => e[lista].map((i: Json) => [i.campo, { etapa: e.etapa, ...i }])));

  describe.each(PESSOAS)('$papel', ({ pessoaId }) => {
    const ler = async (caminho: string): Promise<Json> => {
      const r = await chamar(a, cookieDaPessoa(a, pessoaId), 'GET', `/tenants/${A.id}/agents/${agente}${caminho}`);
      expect(r.status, `${caminho}: ${JSON.stringify(r.corpo)}`).toBe(200);
      return r.corpo;
    };

    it('o agente e a versão trazem os valores que o gestor gravou', async () => {
      for (const { config } of [await ler(''), await ler('/versions/2')]) {
        expect(config.horarios).toEqual({ faixas: FAIXAS, mensagemFora: FORA });
        expect(config.regras).toMatchObject({ temasEvitar: ['Negociação de dívida', 'Cancelamento'], informacoesMencionar: ['Frete grátis acima de R$ 200'] });
      }
    });

    it('o resumo da versão diz cada campo na etapa dele, e todos como editáveis: a Upp altera até o que o cliente não vê', async () => {
      const { resumo: etapas } = await ler('/versions/2');
      const doResumo = campos(etapas, 'itens');
      expect(doResumo['horarios.faixas']).toMatchObject({
        etapa: 'horarios', rotulo: 'Horário da equipe',
        valor: { texto: '2 dias com atendimento', itens: expect.arrayContaining(['Segunda: 08:00 às 12:00 e 13:00 às 18:00', 'Terça: 09:00 às 17:00', 'Domingo: Sem atendimento']) },
      });
      expect(doResumo['horarios.mensagemFora']).toMatchObject({ etapa: 'horarios', valor: { texto: FORA } });
      expect(doResumo['regras.temasEvitar']).toMatchObject({ etapa: 'regras', rotulo: 'Temas a evitar', valor: { itens: ['Negociação de dívida', 'Cancelamento'] } });
      expect(doResumo['regras.informacoesMencionar']).toMatchObject({ etapa: 'regras', valor: { itens: ['Frete grátis acima de R$ 200'] } });
      expect(Object.values(doResumo).filter((i: Json) => !i.editavel).map((i: Json) => i.campo)).toEqual([]);
      // O campo que só a Upp vê também está no resumo dela, e não no do gestor, que continua podendo editar o que é dele.
      const doGestor = campos((await chamar(a, A.gestor, 'GET', `/agents/${agente}/versions/2`)).corpo.resumo as Json[], 'itens');
      expect(doResumo).toHaveProperty(['ia.instrucoes']);
      expect(doGestor).not.toHaveProperty(['ia.instrucoes']);
      expect(doGestor['horarios.faixas'].editavel).toBe(true);
    });

    it('a comparação mostra os campos novos por etapa', async () => {
      const mudancas = campos((await ler('/versions/compare?a=1&b=2')).etapas, 'mudancas');
      expect(mudancas['horarios.faixas']).toMatchObject({ etapa: 'horarios', tipo: 'adicionado', para: FAIXAS });
      expect(mudancas['regras.temasEvitar']).toMatchObject({ etapa: 'regras', tipo: 'adicionado', para: ['Negociação de dívida', 'Cancelamento'] });
      expect(mudancas).toHaveProperty(['horarios.mensagemFora']);
      expect(mudancas).toHaveProperty(['regras.informacoesMencionar']);
    });

    it('a validação e a estimativa contam os campos novos', async () => {
      const pendencias = (await ler('/validation')).etapas.flatMap((e: Json) => e.pendencias.map((p: Json) => p.codigo));
      expect(pendencias).not.toContain('HORARIO_NAO_DEFINIDO');
      const deA = await chamar(a, cookieDaPessoa(a, pessoaId), 'GET', `/tenants/${A.id}/agents/${A.agente}/validation`);
      expect(JSON.stringify(deA.corpo)).toContain('HORARIO_NAO_DEFINIDO');
      const estimar = async (rascunho: Json) => ((await chamar(a, cookieDaPessoa(a, pessoaId), 'POST', `/tenants/${A.id}/agents/${agente}/token-estimate`, { rascunho })).corpo as Json).porCampo;
      const [com, sem] = [await estimar({}), await estimar({ 'regras.temasEvitar': [], 'horarios.faixas': [] })];
      expect(com['regras.temasEvitar']).toBeGreaterThan(sem['regras.temasEvitar'] ?? 0);
    });
  });
});
