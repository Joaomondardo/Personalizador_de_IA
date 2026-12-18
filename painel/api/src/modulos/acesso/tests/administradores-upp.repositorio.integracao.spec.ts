// Repositório do livro `upp_role_grants` com Postgres real, em banco DESCARTÁVEL (a tabela é imutável: nada é escrito no banco de desenvolvimento).
// ADR sessao-administrativa-e-papel-master: R-B1 (escopo na mesma consulta), R-B2 (lock_timeout), R-B3 (tradução sem DETAIL), R-B4 (sinal), R-B5 (origem).
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { AdministradoresUppPrismaRepository, codigoDoGatilho, sqlstateDe } from '../infrastructure/repositories/administradores-upp.prisma-repository';
import { type BancoTeste, bootstrapDireto, CHAVE_TRAVA, conectar, esperarEsperandoTrava, FabricaDeBancos, pelaApi } from './banco-descartavel';

const fabrica = new FabricaDeBancos();
let b: BancoTeste;
let dono: pg.Client;
let painel: pg.Client;
let prisma: PrismaService;
let transacao: TransacaoPrisma;
let repo: AdministradoresUppPrismaRepository;
const abertos: pg.Client[] = [];

const UPP = '11111111-1111-4111-8111-111111111111';
const sistema = ContextoAcesso.sistema('teste-livro');
const master = ContextoAcesso.deUsuario({ usuarioId: '22222222-2222-4222-8222-222222222222', usuarioNome: 'Maria', tenantId: UPP, papel: 'MASTER', requestId: 'r' });
const linha = (mudar: Partial<Parameters<AdministradoresUppPrismaRepository['registrar']>[1]> = {}) => ({
  pessoaId: 'pessoa-q', pessoaRotulo: 'Rótulo Q', acao: 'CONCEDER' as const, responsavelId: master.usuarioId as string, responsavelPessoaId: 'pessoa-p', responsavel: 'Maria', motivo: 'motivo de teste', ...mudar,
});
const gravar = (l = linha()) => transacao.executar(master, (t) => repo.registrar(master, l, t));
async function erroDe(p: Promise<unknown>): Promise<{ status?: number; codigo?: string; message: string }> {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; codigo?: string; message: string };
  }
  throw new Error('era esperado um erro');
}

beforeAll(async () => {
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  await prisma?.$disconnect();
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});
beforeEach(async () => {
  await prisma?.$disconnect();
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  if (b) await fabrica.descartar(b.nome);
  b = await fabrica.novo();
  dono = await conectar(b.urlDono);
  painel = await conectar(b.urlPainel);
  abertos.push(dono, painel);
  prisma = new PrismaService({ DATABASE_URL: b.urlPainel } as Ambiente);
  await prisma.onModuleInit();
  transacao = new TransacaoPrisma(prisma);
  repo = new AdministradoresUppPrismaRepository(prisma);
  await bootstrapDireto(dono, 'pessoa-p');
});

describe('leitura do livro (R-B1)', () => {
  it('estado da pessoa: vigente, rótulo e última revogação', async () => {
    expect(await repo.estadoDaPessoa(sistema, 'pessoa-p')).toEqual({ vigente: true, ultimaRevogacaoEmMs: null, rotulo: 'Rotulo pessoa-p' });
    expect(await repo.estadoDaPessoa(sistema, 'ninguem')).toEqual({ vigente: false, ultimaRevogacaoEmMs: null, rotulo: null });
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    const antes = Date.now();
    await pelaApi(painel, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    const q = await repo.estadoDaPessoa(sistema, 'pessoa-q');
    expect(q.vigente).toBe(false);
    expect(q.rotulo).toBe('Rotulo pessoa-q');
    expect(Math.abs((q.ultimaRevogacaoEmMs as number) - antes)).toBeLessThan(10_000);
  });

  it('escopo que não é global: o banco devolve ZERO linhas sem erro, e a API responde 503 SESSAO_INDISPONIVEL (nunca "sem concessão")', async () => {
    const tenant = sistema.paraTenant(UPP);
    expect(await erroDe(repo.estadoDaPessoa(tenant, 'pessoa-p'))).toMatchObject({ status: 503, codigo: 'SESSAO_INDISPONIVEL' });
  });

  it('erro de leitura (banco indisponível) também é 503 SESSAO_INDISPONIVEL', async () => {
    const quebrado = new AdministradoresUppPrismaRepository({ executar: async () => { throw new Error('conexão perdida com pessoa-p'); } } as never);
    const e = await erroDe(quebrado.estadoDaPessoa(sistema, 'pessoa-p'));
    expect(e).toMatchObject({ status: 503, codigo: 'SESSAO_INDISPONIVEL' });
    expect(e.message).not.toContain('pessoa-p');
  });

  it('R-B5: a origem vem de responsavel_pessoa_id nulo; listar e histórico', async () => {
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    await pelaApi(painel, 'pessoa-p', 'REVOGAR', 'pessoa-q');
    const vig = await repo.listarVigentes(master);
    expect(vig.map((v) => [v.pessoaId, v.concedidoPorOperador])).toEqual([['pessoa-q', false]]);
    const h = await repo.historico(master, 2);
    expect(h.itens.map((i) => [i.acao, i.pessoaId, i.porOperador])).toEqual([['REVOGAR', 'pessoa-p', false], ['CONCEDER', 'pessoa-q', false]]);
    expect(h.itens[0]!.pessoaRotulo).toBe('Rotulo pessoa-p'); // rótulo da última concessão, mesmo na linha de revogação
    expect(h.proximoCursor).not.toBeNull();
    const pag2 = await repo.historico(master, 2, h.proximoCursor as string);
    expect(pag2.itens.map((i) => [i.acao, i.pessoaId, i.porOperador])).toEqual([['CONCEDER', 'pessoa-p', true]]);
    expect(pag2.proximoCursor).toBeNull();
    expect(await erroDe(repo.historico(master, 2, 'abc'))).toMatchObject({ status: 400 });
  });

  it('R-B4: lê o sinal de pessoas fictícias do banco (falso na migração)', async () => {
    expect(await repo.sinalDePessoasFicticias(sistema)).toBe(false);
    await dono.query('CREATE OR REPLACE FUNCTION upp_aceita_pessoas_ficticias() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$');
    expect(await repo.sinalDePessoasFicticias(sistema)).toBe(true);
    // Retorno nulo não é "falso": falha fechada (a subida em produção é recusada).
    await dono.query('CREATE OR REPLACE FUNCTION upp_aceita_pessoas_ficticias() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT NULL::boolean $$');
    expect(await repo.sinalDePessoasFicticias(sistema)).toBe(true);
  });
});

describe('escrita e tradução do gatilho (R-B2, R-B3)', () => {
  it('concede com responsável MASTER vigente; ordem e data vêm do gatilho', async () => {
    await gravar();
    expect((await repo.estadoDaPessoa(sistema, 'pessoa-q')).vigente).toBe(true);
    const r = await dono.query('SELECT ordem::int AS ordem, responsavel_pessoa_id AS rp FROM upp_role_grants ORDER BY ordem');
    expect(r.rows.map((x) => x.rp)).toEqual([null, 'pessoa-p']);
  });

  it('MASTER_JA_CONCEDIDO, MASTER_NAO_CONCEDIDO e ULTIMO_MASTER viram 409; RESPONSAVEL_NAO_MASTER vira 403', async () => {
    await gravar();
    expect(await erroDe(gravar())).toMatchObject({ status: 409, codigo: 'MASTER_JA_CONCEDIDO' });
    expect(await erroDe(gravar(linha({ pessoaId: 'nunca-foi', acao: 'REVOGAR', pessoaRotulo: null })))).toMatchObject({ status: 409, codigo: 'MASTER_NAO_CONCEDIDO' });
    await gravar(linha({ pessoaId: 'pessoa-q', acao: 'REVOGAR', pessoaRotulo: null })); // volta a ter só o P
    expect(await erroDe(gravar(linha({ pessoaId: 'pessoa-p', acao: 'REVOGAR', pessoaRotulo: null })))).toMatchObject({ status: 409, codigo: 'ULTIMO_MASTER' });
    expect(await erroDe(gravar(linha({ pessoaId: 'pessoa-x', responsavelPessoaId: 'pessoa-q' })))).toMatchObject({ status: 403, codigo: 'RESPONSAVEL_NAO_MASTER' });
  });

  it('RESPONSAVEL_RESERVADO vira 403 (inclusive com espaço antes do prefixo, 0047a); nenhuma resposta traz DETAIL nem pessoa_id', async () => {
    for (const nome of ['quebra de vidro: x', ' Quebra  de Vidro: x', 'OPERADOR: x']) {
      const e = await erroDe(gravar(linha({ pessoaId: 'pessoa-secreta', responsavel: nome })));
      expect(e).toMatchObject({ status: 403, codigo: 'RESPONSAVEL_RESERVADO' });
      expect(e.message).not.toMatch(/pessoa-secreta|DETAIL|upp_role_grants|Key \(/);
    }
  });

  it('SEC-B1: violação de CHECK (SQLSTATE 23514) vira 400 fixo LIVRO_DADOS_INVALIDOS, sem texto do banco, sem pessoa_id', async () => {
    const e = await erroDe(gravar(linha({ pessoaId: 'com espaço' })));
    expect(e).toMatchObject({ status: 400, codigo: 'LIVRO_DADOS_INVALIDOS' });
    expect(e.message).toBe('Não foi possível registrar: confira os dados informados.');
    expect(e.message).not.toMatch(/com espaço|upp_role_grants|check|violates/i);
  });

  it('SEC-B1: o CHECK do livro aceita rótulo de 2 caracteres, mas esse nome como responsável falha (400 fixo); com 3 a pessoa concede e revoga', async () => {
    await gravar(linha({ pessoaId: 'pessoa-j', pessoaRotulo: 'Jô' })); // o schema da API recusa; o banco ainda aceita (1 a 80)
    const curto = linha({ pessoaId: 'pessoa-k', pessoaRotulo: 'Karen', responsavelPessoaId: 'pessoa-j', responsavel: 'Jô' });
    expect(await erroDe(gravar(curto))).toMatchObject({ status: 400, codigo: 'LIVRO_DADOS_INVALIDOS' });
    await gravar(linha({ pessoaId: 'pessoa-l', pessoaRotulo: 'Jôe' }));
    const ok = { responsavelPessoaId: 'pessoa-l', responsavel: 'Jôe' };
    await gravar(linha({ pessoaId: 'pessoa-k', pessoaRotulo: 'Karen', ...ok }));
    await gravar(linha({ pessoaId: 'pessoa-k', acao: 'REVOGAR', pessoaRotulo: null, ...ok }));
    expect((await repo.estadoDaPessoa(sistema, 'pessoa-k')).vigente).toBe(false);
  });

  it('R-B2: trava global ocupada por outra transação passa do lock_timeout e vira 503 LIVRO_OCUPADO; a trava é liberada depois', async () => {
    const segurando = await conectar(b.urlDono);
    abertos.push(segurando);
    await segurando.query('BEGIN');
    await segurando.query(`SELECT ${CHAVE_TRAVA}`);
    const espera = erroDe(gravar());
    await esperarEsperandoTrava(dono, b.nome);
    expect(await espera).toMatchObject({ status: 503, codigo: 'LIVRO_OCUPADO' });
    await segurando.query('ROLLBACK');
    await gravar();
    expect((await repo.estadoDaPessoa(sistema, 'pessoa-q')).vigente).toBe(true);
  }, 30_000);
});

describe('códigos do gatilho (puro)', () => {
  it('extrai só o código fixo e o SQLSTATE; Prisma P2010 não é SQLSTATE', () => {
    expect(codigoDoGatilho(new Error('Raw query failed. Code: `P0001`, Message: `ERROR: ULTIMO_MASTER`'))).toBe('ULTIMO_MASTER');
    expect(codigoDoGatilho({ message: 'x', meta: { message: 'ERROR: MASTER_JA_CONCEDIDO' } })).toBe('MASTER_JA_CONCEDIDO');
    expect(codigoDoGatilho(new Error('XULTIMO_MASTERX'))).toBeUndefined();
    expect(codigoDoGatilho(new Error('RESPONSAVEL_NAO_MASTER'))).toBe('RESPONSAVEL_NAO_MASTER');
    expect(sqlstateDe({ meta: { code: '55P03' } })).toBe('55P03');
    expect(sqlstateDe({ code: 'P2010', message: 'code: "57014"' })).toBe('57014');
    expect(sqlstateDe({ code: 'P2010' })).toBeUndefined();
  });
});
