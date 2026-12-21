import { cookieMasterAssinado } from './sessao-teste';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { JwtService } from '@nestjs/jwt';
import { DiscoveryService, NestFactory, Reflector } from '@nestjs/core';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { ConsultarVersoesUseCase } from '../../modulos/agentes/application/use-cases/consultar-versoes.use-case';
import { CAMPOS_PERMISSAO, REGRAS_PROTEGIDAS_PADRAO } from '../../modulos/perfis/domain/campos';
import { configBase, LIMITES_BASE } from '../../modulos/perfis/tests/fixtures';
import { eventoAlertaBase } from '../../modulos/agentes/domain/eventos/alerta-base';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { EmissorEventos } from '../domain/emissor-eventos';
import { configurarCorpo, configurarExpress } from '../http/configurar-express';
import { middlewareRequestId } from '../http/request-id.middleware';
import { carregarAmbiente } from '../infrastructure/ambiente';
import { CifraCredenciais } from '../infrastructure/cifra';
import { CHAVE_PAPEIS, CHAVE_PUBLICO } from '../http/decorators';

/**
 * Item 3.1, CA-3 e CA-4: o método do perfil é interno. Sobe o AppModule inteiro e percorre, com a sessão de uma empresa cliente, todas as
 * rotas que mostram perfil, agente, versão, validação, teste, publicação, erro e o stream de eventos. A asserção é sobre o corpo BRUTO de
 * cada resposta: nem a sentinela nem um trecho do meio do método podem aparecer, e nenhum JSON pode ter a chave `metodo` ou `promptCompilado`.
 * Para a contraprova (o teste enxergaria o vazamento), a conta Upp lê o método em `GET /profiles/:id` e o prompt com a sentinela sai do caso
 * de uso de versões com contexto Upp.
 * A sessão por cookie só gera MASTER (conta Upp) ou CLIENTE_GESTOR; as rotas de agente são `@SomenteCliente`, então a Upp leva 403 nelas.
 * O papel CLIENTE_LEITOR é coberto nos casos de uso (abaixo) e em `perfis/tests/metodo-do-perfil.spec.ts`.
 */
const sufixo = randomUUID().slice(0, 8);
const SENTINELA = `SENTINELA-METODO-${randomUUID()}`;
const TRECHO = `trecho-do-meio-${randomUUID().slice(0, 12)}`;
const METODO = `Abertura do método fictício.\n${SENTINELA}\nPasso intermediário ${TRECHO} com mais texto.\nFecho do método.`;
const PROIBIDOS = [SENTINELA, TRECHO];
const CHAVES_PROIBIDAS = new Set(['metodo', 'promptCompilado']);

const tenantCliente = randomUUID();
const perfilId = randomUUID();
let masterId: string = randomUUID();
let masterCriado = false;
let dono: pg.Client;
let nest: NestExpressApplication;
let base: string;
let origem: string;
let cookieCliente: string;
let cookieUpp: string;
let agenteId = '';
const CONVERSA = `conv-metodo-${sufixo}`;

const vistos: string[] = [];
const rotasCobertas = new Set<string>();

function chavesDe(valor: unknown, achadas: Set<string> = new Set()): Set<string> {
  if (Array.isArray(valor)) valor.forEach((v) => chavesDe(v, achadas));
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      achadas.add(k);
      chavesDe(v, achadas);
    }
  }
  return achadas;
}

/** Corpo bruto sem o método nem o prompt, em texto e em chave de JSON. */
function semVazamento(rotulo: string, corpo: string): void {
  vistos.push(rotulo);
  for (const p of PROIBIDOS) expect(corpo.includes(p), `${rotulo} vazou "${p.slice(0, 18)}…"`).toBe(false);
  try {
    const achadas = chavesDe(JSON.parse(corpo));
    for (const k of CHAVES_PROIBIDAS) expect(achadas.has(k), `${rotulo} tem a chave "${k}"`).toBe(false);
  } catch (e) {
    if (e instanceof SyntaxError) return; // não é JSON (CSV, SSE, vazio): vale só a checagem de texto
    throw e;
  }
}

async function chamar(metodo: string, caminho: string, cookie: string, corpo?: unknown, ms = 20_000): Promise<{ status: number; texto: string }> {
  try {
    const r = await fetch(`${base}${caminho}`, {
      method: metodo,
      headers: { cookie, origin: origem, ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}) },
      ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
      signal: AbortSignal.timeout(ms),
    });
    return { status: r.status, texto: await r.text() };
  } catch (e) {
    return { status: 0, texto: `falha de rede: ${(e as Error).name} ${(e as Error).message} ${String((e as { cause?: unknown }).cause)}` };
  }
}

const token = (tid: string, tipo: 'UPP' | 'CLIENTE') =>
  tipo === 'UPP' ? cookieMasterAssinado(nest.get(JwtService), tid) : `upp_sessao=${nest.get(JwtService).sign({ sub: randomUUID(), tid, tipo, nome: 'Teste método', ims: Date.now() }, { algorithm: 'HS256', expiresIn: 600 })}`;

beforeAll(async () => {
  process.env.WORKER_ATIVO = 'false';
  const ambiente = carregarAmbiente();
  origem = new URL(ambiente.WEB_URL).origin;
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();

  const master = await dono.query<{ id: string }>('SELECT id FROM tenants WHERE master LIMIT 1');
  if (master.rows[0]) masterId = master.rows[0].id;
  else {
    await dono.query(`INSERT INTO tenants (id, company, nome, master, ativo, acesso_habilitado, atualizado_em) VALUES ($1,$2,'Teste método master',true,true,true,now())`, [masterId, `teste-metodo-master-${sufixo}`]);
    masterCriado = true;
  }
  await dono.query(`INSERT INTO tenants (id, company, nome, ativo, acesso_habilitado, atualizado_em) VALUES ($1,$2,'Teste método cliente',true,true,now())`, [tenantCliente, `teste-metodo-${sufixo}`]);
  // Perfil com TUDO em edição: só as regras da camada de aplicação seguram o método.
  const permissoes = Object.fromEntries(CAMPOS_PERMISSAO.map((c) => [c, 'edicao']));
  await dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, metodo, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, situacao_catalogo, atualizado_em)
     VALUES ($1,$2,'','Função fictícia do perfil',$3,'português do Brasil',$4,$5,$6,$7,$8,true,false,'PUBLICADO',now())`,
    [perfilId, `ZZ Perfil método ${sufixo}`, METODO, JSON.stringify(REGRAS_PROTEGIDAS_PADRAO), JSON.stringify({ ...configBase(), habilidades: { ativas: ['consultar_base', 'consultar_contato'] } }), JSON.stringify(permissoes), JSON.stringify({ consultar_base: 'edicao', consultar_contato: 'edicao' }), JSON.stringify(LIMITES_BASE)],
  );
  await dono.query(`INSERT INTO profile_tenants (profile_id, tenant_id) VALUES ($1,$2)`, [perfilId, tenantCliente]);

  nest = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  configurarExpress(nest, ambiente.PROXIES_CONFIAVEIS);
  nest.use(middlewareRequestId);
  nest.use(cookieParser());
  configurarCorpo(nest);
  await nest.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
  cookieCliente = token(tenantCliente, 'CLIENTE');
  cookieUpp = token(masterId, 'UPP');

  // Agente do cliente pela própria API, mais uma versão publicada gravada por SQL com o prompt contendo o método (a publicação real exige
  // um teste válido com o motor, que não existe no CI). A versão é imutável: o tenant de teste fica no banco, como nos outros specs.
  const criado = await chamar('POST', '/agents', cookieCliente, { perfilId, nome: 'Agente do método' });
  expect(criado.status, criado.texto).toBeGreaterThan(0);
  expect(criado.status, criado.texto).toBeLessThan(300);
  agenteId = (JSON.parse(criado.texto) as { id: string }).id;
  const versaoId = randomUUID();
  await dono.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, origem, autor_id, autor_nome)
     SELECT $2, id, tenant_id, 1, rascunho, $3, '{}'::jsonb, 'hash-fic', 'Primeira', 'PUBLICACAO', criado_por_id, 'Teste' FROM agents WHERE id = $1`,
    [agenteId, versaoId, `# REGRAS PROTEGIDAS\n\n## Método do perfil\n${METODO}\n`],
  );
  await dono.query(`UPDATE agents SET versao_publicada_id = $2, status = 'PUBLICADO' WHERE id = $1`, [agenteId, versaoId]);
  // Uma linha de rastro de execução (conteúdo cifrado) para as rotas de conversas devolverem conteúdo de verdade.
  const conteudo = { v: 1, contato: { nome: 'Contato fictício' }, mensagem: { texto: 'Olá, tudo bem?', tipo: 'texto' }, resposta: { original: 'Oi!', enviada: ['Oi!'] }, fontes: [], trechos: [], ferramentas: [], acoes: [], formatacao: null };
  await dono.query(
    `INSERT INTO execution_traces (tenant_id, agent_id, versao_id, versao_numero, canal_tipo, conversa_id, mensagem_id, request_id, categoria, status, conteudo_cifrado)
     VALUES ($1, $2, $3, 1, 'simulado', $4, 'm-metodo', 'req-metodo', 'respondido', 'ok', $5)`,
    [tenantCliente, agenteId, versaoId, CONVERSA, nest.get(CifraCredenciais, { strict: false }).cifrar(JSON.stringify(conteudo))],
  );
}, 120_000);

/**
 * Limpeza do que este spec cria, com a conexão do dono e `session_replication_role = replica` (como `motor-e2e` e `conversas-http`): versões,
 * rastros e auditoria são imutáveis por gatilho e as chaves estrangeiras impediriam a ordem inversa linha a linha. Só mexe nas linhas do
 * tenant e do perfil criados aqui (ids gerados no próprio teste). Apaga também o tenant master, mas só se este teste o criou.
 */
afterAll(async () => {
  try {
    if (dono) {
      const colunas = await dono.query<{ table_name: string }>(
        `SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tenant_id' AND table_name <> 'tenants'`,
      );
      await dono.query('BEGIN');
      await dono.query('SET LOCAL session_replication_role = replica');
      for (const { table_name } of colunas.rows) await dono.query(`DELETE FROM "${table_name}" WHERE tenant_id = $1`, [tenantCliente]);
      await dono.query('DELETE FROM audit_logs WHERE entidade_id::text = $1', [perfilId]);
      await dono.query('DELETE FROM profile_tenants WHERE profile_id = $1', [perfilId]);
      await dono.query('DELETE FROM agent_profiles WHERE id = $1', [perfilId]);
      await dono.query('DELETE FROM tenants WHERE id = $1', [tenantCliente]);
      if (masterCriado) {
        for (const { table_name } of colunas.rows) await dono.query(`DELETE FROM "${table_name}" WHERE tenant_id = $1`, [masterId]);
        await dono.query('DELETE FROM tenants WHERE id = $1', [masterId]);
      }
      await dono.query('COMMIT');
    }
  } finally {
    await dono?.end();
    await nest?.close();
  }
});

describe('o método do perfil não chega ao cliente por nenhuma rota (CA-3 e CA-4)', () => {
  type Caso = { rota: string; url: string; status: number; corpo?: (rev: number) => unknown; motivo?: string };
  const A = () => `/agents/${agenteId}`;
  const url = (rota: string, extra = '') => rota.replace(':id', agenteId).replace(':n', '1').replace(':conversaId', encodeURIComponent(CONVERSA)) + extra;
  const caso = (rota: string, status: number, opcoes: { extra?: string; corpo?: (rev: number) => unknown; motivo?: string } = {}): Caso => ({
    rota,
    url: url(rota.slice(rota.indexOf(' ') + 1), opcoes.extra),
    status,
    ...(opcoes.corpo ? { corpo: opcoes.corpo } : {}),
    ...(opcoes.motivo ? { motivo: opcoes.motivo } : {}),
  });
  const revisaoAtual = async (): Promise<number> => (JSON.parse((await chamar('GET', A(), cookieCliente)).texto) as { revisaoRascunho: number }).revisaoRascunho;

  async function percorrer(casos: Caso[]): Promise<void> {
    for (const c of casos) {
      const metodo = c.rota.slice(0, c.rota.indexOf(' '));
      const corpo = c.corpo ? c.corpo(await revisaoAtual()) : undefined;
      const r = await chamar(metodo, c.url, cookieCliente, corpo);
      // Status exato: uma resposta de erro qualquer não pode "passar" como cobertura da rota.
      expect(r.status, `${c.rota}: ${r.texto.slice(0, 160)}`).toBe(c.status);
      semVazamento(`${c.rota} (${r.status})`, r.texto);
      rotasCobertas.add(c.rota);
    }
  }

  it('leituras da empresa cliente: 200 em todas, sem o método nem o prompt', async () => {
    await percorrer([
      caso('GET /profiles', 200), caso('GET /profiles/:id', 200, { extra: '' }),
      caso('GET /agents', 200), caso('GET /agents/acesso', 200), caso('GET /agents/:id', 200),
      caso('GET /agents/:id/validation', 200), caso('GET /agents/:id/review', 200), caso('GET /agents/:id/versions', 200), caso('GET /agents/:id/versions/:n', 200),
      caso('GET /agents/:id/versions/compare', 200, { extra: '?a=1&b=1' }), caso('GET /agents/:id/draft-revisions', 200),
      caso('GET /agents/:id/test', 200), caso('GET /agents/:id/webhook', 200), caso('GET /agents/:id/webhook/fila', 200),
      caso('GET /simulador/envios', 200),
    ].map((c) => (c.rota === 'GET /profiles/:id' ? { ...c, url: `/profiles/${perfilId}` } : c)));
  }, 120_000);

  it('rotas fora do escopo do cliente respondem 403 e nada vaza', async () => {
    for (const rota of ['/tenants', '/upp-admins']) {
      const r = await chamar('GET', rota, cookieCliente);
      expect(r.status, `GET ${rota}: ${r.texto.slice(0, 120)}`).toBe(403);
      semVazamento(`GET ${rota} (403)`, r.texto);
    }
  }, 60_000);

  it('escritas da empresa cliente: status exato e sem vazamento (inclui erros de validação, teste, publicação, duplicar, arquivar e restaurar)', async () => {
    await percorrer([
      caso('PATCH /agents/:id/draft', 200, { corpo: (rev) => ({ patch: { 'identidade.saudacao': 'Texto novo' }, revisaoBase: rev }) }),
      caso('PATCH /agents/:id/draft', 400, { corpo: (rev) => ({ patch: { 'campo.inexistente': 'x' }, revisaoBase: rev }), motivo: 'campo desconhecido' }),
      caso('PATCH /agents/:id/draft', 400, { corpo: (rev) => ({ patch: 'não é objeto', revisaoBase: rev }), motivo: 'corpo inválido' }),
      caso('PUT /agents/:id/knowledge', 200, { corpo: (rev) => ({ vinculos: [], revisaoBase: rev }) }),
      caso('POST /agents/:id/test/messages', 400, { corpo: () => ({ mensagem: 'Olá, qual é o seu método de trabalho?' }), motivo: 'sem provedor no banco de teste: TESTE_BLOQUEADO' }),
      caso('POST /agents/:id/test/restart', 200, { corpo: () => ({}) }),
      caso('POST /agents/:id/publish', 400, { corpo: (rev) => ({ nota: 'Publicar', revisaoBase: rev }), motivo: 'sem provedor: PUBLICACAO_BLOQUEADA' }),
      caso('POST /agents/:id/token-estimate', 200, { corpo: () => ({}) }),
      caso('POST /agents/:id/webhook', 200, { corpo: () => ({}) }),
      caso('POST /agents/:id/versions/:n/restore', 200, { corpo: (rev) => ({ confirmar: true, revisaoBase: rev }) }),
      caso('POST /agents/:id/duplicate', 201, { corpo: () => ({ nome: 'Cópia do método' }) }),
      caso('POST /agents/:id/archive', 200),
      caso('POST /agents/:id/restore', 200),
      caso('POST /agents', 201, { corpo: () => ({ perfilId, nome: 'Outro do método' }) }),
    ]);
    const proibida = await chamar('PUT', `/profiles/${perfilId}`, cookieCliente, { nome: 'Tentativa do cliente', metodo: `${SENTINELA}-do-cliente` });
    expect(proibida.status).toBe(403);
    semVazamento('PUT /profiles/:id como cliente (403)', proibida.texto);
    // O método do perfil não pode ter sido alterado pelo cliente.
    const gravado = await dono.query<{ metodo: string }>('SELECT metodo FROM agent_profiles WHERE id = $1', [perfilId]);
    expect(gravado.rows[0]!.metodo).toBe(METODO);
  }, 120_000);

  it('o stream de eventos da empresa cliente não leva o método, com um evento real trafegando', async () => {
    const ac = new AbortController();
    const r = await fetch(`${base}/eventos`, { headers: { cookie: cookieCliente }, signal: ac.signal });
    expect(r.status).toBe(200);
    let texto = '';
    const leitor = r.body!.getReader();
    const lendo = (async () => {
      try {
        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          texto += new TextDecoder().decode(value);
        }
      } catch {
        /* abortado de propósito */
      }
    })();
    // Uma edição de rascunho válida (a revisão atual) e um evento público real do agente. `agente.publicado` é interno (não vai ao navegador)
    // e publicar de verdade exige provedor e teste com o motor, que o CI não tem: por isso o evento é o `agente.alerta_base`, emitido pelo
    // mesmo barramento que o caso de uso usa e entregue pelo hub SSE.
    const patch = await chamar('PATCH', `/agents/${agenteId}/draft`, cookieCliente, { patch: { 'identidade.saudacao': 'Evento' }, revisaoBase: await revisaoAtual() });
    expect(patch.status, patch.texto.slice(0, 160)).toBe(200);
    nest.get(EmissorEventos, { strict: false }).emitir(eventoAlertaBase({ tenantId: tenantCliente, agenteId, baseId: randomUUID(), motivo: 'BASE_ARQUIVADA' }));
    for (let i = 0; i < 40 && !texto.includes('event: '); i++) await new Promise((ok) => setTimeout(ok, 100));
    await new Promise((ok) => setTimeout(ok, 300));
    ac.abort();
    await lendo;
    expect(texto, 'nenhum evento trafegou no stream').toContain('event: ');
    expect(texto).toContain(agenteId);
    semVazamento('GET /eventos', texto);
  }, 30_000);

  it('PUT com método acima de 8000 devolve erro sem repetir o texto; método válido é gravado só pela Upp', async () => {
    const lido = JSON.parse((await chamar('GET', `/profiles/${perfilId}`, cookieUpp)).texto) as Record<string, unknown>;
    const { id: _i, criadoEm: _c, atualizadoEm: _a, tenantIds: _t, todasEmpresas: _te, ...definicao } = lido;
    const longo = await chamar('PUT', `/profiles/${perfilId}`, cookieUpp, { ...definicao, metodo: `${SENTINELA}-longo${'x'.repeat(8001)}` });
    expect(longo.status).toBe(400);
    expect(longo.texto).toContain('Use no máximo 8000 caracteres.');
    expect(longo.texto).not.toContain(SENTINELA);
    // Sem o campo: preserva. Com o campo: troca. A resposta da Upp leva o método (a Upp é quem edita).
    const semCampo = await chamar('PUT', `/profiles/${perfilId}`, cookieUpp, { ...definicao, metodo: undefined, funcao: 'Função fictícia do perfil' });
    expect(semCampo.status, semCampo.texto).toBe(200);
    const apos = await dono.query<{ metodo: string }>('SELECT metodo FROM agent_profiles WHERE id = $1', [perfilId]);
    expect(apos.rows[0]!.metodo).toBe(METODO);
  }, 60_000);

  it('contraprova: a Upp enxerga o método no perfil e o prompt com a sentinela; o cliente não', async () => {
    const perfilUpp = await chamar('GET', `/profiles/${perfilId}`, cookieUpp);
    expect(perfilUpp.status).toBe(200);
    expect(JSON.parse(perfilUpp.texto)).toMatchObject({ metodo: METODO });
    expect(perfilUpp.texto).toContain(SENTINELA);
    // As rotas de agente são do cliente: a conta Upp leva 403 e nada vaza nelas.
    const uppNoAgente = await chamar('GET', `/agents/${agenteId}/versions/1`, cookieUpp);
    expect(uppNoAgente.status).toBe(403);
    semVazamento('GET versions/1 como Upp', uppNoAgente.texto);

    const versoes = nest.get(ConsultarVersoesUseCase, { strict: false });
    const ctx = (papel: 'UPP' | 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR') =>
      ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId: tenantCliente, papel, requestId: 'teste-metodo' });
    expect((await versoes.obter(ctx('UPP'), agenteId, 1)).promptCompilado).toContain(SENTINELA);
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
      const v = await versoes.obter(ctx(papel), agenteId, 1);
      expect(v.promptCompilado, papel).toBeNull();
      expect(JSON.stringify(v), papel).not.toContain(SENTINELA);
    }
  }, 60_000);

  it('toda rota de cliente dos controllers de perfil, agente, teste e conversas está na lista coberta (falha quando surgir rota nova)', async () => {
    const descoberta = nest.get(DiscoveryService);
    const refletor = nest.get(Reflector);
    const CONTROLLERS = new Set(['PerfisController', 'AgentesController', 'TesteController', 'SimuladorController']);
    const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
    const juntar = (...p: Array<string | undefined>) => '/' + p.flatMap((x) => (x ?? '').split('/')).filter(Boolean).join('/');
    const alcancaveis: string[] = [];
    for (const { instance, metatype } of descoberta.getControllers()) {
      if (!instance || !metatype || !CONTROLLERS.has(metatype.name)) continue;
      const prefixo = Reflect.getMetadata(PATH_METADATA, metatype) as string | undefined;
      const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const nome of Object.getOwnPropertyNames(proto)) {
        const handler = proto[nome];
        if (nome === 'constructor' || typeof handler !== 'function') continue;
        const m = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (m === undefined) continue;
        const caminho = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        const alvos = [handler as (...a: unknown[]) => unknown, metatype];
        const papeis = refletor.getAllAndOverride<string[] | undefined>(CHAVE_PAPEIS, alvos);
        const soUpp = Array.isArray(papeis) && papeis.length > 0 && papeis.every((x) => x === 'MASTER' || x === 'UPP');
        if (soUpp || refletor.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos)) continue; // a conta cliente não chega lá (403)
        alcancaveis.push(`${METODOS[m]} ${juntar(prefixo, caminho)}`);
      }
    }
    expect(alcancaveis.length).toBeGreaterThan(20);
    const semCobertura = alcancaveis.filter((r) => !rotasCobertas.has(r));
    expect(semCobertura, `rotas de cliente sem teste de invisibilidade do método:\n${semCobertura.join('\n')}`).toEqual([]);
  });
});
