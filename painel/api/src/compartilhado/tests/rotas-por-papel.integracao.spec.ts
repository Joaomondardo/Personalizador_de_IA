import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AppDescartavel, cookieDaPessoa, cookieDeCliente, cookieRestrito, subirApp } from '../../modulos/acesso/tests/app-descartavel';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SESSAO_BASICA, CHAVE_SOMENTE_CLIENTE } from '../http/decorators';
import { RegistroValidadorSessao, type DadosSessao, type ResolucaoSessao } from '../http/sessao.service';

/**
 * ADR sessao-administrativa-e-papel-master, A8 (obrigatório) e I14: a MESMA lista de rotas do `DiscoveryService` é chamada por HTTP real com
 * cookie de CLIENTE (gestor e leitor), para provar que o cliente não mudou, e com o cookie restrito e o de MASTER. Banco DESCARTÁVEL: a recusa
 * de cada rota grava `acesso.negado` em `audit_logs`, e isso não pode poluir o banco de desenvolvimento.
 *
 * O validador real nunca devolve `CLIENTE_LEITOR` (não há papel de leitor por conta hoje). Para exercitar o guard com esse papel, o spec
 * envolve o validador REAL: a conta cliente cujo cookie traz o nome-marcador vira leitor; todo o resto segue o validador de verdade.
 */
interface Rota {
  rotulo: string;
  metodo: string;
  caminho: string;
  publico: boolean;
  sessaoBasica: boolean;
  somenteCliente: boolean;
  papeis: string[] | undefined;
}

const NOME_LEITOR = 'marcador-leitor-de-teste';
const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
const juntar = (...partes: Array<string | undefined>) => '/' + partes.flatMap((p) => (p ?? '').split('/')).filter(Boolean).join('/');

let a: AppDescartavel;
let rotas: Rota[];
let cookieLeitor: string;
let cookieGestor: string;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: 'pessoa-p', rotulo: 'Paula Admin' }], quantidadeDeClientes: 1 });
  const reg = a.app.get(RegistroValidadorSessao) as unknown as { resolvedor: (d: DadosSessao) => Promise<ResolucaoSessao | null> };
  const real = reg.resolvedor.bind(reg);
  reg.resolvedor = async (d) => {
    const r = await real(d);
    return r && d.tipo === 'CLIENTE' && d.nome === NOME_LEITOR ? { ...r, papel: 'CLIENTE_LEITOR' } : r;
  };
  const descoberta = a.app.get(DiscoveryService);
  const refletor = a.app.get(Reflector);
  rotas = [];
  for (const { instance, metatype } of descoberta.getControllers()) {
    if (!instance || !metatype) continue;
    const prefixoBruto = Reflect.getMetadata(PATH_METADATA, metatype) as string | string[] | undefined;
    const prefixo = Array.isArray(prefixoBruto) ? prefixoBruto[0] : prefixoBruto;
    const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
    for (const nome of Object.getOwnPropertyNames(proto)) {
      const handler = proto[nome];
      if (nome === 'constructor' || typeof handler !== 'function') continue;
      const metodo = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
      if (metodo === undefined) continue;
      const caminhoBruto = Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined;
      const caminho = juntar(prefixo, Array.isArray(caminhoBruto) ? caminhoBruto[0] : caminhoBruto);
      const alvos = [handler as (...x: unknown[]) => unknown, metatype];
      rotas.push({
        rotulo: `${METODOS[metodo] ?? metodo} ${caminho}`,
        metodo: METODOS[metodo] ?? 'GET',
        caminho,
        publico: refletor.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvos) === true,
        sessaoBasica: refletor.getAllAndOverride<boolean>(CHAVE_SESSAO_BASICA, alvos) === true,
        somenteCliente: refletor.getAllAndOverride<boolean>(CHAVE_SOMENTE_CLIENTE, alvos) === true,
        papeis: refletor.getAllAndOverride<string[] | undefined>(CHAVE_PAPEIS, alvos),
      });
    }
  }
  cookieGestor = cookieDeCliente(a, a.clientes[0] as string);
  cookieLeitor = cookieDeCliente(a, a.clientes[0] as string, NOME_LEITOR);
}, 240_000);
afterAll(async () => {
  await a?.encerrar();
}, 90_000);

/** Chama a rota (corpo `{}`, parâmetros trocados por uuid aleatório). SSE: aborta depois dos cabeçalhos. */
async function chamarRota(r: Rota, cookie: string): Promise<{ status: number; codigo?: string }> {
  const url = `${a.base}${r.caminho.replace(/:[A-Za-z]+/g, () => randomUUID())}`;
  const mutacao = r.metodo !== 'GET';
  const ctrl = new AbortController();
  const corte = setTimeout(() => ctrl.abort(), 4_000);
  try {
    const resposta = await fetch(url, {
      method: r.metodo,
      signal: ctrl.signal,
      headers: { cookie, 'x-forwarded-for': `203.0.113.${1 + Math.floor(Math.random() * 250)}`, ...(mutacao ? { origin: a.origem, 'content-type': 'application/json' } : {}) },
      ...(mutacao ? { body: '{}' } : {}),
    });
    if (String(resposta.headers.get('content-type')).includes('text/event-stream')) {
      ctrl.abort();
      return { status: resposta.status };
    }
    const corpo = (await resposta.json().catch(() => ({}))) as { codigo?: string };
    return { status: resposta.status, codigo: corpo.codigo };
  } catch {
    return { status: 200 }; // SSE aberta que o corte abortou: o guard deixou passar
  } finally {
    clearTimeout(corte);
  }
}

describe('A8: o mesmo laço de rotas com cookie de CLIENTE (nada mudou para o cliente)', () => {
  const alvosDoCliente = (papel: 'CLIENTE_GESTOR' | 'CLIENTE_LEITOR') =>
    rotas.filter((r) => !r.publico && !r.caminho.startsWith('/internal/')).map((r) => ({ r, permitida: !r.papeis?.length || r.papeis.includes(papel) }));

  for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const) {
    it(`${papel}: rota fechada à Upp (@Papeis sem o papel) dá 403 ACESSO_NEGADO; as demais nunca dão 401 nem SESSAO_INDISPONIVEL e GET /auth/sessao mostra o papel`, async () => {
      const cookie = papel === 'CLIENTE_GESTOR' ? cookieGestor : cookieLeitor;
      const alvos = alvosDoCliente(papel);
      expect(alvos.length).toBeGreaterThan(60);
      expect(alvos.some((x) => !x.permitida)).toBe(true);
      expect(alvos.some((x) => x.permitida)).toBe(true);
      const falhas: string[] = [];
      for (const { r, permitida } of alvos) {
        const x = await chamarRota(r, cookie);
        if (!permitida && (x.status !== 403 || x.codigo !== 'ACESSO_NEGADO')) falhas.push(`${r.rotulo} deveria ser 403 ACESSO_NEGADO e deu ${x.status} ${x.codigo ?? ''}`);
        if (permitida && (x.status === 401 || x.codigo === 'SESSAO_INDISPONIVEL')) falhas.push(`${r.rotulo} (liberada ao ${papel}) deu ${x.status}`);
      }
      expect(falhas, falhas.join('\n')).toEqual([]);
    }, 180_000);
  }

  it('rotas @SomenteCliente e rotas da Upp: o cliente passa pelas primeiras e é barrado pelas segundas, em qualquer papel de cliente', async () => {
    const somente = rotas.find((r) => r.somenteCliente && r.metodo === 'GET' && !r.caminho.includes(':'));
    const upp = rotas.find((r) => r.rotulo === 'GET /upp-admins');
    expect(somente, 'precisa existir uma rota GET @SomenteCliente sem parâmetros').toBeDefined();
    expect(upp).toBeDefined();
    for (const c of [cookieGestor, cookieLeitor]) {
      expect((await chamarRota(somente as Rota, c)).status).toBeLessThan(500);
      expect([401, 403, 503]).not.toContain((await chamarRota(somente as Rota, c)).status);
      expect(await chamarRota(upp as Rota, c)).toMatchObject({ status: 403, codigo: 'ACESSO_NEGADO' });
    }
  });
});

describe('A8: o laço com o cookie restrito (sem assinatura) e a regressão do MASTER, no banco descartável', () => {
  it('cookie restrito: 403 ACESSO_NEGADO em tudo que não é @Publico nem GET /auth/sessao', async () => {
    const c = cookieRestrito(a);
    const falhas: string[] = [];
    for (const r of rotas.filter((x) => !x.publico && !x.caminho.startsWith('/internal/'))) {
      const x = await chamarRota(r, c);
      if (r.sessaoBasica) {
        if (x.status !== 200) falhas.push(`${r.rotulo} deveria aceitar a sessão restrita (${x.status})`);
        continue;
      }
      if (x.status !== 403 || x.codigo !== 'ACESSO_NEGADO') falhas.push(`${r.rotulo} -> ${x.status} ${x.codigo ?? ''}`);
    }
    expect(falhas, falhas.join('\n')).toEqual([]);
  }, 180_000);

  it('MASTER assinado e concedido não toma 403 do guard em nenhuma rota @Papeis("MASTER") da Upp', async () => {
    const c = cookieDaPessoa(a, 'pessoa-p');
    const deMaster = rotas.filter((r) => !r.publico && !r.somenteCliente && r.papeis?.includes('MASTER') && !r.caminho.includes(':') && r.metodo === 'GET');
    expect(deMaster.length).toBeGreaterThan(3);
    for (const r of deMaster) expect([401, 403, 503], r.rotulo).not.toContain((await chamarRota(r, c)).status);
  });
});
