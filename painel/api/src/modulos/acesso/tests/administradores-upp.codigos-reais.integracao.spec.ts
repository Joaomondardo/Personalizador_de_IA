// I17 (R-B2): os dois códigos do gatilho que a API nunca deveria receber, produzidos pelo BANCO REAL e traduzidos pelo repositório real
// (o spec `traduzir.spec.ts` cobre a tradução com erros fabricados). Banco DESCARTÁVEL: o livro é imutável.
//   - `UPP_ROLE_GRANTS_ISOLAMENTO` (transação fora de READ COMMITTED) -> 503;
//   - `QUEBRA_DE_VIDRO_OPERADOR_INVALIDO` (marcador ligado pelo dono com operador inválido) -> 403.
import type { Prisma } from '@prisma/client';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoInterna } from '../../../compartilhado/infrastructure/transacao-interna';
import { AdministradoresUppPrismaRepository } from '../infrastructure/repositories/administradores-upp.prisma-repository';
import { type BancoTeste, bootstrapDireto, conectar, FabricaDeBancos } from './banco-descartavel';

const fabrica = new FabricaDeBancos();
let b: BancoTeste;
let dono: pg.Client;
let comoPainel: PrismaService;
let comoDono: PrismaService;
const ctx = ContextoAcesso.deUsuario({ usuarioId: '22222222-2222-4222-8222-222222222222', usuarioNome: 'Maria', tenantId: '11111111-1111-4111-8111-111111111111', papel: 'MASTER', requestId: 'r' });
const linha = { pessoaId: 'pessoa-secreta-i17', pessoaRotulo: 'Rotulo', papel: 'MASTER' as const, acao: 'CONCEDER' as const, responsavelId: ctx.usuarioId as string, responsavelPessoaId: 'pessoa-p' as string | null, responsavel: 'Maria', motivo: 'motivo de teste' };

type Falha = { status?: number; codigo?: string; message: string };
async function falhaDe(p: Promise<unknown>): Promise<Falha> {
  try {
    await p;
  } catch (e) {
    return e as Falha;
  }
  throw new Error('era esperado um erro');
}

/** Transação do Prisma com o nível pedido, escopo global e o repositório real gravando dentro dela. */
function gravar(prisma: PrismaService, nivel: Prisma.TransactionIsolationLevel | undefined, antes?: (tx: Prisma.TransactionClient) => Promise<void>, l = linha) {
  const repo = new AdministradoresUppPrismaRepository(prisma);
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.escopo', 'global', true), set_config('app.tenant_id', '', true)`;
      await antes?.(tx);
      await repo.registrar(ctx, l as Parameters<typeof repo.registrar>[1], new TransacaoInterna(tx).comoCtx());
    },
    nivel ? { isolationLevel: nivel } : undefined,
  );
}

beforeAll(async () => {
  await fabrica.iniciar();
  b = await fabrica.novo();
  dono = await conectar(b.urlDono);
  await bootstrapDireto(dono, 'pessoa-p');
  comoPainel = new PrismaService({ DATABASE_URL: b.urlPainel } as Ambiente);
  comoDono = new PrismaService({ DATABASE_URL: b.urlDono } as Ambiente);
  await comoPainel.onModuleInit();
  await comoDono.onModuleInit();
}, 240_000);
afterAll(async () => {
  await comoPainel?.$disconnect();
  await comoDono?.$disconnect();
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
}, 90_000);

describe('I17 com o banco real', () => {
  it.each(['RepeatableRead', 'Serializable'] as const)('UPP_ROLE_GRANTS_ISOLAMENTO (%s) vira 503 com o código e nada é gravado', async (nivel) => {
    const e = await falhaDe(gravar(comoPainel, nivel));
    expect(e).toMatchObject({ status: 503, codigo: 'UPP_ROLE_GRANTS_ISOLAMENTO' });
    expect(e.message).not.toMatch(/pessoa-secreta-i17|upp_role_grants|P0001|DETAIL/);
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });

  it('sem o desvio (READ COMMITTED) a mesma gravação passa: o 503 vem do nível de isolamento, não da linha', async () => {
    await gravar(comoPainel, undefined, undefined, { ...linha, pessoaId: 'pessoa-ok-i17' });
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(2);
  });

  it.each([
    ['operador ausente', undefined],
    ['operador em branco', '   '],
    ['operador com quebra de linha', 'a\nb'],
    ['operador com mais de 180 caracteres', 'x'.repeat(181)],
  ])('QUEBRA_DE_VIDRO_OPERADOR_INVALIDO (%s) vira 403 com mensagem genérica e nada é gravado', async (_nome, operador) => {
    const antes = (await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n as number;
    const e = await falhaDe(
      gravar(
        comoDono,
        undefined,
        async (tx) => {
          await tx.$executeRaw`SELECT set_config('upp.quebra_de_vidro', 'sim', true)`;
          if (operador !== undefined) await tx.$executeRaw`SELECT set_config('upp.quebra_de_vidro_operador', ${operador}, true)`;
        },
        { ...linha, pessoaId: 'pessoa-vidro-i17', responsavelPessoaId: null },
      ),
    );
    expect(e).toMatchObject({ status: 403, codigo: 'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO' });
    expect(e.message).toBe('Você não tem permissão para fazer isso.');
    expect(e.message).not.toMatch(/pessoa-vidro-i17|upp_role_grants|P0001/);
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(antes);
  });
});
