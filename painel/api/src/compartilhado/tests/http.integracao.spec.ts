import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, type INestApplication, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { JwtService } from '@nestjs/jwt';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompartilhadoModule } from '../compartilhado.module';
import { Ctx, Papeis, Publico, SessaoBasica, SomenteCliente } from '../http/decorators';
import type { Papel } from '../domain/papeis';
import { EventBus } from '../infrastructure/event-bus';
import { RegistroValidadorSessao, SessaoService } from '../http/sessao.service';
import { configurarExpress } from '../http/configurar-express';
import { middlewareRequestId } from '../http/request-id.middleware';
import { carregarAmbiente } from '../infrastructure/ambiente';
import type { ContextoAcesso } from '../domain/contexto-acesso';
import { ErroConflito, ErroIndisponivel } from '../domain/erros';
import { SaudeController } from '../http/saude.controller';

@Controller('teste-http')
class ControllerTeste {
  @Get('privada') privada(@Ctx() ctx: ContextoAcesso) {
    return { escopo: ctx.escopo, papel: ctx.papel };
  }
  @Get('upp') @Papeis('MASTER', 'UPP') soUpp() {
    return { ok: true };
  }
  @Get('cliente') @SomenteCliente() soCliente() {
    return { ok: true };
  }
  @Get('basica') @SessaoBasica() basica(@Ctx() ctx: ContextoAcesso) {
    return { papel: ctx.papel, escopo: ctx.escopo, usuarioId: ctx.usuarioId };
  }
  @Get('master') @Papeis('MASTER') soMaster() {
    return { ok: true };
  }
  @Get('cliente-e-papeis') @SomenteCliente() @Papeis('CLIENTE_GESTOR') clienteEPapeis() {
    return { ok: true };
  }
  @Post('corpo') corpo(@Body() b: unknown) {
    return { ok: typeof b === 'object' };
  }
  @Post('mutacao') mutacao() {
    return { ok: true };
  }
  @Get('publica') @Publico() publica() {
    return { ok: true };
  }
  @Get('erro-conhecido') @Publico() conhecido() {
    throw new ErroConflito('Já existe — tente outro nome.', 'NOME_EM_USO');
  }
  @Get('erro-inesperado') @Publico() inesperado() {
    throw new Error('detalhe interno que não pode vazar');
  }
}

@Controller('internal')
class ControllerInterno {
  @Post('acoes') acoes() {
    return { sucesso: true };
  }
}

@Module({ imports: [CompartilhadoModule], controllers: [ControllerTeste, ControllerInterno, SaudeController] })
class ModuloTeste {}

const ambiente = carregarAmbiente();
const ORIGEM = new URL(ambiente.WEB_URL).origin;
let app: INestApplication;
let base: string;
let jwt: JwtService;

type Comportamento = 'normal' | 'negar' | 'indisponivel';
let comportamento: Comportamento = 'normal';

/**
 * O validador de teste devolve o papel pedido no cookie (`nome = PAPEL=<papel>`): o kernel não decide papel (P9). `papel` 'UPP' é a conta Upp com MASTER; 'UPP!' é o papel UPP literal (que nenhum caminho real produz, mas o guard ainda aceita em `@Papeis('MASTER','UPP')`).
 * `tipoConta` deixa testar o que o validador NÃO deveria fazer (conta cliente com papel da Upp, conta Upp com papel de cliente).
 */
const cookie = (papel: string, tenantId = randomUUID(), tipoConta?: 'UPP' | 'CLIENTE', extras: Record<string, unknown> = {}) => {
  const tipo = tipoConta ?? (papel === 'UPP' || papel === 'UPP!' || papel === 'MASTER' || papel === 'UPP_SEM_ACESSO' ? 'UPP' : 'CLIENTE');
  const efetivo = papel === 'UPP' ? 'MASTER' : papel === 'UPP!' ? 'UPP' : papel;
  const token = jwt.sign({ sub: randomUUID(), tid: tenantId, tipo, nome: `PAPEL=${efetivo}`, ass: true, ims: Date.now(), ...extras }, { algorithm: 'HS256', expiresIn: 300 });
  return `upp_sessao=${token}`;
};

beforeAll(async () => {
  const nest = await NestFactory.create<NestExpressApplication>(ModuloTeste, { logger: false });
  configurarExpress(nest, 1);
  nest.use(middlewareRequestId);
  nest.use(helmet());
  nest.use(cookieParser());
  await nest.listen(0, '127.0.0.1');
  app = nest;
  base = `http://127.0.0.1:${(nest.getHttpServer().address() as AddressInfo).port}`;
  jwt = nest.get(JwtService);
  nest.get(RegistroValidadorSessao).registrar(async (d) => {
    if (comportamento === 'negar') return null;
    if (comportamento === 'indisponivel') throw new ErroIndisponivel('x', 'SESSAO_INDISPONIVEL');
    return { papel: d.nome.replace('PAPEL=', '') as Papel, usuarioId: d.ator, usuarioNome: d.nome };
  });
});

afterAll(async () => {
  await app?.close();
});

describe('guardas e erros HTTP do kernel', () => {
  it('rota protegida exige sessão e monta o contexto certo (global para UPP, tenant para cliente)', async () => {
    expect((await fetch(`${base}/teste-http/privada`)).status).toBe(401);
    const upp = await (await fetch(`${base}/teste-http/privada`, { headers: { cookie: cookie('UPP') } })).json();
    expect(upp).toEqual({ escopo: 'global', papel: 'MASTER' });
    const cli = await (await fetch(`${base}/teste-http/privada`, { headers: { cookie: cookie('CLIENTE_GESTOR') } })).json();
    expect(cli).toEqual({ escopo: 'tenant', papel: 'CLIENTE_GESTOR' });
  });

  it('cookie adulterado ou assinado com outra chave é recusado', async () => {
    const outro = new JwtService({ secret: 'outro-segredo-qualquer-com-mais-de-32-caracteres' }).sign({ sub: randomUUID(), tid: randomUUID(), tipo: 'UPP', ims: Date.now() });
    expect((await fetch(`${base}/teste-http/privada`, { headers: { cookie: `upp_sessao=${outro}` } })).status).toBe(401);
    expect((await fetch(`${base}/teste-http/privada`, { headers: { cookie: 'upp_sessao=abc.def.ghi' } })).status).toBe(401);
  });

  it('@Papeis: cliente recebe 403 com { codigo, mensagem }', async () => {
    const r = await fetch(`${base}/teste-http/upp`, { headers: { cookie: cookie('CLIENTE_GESTOR') } });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ codigo: 'ACESSO_NEGADO', mensagem: 'Você não tem permissão para fazer isso.' });
    expect((await fetch(`${base}/teste-http/upp`, { headers: { cookie: cookie('MASTER') } })).status).toBe(200);
    expect((await fetch(`${base}/teste-http/upp`, { headers: { cookie: cookie('UPP!') } })).status).toBe(200);
  });

  it('@SomenteCliente: a conta Upp recebe 403 e acesso.negado com motivo; a conta cliente entra; sem sessão é 401', async () => {
    const bus = app.get(EventBus);
    const emitidos: Array<{ nome: string; dados: Record<string, unknown> }> = [];
    const original = bus.emitir.bind(bus);
    bus.emitir = ((e: { nome: string; dados: Record<string, unknown> }, ...resto: unknown[]) => {
      emitidos.push(e);
      return (original as (...a: unknown[]) => unknown)(e, ...resto);
    }) as typeof bus.emitir;
    try {
      expect((await fetch(`${base}/teste-http/cliente`)).status).toBe(401);
      const upp = await fetch(`${base}/teste-http/cliente`, { headers: { cookie: cookie('UPP') } });
      expect(upp.status).toBe(403);
      expect(await upp.json()).toEqual({ codigo: 'ACESSO_NEGADO', mensagem: 'Você não tem permissão para fazer isso.' });
      const negado = emitidos.find((e) => e.nome === 'acesso.negado');
      expect(negado?.dados).toMatchObject({ motivo: 'upp_em_rota_de_cliente', papel: 'MASTER' });
      expect((await fetch(`${base}/teste-http/cliente`, { headers: { cookie: cookie('CLIENTE_GESTOR') } })).status).toBe(200);
    } finally {
      bus.emitir = original;
    }
  });

  it('cookie de formato antigo (papel, tat, sem tipo ou sem ims) é recusado; sessão que o validador nega é 401', async () => {
    const sub = randomUUID();
    const tid = randomUUID();
    const assinar = (p: Record<string, unknown>) => `upp_sessao=${jwt.sign(p, { algorithm: 'HS256', expiresIn: 300 })}`;
    const ruins = [
      assinar({ sub, tid, papel: 'CLIENTE_GESTOR', nome: 'x' }),
      assinar({ sub, tid, tipo: 'CLIENTE', tat: 1, ims: Date.now() }),
      assinar({ sub, tid, tipo: 'CLIENTE' }),
      assinar({ sub, tid, tipo: 'MASTER', ims: Date.now() }),
      assinar({ sub: 'nao-uuid', tid, tipo: 'CLIENTE', ims: Date.now() }),
    ];
    for (const c of ruins) expect((await fetch(`${base}/teste-http/privada`, { headers: { cookie: c } })).status).toBe(401);
    expect((await fetch(`${base}/teste-http/privada`, { headers: { cookie: assinar({ sub, tid, tipo: 'CLIENTE', nome: 'PAPEL=CLIENTE_GESTOR', ims: Date.now() }) } })).status).toBe(200);

    comportamento = 'negar';
    try {
      expect((await fetch(`${base}/teste-http/privada`, { headers: { cookie: cookie('CLIENTE_GESTOR') } })).status).toBe(401);
    } finally {
      comportamento = 'normal';
    }
  });

  it('SEC-001: o cookie é Secure conforme o WEB_URL (https), não o NODE_ENV', async () => {
    const cabecalhos = (web: string, nodeEnv: string) => {
      let definido = '';
      const res = { cookie: (_n: string, _v: string, o: Record<string, unknown>) => (definido = String(o.secure)) } as never;
      return new SessaoService(jwt, { WEB_URL: web, NODE_ENV: nodeEnv } as never).iniciar(res, { tenantId: randomUUID(), tipo: 'CLIENTE', ator: randomUUID(), nome: 'x', pessoa: null, assinada: false }).then(() => definido);
    };
    expect(await cabecalhos('https://painel.exemplo.com.br', 'development')).toBe('true');
    expect(await cabecalhos('http://localhost:3100', 'production')).toBe('false');
  });

  it('SEC-001: /saude público não expõe o modo; /ambiente (modo) é só da conta Upp', async () => {
    const saude = await (await fetch(`${base}/saude`)).json();
    expect(saude).toEqual({ status: 'ok', banco: 'ok' });
    expect((await fetch(`${base}/ambiente`)).status).toBe(401);
    expect((await fetch(`${base}/ambiente`, { headers: { cookie: cookie('CLIENTE_GESTOR') } })).status).toBe(403);
    const r = await fetch(`${base}/ambiente`, { headers: { cookie: cookie('UPP') } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ modo: ambiente.MODO_DEMONSTRACAO ? 'demonstracao' : 'producao' });
  });

  it('mutação exige Origin do painel (CSRF); GET não', async () => {
    const c = cookie('UPP');
    const sem = await fetch(`${base}/teste-http/mutacao`, { method: 'POST', headers: { cookie: c } });
    expect(sem.status).toBe(403);
    expect(((await sem.json()) as { codigo: string }).codigo).toBe('ORIGEM_INVALIDA');
    const estranha = await fetch(`${base}/teste-http/mutacao`, { method: 'POST', headers: { cookie: c, origin: 'http://evil.test' } });
    expect(estranha.status).toBe(403);
    const certa = await fetch(`${base}/teste-http/mutacao`, { method: 'POST', headers: { cookie: c, origin: ORIGEM } });
    expect(certa.status).toBe(201);
  });

  it('/internal/*: só com token de serviço, nunca com sessão, e sem checar Origin', async () => {
    const corpo = { method: 'POST' };
    expect((await fetch(`${base}/internal/acoes`, corpo)).status).toBe(401);
    expect((await fetch(`${base}/internal/acoes`, { ...corpo, headers: { cookie: cookie('MASTER'), origin: ORIGEM } })).status).toBe(401);
    expect((await fetch(`${base}/internal/acoes`, { ...corpo, headers: { authorization: 'Bearer errado' } })).status).toBe(401);
    const ok = await fetch(`${base}/internal/acoes`, { ...corpo, headers: { authorization: `Bearer ${ambiente.GATEWAY_TOKEN_SERVICO}` } });
    expect(ok.status).toBe(201);
  });

  it('SEC-01: variações de caixa, barras e encoding de /internal nunca passam sem token de serviço', async () => {
    const c = cookie('MASTER');
    const variantes = ['/INTERNAL/acoes', '/Internal/acoes', '//internal/acoes', '/internal%2Facoes', '/internal/../internal/acoes', '/%69nternal/acoes', '/internal//acoes', '/internal/acoes/'];
    for (const v of variantes) {
      const r = await fetch(`${base}${v}`, { method: 'POST', headers: { cookie: c, origin: ORIGEM } });
      expect([401, 404], v).toContain(r.status);
    }
    // com o token certo só o caminho exato funciona (variações não casam rota nenhuma)
    const auth = { authorization: `Bearer ${ambiente.GATEWAY_TOKEN_SERVICO}` };
    expect((await fetch(`${base}/INTERNAL/acoes`, { method: 'POST', headers: auth })).status).toBe(404);
  });

  it('SEC-08: corpo acima do limite vira 413 sem detalhe, JSON malformado vira 400', async () => {
    const grande = await fetch(`${base}/teste-http/corpo`, {
      method: 'POST',
      headers: { cookie: cookie('UPP'), origin: ORIGEM, 'content-type': 'application/json' },
      body: JSON.stringify({ x: 'a'.repeat(300_000) }),
    });
    expect(grande.status).toBe(413);
    expect(((await grande.json()) as { codigo: string }).codigo).toBe('CORPO_MUITO_GRANDE');
    const ruim = await fetch(`${base}/teste-http/corpo`, {
      method: 'POST',
      headers: { cookie: cookie('UPP'), origin: ORIGEM, 'content-type': 'application/json' },
      body: '{nao é json',
    });
    expect(ruim.status).toBe(400);
  });

  it('erros: código do app, sem travessão e sem vazar detalhe interno', async () => {
    const conhecido = await fetch(`${base}/teste-http/erro-conhecido`);
    expect(conhecido.status).toBe(409);
    const corpo = await conhecido.json();
    expect(corpo).toEqual({ codigo: 'NOME_EM_USO', mensagem: 'Já existe, tente outro nome.' });
    const inesperado = await fetch(`${base}/teste-http/erro-inesperado`);
    expect(inesperado.status).toBe(500);
    const texto = await inesperado.text();
    expect(texto).not.toContain('detalhe interno');
    expect(JSON.parse(texto).codigo).toBe('ERRO_INTERNO');
  });

  it('devolve X-Request-Id (aceita o do chamador se bem formado) e cabeçalhos do helmet', async () => {
    const r = await fetch(`${base}/teste-http/publica`, { headers: { 'x-request-id': 'req-abcdef-123' } });
    expect(r.headers.get('x-request-id')).toBe('req-abcdef-123');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    const r2 = await fetch(`${base}/teste-http/publica`, { headers: { 'x-request-id': 'x y z' } });
    expect(r2.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('/saude não conta no limite (SemLimiteDeTaxa)', async () => {
    for (let i = 0; i < 45; i++) expect((await fetch(`${base}/saude`)).status).not.toBe(429);
  });

  it('rota pública tem throttler rígido (429 em { codigo, mensagem })', async () => {
    let ultimo = 200;
    let corpo: unknown;
    for (let i = 0; i < 40 && ultimo !== 429; i++) {
      const r = await fetch(`${base}/teste-http/publica`, { headers: { 'x-forwarded-for': '203.0.113.9' } });
      ultimo = r.status;
      if (ultimo === 429) corpo = await r.json();
    }
    expect(ultimo).toBe(429);
    expect((corpo as { codigo: string }).codigo).toBe('MUITAS_REQUISICOES');
  });
});

describe('P9: lista positiva de papéis, @SessaoBasica e @SomenteCliente pelo tipo da conta (U3)', () => {
  const ROTAS = ['privada', 'cliente', 'upp', 'master', 'cliente-e-papeis'] as const;
  const PAPEIS_SEM_ACESSO = ['UPP_SEM_ACESSO', 'SISTEMA', 'PAPEL_DESCONHECIDO'];

  it.each(PAPEIS_SEM_ACESSO)('papel %s recebe 403 em rota sem decorator, @SomenteCliente, @Papeis e combinações', async (papel) => {
    for (const rota of ROTAS) {
      const r = await fetch(`${base}/teste-http/${rota}`, { headers: { cookie: cookie(papel, randomUUID(), papel === 'UPP_SEM_ACESSO' ? 'UPP' : 'CLIENTE') } });
      expect(r.status, `${papel} em ${rota}`).toBe(403);
    }
  });

  it('só @SessaoBasica e @Publico passam para a sessão restrita; o contexto dela é de tenant', async () => {
    const c = cookie('UPP_SEM_ACESSO');
    const r = await fetch(`${base}/teste-http/basica`, { headers: { cookie: c } });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ papel: 'UPP_SEM_ACESSO', escopo: 'tenant' });
    expect((await fetch(`${base}/teste-http/publica`, { headers: { cookie: c } })).status).toBe(200);
    expect((await fetch(`${base}/saude`, { headers: { cookie: c } })).status).toBe(200);
  });

  it('@SomenteCliente barra a conta do tipo UPP com qualquer papel e a conta CLIENTE com papel que não é de cliente', async () => {
    for (const papel of ['MASTER', 'UPP!', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR']) {
      const r = await fetch(`${base}/teste-http/cliente`, { headers: { cookie: cookie(papel, randomUUID(), 'UPP') } });
      expect(r.status, `conta UPP com ${papel}`).toBe(403);
    }
    for (const papel of ['MASTER', 'UPP!']) {
      const r = await fetch(`${base}/teste-http/cliente`, { headers: { cookie: cookie(papel, randomUUID(), 'CLIENTE') } });
      expect(r.status, `conta CLIENTE com ${papel}`).toBe(403);
    }
    for (const papel of ['CLIENTE_GESTOR', 'CLIENTE_LEITOR']) {
      expect((await fetch(`${base}/teste-http/cliente`, { headers: { cookie: cookie(papel, randomUUID(), 'CLIENTE') } })).status).toBe(200);
    }
  });

  it('a sessão Upp restrita tem usuarioId igual ao validador devolveu (conta); acesso.negado é amostrado por ator e rota', async () => {
    const bus = app.get(EventBus);
    const emitidos: Array<{ nome: string; dados: Record<string, unknown> }> = [];
    const original = bus.emitir.bind(bus);
    bus.emitir = ((e: { nome: string; dados: Record<string, unknown> }, ...resto: unknown[]) => {
      emitidos.push(e);
      return (original as (...a: unknown[]) => unknown)(e, ...resto);
    }) as typeof bus.emitir;
    try {
      const sub = randomUUID();
      const tid = randomUUID();
      const token = jwt.sign({ sub, tid, tipo: 'UPP', nome: 'PAPEL=UPP_SEM_ACESSO', ass: false, ims: Date.now() }, { algorithm: 'HS256', expiresIn: 300 });
      const c = `upp_sessao=${token}`;
      for (let i = 0; i < 3; i++) expect((await fetch(`${base}/teste-http/master`, { headers: { cookie: c } })).status).toBe(403);
      const basica = await fetch(`${base}/teste-http/basica`, { headers: { cookie: c } });
      expect(await basica.json()).toMatchObject({ papel: 'UPP_SEM_ACESSO', usuarioId: sub });
      const negados = emitidos.filter((e) => e.nome === 'acesso.negado' && e.dados.motivo === 'upp_sem_acesso');
      expect(negados).toHaveLength(1);
      // Outra rota do mesmo ator: novo registro. O 403 sai sempre.
      expect((await fetch(`${base}/teste-http/upp`, { headers: { cookie: c } })).status).toBe(403);
      expect(emitidos.filter((e) => e.nome === 'acesso.negado' && e.dados.motivo === 'upp_sem_acesso')).toHaveLength(2);
    } finally {
      bus.emitir = original;
    }
  });

  it('validador que não consegue decidir (503): rota privada recebe 503 e a pública segue sem contexto (C4)', async () => {
    comportamento = 'indisponivel';
    try {
      const r = await fetch(`${base}/teste-http/privada`, { headers: { cookie: cookie('MASTER') } });
      expect(r.status).toBe(503);
      expect(((await r.json()) as { codigo: string }).codigo).toBe('SESSAO_INDISPONIVEL');
      expect((await fetch(`${base}/teste-http/publica`, { headers: { cookie: cookie('MASTER') } })).status).toBe(200);
    } finally {
      comportamento = 'normal';
    }
  });

  it('o claim `ass` é booleano estrito: "true" em texto conta como não assinado; claim papel continua recusado', async () => {
    const tid = randomUUID();
    const sessao = app.get(SessaoService);
    const tok = (p: Record<string, unknown>) => jwt.sign({ sub: randomUUID(), tid, tipo: 'UPP', nome: 'x', ims: Date.now(), ...p }, { algorithm: 'HS256', expiresIn: 300 });
    expect((await sessao.ler(tok({ ass: true })))?.assinada).toBe(true);
    expect((await sessao.ler(tok({ ass: 'true' })))?.assinada).toBe(false);
    expect((await sessao.ler(tok({})))?.assinada).toBe(false);
    expect((await sessao.ler(tok({ ass: 1 })))?.assinada).toBe(false);
    expect(await sessao.ler(tok({ papel: 'MASTER', ass: true }))).toBeNull();
  });

  it('U4: sem validador registrado a sessão é inválida; a segunda chamada de registrar lança', async () => {
    const registro = new RegistroValidadorSessao();
    const dados = { tenantId: randomUUID(), tipo: 'CLIENTE' as const, ator: randomUUID(), nome: 'x', pessoa: null, assinada: false, emitidaEmMs: Date.now() };
    expect(await registro.resolver(dados)).toBeNull();
    registro.registrar(async () => ({ papel: 'CLIENTE_GESTOR', usuarioId: dados.ator, usuarioNome: 'x' }));
    expect(() => registro.registrar(async () => null)).toThrow();
  });
});
