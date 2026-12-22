// Sobe o `AppModule` INTEIRO (guard, casos de uso, livro `upp_role_grants`, auditoria) apontado para um banco DESCARTÁVEL e semeado aqui.
// O livro é imutável: nenhum teste grava no banco de desenvolvimento. Cada spec chama `encerrar` no `afterAll` (fecha o app e as conexões);
// o banco em si é removido no fim da execução, junto com os demais bancos descartáveis (vitest.global.ts).
// ATENÇÃO: `carregarAmbiente()` é memoizado; por isso cada arquivo de spec sobe UM app (a variável `DATABASE_URL` é trocada antes da primeira leitura).
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type pg from 'pg';
import { AppModule } from '../../../app.module';
import { configurarCorpo, configurarExpress } from '../../../compartilhado/http/configurar-express';
import { middlewareRequestId } from '../../../compartilhado/http/request-id.middleware';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { atorDaEntrada } from '../domain/services/link-entrada';
import { type BancoTeste, conectar, FabricaDeBancos } from './banco-descartavel';

export interface MasterSemente {
  pessoaId: string;
  rotulo: string;
}

/** Dá o acesso de EQUIPE (papel `UPP`) pela rota de verdade. `porPessoa` é um administrador da semente. */
export async function darAcessoDeEquipe(a: AppDescartavel, porPessoa: string, pessoa: { pessoaId: string; nome: string }): Promise<void> {
  const r = await chamar(a, cookieDaPessoa(a, porPessoa), 'POST', '/upp-admins/team', { pessoaId: pessoa.pessoaId, pessoaRotulo: pessoa.nome, motivo: 'motivo de teste' });
  if (r.status !== 201) throw new Error(`Acesso de equipe não concedido (${r.status}): ${JSON.stringify(r.corpo)}`);
}

export interface AppDescartavel {
  app: NestExpressApplication;
  base: string;
  origem: string;
  jwt: JwtService;
  dono: pg.Client;
  banco: BancoTeste;
  /** Conta Upp (`tenants.master`). */
  upp: string;
  /** Contas cliente com acesso habilitado. */
  clientes: string[];
  encerrar(): Promise<void>;
}

export interface OpcoesApp {
  /** O primeiro entra pelo caminho do bootstrap (dono, sem responsável); os demais, com o primeiro como responsável. */
  masters: MasterSemente[];
  quantidadeDeClientes?: number;
}

const fabrica = new FabricaDeBancos();
const INSERIR = `INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo)
                 VALUES ($1, $2, 'CONCEDER', 'MASTER', $3, $4, 'semente de teste')`;

export async function subirApp(opcoes: OpcoesApp): Promise<AppDescartavel> {
  const urlOriginal = process.env.DATABASE_URL;
  const workerOriginal = process.env.WORKER_ATIVO;
  let banco: BancoTeste | undefined;
  let dono: pg.Client | undefined;
  let app: NestExpressApplication | undefined;
  const restaurar = () => {
    if (urlOriginal === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = urlOriginal;
    if (workerOriginal === undefined) delete process.env.WORKER_ATIVO;
    else process.env.WORKER_ATIVO = workerOriginal;
  };
  const encerrar = async () => {
    await app?.close().catch(() => undefined);
    await dono?.end().catch(() => undefined);
    await fabrica.encerrar();
    restaurar();
  };
  try {
    await fabrica.iniciar();
    banco = await fabrica.novo();
    dono = await conectar(banco.urlDono);

    const upp = randomUUID();
    await dono.query(`INSERT INTO tenants (id, company, nome, master, atualizado_em) VALUES ($1, $2, 'Upp Teste', true, now())`, [upp, `upp-${upp}`]);
    const clientes: string[] = [];
    for (let i = 0; i < (opcoes.quantidadeDeClientes ?? 1); i++) {
      const id = randomUUID();
      await dono.query(`INSERT INTO tenants (id, company, nome, master, acesso_habilitado, atualizado_em) VALUES ($1, $2, $3, false, true, now())`, [id, `cli-${id}`, `Cliente ${i}`]);
      clientes.push(id);
    }
    const [primeiro, ...demais] = opcoes.masters;
    if (primeiro) {
      await dono.query(INSERIR, [primeiro.pessoaId, primeiro.rotulo, null, 'operador: semente']);
      for (const m of demais) await dono.query(INSERIR, [m.pessoaId, m.rotulo, primeiro.pessoaId, primeiro.rotulo]);
    }

    process.env.DATABASE_URL = banco.urlPainel;
    process.env.WORKER_ATIVO = 'false';
    app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
    configurarExpress(app, 1);
    app.use(middlewareRequestId);
    app.use(cookieParser());
    configurarCorpo(app);
    await app.listen(0, '127.0.0.1');
    return {
      app,
      base: `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`,
      origem: new URL(carregarAmbiente().WEB_URL).origin,
      jwt: app.get(JwtService),
      dono,
      banco,
      upp,
      clientes,
      encerrar,
    };
  } catch (erro) {
    await encerrar();
    throw erro;
  }
}

/** Cookie `upp_sessao` da conta Upp com entrada assinada da pessoa. `imsMs` permite simular cookie emitido antes/depois de uma revogação. */
export function cookieDaPessoa(a: Pick<AppDescartavel, 'jwt' | 'upp'>, pessoaId: string, opcoes: { imsMs?: number; sem?: Array<'ass' | 'pessoa'> } = {}): string {
  const sem = opcoes.sem ?? [];
  const payload: Record<string, unknown> = {
    sub: atorDaEntrada(a.upp, pessoaId),
    tid: a.upp,
    tipo: 'UPP',
    nome: 'Nome do link (nunca decide nada)',
    ims: opcoes.imsMs ?? Date.now(),
  };
  if (!sem.includes('pessoa')) payload.pessoa = { id: pessoaId };
  if (!sem.includes('ass')) payload.ass = true;
  return `upp_sessao=${a.jwt.sign(payload, { algorithm: 'HS256', expiresIn: 900 })}`;
}

/** Cookie da conta Upp SEM assinatura (sessão restrita): `sub = tid`. */
export function cookieRestrito(a: Pick<AppDescartavel, 'jwt' | 'upp'>): string {
  return `upp_sessao=${a.jwt.sign({ sub: a.upp, tid: a.upp, tipo: 'UPP', nome: 'Conta Upp', ass: false, ims: Date.now() }, { algorithm: 'HS256', expiresIn: 900 })}`;
}

/** Cookie de conta cliente (o nome só serve de marcador em testes que trocam o papel). */
export function cookieDeCliente(a: Pick<AppDescartavel, 'jwt'>, tenantId: string, nome = 'Cliente de teste'): string {
  return `upp_sessao=${a.jwt.sign({ sub: tenantId, tid: tenantId, tipo: 'CLIENTE', nome, ass: false, ims: Date.now() }, { algorithm: 'HS256', expiresIn: 900 })}`;
}

export interface Resposta {
  status: number;
  corpo: Record<string, unknown> & { codigo?: string; mensagem?: string; campos?: Array<{ campo: string; mensagem: string }>; itens?: Array<Record<string, unknown>> };
}

/** Chamada HTTP real. Cada chamada leva um IP de documentação próprio (o limite do throttler é por IP). */
export async function chamar(a: Pick<AppDescartavel, 'base' | 'origem'>, cookie: string | undefined, metodo: 'GET' | 'POST' | 'PATCH' | 'PUT', caminho: string, corpo?: unknown, extras: { semOrigem?: boolean } = {}): Promise<Resposta> {
  const [x, y] = randomBytes(2);
  const mutacao = metodo !== 'GET';
  const r = await fetch(`${a.base}${caminho}`, {
    method: metodo,
    headers: {
      'x-forwarded-for': `203.0.${x}.${((y ?? 0) % 254) + 1}`,
      ...(cookie ? { cookie } : {}),
      ...(mutacao && !extras.semOrigem ? { origin: a.origem } : {}),
      ...(mutacao ? { 'content-type': 'application/json' } : {}),
    },
    ...(mutacao ? { body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo ?? {}) } : {}),
  });
  const texto = await r.text();
  let json: Resposta['corpo'] = {};
  try {
    json = texto ? (JSON.parse(texto) as Resposta['corpo']) : {};
  } catch {
    json = {};
  }
  return { status: r.status, corpo: json };
}

export interface LinhaAuditoria {
  tipo: string;
  autor_id: string | null;
  autor_nome: string;
  papel: string;
  tenant_id: string | null;
  entidade: string;
  entidade_id: string;
  request_id: string;
  resumo: string;
  mudancas: Record<string, unknown> | null;
}

/** Linhas de `audit_logs` do tipo (prefixo), da mais antiga para a mais nova. */
export async function auditorias(dono: pg.Client, prefixoDoTipo = 'acesso.master_'): Promise<LinhaAuditoria[]> {
  const r = await dono.query<LinhaAuditoria>(
    `SELECT tipo, autor_id, autor_nome, papel, tenant_id, entidade, entidade_id, request_id, resumo, mudancas FROM audit_logs WHERE tipo LIKE $1 ORDER BY criado_em, id`,
    [`${prefixoDoTipo}%`],
  );
  return r.rows;
}

export async function linhasDoLivro(dono: pg.Client): Promise<Array<{ pessoa_id: string; pessoa_rotulo: string | null; acao: string; responsavel_id: string | null; responsavel_pessoa_id: string | null; responsavel: string; motivo: string }>> {
  const r = await dono.query(`SELECT pessoa_id, pessoa_rotulo, acao, responsavel_id, responsavel_pessoa_id, responsavel, motivo FROM upp_role_grants ORDER BY ordem`);
  return r.rows;
}
